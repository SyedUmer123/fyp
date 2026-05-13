#!/bin/bash

echo "🚀 CloudBuddy Development Server Starting..."
echo ""

# Check if backend is already running
if lsof -Pi :8000 -sTCP:LISTEN -t >/dev/null ; then
    echo "⚠️  Backend already running on port 8000"
else
    echo "📦 Starting FastAPI Backend..."
    cd backend
    uv run main.py &
    BACKEND_PID=$!
    cd ..
    sleep 3
    echo "✅ Backend started (PID: $BACKEND_PID)"
fi

echo ""
echo "🎨 Starting Next.js Frontend..."
npm run dev

echo ""
echo "✨ CloudBuddy is ready!"
echo "📱 Open http://localhost:3000 in your browser"
