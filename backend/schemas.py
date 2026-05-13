from pydantic import BaseModel, EmailStr
from typing import Dict, List, Optional

# ---------------------------------------------------------------------------
# Analysis schemas (existing)
# ---------------------------------------------------------------------------

class AnalysisResponse(BaseModel):
    """Complete analysis response"""
    report_id: str
    raw_data: Dict
    processed_data: Dict
    anomalies: List[Dict]
    predictions: Dict
    green_score: Dict
    recommendations: List[Dict]
    total_potential_savings: float

class RecommendationCard(BaseModel):
    """Individual recommendation"""
    id: str
    service: str
    title: str
    description: str
    potential_savings: float
    savings_percentage: int
    implementation_complexity: str
    risk_level: str
    confidence: float
    actions: List[str]
    impact: str
    timeframe: str

class GreenScoreResponse(BaseModel):
    """Green score response"""
    score: float
    rating: str
    description: str
    factors: Dict[str, float]

class UploadResponse(BaseModel):
    """File upload response"""
    report_id: str
    status: str
    message: str


# ---------------------------------------------------------------------------
# Auth schemas
# ---------------------------------------------------------------------------

class UserSignup(BaseModel):
    """Signup request body"""
    email: str
    password: str
    name: str

class UserLogin(BaseModel):
    """Login request body"""
    email: str
    password: str

class GoogleAuthRequest(BaseModel):
    """Google OAuth login/signup request body"""
    credential: str  # Google ID token from frontend

class UserResponse(BaseModel):
    """User data returned to the frontend (no password)"""
    id: str
    email: str
    name: str
    created_at: str

class TokenResponse(BaseModel):
    """JWT token returned after login/signup"""
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# ---------------------------------------------------------------------------
# AWS Credential schemas
# ---------------------------------------------------------------------------

class AWSCredentialsInput(BaseModel):
    """Request body when saving AWS credentials"""
    aws_access_key_id: str
    aws_secret_access_key: str

class AWSCredentialsStatus(BaseModel):
    """Response indicating whether credentials are stored"""
    exists: bool
    created_at: Optional[str] = None
    updated_at: Optional[str] = None
    
class SyncRequest(BaseModel):
    """Optional body for the sync endpoint"""
    region: str = "us-east-1"
