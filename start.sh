#!/bin/bash

# ORACLE Development Server Startup Script
# This starts the Next.js server which serves both frontend and API routes

cd "$(dirname "$0")"

echo "Starting ORACLE development server..."
echo "=================================="

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo "Installing dependencies..."
    npm install
fi

# Check if .env.local exists
if [ ! -f ".env.local" ]; then
    echo "Warning: .env.local not found. Copy .env.example and add your API keys."
fi

# Start the development server
echo "Server will be available at: http://localhost:3000"
echo "Press Ctrl+C to stop"
echo ""

npm run dev
