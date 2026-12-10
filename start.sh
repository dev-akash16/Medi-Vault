#!/bin/bash
# MediVault One-Click Launcher

cd "$(dirname "$0")"

echo "===================================================="
echo " Starting MediVault — Unified Digital Health Records"
echo "===================================================="

# Clean up any previous instances running on ports 5001 or 5173
echo "[0/2] Clearing any previous instances on ports 5001 & 5173..."
lsof -ti :5001 | xargs kill -9 2>/dev/null || true
lsof -ti :5173 | xargs kill -9 2>/dev/null || true
sleep 1

# Ensure mysql2 (Google Cloud SQL MySQL driver) is installed if declared in package.json
if [ ! -d "server/node_modules/mysql2" ]; then
  echo "[Setup] Installing Cloud SQL driver (mysql2)..."
  (cd server && npm install --no-audit --no-fund)
fi

# Start backend server on port 5001
echo "[1/2] Starting MediVault Backend API on http://localhost:5001..."
(cd server && npm run dev) &
BACKEND_PID=$!

# Wait for backend startup
sleep 3

# Start frontend on port 5173
echo "[2/2] Starting MediVault Frontend on http://localhost:5173..."
(cd client && npm run dev) &
FRONTEND_PID=$!

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit 0" EXIT SIGINT SIGTERM

echo ""
echo "===================================================="
echo " MediVault is LIVE!"
echo " Web App URL: http://localhost:5173"
echo " API URL:     http://localhost:5001"
echo " Press Ctrl+C in this terminal to stop both servers."
echo "===================================================="

wait
