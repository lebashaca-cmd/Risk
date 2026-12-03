// Hands a data request to the Python server (website/), which saves it, rate-limits it and tells the bot owner.
const backend = (process.env.DASHBOARD_BACKEND_URL || "").trim().replace(/\/+$/, "");

const FIELDS = ["kind", "user_id", "server_id", "reach", "details", "website", "cf-turnstile-response"] as const;

export async function POST(req: Request) {
  if (!backend) return Response.json({ error: "Requests aren't switched on yet. Use the support server for now." }, { status: 503 });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "That request couldn't be read." }, { status: 400 });
  }
  const form = new URLSearchParams();
  for (const key of FIELDS) form.set(key, String(body[key] ?? "").slice(0, 600));
  const origin = req.headers.get("origin") || new URL(req.url).origin;
  let res: Response;
  try {
    res = await fetch(`${backend}/data-deletion`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Origin: origin,
        "X-Forwarded-For": req.headers.get("x-forwarded-for") ?? "",
      },
      body: form,
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return Response.json({ error: "We couldn't reach the server that records requests. Try again later or use the support server." }, { status: 503 });
  }
  const text = await res.text();
  if (res.ok) {
    const ref = /DEL-[0-9A-F]{8}/.exec(text)?.[0];
    return Response.json({ reference: ref ?? "DEL-00000000" });
  }
  const msg = /class="form-error"[^>]*>([^<]+)</.exec(text)?.[1]?.replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"');
  return Response.json({ error: msg ?? "That didn't go through. Try again later." }, { status: res.status === 429 ? 429 : 400 });
}
