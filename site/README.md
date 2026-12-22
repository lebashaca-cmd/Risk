# Risk website (Next.js)

The public site, docs, commands list, VIP page, legal pages and the dashboard. It deploys to Vercel.
The sign-in, dashboard and data-request APIs still live in the Python server in `../website/` (it owns sessions, CSRF and the link to the bot), and this site forwards to it.

## Setup

1. On Vercel set `DASHBOARD_BACKEND_URL` to the Python server's public address (no trailing slash). See `.env.example`.
2. On the Python server's host:
   - set `SITE_URL` to this site's address (for example `https://risk.example.com`);
   - leave `DASHBOARD_HOST` unset.
3. In the Discord Developer Portal, OAuth2 > Redirects, add `https://<this site>/api/auth/callback`.
4. Optional: set `NEXT_PUBLIC_*`/Turnstile keys on the Python host to protect the "Delete my data" form.

## Updating docs and commands

The docs and the commands list are generated from the bot:

```
cd website && python3 tools/export_bot_data.py ../discord-bot-python && python3 tools/build_docs.py
python3 ../site/scripts/import_docs.py
```

This rewrites `data/docs.json`, `data/docs-search.json` and `data/risk-commands.json`. Commit them.

## Not included

The staff panel (`/staff`) was not ported; it still runs from `website/`.

## Deploying on Render

`site/` is self-contained: the Next site and the Python dashboard backend (`backend/`, copied from `website/`) run together in one Docker service. Nothing outside `site/` is needed.

1. In Render, create a **new Web Service** (Docker runtime) from this repo with root directory `site`, or use `site/render.yaml`. An existing Python service can't switch to Docker, so create a new one.
2. Set the environment variables marked `sync: false` in `render.yaml`. At minimum `SITE_URL` (the site's public address), `DASHBOARD_KEY` and `DISCORD_CLIENT_SECRET` for sign-in.
3. In the Discord Developer Portal, add `https://<your-site>/api/auth/callback` as a redirect.
4. Upload the updated `main.py` to the bot so `/status` includes the live avatar, name and counts. Without it the site shows Risk's built-in profile.

Local: `pip install -r requirements.txt && npm ci && DASHBOARD_BACKEND_URL=http://127.0.0.1:8788 npm run build && ./start.sh`
