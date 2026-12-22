"""Entry point for a Python-runtime host (`python server.py`).

If the Next site has been built (`.next` exists) and Node is available, runs the Next site on $PORT with the
dashboard backend (backend/server.py) privately on 127.0.0.1:8788. Otherwise it serves the classic Python
site from backend/ on $PORT, so the service still works while the Next build is being set up.
"""
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND = ROOT / "backend" / "server.py"
PORT = os.environ.get("PORT") or os.environ.get("SERVER_PORT") or "8080"


def main():
    npx = shutil.which("npx")
    if (ROOT / ".next").is_dir() and npx:
        # The Next site and the dashboard share one address, so the old split-host redirects must stay off.
        env = {k: v for k, v in os.environ.items() if k not in ("DASHBOARD_HOST", "SITE_HOST", "DOCS_HOST")}
        backend = subprocess.Popen([sys.executable, str(BACKEND)], env={**env, "PORT": "8788"})
        try:
            code = subprocess.call([npx, "next", "start", "-p", PORT], cwd=ROOT)
        finally:
            backend.terminate()
        sys.exit(code)
    print("Next build not found (or Node missing): serving the classic site. "
          "Build with: DASHBOARD_BACKEND_URL=http://127.0.0.1:8788 npm ci && npm run build", flush=True)
    os.environ["PORT"] = PORT
    os.execv(sys.executable, [sys.executable, str(BACKEND)])


if __name__ == "__main__":
    main()
