#!/bin/bash

# ============================================================
# ORACLE - Restart Script
# Kills any running servers, ensures dependencies and database
# are ready, then starts the Next.js development server.
# ============================================================

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

PORT=3000
PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo ""
echo -e "${CYAN}╔══════════════════════════════════════════╗${NC}"
echo -e "${CYAN}║       ORACLE - Restart Server             ║${NC}"
echo -e "${CYAN}╚══════════════════════════════════════════╝${NC}"
echo ""

cd "$PROJECT_DIR"

# ----------------------------------------------------------
# Step 1: Kill any existing process on PORT 3000
# ----------------------------------------------------------
echo -e "${YELLOW}[1/5] Stopping existing servers on port ${PORT}...${NC}"

EXISTING_PIDS=$(lsof -ti tcp:${PORT} 2>/dev/null || true)

if [ -n "$EXISTING_PIDS" ]; then
    echo -e "  Found process(es) on port ${PORT}: ${EXISTING_PIDS}"
    echo "$EXISTING_PIDS" | xargs kill -9 2>/dev/null || true
    # Give processes a moment to fully terminate
    sleep 1
    echo -e "  ${GREEN}✓ Killed existing server(s)${NC}"
else
    echo -e "  ${GREEN}✓ No existing servers running on port ${PORT}${NC}"
fi

# ----------------------------------------------------------
# Step 2: Check environment configuration
# ----------------------------------------------------------
echo -e "${YELLOW}[2/5] Checking environment configuration...${NC}"

if [ ! -f ".env.local" ]; then
    if [ -f ".env.example" ]; then
        echo -e "  ${RED}✗ .env.local not found!${NC}"
        echo -e "  Copy .env.example to .env.local and add your OPENROUTER_API_KEY:"
        echo -e "  ${CYAN}cp .env.example .env.local${NC}"
        echo ""
        exit 1
    else
        echo -e "  ${RED}✗ Neither .env.local nor .env.example found!${NC}"
        exit 1
    fi
else
    echo -e "  ${GREEN}✓ .env.local found${NC}"
fi

# ----------------------------------------------------------
# Step 3: Install/verify dependencies
# ----------------------------------------------------------
echo -e "${YELLOW}[3/5] Checking dependencies...${NC}"

if [ ! -d "node_modules" ]; then
    echo -e "  Installing dependencies (this may take a moment)..."
    npm install --silent
    echo -e "  ${GREEN}✓ Dependencies installed${NC}"
else
    echo -e "  ${GREEN}✓ node_modules exists${NC}"
fi

# ----------------------------------------------------------
# Step 4: Ensure Prisma client is generated and DB is synced
# ----------------------------------------------------------
echo -e "${YELLOW}[4/5] Preparing database...${NC}"

# Generate Prisma client (fast if already up to date)
npx prisma generate --schema=prisma/schema.prisma > /dev/null 2>&1
echo -e "  ${GREEN}✓ Prisma client generated${NC}"

# Push schema to SQLite database (creates dev.db if it doesn't exist)
npx prisma db push --skip-generate > /dev/null 2>&1
echo -e "  ${GREEN}✓ Database schema synced${NC}"

# ----------------------------------------------------------
# Step 5: Start the development server and open in browser
# ----------------------------------------------------------
echo -e "${YELLOW}[5/5] Starting ORACLE development server...${NC}"
echo ""
echo -e "${GREEN}══════════════════════════════════════════${NC}"
echo -e "${GREEN}  ORACLE is starting on: http://localhost:${PORT}${NC}"
echo -e "${GREEN}  Press Ctrl+C to stop the server${NC}"
echo -e "${GREEN}══════════════════════════════════════════${NC}"
echo ""

# Open the browser after a short delay (in background)
(sleep 3 && open "http://localhost:${PORT}" 2>/dev/null) &

# Start Next.js dev server (foreground so Ctrl+C works)
npm run dev
