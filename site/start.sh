#!/bin/sh
# Runs the dashboard backend (Python) and the Next site together in one service.
# The backend listens privately on 127.0.0.1:8788; Next listens on $PORT and proxies to it.
set -e
cd "$(dirname "$0")"
env -u DASHBOARD_HOST -u SITE_HOST -u DOCS_HOST PORT=8788 python3 backend/server.py &
exec npx next start -p "${PORT:-3000}"
