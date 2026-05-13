================================================================================
                    PHASE 3: ANALYTICS & VISUALIZATION
                        Implementation Guide v1.0
================================================================================

PROJECT: CloudBuddy - AWS Cost & Carbon Analytics
VERSION: Phase 3 (Analytics & Visualization)
DATE: May 2026
STATUS: ✅ Implementation Complete - Ready for Teammate Handoff

================================================================================
                            TABLE OF CONTENTS
================================================================================

1. Executive Summary
2. Architecture Overview
3. Backend Implementation
   3.1 Database Schema Changes
   3.2 New API Endpoints
   3.3 Shell Modules (For Teammates)
4. Frontend Implementation
   4.1 New Components
   4.2 Analytics Page
5. Mathematical Formulas
6. Data Flow Diagram
7. Testing Checklist
8. Teammate Implementation Instructions
9. Deployment Notes

================================================================================
                        1. EXECUTIVE SUMMARY
================================================================================

Phase 3 adds a unified analytics dashboard that synthesizes historical cloud
usage data with predictive forecasts and cost optimization recommendations.

KEY DELIVERABLES:
✅ Unified Dashboard Endpoint (/api/analytics/unified-dashboard)
✅ Multi-layer Chart Visualization (History + Forecast + Confidence Bands)
✅ Green Score Sustainability Metric (0-100 scale)
✅ Actionable Recommendations Panel with AWS action execution
✅ Audit Logging for all cost optimization actions
✅ Three Shell Modules for teammate implementation

ZERO DISRUPTION:
- Existing Phase 1-2 code untouched (database.py, auth, ETL scripts)
- New functionality in separate files (optimizer.py, actions.py, analytics.py)
- Optional integration with existing dashboard (added link, no changes)

================================================================================
                    2. ARCHITECTURE OVERVIEW
================================================================================

┌─────────────────────────────────────────────────────────────────┐
│                     FRONTEND (React/Next.js)                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  app/analytics/page.tsx (NEW)                                    │
│  ├── Unified Dashboard Page                                      │
│  └── Fetches from /api/analytics/unified-dashboard               │
│                                                                   │
│  components/ui/unified-chart.tsx (NEW)                           │
│  ├── 3-layer Recharts visualization:                             │
│  ├── • Historical data (solid blue line)                         │
│  ├── • Forecast data (dotted amber line)                         │
│  └── • Confidence band (shaded indigo area)                      │
│                                                                   │
│  components/ui/green-score-gauge.tsx (NEW)                       │
│  ├── Radial gauge (0-100 scale)                                  │
│  ├── Color-coded: Red(<30) → Yellow(30-70) → Green(70-100)      │
│  └── Shows sustainability efficiency                             │
│                                                                   │
│  components/ui/recommendations-panel.tsx (NEW)                   │
│  ├── Displays cost optimization recommendations                  │
│  ├── "Fix Now" buttons trigger /api/actions/execute              │
│  └── Shows implementation steps, complexity, risk, savings       │
│                                                                   │
│  app/dashboard/page.tsx (MODIFIED)                               │
│  └── Added "View Analytics" button                               │
│                                                                   │
└─────────────────────────────────────────────────────────────────┘
                             ↕ HTTP/REST
┌─────────────────────────────────────────────────────────────────┐
│                     BACKEND (FastAPI/Python)                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  main.py (MODIFIED)                                              │
│  ├── GET  /api/analytics/unified-dashboard                       │
│  ├── POST /api/actions/execute                                   │
│  ├── GET  /api/actions/status/{audit_log_id}                     │
│  └── GET  /api/audit-logs                                        │
│                                                                   │
│  analytics.py (NEW)                                              │
│  ├── get_unified_dashboard_data(user_id, days_history, days_forecast)
│  ├── calculate_green_score(carbon_kg, usage_hours)               │
│  ├── get_service_trend(user_id, service, days)                   │
│  └── get_regional_distribution(user_id)                          │
│                                                                   │
│  optimizer.py (NEW - SHELL)                                      │
│  ├── get_recommendations(user_id) → List[Recommendation]         │
│  ├── get_recommendation_detail(recommendation_id)                │
│  ├── acknowledge_recommendation(user_id, rec_id)                 │
│  └── calculate_potential_savings(daily_usage_data)               │
│                                                                   │
│  actions.py (NEW - SHELL)                                        │
│  ├── execute_aws_action(user_id, action_type, resource_id, params)
│  ├── validate_action_prerequisites(user_id, action_type, res_id) │
│  └── get_action_status(user_id, audit_log_id)                    │
│                                                                   │
│  crud.py (MODIFIED)                                              │
│  ├── create_audit_log(session, user_id, action_type, ...)        │
│  ├── update_audit_log(session, log_id, status, details)          │
│  ├── get_audit_logs(session, user_id, limit, offset)             │
│  └── get_audit_log_by_id(session, log_id)                        │
│                                                                   │
│  models.py (MODIFIED)                                            │
│  └── class AuditLog (NEW table)                                  │
│                                                                   │
│  database.py (UNCHANGED)                                         │
│  database.py (UNCHANGED)                                         │
│  auth_routes.py (UNCHANGED)                                      │
│                                                                   │
└─────────────────────────────────────────────────────────────────┘
                             ↕ SQLAlchemy ORM
┌─────────────────────────────────────────────────────────────────┐
│                    DATABASE (SQLite)                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  users (EXISTING)                                                │
│  user_credentials (EXISTING)                                     │
│  daily_usage (EXISTING) - 14 days of history                     │
│  forecasts (EXISTING) - 7 days of predictions                    │
│  audit_logs (NEW) - Action execution tracking                    │
│                                                                   │
└─────────────────────────────────────────────────────────────────┘

================================================================================
                3. BACKEND IMPLEMENTATION
================================================================================

3.1 DATABASE SCHEMA CHANGES
─────────────────────────────────────────────────────────────────────────────

NEW TABLE: audit_logs

  Column Name     | Type      | Constraints          | Purpose
  ───────────────────────────────────────────────────────────────────
  id              | INTEGER   | PRIMARY KEY          | Unique log ID
  user_id         | VARCHAR   | NOT NULL             | User who initiated
  action_type     | VARCHAR   | NOT NULL             | Type of action
  resource_id     | VARCHAR   | NULLABLE             | AWS resource ID
  timestamp       | DATETIME  | NOT NULL, DEFAULT    | When action happened
  status          | VARCHAR   | DEFAULT 'pending'    | pending/success/failed
  details         | VARCHAR   | NULLABLE             | JSON blob of details

USAGE:
- Every AWS action (terminate instance, enable tiering, etc.) creates a log
- Tracks which recommendations were acted upon
- Provides audit trail for compliance
- Extensible for cost tracking and rollback logic

Example SQL:
  CREATE TABLE audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id VARCHAR NOT NULL,
      action_type VARCHAR NOT NULL,
      resource_id VARCHAR,
      timestamp DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      status VARCHAR DEFAULT 'pending',
      details VARCHAR
  );

---

MODIFIED TABLES: None
UNCHANGED TABLES: users, user_credentials, daily_usage, forecasts

3.2 NEW API ENDPOINTS
─────────────────────────────────────────────────────────────────────────────

Endpoint 1: GET /api/analytics/unified-dashboard
──────────────────────────────────────────────────────────────────────────────

DESCRIPTION:
  Unified view combining historical usage, forecasts, Green Score,
  and recommendations in a single JSON response.

QUERY PARAMETERS: None (uses authenticated user context)

REQUEST HEADERS:
  Authorization: Bearer <JWT_TOKEN>

RESPONSE SCHEMA (200 OK):
  {
    "history": [
      {
        "date": "2026-04-20",
        "service": "EC2",
        "cost": 125.50,
        "usage": 720.0,
        "usage_units": "instance-hours",
        "carbon_kg": 0.374,
        "region": "us-east-1"
      },
      ... (14 days of data)
    ],
    "forecast": [
      {
        "date": "2026-05-05",
        "service": "EC2",
        "mean_value": 130.00,
        "lower_bound": 120.00,
        "upper_bound": 140.00,
        "region": "us-east-1"
      },
      ... (7 days of predictions)
    ],
    "green_score": 72.45,
    "recommendations": [
      {
        "id": "rec_001",
        "service": "EC2",
        "issue": "Idle instances detected",
        "title": "Right-size EC2 instances",
        "description": "3 instances running at <10% CPU",
        "savings": "$150.00",
        "savings_percentage": 25,
        "implementation_complexity": "medium",
        "risk_level": "low",
        "confidence": 0.85,
        "actions": ["Review metrics", "Test downsizing", "Apply changes"],
        "timeframe": "short-term"
      },
      ... (up to 10 recommendations)
    ],
    "summary": {
      "total_cost": 1850.75,
      "total_usage_hours": 10080.0,
      "total_carbon_kg": 5.231,
      "services": ["EC2", "S3", "RDS"],
      "regions": ["us-east-1", "us-west-2"],
      "prediction_confidence": "medium",
      "data_points": 14
    }
  }

ERROR RESPONSES:
  400 - Failed to generate dashboard (invalid request or missing data)
  401 - Unauthorized (token expired or invalid)
  500 - Internal server error

IMPLEMENTATION DETAILS:
  - Called by app/analytics/page.tsx on component mount
  - Aggregates data by date across all services
  - Calculates Green Score from total_carbon and total_usage
  - Sorts history/forecast chronologically
  - Returns recommendations from optimizer.get_recommendations()

---

Endpoint 2: POST /api/actions/execute
──────────────────────────────────────────────────────────────────────────────

DESCRIPTION:
  Execute a cost optimization action on AWS resources.
  All actions are logged in audit_logs table for accountability.

HEADERS:
  Authorization: Bearer <JWT_TOKEN>
  Content-Type: application/json

REQUEST BODY:
  {
    "action_type": "terminate_instance",  // REQUIRED
    "resource_id": "i-0123456789abcdef0",  // REQUIRED
    "parameters": {                         // OPTIONAL
      "dry_run": false,
      "region": "us-east-1"
    }
  }

RESPONSE SCHEMA (200 OK):
  {
    "success": true,
    "audit_log_id": 42,
    "message": "Action 'terminate_instance' executed successfully",
    "details": {
      "action_type": "terminate_instance",
      "resource_id": "i-0123456789abcdef0",
      "aws_response": {...}  // Actual AWS API response (TEAM TO IMPLEMENT)
    }
  }

RESPONSE SCHEMA (400 Bad Request):
  {
    "success": false,
    "audit_log_id": 42,
    "message": "Action validation failed: AWS credentials not configured",
    "details": {
      "action_type": "terminate_instance",
      "resource_id": "i-0123456789abcdef0",
      "error": "AWS credentials not found"
    }
  }

SUPPORTED ACTION TYPES (For Teammates):
  1. terminate_instance (EC2)
  2. stop_instance (EC2)
  3. resize_instance (EC2)
  4. enable_s3_intelligent_tiering (S3)
  5. delete_s3_bucket_versions (S3)
  6. purchase_rds_reservation (RDS)

FLOW:
  1. Validate prerequisites (credentials exist, resource accessible)
  2. Create audit_log entry with status=pending
  3. Execute AWS action (TEAM TO IMPLEMENT)
  4. Update audit_log status to success/failed
  5. Return result to frontend

---

Endpoint 3: GET /api/actions/status/{audit_log_id}
──────────────────────────────────────────────────────────────────────────────

DESCRIPTION:
  Check the status of a previously executed action.

HEADERS:
  Authorization: Bearer <JWT_TOKEN>

PATH PARAMETERS:
  audit_log_id (int): ID from execute response

RESPONSE SCHEMA (200 OK):
  {
    "success": true,
    "audit_log_id": 42,
    "status": "success",
    "action_type": "terminate_instance",
    "resource_id": "i-0123456789abcdef0",
    "timestamp": "2026-05-04T14:32:15.123456",
    "details": {
      "action_type": "terminate_instance",
      "resource_id": "i-0123456789abcdef0",
      "status": "success",
      "completed_at": "2026-05-04T14:32:45.123456",
      "aws_response": {...}
    }
  }

---

Endpoint 4: GET /api/audit-logs
──────────────────────────────────────────────────────────────────────────────

DESCRIPTION:
  Retrieve audit logs for the authenticated user (paginated).

HEADERS:
  Authorization: Bearer <JWT_TOKEN>

QUERY PARAMETERS:
  limit (int, default=100): Max logs to return
  offset (int, default=0): Pagination offset

RESPONSE SCHEMA (200 OK):
  {
    "logs": [
      {
        "id": 1,
        "user_id": "uuid-xxx",
        "action_type": "terminate_instance",
        "resource_id": "i-0123456789abcdef0",
        "timestamp": "2026-05-04T14:32:15.123456",
        "status": "success",
        "details": "{...JSON...}"
      },
      ... (up to 'limit' entries)
    ],
    "count": 42,
    "limit": 100,
    "offset": 0
  }

3.3 SHELL MODULES (FOR TEAMMATES)
─────────────────────────────────────────────────────────────────────────────

SHELL 1: backend/optimizer.py
────────────────────────────────────────────────────────────────────────────

PURPOSE:
  Generates cost optimization recommendations. Currently returns dummy data.
  Teammates replace the hardcoded list with dynamic recommendation engine.

KEY FUNCTION:
  get_recommendations(user_id: str) → List[Dict]

CURRENT BEHAVIOR:
  - Returns 4 hardcoded recommendations (EC2 right-size, EC2 RI, S3, RDS)
  - Each recommendation includes:
    - id: Unique identifier
    - service: AWS service name
    - issue: Short problem description
    - title: Human-readable title
    - description: Detailed explanation
    - savings: Estimated monthly savings (string format "$X.XX")
    - savings_percentage: Savings as % of current spend
    - implementation_complexity: low/medium/high
    - risk_level: very_low/low/medium/high/critical
    - confidence: 0.0-1.0 probability of savings
    - actions: List of implementation steps
    - timeframe: immediate/short-term/medium-term/long-term

IMPLEMENTATION TASKS FOR TEAMMATES:

Task 1: Dynamic Recommendation Generation
──────────────────────────────────────────
Replace the hardcoded list with logic that:
1. Queries daily_usage table for actual user data
2. Analyzes service costs and usage patterns
3. Applies cost optimization rules:
   - EC2: Check utilization <10%, suggest right-sizing
   - EC2: Check RI coverage, suggest RI purchase
   - S3: Check access patterns, suggest tiering
   - RDS: Check instance type vs. workload
4. Calculate accurate savings based on actual data
5. Assign confidence scores based on data quality

Example implementation stub:
  def get_recommendations(user_id: str) -> List[Dict]:
      with get_session() as session:
          daily_usage = session.query(DailyUsage).filter(
              DailyUsage.user_id == user_id
          ).all()
          
          # Analyze by service
          ec2_usage = [d for d in daily_usage if d.service == 'EC2']
          s3_usage = [d for d in daily_usage if d.service == 'S3']
          rds_usage = [d for d in daily_usage if d.service == 'RDS']
          
          recommendations = []
          
          # EC2 recommendations
          if analyze_ec2_utilization(ec2_usage) < 10:
              recommendations.append({
                  "id": "rec_ec2_rightsize",
                  "service": "EC2",
                  "issue": "Underutilized instances",
                  # ... build full recommendation object
              })
          
          return recommendations

Task 2: Confidence Score Calculation
────────────────────────────────────
Implement logic to calculate confidence based on:
- Data completeness (% of days with data)
- Historical variance (stable costs → higher confidence)
- ML prediction accuracy (if available)
- Domain expertise rules (reserved instances are very reliable)

Task 3: Connect to Audit Logs
──────────────────────────────
Track which recommendations were acted upon:
  def get_recommendations(user_id: str) -> List[Dict]:
      from crud import get_session, get_audit_logs
      
      with get_session() as session:
          # Get recommendations...
          recs = [...]
          
          # Mark which ones were already acted upon
          audit_logs = get_audit_logs(session, user_id)
          acted_rec_ids = {
              log["resource_id"] for log in audit_logs
              if log["action_type"].startswith("apply_")
          }
          
          for rec in recs:
              rec["already_actioned"] = rec["id"] in acted_rec_ids
          
          return recs

---

SHELL 2: backend/actions.py
────────────────────────────────────────────────────────────────────────────

PURPOSE:
  Executes cost optimization actions on AWS resources.
  Currently validates credentials and logs actions, but mocks AWS calls.
  Teammates implement actual boto3 client calls.

KEY FUNCTION:
  execute_aws_action(user_id, action_type, resource_id, parameters) → Dict

CURRENT BEHAVIOR:
  - Validates AWS credentials exist
  - Creates audit_log entry with status=pending
  - Mocks AWS execution (returns success without actual call)
  - Updates audit_log status to success
  - Returns result to frontend

IMPLEMENTATION TASKS FOR TEAMMATES:

Task 1: Implement EC2 Actions
──────────────────────────────
  execute_aws_action with action_type="terminate_instance":
  1. Get user credentials: credentials = get_credentials(user_id)
  2. Create boto3 session: session = get_boto3_session(creds)
  3. Create EC2 client: ec2 = session.client("ec2")
  4. Call AWS: response = ec2.terminate_instances(InstanceIds=[resource_id])
  5. Update audit log: update_audit_log(session, log_id, "success", response)

  Supported EC2 actions:
  - terminate_instance: ec2.terminate_instances()
  - stop_instance: ec2.stop_instances()
  - resize_instance: ec2.modify_instance_attribute() + restart

Task 2: Implement S3 Actions
──────────────────────────────
  execute_aws_action with action_type="enable_s3_intelligent_tiering":
  1. Create S3 client
  2. Call s3.put_intelligent_tiering_configuration()
  3. Update audit log with response

  Supported S3 actions:
  - enable_s3_intelligent_tiering: s3.put_intelligent_tiering_configuration()
  - delete_s3_bucket_versions: s3.delete_object() in loop

Task 3: Implement RDS Actions
──────────────────────────────
  execute_aws_action with action_type="purchase_rds_reservation":
  1. Create RDS client
  2. Call rds.purchase_reserved_db_instances_offering()
  3. Update audit log with reservation details

Task 4: Error Handling
───────────────────────
Catch and handle AWS exceptions:
  - InvalidInstanceID.NotFound: Return "Resource not found"
  - InvalidPermission.Denied: Return "Insufficient IAM permissions"
  - DryRunOperation: Log successful validation
  - Throttling: Implement exponential backoff retry
  - InvalidUserID.NotFound: Return "Invalid credentials"

Example error handling stub:
  try:
      response = ec2.terminate_instances(InstanceIds=[resource_id])
  except ec2.exceptions.InvalidInstanceID.NotFound:
      update_audit_log(session, log_id, "failed",
                       "Resource not found")
      raise
  except Exception as e:
      update_audit_log(session, log_id, "failed", str(e))
      raise

Task 5: Action Rollback Logic
──────────────────────────────
For destructive actions, implement rollback:
  - If action fails: restore previous state if possible
  - Log rollback in audit_logs
  - Alert user to manual review

---

SHELL 3: backend/analytics.py
────────────────────────────────────────────────────────────────────────────

PURPOSE:
  Synthesizes dashboard data from database tables.
  Fully functional - no teammate implementation needed.

KEY FUNCTIONS:
  get_unified_dashboard_data(user_id, days_history, days_forecast)
  calculate_green_score(carbon_kg, usage_hours)
  get_service_trend(user_id, service, days)
  get_regional_distribution(user_id)

All functions are implemented and ready to use. Teammates should understand
the data transformations for custom analytics needs.

================================================================================
                4. FRONTEND IMPLEMENTATION
================================================================================

4.1 NEW COMPONENTS
─────────────────────────────────────────────────────────────────────────────

Component 1: UnifiedChart (components/ui/unified-chart.tsx)
────────────────────────────────────────────────────────────────────────────

DESCRIPTION:
  Multi-layer Recharts visualization with three data series:
  1. Historical data (solid blue line) - 14 days of actual usage
  2. Forecast data (dotted amber line) - 7 days of predictions
  3. Confidence bands (shaded indigo area) - uncertainty bounds

PROPS:
  interface UnifiedChartProps {
    history: HistoryDataPoint[]     // 14-day historical data
    forecast: ForecastDataPoint[]   // 7-day forecast data
    metric?: 'cost' | 'carbon' | 'usage'  // Default: 'cost'
    title?: string                  // Chart title
    description?: string            // Chart subtitle
  }

FEATURES:
  ✅ Aggregates data by date across all services
  ✅ Three color-coded layers (blue/amber/indigo)
  ✅ Custom tooltip showing actual/forecast/bounds
  ✅ Legend explaining each layer
  ✅ Dark theme matching dashboard
  ✅ Responsive container sizing
  ✅ Supports switching between cost/carbon/usage metrics

USAGE:
  <UnifiedChart
    history={dashboardData.history}
    forecast={dashboardData.forecast}
    metric={metric}
    title="Cost & Forecast"
    description="14d history + 7d forecast"
  />

---

Component 2: GreenScoreGauge (components/ui/green-score-gauge.tsx)
────────────────────────────────────────────────────────────────────────────

DESCRIPTION:
  Radial gauge (0-100 scale) showing sustainability score with color coding.

PROPS:
  interface GreenScoreGaugeProps {
    score: number               // 0-100
    previousScore?: number      // For trend calculation
    maxScore?: number           // Default: 100
    title?: string              // Default: "Sustainability Score"
    description?: string        // Default: explanation
    showTrend?: boolean         // Default: true
  }

COLORS:
  0-30:   Red    (#ef4444)   → Poor efficiency
  30-70:  Yellow (#eab308)   → Fair efficiency
  70-100: Green  (#22c55e)   → Good efficiency

FEATURES:
  ✅ SVG-based radial gauge
  ✅ Animated needle indicator
  ✅ Trend calculation (↑/↓ vs previous)
  ✅ Color scale legend
  ✅ Interpretation text based on score
  ✅ Smooth transitions on score update

USAGE:
  <GreenScoreGauge
    score={dashboardData.green_score}
    previousScore={previousScore}
    title="Sustainability Score"
    showTrend={true}
  />

---

Component 3: RecommendationsPanel (components/ui/recommendations-panel.tsx)
────────────────────────────────────────────────────────────────────────────

DESCRIPTION:
  Displays cost optimization recommendations with action buttons.

PROPS:
  interface RecommendationsPanelProps {
    recommendations: Recommendation[]
    title?: string
    description?: string
    onActionExecute?: (rec: Recommendation) => void
  }

FEATURES:
  ✅ Service badging (EC2, S3, RDS, Lambda, DynamoDB)
  ✅ Complexity/risk indicators with color coding
  ✅ Estimated savings display
  ✅ Implementation steps listed
  ✅ Timeframe badges (immediate/short/medium/long-term)
  ✅ "Fix Now" button triggers /api/actions/execute
  ✅ Loading state during execution
  ✅ Success/error toast notifications
  ✅ Total savings calculation
  ✅ Empty state when no recommendations

ACTION FLOW:
  1. User clicks "Fix Now" button on recommendation
  2. Button disables, shows loading spinner
  3. POST to /api/actions/execute with action details
  4. Backend creates audit_log entry
  5. Response returns audit_log_id
  6. Frontend shows success toast
  7. Button changes to "Completed" state

USAGE:
  <RecommendationsPanel
    recommendations={dashboardData.recommendations}
    title="Cost Optimization Recommendations"
    onActionExecute={(rec) => console.log("Actioned:", rec.id)}
  />

---

4.2 ANALYTICS PAGE (app/analytics/page.tsx)
─────────────────────────────────────────────────────────────────────────────

DESCRIPTION:
  Unified dashboard page combining all three components plus summary stats.

STRUCTURE:
  1. Header with refresh button
  2. Summary stats grid (total cost, usage, carbon, service count)
  3. Green Score Gauge component
  4. Metric selection tabs (cost/carbon/usage)
  5. Unified Chart component
  6. Recommendations Panel component
  7. Forecast confidence indicator

FEATURES:
  ✅ Fetches /api/analytics/unified-dashboard on mount
  ✅ Loading state with spinner
  ✅ Error handling with retry button
  ✅ Authentication check (redirect to /login if needed)
  ✅ Refresh button to reload data
  ✅ Metric toggle switches chart display
  ✅ Responsive grid layout (mobile-optimized)
  ✅ Dark theme (indigo + slate colors)

DATA FLOW:
  1. Page mounts
  2. Check if token in localStorage
  3. If missing, redirect to /login
  4. Fetch /api/analytics/unified-dashboard
  5. Set loading=false, render components
  6. On error, show retry button
  7. On success, display full dashboard

================================================================================
                5. MATHEMATICAL FORMULAS
================================================================================

5.1 GREEN SCORE CALCULATION
─────────────────────────────────────────────────────────────────────────────

FORMULA:
  Green Score = (1 - (Total_Carbon_kg / Total_Usage_Hours)) × 100

PARAMETERS:
  Total_Carbon_kg: Sum of carbon_kg from all daily_usage records
  Total_Usage_Hours: Sum of usage hours from all daily_usage records

BOUNDS:
  Result is clamped to [0, 100] range

INTERPRETATION:
  - Score = 0: Maximum emissions per unit usage (very inefficient)
  - Score = 50: Moderate efficiency
  - Score = 100: Zero emissions per unit usage (theoretical perfection)

EXAMPLE CALCULATION:
  Given:
    Total_Carbon_kg = 5.231 kg over 14 days
    Total_Usage_Hours = 10,080 hours over 14 days
    
  Calculation:
    Ratio = 5.231 / 10,080 = 0.000519
    Green Score = (1 - 0.000519) × 100 = 99.95 → Clamped to 99.95

EDGE CASES:
  - If Total_Usage_Hours = 0: Return 0 (no usage = no score)
  - If Carbon > Usage: Clamp result to 0.0 minimum (negative scores invalid)
  - If Carbon = 0: Return 100 (perfect score)

WHY THIS FORMULA:
  - Normalizes emissions by usage (allows comparison across different workloads)
  - Higher score = better efficiency (matches user expectations)
  - Simple, interpretable metric
  - Scales to 0-100 for UI gauge

---

5.2 FORECAST CONFIDENCE INTERVALS
─────────────────────────────────────────────────────────────────────────────

DATA SOURCE:
  forecasts.lower_bound, forecasts.mean_value, forecasts.upper_bound
  (from AWS Cost Forecast API or internal ML model)

INTERPRETATION:
  - Confidence Band = Area between lower_bound and upper_bound
  - Represents 95% confidence interval (user-configurable)
  - Narrow band = High confidence, predictions are reliable
  - Wide band = Low confidence, high prediction uncertainty

VISUALIZATION:
  UnifiedChart renders as shaded area under forecast line
  - Color: Semi-transparent indigo (#6366f1 with opacity 15%)
  - Filled between lower_bound and upper_bound
  - Forecast line at mean_value

PREDICTION CONFIDENCE INDICATOR:
  Calculated as: (Forecasts_Available / Expected_Forecasts) × 100
  
  - High (≥80%): 7+ days of forecast data available
  - Medium (40-80%): 3-6 days available
  - Low (<40%): <3 days available

---

5.3 SAVINGS ESTIMATION
─────────────────────────────────────────────────────────────────────────────

HARDCODED MULTIPLIERS (Current Implementation):
  Service      | Action                    | Savings % | Confidence
  ─────────────────────────────────────────────────────────────────
  EC2          | Right-size instances      | 25%       | 0.85
  EC2          | Purchase Reserved Instances| 35%       | 0.90
  S3           | Intelligent-Tiering       | 15%       | 0.80
  S3           | Delete unused             | 10%       | 0.70
  RDS          | Reserved Instances        | 40%       | 0.88
  RDS          | Right-size instances      | 20%       | 0.75

CALCULATION:
  Monthly_Savings = Service_Monthly_Cost × Savings_Percentage

EXAMPLE:
  If EC2 monthly cost = $500 and recommendation is "Right-size"
  Monthly_Savings = $500 × 0.25 = $125
  Annual_Savings = $125 × 12 = $1,500

TEAMMATE IMPLEMENTATION:
  Replace hardcoded percentages with dynamic calculation:
  1. Analyze actual utilization metrics from CloudWatch
  2. Calculate potential cost if optimized
  3. Subtract current cost to get savings
  4. Adjust confidence based on data quality

================================================================================
                6. DATA FLOW DIAGRAM
================================================================================

USER PERSPECTIVE:
┌──────────────────┐
│  User visits      │
│ /analytics page   │
└────────┬──────────┘
         │
         ├→ localStorage.access_token exists?
         │  └→ NO → Redirect to /login
         │
         └→ YES
            │
            ├→ Fetch GET /api/analytics/unified-dashboard
            │
            └→ Backend Flow:
               ├→ Verify JWT token
               ├→ Get user_id from token
               │
               ├→ Query daily_usage (last 14 days)
               ├→ Query forecasts (next 7 days)
               │
               ├→ Aggregate by date
               ├→ Calculate Green Score
               ├→ Call optimizer.get_recommendations(user_id)
               │
               ├→ Build JSON response
               └→ Return to frontend
                  │
                  └→ Frontend renders:
                     ├→ UnifiedChart (history + forecast + bands)
                     ├→ GreenScoreGauge (0-100 visualization)
                     └→ RecommendationsPanel (with "Fix Now" buttons)


ACTION EXECUTION FLOW:
┌──────────────────────┐
│  User clicks         │
│  "Fix Now" button    │
└────────┬─────────────┘
         │
         ├→ POST /api/actions/execute
         │  {
         │    "action_type": "terminate_instance",
         │    "resource_id": "i-xxx",
         │    "parameters": {...}
         │  }
         │
         └→ Backend Flow:
            ├→ Verify JWT token
            ├→ Validate prerequisites:
            │  ├→ AWS credentials exist?
            │  ├→ Resource exists?
            │  └→ User has permissions?
            │
            ├→ Create audit_log entry (status=pending)
            │
            ├→ Execute AWS action:
            │  ├→ Get user credentials (encrypted)
            │  ├→ Decrypt credentials
            │  ├→ Create boto3 session
            │  ├→ Create AWS client (EC2, S3, RDS, etc.)
            │  └→ Call appropriate AWS API
            │
            ├→ Update audit_log:
            │  ├→ Set status = "success" or "failed"
            │  └→ Store AWS response in details
            │
            └→ Return result to frontend
               │
               └→ Frontend:
                  ├→ Show toast: "Action queued"
                  ├→ Change button to "Completed"
                  └→ Enable user to check status via /api/actions/status/{id}


AUDIT TRAIL FLOW:
┌───────────────────────┐
│  User wants to review  │
│  action history        │
└────────┬──────────────┘
         │
         ├→ GET /api/audit-logs?limit=100&offset=0
         │
         └→ Backend:
            ├→ Verify JWT token
            ├→ Query audit_logs WHERE user_id = token.sub
            ├→ Order by timestamp DESC
            ├→ Return paginated list
            │
            └→ Frontend displays:
               ├→ Action type
               ├→ Resource ID
               ├→ Status (pending/success/failed)
               ├→ Timestamp
               └→ Details (JSON blob)

================================================================================
                7. TESTING CHECKLIST
================================================================================

BACKEND TESTING
───────────────────────────────────────────────────────────────────────────────

[ ] Database Setup
    [ ] audit_logs table exists with correct schema
    [ ] Can insert audit log entries
    [ ] Can query audit logs by user_id
    [ ] Timestamps default to current UTC time

[ ] Unified Dashboard Endpoint
    [ ] GET /api/analytics/unified-dashboard returns 200 OK
    [ ] Response includes history array (14 items)
    [ ] Response includes forecast array (7 items)
    [ ] Green Score is between 0-100
    [ ] Green Score calculation is correct
    [ ] Recommendations array populated from optimizer.get_recommendations()
    [ ] Summary contains correct totals:
        [ ] total_cost = sum of all history[].cost
        [ ] total_usage_hours = sum of all history[].usage
        [ ] total_carbon_kg = sum of all history[].carbon_kg
    [ ] Works with empty history (returns [])
    [ ] Returns 401 for missing auth token
    [ ] Returns 401 for expired token

[ ] Actions Endpoint
    [ ] POST /api/actions/execute creates audit_log entry
    [ ] Audit log status starts as "pending"
    [ ] Validates action_type and resource_id are provided
    [ ] Validates AWS credentials exist
    [ ] Returns audit_log_id in response
    [ ] Missing credentials returns 400 error
    [ ] Returns 401 for missing auth token

[ ] Audit Logs Endpoint
    [ ] GET /api/audit-logs returns list of audit logs
    [ ] Results ordered by timestamp DESC
    [ ] Pagination works (limit/offset)
    [ ] Only returns logs for authenticated user
    [ ] Returns 401 for missing auth token

[ ] Optimizer Shell
    [ ] get_recommendations() returns List[Dict]
    [ ] Each recommendation has required fields
    [ ] Dummy data structure is valid
    [ ] Can be imported and called without errors

[ ] Actions Shell
    [ ] execute_aws_action() creates audit_log
    [ ] Audit log ID is returned
    [ ] Can be imported without errors
    [ ] Error handling works for missing credentials

---

FRONTEND TESTING
───────────────────────────────────────────────────────────────────────────────

[ ] Analytics Page (app/analytics/page.tsx)
    [ ] Page loads without errors
    [ ] Shows loading spinner while fetching
    [ ] Fetches /api/analytics/unified-dashboard on mount
    [ ] Handles 401 error (redirect to /login)
    [ ] Handles 400 error (shows retry button)
    [ ] Header and summary stats render
    [ ] Refresh button reloads data
    [ ] Metric toggle buttons work

[ ] UnifiedChart Component
    [ ] Renders without errors with valid data
    [ ] Shows solid blue line for history
    [ ] Shows dotted amber line for forecast
    [ ] Shows shaded indigo area for confidence band
    [ ] Tooltip appears on hover
    [ ] X-axis labels show dates
    [ ] Y-axis labels show metric values
    [ ] Legend visible at bottom
    [ ] Chart responsive to window resize
    [ ] Supports cost/carbon/usage metric switching
    [ ] Handles empty history gracefully

[ ] GreenScoreGauge Component
    [ ] Renders gauge SVG without errors
    [ ] Needle position matches score (0 = left, 100 = right)
    [ ] Score 0-30 shows red color
    [ ] Score 30-70 shows yellow color
    [ ] Score 70-100 shows green color
    [ ] Numeric score displayed in center
    [ ] Rating label matches score range
    [ ] Trend indicator shows ↑/↓ when previousScore provided
    [ ] Color scale legend visible

[ ] RecommendationsPanel Component
    [ ] Renders list of recommendations
    [ ] Service badge shows correct color
    [ ] "Fix Now" button present for each recommendation
    [ ] Clicking "Fix Now" calls POST /api/actions/execute
    [ ] Toast appears on success
    [ ] Toast appears on error
    [ ] Button shows loading spinner during execution
    [ ] Button changes to "Completed" after success
    [ ] Total savings calculated correctly at bottom
    [ ] Empty state shows when no recommendations

[ ] Dashboard Integration
    [ ] "View Analytics" button present on dashboard
    [ ] Button links to /analytics page
    [ ] Existing dashboard unchanged (no disruption)

---

INTEGRATION TESTING
───────────────────────────────────────────────────────────────────────────────

[ ] End-to-End Flow
    [ ] 1. User uploads CUR file → /api/upload
    [ ] 2. User triggers AWS sync → /api/sync/start
    [ ] 3. Data populates daily_usage table
    [ ] 4. Data populates forecasts table
    [ ] 5. User navigates to /analytics
    [ ] 6. Page loads and displays dashboard
    [ ] 7. Chart shows history + forecast
    [ ] 8. Green Score displays correctly
    [ ] 9. Recommendations list populated
    [ ] 10. User clicks "Fix Now" on recommendation
    [ ] 11. Action executes and audit log created

[ ] Data Integrity
    [ ] Audit logs immutable after creation
    [ ] User can only see own audit logs
    [ ] All timestamps in UTC
    [ ] Audit log details JSON is valid

---

PERFORMANCE TESTING
───────────────────────────────────────────────────────────────────────────────

[ ] Dashboard Load Time
    [ ] /api/analytics/unified-dashboard responds < 500ms
    [ ] Chart renders within < 1s
    [ ] All components visible within 2s

[ ] Large Dataset Handling
    [ ] Works with 30+ days of daily_usage data
    [ ] Works with 100+ recommendations
    [ ] No memory leaks on page reload

---

SECURITY TESTING
───────────────────────────────────────────────────────────────────────────────

[ ] Authentication
    [ ] Missing token returns 401
    [ ] Expired token returns 401
    [ ] Invalid token format returns 401
    [ ] User can only access own data

[ ] Authorization
    [ ] User cannot see other users' audit logs
    [ ] User cannot execute actions for other users
    [ ] Credentials are not exposed in API responses

[ ] Input Validation
    [ ] Invalid action_type rejected
    [ ] Invalid resource_id rejected
    [ ] Oversized requests rejected

================================================================================
                8. TEAMMATE IMPLEMENTATION INSTRUCTIONS
================================================================================

QUICK START FOR TEAMMATES
───────────────────────────────────────────────────────────────────────────────

The Phase 3 implementation provides THREE SHELL FILES for you to implement:

1. backend/optimizer.py     → Recommendations engine (cost optimization logic)
2. backend/actions.py       → AWS action execution (boto3 calls)
3. backend/analytics.py     → (COMPLETE - no implementation needed)

STEP 1: SET UP YOUR ENVIRONMENT
────────────────────────────────
cd backend
pip install -r requirements.txt
pip install boto3 awscli  # For AWS integration

STEP 2: IMPLEMENT backend/optimizer.py
────────────────────────────────────────
Replace get_recommendations() hardcoded list with your logic:

from crud import get_session
from models import DailyUsage

def get_recommendations(user_id: str) -> List[Dict]:
    with get_session() as session:
        # Query actual user data
        daily_usage = session.query(DailyUsage).all()
        
        # Analyze patterns
        ec2_cost = sum(d.cost for d in daily_usage if d.service == 'EC2')
        s3_cost = sum(d.cost for d in daily_usage if d.service == 'S3')
        
        # Generate recommendations based on ACTUAL DATA
        recommendations = []
        
        # Example: If EC2 is >50% of spend, recommend RI purchase
        total_cost = ec2_cost + s3_cost
        if ec2_cost / total_cost > 0.5:
            recommendations.append({
                "id": "rec_ec2_ri",
                "service": "EC2",
                # ... build full object
            })
        
        return recommendations

STEP 3: IMPLEMENT backend/actions.py
──────────────────────────────────────
Implement execute_aws_action() to call real AWS APIs:

from aws_session import get_boto3_session
from database import get_credentials

def execute_aws_action(user_id, action_type, resource_id, parameters=None):
    # Get credentials
    creds = get_credentials(user_id)
    
    # Create session
    session = get_boto3_session(
        access_key=creds["aws_access_key"],
        secret_key=creds["aws_secret_key"]
    )
    
    # Route to action handler
    if action_type == "terminate_instance":
        ec2 = session.client("ec2")
        response = ec2.terminate_instances(InstanceIds=[resource_id])
    
    # ... (implement other action types)
    
    # Update audit log
    update_audit_log(session, log_id, "success", details=response)
    
    return {"success": True, "audit_log_id": log_id}

STEP 4: TEST YOUR IMPLEMENTATION
──────────────────────────────────
Run pytest tests:
  pytest test_optimizer.py -v
  pytest test_actions.py -v

Test manually via Swagger UI:
  http://localhost:8000/docs
  → Authenticate with valid token
  → Call /api/analytics/unified-dashboard
  → Call /api/actions/execute

STEP 5: PUSH & DOCUMENT
────────────────────────
1. Commit changes with clear messages:
   git commit -m "Implement optimizer.py with ML-based recommendations"
   git commit -m "Implement actions.py with EC2/S3/RDS support"

2. Add inline documentation:
   - Docstrings explaining complex logic
   - Comments for non-obvious decisions
   - Examples in function docstrings

3. Create PR description linking to this guide

---

COMMON IMPLEMENTATION PATTERNS
───────────────────────────────────────────────────────────────────────────────

PATTERN 1: Query Data and Generate Recommendations
──────────────────────────────────────────────────
  from crud import get_session
  from models import DailyUsage
  from datetime import timedelta, datetime
  
  def get_recommendations(user_id: str) -> List[Dict]:
      with get_session() as session:
          today = datetime.utcnow().date()
          start_date = today - timedelta(days=30)
          
          # Get last 30 days of usage
          usage = session.query(DailyUsage).filter(
              DailyUsage.date >= start_date
          ).all()
          
          # Group by service
          by_service = {}
          for record in usage:
              if record.service not in by_service:
                  by_service[record.service] = []
              by_service[record.service].append(record)
          
          # Analyze each service
          recommendations = []
          for service, records in by_service.items():
              total_cost = sum(r.cost for r in records)
              avg_usage = sum(r.usage for r in records) / len(records)
              
              # Generate recommendations based on metrics
              if service == 'EC2' and total_cost > 1000:
                  recommendations.append({
                      "id": f"rec_{service.lower()}_1",
                      "service": service,
                      # ... continue building
                  })
          
          return recommendations

PATTERN 2: Execute AWS Action with Error Handling
──────────────────────────────────────────────────
  def execute_aws_action(user_id, action_type, resource_id, parameters=None):
      with get_session() as session:
          # Create audit log
          audit_log = create_audit_log(
              session, user_id, action_type, resource_id,
              status="pending"
          )
          session.commit()
          log_id = audit_log.id
          
          try:
              # Get credentials
              creds = get_credentials(user_id)
              if not creds:
                  raise Exception("No credentials")
              
              # Create AWS client
              session_obj = get_boto3_session(
                  creds["aws_access_key"],
                  creds["aws_secret_key"]
              )
              
              # Execute action
              response = None
              if action_type == "terminate_instance":
                  ec2 = session_obj.client("ec2")
                  response = ec2.terminate_instances(
                      InstanceIds=[resource_id]
                  )
              
              # Update audit log to success
              with get_session() as sess:
                  update_audit_log(
                      sess, log_id, "success",
                      details=json.dumps(response)
                  )
                  sess.commit()
              
              return {
                  "success": True,
                  "audit_log_id": log_id,
                  "message": f"Action {action_type} executed"
              }
              
          except Exception as e:
              # Update audit log to failed
              with get_session() as sess:
                  update_audit_log(
                      sess, log_id, "failed",
                      details=str(e)
                  )
                  sess.commit()
              
              return {
                  "success": False,
                  "audit_log_id": log_id,
                  "message": str(e)
              }

PATTERN 3: Confidence Score Calculation
────────────────────────────────────────
  def calculate_confidence(data_quality_score: float, 
                          historical_variance: float) -> float:
      """
      Calculate confidence (0-1) based on data quality.
      
      data_quality_score: % of days with complete data (0-1)
      historical_variance: std deviation of daily costs (lower = more stable)
      """
      # Higher data quality = higher confidence
      quality_factor = data_quality_score
      
      # Lower variance = higher confidence (more predictable)
      # Variance > $100/day = lower confidence
      variance_factor = max(0, 1 - (historical_variance / 100))
      
      # Combined confidence
      confidence = (quality_factor + variance_factor) / 2
      return min(1.0, max(0.0, confidence))

---

EXPECTED OUTCOMES
───────────────────────────────────────────────────────────────────────────────

After implementing the shells, these should work:

1. Frontend → Backend Flow
   User navigates to /analytics
   ↓
   GET /api/analytics/unified-dashboard called
   ↓
   Your optimizer.get_recommendations() returns custom list
   ↓
   Frontend displays full dashboard with real recommendations

2. Action Execution Flow
   User clicks "Fix Now" on recommendation
   ↓
   POST /api/actions/execute called
   ↓
   Your execute_aws_action() runs actual boto3 call
   ↓
   Audit log shows "success" with AWS response
   ↓
   Frontend shows success toast

3. Audit Trail
   User views /api/audit-logs
   ↓
   All actions listed with timestamps and results
   ↓
   Click audit entry → See full details including AWS responses

================================================================================
                9. DEPLOYMENT NOTES
================================================================================

BEFORE DEPLOYING TO PRODUCTION:
───────────────────────────────────────────────────────────────────────────────

[ ] Database Migration
    - Run: python backend/crud.py to initialize new tables
    - Verify audit_logs table created
    - No data loss in existing tables

[ ] Environment Variables
    - Ensure DATABASE_URL is set
    - Ensure JWT_SECRET is configured
    - Ensure AWS_REGION set (if needed)

[ ] Credentials Management
    - Verify encrypted credentials work with decrypt()
    - Test AWS connection with test_aws_connection()

[ ] API Rate Limiting
    - Add rate limiter to /api/actions/execute (prevent spam)
    - Consider async job queue for long-running actions

[ ] Error Monitoring
    - Set up error logging for execute_aws_action failures
    - Alert on failed action execution

[ ] Performance Optimization
    - Add caching for frequently accessed recommendations
    - Cache /api/analytics/unified-dashboard for 5-10 minutes
    - Consider read-only database connection

[ ] Security Hardening
    - Verify JWT secret is > 32 characters
    - Enable HTTPS in production
    - Set CORS to specific domain (not "*")
    - Add rate limiting on auth endpoints

[ ] Testing in Staging
    - Test with real AWS credentials
    - Test action execution on non-critical resources
    - Verify audit logs immutability
    - Load test with large dataset

================================================================================
                        QUICK REFERENCE
================================================================================

FILE STRUCTURE:
  backend/
  ├── optimizer.py          # Cost recommendations (SHELL)
  ├── actions.py            # AWS action execution (SHELL)
  ├── analytics.py          # Dashboard synthesis (COMPLETE)
  ├── models.py             # +AuditLog model
  ├── crud.py               # +Audit CRUD functions
  ├── database.py           # +audit_logs initialization
  └── main.py               # +4 new endpoints

  components/ui/
  ├── unified-chart.tsx     # Multi-layer chart (NEW)
  ├── green-score-gauge.tsx # Gauge visualization (NEW)
  └── recommendations-panel.tsx # Action panel (NEW)

  app/
  ├── analytics/page.tsx    # Dashboard page (NEW)
  └── dashboard/page.tsx    # +Analytics link

API ENDPOINTS:
  GET  /api/analytics/unified-dashboard       # Fetch dashboard data
  POST /api/actions/execute                   # Execute action
  GET  /api/actions/status/{audit_log_id}     # Check action status
  GET  /api/audit-logs                        # View action history

GREEN SCORE FORMULA:
  Score = (1 - (Carbon_kg / Usage_Hours)) × 100
  Range: 0-100
  Interpretation: Higher = more efficient

DATABASE TABLES:
  audit_logs (NEW)
  - Tracks all cost optimization actions
  - user_id, action_type, resource_id, status, timestamp, details

TEAMMATE TASKS:
  1. Implement optimizer.get_recommendations()
  2. Implement actions.execute_aws_action()
  3. Add ML models if desired
  4. Implement rollback logic
  5. Add custom reporting

================================================================================
                    END OF PHASE 3 DOCUMENTATION
================================================================================

Questions? Check inline code comments in:
- backend/optimizer.py
- backend/actions.py
- backend/analytics.py
- components/ui/unified-chart.tsx
- components/ui/green-score-gauge.tsx
- components/ui/recommendations-panel.tsx
- app/analytics/page.tsx

Last Updated: May 4, 2026
Next Phase: Phase 4 (Real-time Alerting & ML Optimization)
