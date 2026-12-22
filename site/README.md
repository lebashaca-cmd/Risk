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

1. Keep the Python server in `website/` running (its own Render service). It handles Discord sign-in and the dashboard API.
2. In that service, set `SITE_URL` to this site's address and add `https://<this-site>/api/auth/callback` as a redirect in the Discord Developer Portal.
3. Create this site from `site/render.yaml` (service `risk-web`). Set `DASHBOARD_BACKEND_URL` to the Python service's address **before the first build**; changing it later needs a redeploy.
4. Upload the updated `main.py` to the bot so `/status` includes the live avatar, name and counts. Without it the site shows Risk's built-in profile.
5. In `website/render.yaml`, `BOT_STATUS_URL` should be `https://6cmlijotbk.apps.bot-hosting.cloud/status`.
