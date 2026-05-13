from fastapi import FastAPI, UploadFile, File, HTTPException, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import uuid
import json
from typing import Dict
from datetime import datetime, timedelta
import os

import bcrypt
import jwt

from cur_parser import CURParser
from ml_models import CostPredictionModel, AnomalyDetector, GreenScoreCalculator
from recommendations_engine import RecommendationsEngine
from sample_data_generator import generate_sample_cur_csv
from sync_data import run_data_sync
from schemas import (
    AnalysisResponse, GreenScoreResponse, UploadResponse,
    UserSignup, UserLogin, GoogleAuthRequest, UserResponse, TokenResponse,
    AWSCredentialsInput, AWSCredentialsStatus,
    SyncRequest,
)
from database import (
    init_db, JWT_SECRET,
    create_user, get_user_by_email, get_user_by_id,
    save_credentials, credentials_exist, delete_credentials,
    get_credentials,
    get_audit_logs_for_user,
)
from crud import init_db as init_etl_db, get_session
from aws_session import test_aws_connection
from optimizer import get_recommendations
from actions import execute_aws_action, get_action_status, validate_action_prerequisites
from analytics import get_unified_dashboard_data
from resource_discovery import discover_all

# Automation subsystem imports
from automation_database import engine as automation_engine, Base as AutomationBase
from routers.automation import router as automation_router

# ---------------------------------------------------------------------------
# Initialise app & database
# ---------------------------------------------------------------------------

app = FastAPI(
    title="CloudBuddy CUR Analysis API",
    description="API for analyzing AWS Cost and Usage Reports",
    version="0.1.0"
)

# Create all tables on startup
init_db()         # creates: users, user_credentials
init_etl_db()     # creates: daily_usage, forecasts


@app.on_event("startup")
async def create_automation_tables():
    """Create automation_log table on startup (async engine)."""
    async with automation_engine.begin() as conn:
        await conn.run_sync(AutomationBase.metadata.create_all)

# Register automation router (preview → confirm → rollback endpoints)
app.include_router(automation_router)

# Add CORS middleware to allow requests from Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins for demo
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory storage for analyses (in production, use database)
analyses_cache: Dict[str, Dict] = {}

# ---------------------------------------------------------------------------
# JWT / Auth helpers
# ---------------------------------------------------------------------------

JWT_ALGORITHM = os.environ.get("ALGORITHM", "HS256")
_expire_minutes = int(os.environ.get("ACCESS_TOKEN_EXPIRE_MINUTES", 1440))
JWT_EXPIRY_DELTA = timedelta(minutes=_expire_minutes)
security = HTTPBearer()


def _create_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.utcnow() + JWT_EXPIRY_DELTA,
        "iat": datetime.utcnow(),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    """Dependency: decode JWT and return the user dict, or 401."""
    token = credentials.credentials
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token payload")
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

    user = get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {"status": "ok", "message": "CloudBuddy API is running"}


# ---------------------------------------------------------------------------
# Auth endpoints
# ---------------------------------------------------------------------------

@app.post("/api/auth/signup")
async def signup(body: UserSignup):
    """Create a new user account."""
    # Check if email already registered
    if get_user_by_email(body.email):
        raise HTTPException(status_code=400, detail="Email already registered")

    # Hash password
    pw_hash = bcrypt.hashpw(body.password.encode(), bcrypt.gensalt()).decode()
    user = create_user(body.email, pw_hash, body.name)
    token = _create_token(user["id"])

    return TokenResponse(
        access_token=token,
        user=UserResponse(**user),
    )


@app.post("/api/auth/login")
async def login(body: UserLogin):
    """Authenticate and return a JWT."""
    user = get_user_by_email(body.email)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password")

    if not bcrypt.checkpw(body.password.encode(), user["password"].encode()):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = _create_token(user["id"])
    return TokenResponse(
        access_token=token,
        user=UserResponse(
            id=user["id"],
            email=user["email"],
            name=user["name"],
            created_at=user["created_at"],
        ),
    )


@app.post("/api/auth/google")
async def google_auth(body: GoogleAuthRequest):
    """Authenticate via Google OAuth. Receives Google user info from the frontend
    (obtained via access token flow), verifies it, finds or creates the user,
    and returns a JWT."""
    import requests as http_requests

    try:
        # Parse the credential payload from frontend
        payload = json.loads(body.credential)
        access_token = payload.get("access_token")
        email = payload.get("email")
        name = payload.get("name", "")
    except (json.JSONDecodeError, AttributeError):
        raise HTTPException(status_code=400, detail="Invalid credential payload")

    if not access_token or not email:
        raise HTTPException(status_code=400, detail="Missing access_token or email")

    # Verify the access token is valid by calling Google's userinfo API
    try:
        verify_res = http_requests.get(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {access_token}"},
            timeout=10,
        )
        if verify_res.status_code != 200:
            raise HTTPException(status_code=401, detail="Invalid Google access token")

        google_user = verify_res.json()
        # Verify the email matches what the frontend sent
        if google_user.get("email") != email:
            raise HTTPException(status_code=401, detail="Email mismatch in token verification")
    except http_requests.RequestException:
        raise HTTPException(status_code=502, detail="Failed to verify Google token")

    if not name:
        name = google_user.get("name", email.split("@")[0])

    # Find existing user or create new one
    user = get_user_by_email(email)
    if not user:
        # Create user with a random password (they'll only use Google login)
        import secrets
        random_pw = secrets.token_urlsafe(32)
        pw_hash = bcrypt.hashpw(random_pw.encode(), bcrypt.gensalt()).decode()
        user = create_user(email, pw_hash, name)

    token = _create_token(user["id"])
    return TokenResponse(
        access_token=token,
        user=UserResponse(
            id=user["id"],
            email=user["email"],
            name=user["name"],
            created_at=user["created_at"],
        ),
    )


@app.get("/api/auth/me")
async def get_me(user: dict = Depends(get_current_user)):
    """Return the current authenticated user."""
    return UserResponse(
        id=user["id"],
        email=user["email"],
        name=user["name"],
        created_at=user["created_at"],
    )


# ---------------------------------------------------------------------------
# AWS Credential endpoints
# ---------------------------------------------------------------------------

@app.post("/api/credentials")
async def save_aws_credentials(body: AWSCredentialsInput, user: dict = Depends(get_current_user)):
    """Save or update AWS credentials for the authenticated user."""
    save_credentials(user["id"], body.aws_access_key_id, body.aws_secret_access_key)
    return {"status": "success", "message": "AWS credentials saved securely"}


@app.get("/api/credentials")
async def get_aws_credentials_status(user: dict = Depends(get_current_user)):
    """Check if AWS credentials exist (never returns the keys themselves)."""
    exists = credentials_exist(user["id"])
    if exists:
        creds = get_credentials(user["id"])
        return AWSCredentialsStatus(
            exists=True,
            created_at=creds["created_at"] if creds else None,
            updated_at=creds["updated_at"] if creds else None,
        )
    return AWSCredentialsStatus(exists=False)


@app.delete("/api/credentials")
async def remove_aws_credentials(user: dict = Depends(get_current_user)):
    """Delete stored AWS credentials."""
    deleted = delete_credentials(user["id"])
    if not deleted:
        raise HTTPException(status_code=404, detail="No credentials found")
    return {"status": "success", "message": "AWS credentials deleted"}


@app.post("/api/credentials/test")
async def test_credentials(user: dict = Depends(get_current_user)):
    """Test that stored credentials can successfully call AWS STS."""
    if not credentials_exist(user["id"]):
        raise HTTPException(status_code=404, detail="No credentials stored. Save your AWS keys first.")

    try:
        result = test_aws_connection(user["id"])
        return result
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"AWS connection failed: {str(e)}"
        )


# ---------------------------------------------------------------------------
# CUR Analysis endpoints (existing – unchanged)
# ---------------------------------------------------------------------------

@app.post("/api/upload")
async def upload_cur_file(file: UploadFile = File(...)):
    """
    Upload a CUR CSV file for analysis
    """
    try:
        # Read file content
        content = await file.read()
        
        # Parse CUR file
        parser = CURParser()
        raw_data = parser.parse_csv(content)
        
        # Process data
        processed_data = parser.process_data()
        
        # Detect anomalies
        anomalies = parser.get_anomalies()
        
        # Make predictions
        cost_model = CostPredictionModel()
        predictions = cost_model.predict_next_30_days(processed_data['total_cost'])
        
        # Calculate green score
        green_score = GreenScoreCalculator.calculate(processed_data, anomalies)
        
        # Generate recommendations
        recommendations = RecommendationsEngine.generate(
            processed_data, 
            anomalies, 
            green_score
        )
        total_savings = RecommendationsEngine.calculate_total_potential_savings(recommendations)
        
        # Create report ID
        report_id = str(uuid.uuid4())
        
        # Cache the analysis
        analyses_cache[report_id] = {
            "raw_data": raw_data,
            "processed_data": processed_data,
            "anomalies": anomalies,
            "predictions": predictions,
            "green_score": green_score,
            "recommendations": recommendations,
            "total_potential_savings": total_savings
        }
        
        return {
            "report_id": report_id,
            "status": "success",
            "message": f"Analysis complete. Found {len(recommendations)} recommendations.",
            "analysis": analyses_cache[report_id]
        }
    
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/analyze-sample")
async def analyze_sample_data():
    """
    Analyze sample CUR data without file upload
    Used for quick demo
    """
    try:
        # Generate sample CUR data
        csv_content = generate_sample_cur_csv()
        csv_bytes = csv_content.encode('utf-8')
        
        # Parse sample data
        parser = CURParser()
        raw_data = parser.parse_csv(csv_bytes)
        
        # Process data
        processed_data = parser.process_data()
        
        # Detect anomalies
        anomalies = parser.get_anomalies()
        
        # Make predictions
        cost_model = CostPredictionModel()
        predictions = cost_model.predict_next_30_days(processed_data['total_cost'])
        
        # Calculate green score
        green_score = GreenScoreCalculator.calculate(processed_data, anomalies)
        
        # Generate recommendations
        recommendations = RecommendationsEngine.generate(
            processed_data, 
            anomalies, 
            green_score
        )
        total_savings = RecommendationsEngine.calculate_total_potential_savings(recommendations)
        
        # Create report ID
        report_id = str(uuid.uuid4())
        
        # Cache the analysis
        analyses_cache[report_id] = {
            "raw_data": raw_data,
            "processed_data": processed_data,
            "anomalies": anomalies,
            "predictions": predictions,
            "green_score": green_score,
            "recommendations": recommendations,
            "total_potential_savings": total_savings
        }
        
        return {
            "report_id": report_id,
            "status": "success",
            "message": "Sample data analysis complete",
            "analysis": analyses_cache[report_id]
        }
    
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/analysis/{report_id}")
async def get_analysis(report_id: str):
    """
    Get detailed analysis for a report
    """
    if report_id not in analyses_cache:
        raise HTTPException(status_code=404, detail="Report not found")
    
    return analyses_cache[report_id]


@app.post("/api/sync/start")
async def start_data_sync(body: SyncRequest = SyncRequest(), user: dict = Depends(get_current_user)):
    """Trigger a manual sync of AWS forecasts, usage, and carbon data."""
    if not credentials_exist(user["id"]):
        raise HTTPException(
            status_code=400,
            detail="No AWS credentials found. Save your AWS keys first via /api/credentials"
        )
    try:
        result = run_data_sync(user_id=user["id"], region=body.region)
        return result
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/resources/discover")
async def discover_resources(
    region: str = Query(default="us-east-1"),
    user: dict = Depends(get_current_user),
):
    """Discover live AWS resources (EC2, RDS, S3) for the authenticated user."""
    if not credentials_exist(user["id"]):
        raise HTTPException(
            status_code=400,
            detail="No AWS credentials found. Save your keys via the Profile page first.",
        )
    try:
        result = discover_all(user["id"], region)
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Resource discovery failed: {exc}")


@app.get("/api/green-score/{report_id}")
async def get_green_score(report_id: str):
    """
    Get green score for a report
    """
    if report_id not in analyses_cache:
        raise HTTPException(status_code=404, detail="Report not found")
    
    return analyses_cache[report_id]["green_score"]


@app.get("/api/recommendations/{report_id}")
async def get_recommendations_endpoint(report_id: str, user: dict = Depends(get_current_user)):
    """
    Get recommendations for a report.
    Now routes through the new optimizer module.
    """
    if report_id not in analyses_cache:
        raise HTTPException(status_code=404, detail="Report not found")
    
    # Get recommendations from the new optimizer module
    recommendations = get_recommendations(user["id"])
    
    analysis = analyses_cache[report_id]
    return {
        "recommendations": recommendations,
        "total_potential_savings": analysis["total_potential_savings"],
        "green_score": analysis["green_score"]
    }


# ---------------------------------------------------------------------------
# Phase 3: Unified Analytics & Actions Endpoints
# ---------------------------------------------------------------------------

@app.get("/api/analytics/unified-dashboard")
async def get_unified_dashboard(user: dict = Depends(get_current_user)):
    """
    Get unified analytics dashboard data combining:
    - Last 14 days of historical usage from daily_usage table
    - Next 7 days of forecast from forecasts table
    - Calculated Green Score
    - Cost optimization recommendations
    
    Response includes:
    - history: Array of daily usage records
    - forecast: Array of forecast records with confidence bounds
    - green_score: Calculated efficiency score (0-100)
    - recommendations: Actionable cost optimization opportunities
    - summary: Aggregated metrics and statistics
    """
    try:
        dashboard_data = get_unified_dashboard_data(
            user_id=user["id"],
            days_history=14,
            days_forecast=7
        )
        return dashboard_data
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to generate dashboard: {str(e)}")


@app.post("/api/actions/execute")
async def execute_action(
    body: dict,
    user: dict = Depends(get_current_user)
):
    """
    Execute a cost optimization action on AWS resources.
    
    Request body:
    {
        "action_type": "terminate_instance",  # Required
        "resource_id": "i-0123456789abcdef0",  # Required
        "parameters": {                         # Optional
            "dry_run": false,
            "additional_fields": "..."
        }
    }
    
    Response:
    {
        "success": true/false,
        "audit_log_id": 42,
        "message": "...",
        "details": {...}
    }
    
    Actions are logged in audit_logs table for full accountability.
    All actions require valid AWS credentials.
    """
    
    # Validate request
    action_type = body.get("action_type")
    resource_id = body.get("resource_id")
    parameters = body.get("parameters")
    
    if not action_type or not resource_id:
        raise HTTPException(
            status_code=400,
            detail="Missing required fields: action_type, resource_id"
        )
    
    # Validate prerequisites
    validation = validate_action_prerequisites(user["id"], action_type, resource_id)
    if not validation["valid"]:
        raise HTTPException(
            status_code=400,
            detail=f"Action validation failed: {', '.join(validation['issues'])}"
        )
    
    # Execute action
    result = execute_aws_action(
        user_id=user["id"],
        action_type=action_type,
        resource_id=resource_id,
        parameters=parameters
    )
    
    return result


@app.get("/api/actions/status/{audit_log_id}")
async def get_action_status_endpoint(
    audit_log_id: int,
    user: dict = Depends(get_current_user)
):
    """
    Get the status of a previously executed action.
    
    Returns detailed information from the audit log including:
    - status: pending, success, or failed
    - action_type: Type of action executed
    - resource_id: The AWS resource ID
    - timestamp: When the action was initiated
    - details: Additional context and error messages
    """
    result = get_action_status(user["id"], audit_log_id)
    
    if not result.get("success"):
        raise HTTPException(status_code=404, detail=result.get("message", "Not found"))
    
    return result


@app.get("/api/audit-logs")
async def get_audit_logs(
    limit: int = 100,
    offset: int = 0,
    user: dict = Depends(get_current_user)
):
    """
    Get audit logs for the current user.
    
    Query parameters:
    - limit: Max number of logs to return (default 100)
    - offset: Number of logs to skip for pagination (default 0)
    
    Returns list of audit log entries ordered by timestamp (most recent first).
    """
    try:
        with get_session() as session:
            from crud import get_audit_logs
            logs = get_audit_logs(session, user["id"], limit=limit, offset=offset)
            return {
                "logs": logs,
                "count": len(logs),
                "limit": limit,
                "offset": offset
            }
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to fetch audit logs: {str(e)}")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
