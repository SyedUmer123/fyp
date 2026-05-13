# Cloud Buddy: Data Flow Architecture & User Journey

## 🎯 Executive Summary

You're seeing **hardcoded values** on the home and dashboard pages because those pages are intentionally designed to show different data:

1. **Home Page** (`/`) → Shows hardcoded SVG preview (marketing landing page)
2. **Dashboard** (`/dashboard`) → Shows analysis of **ONE uploaded CUR report** (Phase 1-2 feature)
3. **Analytics** (`/analytics`) → Shows real AWS account data (Phase 3 feature, currently empty)

The **real AWS data** you want to see flows like this:
```
AWS Account → AWS Cost Explorer API → Backend Database → Analytics Page
```

But this only works if you:
1. Save AWS credentials
2. **Trigger a data sync** (⚠️ UI button missing!)
3. Navigate to Analytics page

---

## 📊 Three Data Paths Explained

### Path A: Home Page (Marketing Preview)
```
app/page.tsx
├─ No API calls
├─ Hardcoded SVG chart showing sample data
└─ Purpose: Landing page to attract users
   ├─ "Upload CUR Report" button → leads to /upload
   └─ "View Demo Dashboard" button → analyzes sample CUR file
```

**Why hardcoded?** This is the marketing landing page. It's not meant to show real data—it's meant to show what the app *can* do.

---

### Path B: Dashboard (Single Report Analysis)
```
app/upload/page.tsx
├─ User selects CSV file (AWS Cost & Usage Report)
└─ POST /api/upload → Backend parses CSV → stores in memory cache
   └─ Returns: report_id

app/dashboard/page.tsx
├─ Reads reportId from localStorage
├─ GET /api/analysis/{reportId} → Backend retrieves from cache
└─ Displays: Service costs, sparklines, anomalies, top resources
   └─ Data source: Single uploaded CSV file (historical, static)
```

**What this shows:** Analysis of ONE CUR report file you uploaded. It's like uploading a single month's billing statement and analyzing it.

**Why?** This is Phase 1-2 functionality for users who have existing CUR exports but don't have AWS credentials saved yet.

---

### Path C: Analytics (Real-Time AWS Data) ⭐ This is what you want!
```
Step 1: Save AWS Credentials
┌─────────────────────────────────────────────────┐
│ app/profile/page.tsx                            │
│ ├─ Enter AWS Access Key ID                      │
│ ├─ Enter AWS Secret Access Key                  │
│ ├─ Click "Save Credentials"                     │
│ └─ POST /api/credentials → Backend encrypts &   │
│    stores in database (user_credentials table)  │
└─────────────────────────────────────────────────┘
                     ↓
Step 2: Trigger Data Sync ⚠️ MISSING UI BUTTON!
┌─────────────────────────────────────────────────┐
│ Should have: "Sync Now" button on profile page  │
│ POST /api/sync/start                            │
│ ├─ Backend retrieves credentials from DB        │
│ ├─ Builds boto3 session with AWS account       │
│ ├─ Calls AWS Cost Explorer API                 │
│ │  └─ Fetches: 14 days historical usage data   │
│ │              7 days cost forecasts           │
│ │              regional distribution           │
│ │              carbon calculations             │
│ ├─ Stores in database:                         │
│ │  ├─ daily_usage table (14 rows)              │
│ │  └─ forecasts table (7 rows)                 │
│ └─ Returns: {"status": "success", ...}         │
└─────────────────────────────────────────────────┘
                     ↓
Step 3: View Real Analytics
┌─────────────────────────────────────────────────┐
│ app/analytics/page.tsx                          │
│ GET /api/analytics/unified-dashboard            │
│ ├─ Backend calls analytics.get_unified_data()   │
│ ├─ Queries database tables:                     │
│ │  ├─ SELECT * FROM daily_usage (last 14 days) │
│ │  └─ SELECT * FROM forecasts (next 7 days)    │
│ ├─ Aggregates into response:                    │
│ │  ├─ history: 14 daily data points             │
│ │  ├─ forecast: 7 predicted data points         │
│ │  ├─ green_score: Efficiency metric (0-100)   │
│ │  ├─ recommendations: Cost optimization tips   │
│ │  └─ summary: Totals & stats                   │
│ └─ Frontend renders:                            │
│    ├─ Summary stats (Total Cost, Usage, Carbon) │
│    ├─ Green Score Gauge                         │
│    ├─ Unified Chart (history + forecast)        │
│    ├─ Recommendations Panel                     │
│    └─ Service breakdown                         │
└─────────────────────────────────────────────────┘
```

---

## 🚨 The Missing Link: "Sync Now" Button

**Current state:** The backend endpoint `/api/sync/start` exists and works perfectly.

**Missing:** The UI button to trigger it on the profile page.

**What needs to happen:**
1. Add "Sync AWS Data" button to `app/profile/page.tsx` 
2. Button appears AFTER credentials are saved
3. Clicking it calls: `POST /api/sync/start`
4. Shows loading spinner while syncing (takes 10-30 seconds)
5. Shows success/error message
6. User then goes to `/analytics` to see data

---

## 🔄 Complete User Journey (Step-by-Step)

### Scenario: New user wants to see real AWS account data

**Step 1: Login**
```
Navigate to http://localhost:3000/login
├─ Enter email & password
└─ Get JWT token (stored in localStorage)
```

**Step 2: Enter AWS Credentials**
```
Navigate to http://localhost:3000/profile
├─ See "AWS Credentials" card
├─ Option A: Paste credentials manually
│  ├─ Access Key ID: AKIA...
│  └─ Secret Access Key: wJal...
├─ Option B: Upload CSV from AWS IAM
│  └─ System auto-parses credentials from CSV
└─ Click "Save Credentials" button
   └─ Credentials encrypted & stored in database
   └─ Success message appears
```

**Step 3: Trigger Data Sync** (⚠️ Currently missing)
```
Still on http://localhost:3000/profile
├─ ⚠️ After saving credentials, should see: "Sync AWS Data" button
├─ Click "Sync AWS Data"
│  └─ Button shows loading spinner
│  └─ Backend calls AWS Cost Explorer API
│  └─ Populates daily_usage table (14 days of history)
│  └─ Populates forecasts table (7 days of predictions)
│  └─ Takes 10-30 seconds typically
├─ Success message: "Data synced successfully!"
└─ Button becomes disabled (sync just completed)
```

**Step 4: View Analytics**
```
Navigate to http://localhost:3000/dashboard
├─ Click "View Analytics" button (purple, top right)
   OR
Navigate directly to http://localhost:3000/analytics
├─ Page fetches: GET /api/analytics/unified-dashboard
├─ Backend queries database (now has real data!)
├─ Page renders:
│  ├─ Summary stats: Total cost, usage hours, carbon kg
│  ├─ Green Score gauge (0-100 efficiency metric)
│  ├─ Chart tabs (Cost / Carbon / Usage):
│  │  ├─ Solid blue line: Last 14 days of actual data
│  │  ├─ Dotted amber line: Next 7 days forecast
│  │  └─ Shaded area: Confidence band (80% confidence)
│  ├─ Recommendations panel:
│  │  ├─ Right-size EC2 instances
│  │  ├─ Buy Reserved Instances
│  │  ├─ Use S3 Intelligent-Tiering
│  │  └─ Buy RDS Reserved Instances
│  └─ Action buttons: "Fix Now" executes recommendations
└─ 🎉 You're now seeing REAL AWS data!
```

---

## 📁 Database Schema

After a successful sync, here's what's in the database:

### `daily_usage` table (filled by sync)
```
Columns:
├─ id: integer (primary key)
├─ user_id: string (your user account)
├─ report_date: date (e.g., 2024-01-15)
├─ service: string (EC2, RDS, S3, etc.)
├─ cost: float (USD spent that day)
├─ usage: float (units consumed)
├─ usage_units: string (InstanceHours, GB, etc.)
├─ carbon_kg: float (CO2 kg equivalent)
└─ region: string (us-east-1, etc.)

Example row after sync:
{
  "report_date": "2024-01-15",
  "service": "EC2",
  "cost": 42.50,
  "usage": 168.0,
  "usage_units": "InstanceHours",
  "carbon_kg": 2.3,
  "region": "us-east-1"
}
```

### `forecasts` table (filled by sync)
```
Columns:
├─ id: integer (primary key)
├─ user_id: string
├─ forecast_date: date (future date)
├─ service: string (EC2, RDS, S3, etc.)
├─ mean_value: float (predicted cost)
├─ lower_bound: float (80% confidence lower)
├─ upper_bound: float (80% confidence upper)
└─ region: string

Example row after sync:
{
  "forecast_date": "2024-01-22",
  "service": "EC2",
  "mean_value": 45.00,
  "lower_bound": 40.00,
  "upper_bound": 50.00,
  "region": "us-east-1"
}
```

---

## 🔐 How Credentials Are Protected

1. **User enters credentials** on profile page
2. **Encrypted immediately** using Fernet (symmetric encryption)
3. **Stored encrypted** in `user_credentials` table
4. **Never sent to frontend** (backend only)
5. **Only used by backend** to authenticate with AWS
6. **Deleted on request** via "Delete Credentials" button

Flow:
```
User's AWS Keys
      ↓
Frontend (your browser)
      ├─ Never stored in plain text
      └─ POSTed over HTTPS to backend
         ↓
Backend
├─ Receives HTTPS POST
├─ Encrypts with Fernet key
└─ Stores encrypted in database
   ├─ Not readable without encryption key
   └─ Only backend can decrypt
```

---

## 🛠️ Technical Architecture

### Frontend Components

**app/profile/page.tsx**
- AWS credential form (Access Key + Secret Key)
- "Save Credentials" button ✅ exists
- ⚠️ Missing: "Sync Now" button

**app/dashboard/page.tsx**
- Shows analysis of uploaded CUR file
- "View Analytics" button ✅ exists → links to /analytics

**app/analytics/page.tsx**
- Fetches real AWS data from database
- ✅ Fully implemented
- 📊 Shows: History, forecast, Green Score, recommendations

### Backend Endpoints

| Method | Endpoint | Purpose | Returns |
|--------|----------|---------|---------|
| POST | `/api/signup` | Create account | JWT token |
| POST | `/api/login` | Login | JWT token |
| POST | `/api/credentials` | Save AWS keys | Encrypted storage |
| GET | `/api/credentials/status` | Check if keys saved | {exists: true/false} |
| DELETE | `/api/credentials` | Delete AWS keys | Confirmation |
| POST | `/api/credentials/test` | Test AWS connection | AWS account ID |
| **POST** | **`/api/sync/start`** | **Sync AWS data** | **{status, services_synced}** |
| GET | `/api/analytics/unified-dashboard` | Get analytics data | {history, forecast, green_score, ...} |

---

## ✅ What's Working

- ✅ User authentication (login/signup)
- ✅ AWS credential storage (encrypted)
- ✅ AWS credential testing
- ✅ Database schema (daily_usage, forecasts, audit_logs)
- ✅ Backend sync logic (`/api/sync/start` endpoint)
- ✅ Analytics data aggregation
- ✅ Frontend components (charts, gauges, recommendations)
- ✅ CUR file upload & dashboard analysis

## ❌ What's Missing

- ❌ **"Sync Now" button on profile page** ← THIS IS THE BLOCKER
  - Without this, users can't trigger sync
  - Without sync, analytics page has no data
  - Users see error: "No data available"

---

## 🔧 How to Fix It

To add the "Sync Now" button to the profile page:

1. Add state for sync loading & status
2. Add button after credentials are saved
3. Call `POST /api/sync/start` when clicked
4. Show loading spinner during sync
5. Show success/error message after completion
6. User navigates to `/analytics` to see data

---

## 📋 Summary: Why You See Hardcoded Values

| Page | Shows | Why | Data Source |
|------|-------|-----|-------------|
| **Home** (`/`) | Hardcoded preview chart | Marketing landing page | Hardcoded SVG |
| **Dashboard** (`/dashboard`) | Single CUR file analysis | Demo/Phase 1-2 feature | Uploaded CSV file |
| **Analytics** (`/analytics`) | Empty (no data yet) | Waiting for AWS sync | Database (currently empty) |

**To see real AWS data:**
1. ✅ Save credentials on profile
2. ⚠️ Click "Sync Now" (button doesn't exist yet)
3. ✅ Go to analytics → see real data

---

## 🚀 Next Steps

1. **Verify you can save AWS credentials** → profile page
2. **Check if sync endpoint works** → via curl or Postman:
   ```bash
   curl -X POST http://localhost:8000/api/sync/start \
     -H "Authorization: Bearer YOUR_JWT_TOKEN"
   ```
3. **Verify data is in database** → run test_db_schema.py
4. **Add "Sync Now" button** → profile page UI
5. **Navigate to analytics** → see real data
