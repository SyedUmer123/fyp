# CloudBuddy - AWS Cost Optimization Dashboard

A full-stack prototype for analyzing AWS Cost and Usage Reports (CUR) with AI-powered recommendations.

## 🎯 Features

- **CUR Analysis**: Upload AWS CUR CSV files for instant analysis
- **Cost Breakdown**: Visualize costs by service and region
- **ML Predictions**: Forecast future costs with confidence levels
- **Cost Anomalies**: Detect unusual spending patterns
- **Green Score**: Get an environmental efficiency rating (0-100)
- **Smart Recommendations**: 15+ actionable optimization suggestions
- **Potential Savings**: See monthly savings from each recommendation
- **Demo Mode**: Try with sample data without waiting 24 hours for real CUR

## 🏗️ Architecture

### Frontend (Next.js 16)
- `/app/upload` - CUR file upload & demo data entry
- `/app/dashboard` - Cost overview with charts
- `/app/analysis` - Pipeline visualization (Raw → Processed → Predictions → Recommendations)
- `/app/recommendations` - Detailed optimization suggestions

### Backend (FastAPI)
- CUR CSV parser and processor
- ML models for cost prediction and anomaly detection
- Green score calculator
- Recommendation engine
- REST API with CORS support

## 🚀 Getting Started

### Prerequisites
- Node.js 18+
- Python 3.8+
- pnpm (or npm)
- uv (Python package manager)

### Installation

1. **Setup Backend**
   ```bash
   cd backend
   uv init --bare .
   uv add fastapi uvicorn pandas scikit-learn python-multipart pydantic numpy
   ```

2. **Install Frontend Dependencies**
   ```bash
   pnpm install
   ```

### Running the Application

#### Option 1: Start Both Services

```bash
# Terminal 1: Start FastAPI Backend
cd backend
uv run main.py

# Terminal 2: Start Next.js Frontend (in project root)
pnpm dev
```

#### Option 2: Use Startup Script
```bash
chmod +x start-dev.sh
./start-dev.sh
```

### Access Points
- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:8000
- **API Docs**: http://localhost:8000/docs (Swagger UI)
- **Health Check**: http://localhost:8000/health

## 📊 Demo Walkthrough

1. Open http://localhost:3000
2. Click **"Use Sample Data"** button (no file upload needed)
3. View Dashboard with:
   - Green Score (0-100)
   - Total cost and daily averages
   - Cost by service breakdown
   - Cost trends over time
4. Visit **Analysis Pipeline** to see:
   - Step 1: Raw CUR data
   - Step 2: Processed/aggregated data
   - Step 3: Cost predictions
   - Step 4: Recommendations preview
5. Visit **Recommendations** to see:
   - 15+ optimization suggestions
   - Potential monthly savings
   - Implementation complexity
   - Risk levels and confidence scores

## 📁 Project Structure

```
cloudbuddy/
├── app/
│   ├── upload/page.tsx          # Upload page
│   ├── dashboard/page.tsx       # Main dashboard
│   ├── analysis/page.tsx        # Pipeline visualization
│   └── recommendations/page.tsx # Recommendations
├── backend/
│   ├── main.py                  # FastAPI app
│   ├── cur_parser.py            # CUR parsing logic
│   ├── ml_models.py             # ML models
│   ├── recommendations_engine.py # Recommendation generator
│   ├── sample_data_generator.py # Sample data generator
│   ├── schemas.py               # Pydantic models
│   └── pyproject.toml           # Python dependencies
├── public/
│   └── sample_cur.csv           # Sample AWS CUR data
└── CLOUDBUDDY_README.md         # This file
```

## 🤖 ML Models

### Cost Prediction
- Linear regression on historical costs
- 30-day cost forecast
- Confidence scoring

### Anomaly Detection
- Isolation Forest algorithm
- Detects unusual cost spikes
- Per-service anomaly tracking

### Green Score
- Multi-factor efficiency score (0-100)
- Considers: cost efficiency, service diversity, anomalies, EC2 optimization
- Provides rating: Poor, Fair, Good, Excellent

## 💡 Recommendations Engine

Generates recommendations for:
- **EC2**: Right-sizing, Reserved Instances, Auto Scaling
- **S3**: Intelligent-Tiering, Lifecycle policies, Cleanup
- **RDS**: Reserved Instances, Instance sizing
- **General**: Cost monitoring, Anomaly detection setup

Each recommendation includes:
- Potential monthly savings
- Implementation complexity (very_low, low, medium)
- Risk level (very_low, low, medium, high)
- Confidence score
- Step-by-step implementation guide

## 🔌 API Endpoints

### POST /api/upload
Upload a CUR CSV file for analysis
```bash
curl -X POST -F "file=@cur.csv" http://localhost:8000/api/upload
```

### POST /api/analyze-sample
Analyze pre-generated sample data
```bash
curl -X POST http://localhost:8000/api/analyze-sample
```

### GET /api/analysis/{report_id}
Get complete analysis for a report
```bash
curl http://localhost:8000/api/analysis/{report_id}
```

### GET /api/green-score/{report_id}
Get green score for a report
```bash
curl http://localhost:8000/api/green-score/{report_id}
```

### GET /api/recommendations/{report_id}
Get recommendations for a report
```bash
curl http://localhost:8000/api/recommendations/{report_id}
```

## 🎓 Jury Presentation Flow

1. **Opening** (Upload page)
   - Show the clean, intuitive interface
   - Explain no 24-hour wait needed - click "Use Sample Data"

2. **Dashboard** (Live data visualization)
   - Show Green Score calculation in real-time
   - Display cost breakdown by service
   - Highlight anomalies detected

3. **Analysis Pipeline** (Educational walkthrough)
   - Step 1: Raw CUR data (100+ records)
   - Step 2: How data is aggregated and processed
   - Step 3: ML predictions for future costs
   - Step 4: Recommendation generation preview

4. **Recommendations** (Actionable insights)
   - Show top savings opportunities
   - Explain risk/effort trade-offs
   - Display implementation steps for each recommendation

## 🔐 Sample Data Format

The sample CUR data includes realistic AWS billing records:
- **100+ transactions** across 30 days
- **EC2, S3, RDS, Lambda, CloudFront, DynamoDB, Kinesis**
- **Multiple regions**: us-east-1, us-west-2, eu-west-1, ap-southeast-1
- **Realistic costs** based on AWS pricing

## ⚠️ Limitations & Future Improvements

### Current Limitations
- Sample data only (no real AWS API calls)
- In-memory storage (no database)
- Basic ML models (can be enhanced)

### Future Enhancements
1. **Real AWS Integration**
   - Connect to actual CUR buckets
   - Auto-import latest reports

2. **Advanced ML**
   - Neural networks for better predictions
   - Time-series analysis
   - Seasonal trend detection

3. **Production Features**
   - PostgreSQL/MongoDB backend
   - User authentication
   - Report history/comparison
   - Automated scheduling
   - Email alerts

4. **Expanded Recommendations**
   - More AWS services (Elastic Beanstalk, EKS, etc.)
   - Custom rules per organization
   - Cost allocation tags analysis

## 🐛 Troubleshooting

### Backend won't start
```bash
# Check if port 8000 is in use
lsof -i :8000

# Kill existing process
kill -9 <PID>
```

### Frontend can't connect to backend
- Ensure backend is running on http://localhost:8000
- Check CORS is enabled (it is by default)
- Look for errors in browser console

### Import errors in backend
```bash
cd backend
uv pip list  # Check installed packages
uv add <missing-package>
```

## 📝 License

This is a prototype for demonstration purposes.

## 🤝 Support

For issues or questions during the presentation, refer to:
1. Browser console (F12) for frontend errors
2. Backend terminal for API errors
3. This README for configuration help

---

**Built with**: Next.js 16, FastAPI, Recharts, Tailwind CSS, scikit-learn, pandas
