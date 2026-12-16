#!/bin/bash
set -e
cd "$(dirname "$0")"
cd backend
if [ ! -d .venv ]; then
  python3 -m venv .venv
fi
source .venv/bin/activate
pip install -r requirements.txt
exec uvicorn main:app --host 0.0.0.0 --port 8003
