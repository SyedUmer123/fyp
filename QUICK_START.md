# CloudBuddy - Quick Start Guide

## ⚡ 5-Minute Setup

### Step 1: Initialize Backend (First Time Only)
```bash
cd backend
uv init --bare .
cd ..
```

### Step 2: Install Python Dependencies
```bash
cd backend
uv add fastapi uvicorn pandas scikit-learn python-multipart pydantic numpy
cd ..
```

### Step 3: Install Frontend Dependencies
```bash
pnpm install
```

## 🚀 Running the Application

### Terminal 1: Start FastAPI Backend
```bash
cd backend
uv run main.py
```

You should see:
```
INFO:     Uvicorn running on http://0.0.0.0:8000
```

### Terminal 2: Start Next.js Frontend
```bash
pnpm dev
```

You should see:
```
▲ Next.js 16.2.0
- Local:        http://localhost:3000
```

## 🎯 Demo Flow (For Jury Presentation)

### 1. Upload Page (http://localhost:3000)
- Click **"Use Sample Data"** button
- Watch the magic happen - no 24-hour wait!

### 2. Dashboard (Automatic Redirect)
- See **Green Score**: 65-75 (colored metric)
- View **Cost Breakdown**: Service pie chart
- Check **Cost Trends**: 30-day line chart
- Spot **Anomalies**: Flagged in orange

### 3. Analysis Pipeline (/analysis)
- **Step 1**: Raw CUR data (100+ records)
- **Step 2**: Processed aggregated data
- **Step 3**: ML predictions for 30-day cost
- **Step 4**: Recommendation preview

### 4. Recommendations (/recommendations)
- **15+ optimization suggestions**
- Filter by service: EC2, S3, RDS, General
- See potential savings for each
- Check implementation steps

## 📊 What You'll See

### Sample Data Metrics
- **Total Cost**: ~$4,500/month
- **EC2 Usage**: ~55% of total
- **S3 Usage**: ~15% of total
- **RDS Usage**: ~20% of total
- **Other Services**: ~10% of total

### Example Recommendations
1. ✅ **Right-size EC2 instances** - Save $1,120/month (25%)
2. ✅ **Purchase EC2 Reserved Instances** - Save $1,575/month (35%)
3. ✅ **Implement S3 Intelligent-Tiering** - Save $675/month (15%)
4. ✅ **Purchase RDS Reserved Instances** - Save $900/month (40%)
5. ✅ **Delete unused S3 buckets** - Save $450/month (10%)

**Total Potential Savings: $4,720/month**

## 🔧 Backend API Endpoints

Test these in your browser or curl:

### Health Check
```bash
curl http://localhost:8000/health
```

### API Documentation
```
http://localhost:8000/docs
```

### Analyze Sample Data
```bash
curl -X POST http://localhost:8000/api/analyze-sample
```

## 🐛 Quick Troubleshooting

### "Connection refused" on http://localhost:8000
- Make sure backend terminal shows "Uvicorn running"
- Check if port 8000 is already in use: `lsof -i :8000`

### Frontend shows "Loading..." forever
- Open browser console (F12)
- Check for CORS errors
- Verify backend is actually running

### "Module not found" error in backend
```bash
cd backend
uv add <module_name>
```

### Port 3000 already in use
```bash
# Kill existing process
lsof -i :3000
kill -9 <PID>

# Or use different port
pnpm dev -- -p 3001
```

## 📸 Screenshots You'll Show

1. **Upload Page**: Clean interface with "Use Sample Data" button
2. **Dashboard**: Beautiful metrics and charts showing cost breakdown
3. **Green Score**: 0-100 rating with color coding
4. **Analysis Pipeline**: 4-step visualization of data transformation
5. **Recommendations**: Cards showing savings, complexity, risk level

## ⚙️ What's Happening Behind the Scenes

### Sample Data Generation
- 100+ realistic AWS billing records
- 30 days of historical data
- Multiple services: EC2, S3, RDS, Lambda, CloudFront, DynamoDB, Kinesis
- Multiple regions: US, EU, Asia

### Data Processing Pipeline
1. **Parse CSV** → Extract service/cost/region
2. **Aggregate** → Group by service/region
3. **Detect Anomalies** → Isolation Forest ML
4. **Predict Costs** → Linear regression forecast
5. **Calculate Score** → Multi-factor green score
6. **Generate Recommendations** → 15+ actionable suggestions

### Machine Learning
- **Cost Prediction**: Linear regression (30-day forecast)
- **Anomaly Detection**: Isolation Forest (unusual costs)
- **Green Score**: Multi-factor algorithm (0-100)

## 🎓 Presentation Tips

1. **Start with Dashboard** - Visual impact is highest
2. **Explain Green Score** - Show how it's calculated
3. **Walk through Analysis** - Step-by-step transformation
4. **Focus on Recommendations** - This is the value prop
5. **Show Savings Potential** - ~$4,720/month is impressive

## 📱 Mobile Responsive?

Yes! The dashboard is fully responsive:
- Desktop: Full charts and 4-column layouts
- Tablet: 2-column layouts
- Mobile: Single column with scrolling

Try resizing your browser or testing on phone!

## 🚀 Next Steps (After Demo)

1. **Real AWS Integration**: Connect actual CUR bucket
2. **Database Backend**: Store reports in PostgreSQL
3. **User Accounts**: Authentication and saved reports
4. **Automation**: Scheduled CUR processing
5. **Alerts**: Email notifications for cost spikes

## 💡 Pro Tips

- Use Chrome DevTools (F12) to inspect the beautiful data visualizations
- Check the "Network" tab to see real API calls happening
- Sample data is in `/public/sample_cur.csv` - modify for different scenarios
- Backend code is fully modular - easy to add new recommendation types

---

**Ready? Open http://localhost:3000 and click "Use Sample Data"! 🎉**
