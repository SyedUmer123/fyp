# Cloud Buddy: Architecture & Data Flow Diagrams

## 🏗️ System Architecture Overview

```
┌──────────────────────────────────────────────────────────────────┐
│                         Cloud Buddy System                        │
├──────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌─────────────────────────┐          ┌──────────────────────┐  │
│  │   FRONTEND (Next.js)    │          │  BACKEND (FastAPI)   │  │
│  │  http://localhost:3000  │ ◄────►   │ http://localhost:8000│  │
│  │                         │          │                      │  │
│  │ ┌─────────────────────┐ │          │ ┌──────────────────┐ │  │
│  │ │  App Pages:         │ │          │ │ API Endpoints:   │ │  │
│  │ │ ├─ / (Home)         │ │          │ │ ├─ /api/login    │ │  │
│  │ │ ├─ /login           │ │          │ │ ├─ /api/upload   │ │  │
│  │ │ ├─ /profile         │ │◄────────►│ │ ├─ /api/sync/*   │ │  │
│  │ │ ├─ /dashboard       │ │          │ │ ├─ /api/analysis │ │  │
│  │ │ └─ /analytics  ✨   │ │          │ │ ├─ /api/actions  │ │  │
│  │ │                     │ │          │ │ └─ /api/audit    │ │  │
│  │ │ ┌─────────────────┐ │ │          │ │                  │ │  │
│  │ │ │ Components:     │ │ │          │ │ ┌──────────────┐ │ │  │
│  │ │ │ ├─ UnifiedChart │ │ │          │ │ │ SQLAlchemy   │ │ │  │
│  │ │ │ ├─ GreenScore   │ │ │          │ │ │ ORM Models   │ │ │  │
│  │ │ │ └─ Recomm.Panel │ │ │          │ │ │ (CRUD layer) │ │ │  │
│  │ │ └─────────────────┘ │ │          │ │ └──────────────┘ │ │  │
│  │ │                     │ │          │ │                  │ │  │
│  │ │ Storage: localStorage│ │          │ │ ┌──────────────┐ │ │  │
│  │ │ ├─ access_token      │ │          │ │ │ AWS Collector│ │ │  │
│  │ │ ├─ reportId          │ │          │ │ │ (boto3)      │ │ │  │
│  │ │ └─ user info         │ │          │ │ └──────────────┘ │ │  │
│  │ └─────────────────────┘ │          │ │                  │ │  │
│  └─────────────────────────┘          │ └──────────────────┘ │  │
│                                        │                      │  │
│                                        │ ┌──────────────────┐ │  │
│                                        │ │ Database Layer   │ │  │
│                                        │ │ (SQLite)         │ │  │
│                                        │ │ ├─ users         │ │  │
│                                        │ │ ├─ credentials   │ │  │
│                                        │ │ ├─ daily_usage   │ │  │
│                                        │ │ ├─ forecasts     │ │  │
│                                        │ │ └─ audit_logs    │ │  │
│                                        │ └──────────────────┘ │  │
│                                        │                      │  │
│  ┌──────────────────────────┐         │ ┌──────────────────┐ │  │
│  │  AWS Account (Real)      │         │ │ Carbon Engine    │ │  │
│  │  ├─ Cost Explorer API    │◄────────│ │ (Calculations)   │ │  │
│  │  ├─ Forecast API         │         │ └──────────────────┘ │  │
│  │  └─ Usage Metrics        │         │                      │  │
│  └──────────────────────────┘         └──────────────────────┘  │
│                                                                   │
└──────────────────────────────────────────────────────────────────┘
```

---

## 🔄 Data Flow Diagram: Upload CUR File Path

```
User on Dashboard
        │
        │ Select CSV file
        ▼
┌─────────────────────────┐
│ POST /api/upload        │
│ (file in FormData)      │
└─────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────┐
│ Backend: cur_parser.py                  │
│ ├─ Read CSV file                        │
│ ├─ Parse rows                           │
│ ├─ Extract service, cost, date, region  │
│ └─ Calculate totals & anomalies         │
└─────────────────────────────────────────┘
        │
        ├─────────────────────────────────┐
        │                                 │
        ▼                                 ▼
┌────────────────────┐          ┌──────────────────┐
│ Memory Cache       │          │ localStorage     │
│ (analyses_cache)   │          │ reportId: "xyz"  │
│ {                  │          └──────────────────┘
│  "xyz": {          │                 │
│    "data": [...],  │                 └─→ Browser storage
│    "metadata": {}  │
│  }                 │
│ }                  │
└────────────────────┘
        │
        └─→ Return report_id to frontend

User navigates to Dashboard
        │
        ▼
┌─────────────────────────────┐
│ GET /api/analysis/{reportId}│
└─────────────────────────────┘
        │
        ▼
Backend: Retrieve from cache
        │
        ▼
┌──────────────────────────────────────────┐
│ Frontend: Render Dashboard               │
│ ├─ Service costs & trends (EC2, RDS, S3)│
│ ├─ Top 5 resources per service           │
│ ├─ Sparklines & anomalies                │
│ └─ Action buttons                        │
└──────────────────────────────────────────┘
```

---

## 🌐 Data Flow Diagram: AWS Real-Time Data Path

```
User on Profile Page
        │
        │ Enter AWS credentials
        ▼
┌─────────────────────────────────┐
│ POST /api/credentials           │
│ {                               │
│   "access_key": "AKIA...",     │
│   "secret_key": "wJal..."      │
│ }                               │
└─────────────────────────────────┘
        │
        ▼
┌──────────────────────────────────────┐
│ Backend: Fernet Encryption           │
│ (cryptography library)               │
│ Plain text → Encrypted text          │
└──────────────────────────────────────┘
        │
        ▼
┌──────────────────────────────────────────┐
│ SQLite: user_credentials table           │
│ ┌─────────────────────────────────────┐  │
│ │ user_id | aws_access_key | aws_..   │  │
│ │ "user1" | [ENCRYPTED]    | [ENC]    │  │
│ └─────────────────────────────────────┘  │
└──────────────────────────────────────────┘
        │
    ✅ Success message
        │
        ▼
User clicks "Sync AWS Data Now"
        │
        ▼
┌────────────────────────────────────────┐
│ POST /api/sync/start                   │
│ Authorization: Bearer {JWT_token}      │
└────────────────────────────────────────┘
        │
        ▼
┌────────────────────────────────────────────┐
│ Backend: sync_data.py                      │
│ 1. Retrieve user_id from JWT token         │
│ 2. Fetch encrypted credentials from DB     │
│ 3. Decrypt credentials (Fernet key)        │
│ 4. Build boto3 session                     │
└────────────────────────────────────────────┘
        │
        ├────────────────────┐
        │                    │
        ▼                    ▼
┌──────────────────┐  ┌──────────────────┐
│ AWS Cost         │  │ AWS Forecast API │
│ Explorer API     │  │ (Next 7 days)    │
│ (Last 14 days)   │  │                  │
│                  │  │ Returns:         │
│ Returns:         │  │ - mean_value     │
│ - date           │  │ - lower_bound    │
│ - service        │  │ - upper_bound    │
│ - cost           │  │                  │
│ - usage          │  │ Confidence: 80%  │
└──────────────────┘  └──────────────────┘
        │                    │
        └────────────────────┘
                 │
                 ▼
┌────────────────────────────────────────┐
│ carbon_engine.py                       │
│ Calculate CO2 kg per service           │
│ Formula: usage_hours * emission_factor │
└────────────────────────────────────────┘
                 │
                 ▼
┌────────────────────────────────────────────────────┐
│ SQLite: Write to Database                          │
│                                                    │
│ For each day in last 14 days:                      │
│  INSERT INTO daily_usage                           │
│  (report_date, service, cost, usage, carbon_kg)    │
│                                                    │
│ For each day in next 7 days:                       │
│  INSERT INTO forecasts                             │
│  (forecast_date, service, mean_value, bounds)      │
└────────────────────────────────────────────────────┘
                 │
    ✅ Data written
                 │
                 ▼
        Return success response
                 │
User navigates to Analytics (/analytics)
                 │
                 ▼
┌────────────────────────────────┐
│ GET /api/analytics/unified-    │
│ dashboard                      │
│ Authorization: Bearer {token}  │
└────────────────────────────────┘
                 │
                 ▼
┌──────────────────────────────────────────────┐
│ Backend: analytics.py                        │
│ 1. Query daily_usage table (last 14 days)   │
│ 2. Query forecasts table (next 7 days)      │
│ 3. Call optimizer.get_recommendations()     │
│ 4. Calculate green_score                    │
│ 5. Aggregate summaries & statistics          │
└──────────────────────────────────────────────┘
                 │
                 ▼
Return JSON: {
  "history": [
    {"date": "2024-01-15", "cost": 1250, "carbon": 45, ...},
    ...14 items total...
  ],
  "forecast": [
    {"date": "2024-01-29", "mean": 1300, "lower": 1200, ...},
    ...7 items total...
  ],
  "green_score": 75,
  "recommendations": [...],
  "summary": {
    "total_cost": 17500,
    "total_carbon": 630,
    "services": ["EC2", "RDS", "S3"],
    "regions": ["us-east-1", "us-west-2"]
  }
}
                 │
                 ▼
┌──────────────────────────────────────────────┐
│ Frontend: Analytics Page Rendering           │
│ ├─ Summary Stats Grid                        │
│ ├─ Green Score Gauge (radial)                │
│ ├─ Unified Chart with tabs:                  │
│ │  ├─ Cost: Blue line (history) + Amber dots │
│ │  ├─ Carbon: Environmental impact           │
│ │  └─ Usage: Resource consumption            │
│ ├─ Confidence band (shaded area)             │
│ ├─ Recommendations Panel:                    │
│ │  ├─ EC2 right-sizing                       │
│ │  ├─ Reserved Instance purchases            │
│ │  ├─ S3 tiering options                     │
│ │  └─ RDS optimization                       │
│ └─ Action buttons ("Fix Now")                │
└──────────────────────────────────────────────┘
                 │
                 ▼
        🎉 User sees real AWS data!
```

---

## 💾 Database Schema Visualization

```
┌─────────────────────────────┐
│      users table            │
├─────────────────────────────┤
│ id (PK)                     │
│ email (unique)              │
│ password_hash               │
│ created_at                  │
└──────────────┬──────────────┘
               │
               ├────────────┬─────────────┬─────────────┐
               │            │             │             │
               ▼            ▼             ▼             ▼
     ┌──────────────┐ ┌─────────┐ ┌──────────┐ ┌────────────┐
     │ user_        │ │ daily_  │ │forecasts │ │audit_logs  │
     │credentials   │ │ usage   │ │          │ │            │
     ├──────────────┤ ├─────────┤ ├──────────┤ ├────────────┤
     │ id (PK)      │ │ id (PK) │ │ id (PK)  │ │ id (PK)    │
     │ user_id (FK) │ │user_id  │ │user_id   │ │user_id (FK)│
     │ aws_access   │ │(FK)     │ │ (FK)     │ │ action_    │
     │ _key         │ │ report_ │ │ forecast │ │ type       │
     │ aws_secret   │ │ date    │ │ _date    │ │ resource_  │
     │ _key         │ │ service │ │ service  │ │ id         │
     │ created_at   │ │ cost    │ │ mean_    │ │ timestamp  │
     │ updated_at   │ │ usage   │ │ value    │ │ status     │
     │              │ │ usage_  │ │ lower_   │ │ details    │
     │              │ │ units   │ │ bound    │ │ (JSON)     │
     │              │ │ carbon_ │ │ upper_   │ │            │
     │              │ │ kg      │ │ bound    │ │            │
     │              │ │ region  │ │ region   │ │            │
     │              │ │ created │ │ created  │ │            │
     │              │ │ _at     │ │ _at      │ │            │
     └──────────────┘ └─────────┘ └──────────┘ └────────────┘

Data relationships:
├─ One user → Many credentials (1:1 in this case)
├─ One user → Many daily_usage rows (1:N)
├─ One user → Many forecasts rows (1:N)
└─ One user → Many audit_logs rows (1:N)

Example daily_usage rows after sync:
┌────────────────────────────────────────────────┐
│ report_date | service | cost   | carbon_kg     │
├────────────────────────────────────────────────┤
│ 2024-01-15  | EC2     | 450.20 | 12.3          │
│ 2024-01-15  | RDS     | 120.50 | 2.1           │
│ 2024-01-15  | S3      | 45.30  | 0.5           │
│ 2024-01-16  | EC2     | 455.60 | 12.5          │
│ ...         | ...     | ...    | ...           │
└────────────────────────────────────────────────┘
(14 rows per service × 3 services = 42 total rows)

Example forecast rows after sync:
┌──────────────────────────────────────────────────────┐
│ forecast_date | service | mean_value | lower | upper │
├──────────────────────────────────────────────────────┤
│ 2024-01-29    | EC2     | 450.00     | 420   | 480   │
│ 2024-01-29    | RDS     | 125.00     | 110   | 140   │
│ 2024-01-29    | S3      | 48.00      | 42    | 54    │
│ 2024-01-30    | EC2     | 452.00     | 422   | 482   │
│ ...           | ...     | ...        | ...   | ...   │
└──────────────────────────────────────────────────────┘
(7 rows per service × 3 services = 21 total rows)
```

---

## 🔐 Credential Security Flow

```
┌──────────────────────────────────────────────────────────────┐
│              Credential Security Architecture                │
└──────────────────────────────────────────────────────────────┘

Step 1: User enters credentials in browser
┌──────────────────────────────────┐
│ Frontend (app/profile/page.tsx)   │
│ Input fields:                    │
│ ├─ Access Key: AKIA_____________│
│ └─ Secret Key: ••••••••••••••••••│
└──────────────────────────────────┘

Step 2: Credentials sent over HTTPS
┌──────────────────────────────────┐
│ POST /api/credentials             │
│ Over HTTPS (encrypted in transit) │
│ Body: {accessKey, secretKey}      │
└──────────────────────────────────┘

Step 3: Backend receives & encrypts
┌──────────────────────────────────────────────┐
│ Backend (main.py endpoint)                    │
│ 1. Receives plain text credentials           │
│ 2. Calls encryption function                 │
│ 3. Uses Fernet (symmetric encryption)        │
│    - Key: Stored in environment variable     │
│    - Algorithm: 128-bit AES in CBC mode      │
│ 4. Result: Encrypted credentials             │
│    "gAAAAABdx6DzX..."                        │
└──────────────────────────────────────────────┘

Step 4: Store encrypted in database
┌──────────────────────────────────────────────┐
│ user_credentials table:                       │
│ user_id | aws_access_key    | aws_secret_key │
│ "user1" | [ENCRYPTED_TOKEN] | [ENCRYPTED]    │
│         | gAAAAABdx6Dzx..   | gAAAAABdx6Dzx. │
└──────────────────────────────────────────────┘
❌ Database contains only encrypted data
❌ Unreadable without encryption key
✅ Safe at rest

Step 5: When syncing, backend decrypts
┌──────────────────────────────────────────────┐
│ Backend (sync_data.py)                        │
│ 1. Retrieves encrypted credentials from DB   │
│ 2. Decrypts using stored Fernet key          │
│ 3. Gets plain text: {access_key, secret_key} │
│ 4. Creates boto3 session with credentials    │
│ 5. Makes AWS API calls                       │
│ 6. Credentials NEVER sent to frontend        │
│ 7. Credentials NEVER logged                  │
└──────────────────────────────────────────────┘

Step 6: Credential never leaves backend
┌────────────────────────────────────────┐
│ ❌ Credentials NEVER in response JSON   │
│ ❌ Credentials NEVER in logs            │
│ ❌ Credentials NEVER in localStorage   │
│ ❌ Credentials NEVER exposed to user    │
│ ✅ Only backend can decrypt            │
│ ✅ Encryption key kept secure          │
│ ✅ Rotate keys periodically            │
└────────────────────────────────────────┘
```

---

## 🔄 API Call Sequence Diagram

```
Frontend                  Backend              AWS              Database
   │                         │                  │                   │
   │ 1. POST /login          │                  │                   │
   ├────────────────────────→│                  │                   │
   │                         │                  │                   │
   │ 2. JWT token            │                  │                   │
   │←────────────────────────┤                  │                   │
   │ (stored in localStorage)│                  │                   │
   │                         │                  │                   │
   │ 3. POST /credentials    │                  │                   │
   │ (with Bearer token)     │                  │                   │
   ├────────────────────────→│                  │                   │
   │                         │ 4. Validate JWT  │                   │
   │                         │ 5. Encrypt       │                   │
   │                         │ 6. INSERT user_  │                   │
   │                         │    credentials   │                   │
   │                         ├───────────────────────────────────→  │
   │                         │                  │    (encrypted)    │
   │ 7. Success              │                  │                   │
   │←────────────────────────┤                  │                   │
   │                         │                  │                   │
   │ 8. POST /sync/start     │                  │                   │
   │ (with Bearer token)     │                  │                   │
   ├────────────────────────→│                  │                   │
   │                         │ 9. Validate JWT  │                   │
   │                         │ 10. SELECT from  │                   │
   │                         │     user_...     │                   │
   │                         ├───────────────────────────────────→  │
   │                         │←──── (encrypted data) ────────────  │
   │                         │ 11. Decrypt      │                   │
   │                         │ 12. Build boto3  │                   │
   │                         │     session      │                   │
   │                         │ 13. get_cost_    │                   │
   │                         │     and_usage()  │                   │
   │                         ├───────────────────────────────────→  │
   │                         │←────────── (AWS data) ───────────── │
   │                         │ 14. get_cost_    │                   │
   │                         │     forecast()   │                   │
   │                         ├───────────────────────────────────→  │
   │                         │←────────── (forecast data) ──────── │
   │                         │ 15. Calculate    │                   │
   │                         │     carbon_kg    │                   │
   │                         │ 16. INSERT daily_│                   │
   │                         │     usage rows   │                   │
   │                         ├───────────────────────────────────→  │
   │                         │                  │  (14 rows)        │
   │                         │ 17. INSERT       │                   │
   │                         │     forecast     │                   │
   │                         │     rows         │                   │
   │                         ├───────────────────────────────────→  │
   │                         │                  │  (7 rows)         │
   │ 18. Sync complete       │                  │                   │
   │←────────────────────────┤                  │                   │
   │ (success message)       │                  │                   │
   │                         │                  │                   │
   │ 19. GET /analytics/     │                  │                   │
   │     unified-dashboard   │                  │                   │
   ├────────────────────────→│                  │                   │
   │                         │ 20. Query        │                   │
   │                         │     daily_usage  │                   │
   │                         │     & forecasts  │                   │
   │                         ├───────────────────────────────────→  │
   │                         │←─── (aggregated data) ────────────  │
   │                         │ 21. Aggregate &  │                   │
   │                         │     calculate    │                   │
   │ 22. Analytics JSON      │                  │                   │
   │←────────────────────────┤                  │                   │
   │ 23. Render charts,      │                  │                   │
   │     gauge, recs         │                  │                   │
   │                         │                  │                   │
   ✨ USER SEES REAL AWS DATA ✨
```

---

## 📊 State Management Flow

```
Frontend State Management:
┌────────────────────────────────────────────┐
│         React Component State               │
├────────────────────────────────────────────┤
│ analytics/page.tsx                         │
│ ├─ [data, setData]: Dashboard data         │
│ ├─ [loading, setLoading]: Fetch status     │
│ ├─ [error, setError]: Error message        │
│ ├─ [metric, setMetric]: Chart tab (cost/  │
│ │                       carbon/usage)      │
│ └─ useEffect: Fetch on mount               │
│                                            │
│ profile/page.tsx                           │
│ ├─ [accessKey, setAccessKey]: Form input   │
│ ├─ [secretKey, setSecretKey]: Form input   │
│ ├─ [credStatus, setCredStatus]: Exists?    │
│ ├─ [credLoading, setCredLoading]: Saving   │
│ ├─ [syncLoading, setSyncLoading]: Syncing  │
│ ├─ [syncMsg, setSyncMsg]: Sync feedback    │
│ └─ handlers: Save, delete, sync            │
└────────────────────────────────────────────┘
           ↓
┌────────────────────────────────────────────┐
│       Browser LocalStorage                  │
├────────────────────────────────────────────┤
│ access_token: "eyJhbGciOiJIUzI1NiIs..."   │
│ user: {"id": "user1", "email": "..."}     │
│ reportId: "abc123" (for dashboard)         │
└────────────────────────────────────────────┘
           ↓
┌────────────────────────────────────────────┐
│       Backend Session State                 │
├────────────────────────────────────────────┤
│ JWT Secret Key: (stored in .env)           │
│ analyses_cache: {                          │
│   "abc123": {data, metadata}               │
│ }                                          │
│ (temporary, cleared on restart)            │
└────────────────────────────────────────────┘
           ↓
┌────────────────────────────────────────────┐
│       SQLite Persistent State               │
├────────────────────────────────────────────┤
│ users table: Account data                  │
│ user_credentials: Encrypted keys           │
│ daily_usage: Real AWS data                 │
│ forecasts: Cost predictions                │
│ audit_logs: Action history                 │
└────────────────────────────────────────────┘
```

---

## ✨ Summary

The architecture uses a **3-tier pattern**:

1. **Presentation Layer** (Next.js + React)
   - Pages: Home, Login, Profile, Dashboard, Analytics
   - Components: Forms, Charts, Gauges, Panels
   - State: localStorage + useState hooks

2. **Application Layer** (FastAPI)
   - Authentication: JWT tokens
   - API endpoints: CRUD operations
   - Business logic: Analytics, recommendations, actions
   - Data sync: AWS integration

3. **Data Layer** (SQLite + AWS)
   - Local database: Users, credentials, analytics
   - AWS account: Live API calls for real data
   - Encryption: Fernet for credential security

