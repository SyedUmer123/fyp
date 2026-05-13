#!/bin/bash

echo "🔍 CloudBuddy Setup Verification"
echo "================================="
echo ""

# Color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

check_command() {
    if command -v $1 &> /dev/null; then
        echo -e "${GREEN}✓${NC} $1 is installed"
        $1 --version 2>&1 | head -n1 | sed 's/^/  /'
        return 0
    else
        echo -e "${RED}✗${NC} $1 is NOT installed"
        return 1
    fi
}

check_file() {
    if [ -f "$1" ]; then
        echo -e "${GREEN}✓${NC} $1 exists"
        return 0
    else
        echo -e "${RED}✗${NC} $1 does NOT exist"
        return 1
    fi
}

check_dir() {
    if [ -d "$1" ]; then
        echo -e "${GREEN}✓${NC} $1 exists"
        return 0
    else
        echo -e "${RED}✗${NC} $1 does NOT exist"
        return 1
    fi
}

# Check Node.js and npm/pnpm
echo "📦 Checking Package Managers..."
check_command node
check_command pnpm || check_command npm
echo ""

# Check Python
echo "🐍 Checking Python..."
check_command python3
check_command uv
echo ""

# Check project structure
echo "📁 Checking Project Structure..."
check_dir app
check_dir backend
check_dir public
check_dir lib
check_dir components
echo ""

# Check key files
echo "📄 Checking Key Files..."
check_file "app/upload/page.tsx"
check_file "app/dashboard/page.tsx"
check_file "app/analysis/page.tsx"
check_file "app/recommendations/page.tsx"
check_file "backend/main.py"
check_file "backend/cur_parser.py"
check_file "backend/ml_models.py"
check_file "backend/recommendations_engine.py"
check_file "backend/sample_data_generator.py"
check_file "public/sample_cur.csv"
check_file "lib/api.ts"
check_file "package.json"
echo ""

# Check dependencies
echo "📚 Checking Dependencies..."
if [ -d "node_modules" ]; then
    echo -e "${GREEN}✓${NC} node_modules exists (dependencies installed)"
else
    echo -e "${YELLOW}⚠${NC} node_modules not found - run: pnpm install"
fi

if [ -d "backend/.venv" ]; then
    echo -e "${GREEN}✓${NC} Python virtual environment exists"
elif [ -f "backend/pyproject.toml" ]; then
    echo -e "${YELLOW}⚠${NC} pyproject.toml exists - dependencies ready for installation"
else
    echo -e "${RED}✗${NC} Backend not initialized"
fi
echo ""

# Check ports
echo "🔌 Checking Available Ports..."
if lsof -Pi :3000 -sTCP:LISTEN -t >/dev/null 2>&1; then
    echo -e "${YELLOW}⚠${NC} Port 3000 is in use (Next.js)"
else
    echo -e "${GREEN}✓${NC} Port 3000 is available"
fi

if lsof -Pi :8000 -sTCP:LISTEN -t >/dev/null 2>&1; then
    echo -e "${YELLOW}⚠${NC} Port 8000 is in use (FastAPI)"
else
    echo -e "${GREEN}✓${NC} Port 8000 is available"
fi
echo ""

# Summary
echo "================================="
echo "✨ Verification Complete!"
echo ""
echo "Next steps:"
echo "1. cd backend && uv add fastapi uvicorn pandas scikit-learn python-multipart pydantic numpy"
echo "2. pnpm install (if not done)"
echo "3. Terminal 1: cd backend && uv run main.py"
echo "4. Terminal 2: pnpm dev"
echo "5. Open http://localhost:3000"
echo ""
echo "📖 For detailed instructions, see QUICK_START.md"
