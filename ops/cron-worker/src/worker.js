// Backup scheduler for SiinXu/agent-incidents.
// GitHub's own `schedule` trigger can be skipped when account billing
// blocks scheduled workflows, so this Worker dispatches Hourly ingest
// at :20 UTC. No AI. No incidental.site route.
//
// Secrets:
//   GH_DISPATCH_TOKEN  — token allowed to dispatch workflows on the repo
//   TRIGGER_SECRET     — protects the manual POST /run handler

const OWNER_REPO = "SiinXu/agent-incidents";
const WORKFLOW = "hourly-ingest.yml";
const REF = "main";
const API = `https://api.github.com/repos/${OWNER_REPO}/actions/workflows/${WORKFLOW}`;

function headers(token) {
  return {
    authorization: `Bearer ${token}`,
    accept: "application/vnd.github+json",
    "user-agent": "agent-incidents-cron",
    "x-github-api-version": "2022-11-28",
  };
}

async function dispatchIngest(env, source) {
  if (!env.GH_DISPATCH_TOKEN) {
    console.log("cron: no GH_DISPATCH_TOKEN, skip");
    return { ok: false, error: "missing-token" };
  }
  const h = headers(env.GH_DISPATCH_TOKEN);
  const list = await fetch(`${API}/runs?per_page=5`, { headers: h });
  if (!list.ok) {
    console.log("cron: list runs failed", list.status);
    return { ok: false, error: "list-failed", status: list.status };
  }
  const runs = (await list.json()).workflow_runs || [];
  const fresh = runs.find(
    (x) =>
      Date.now() - Date.parse(x.created_at) < 50 * 60000 ||
      x.status === "queued" ||
      x.status === "in_progress"
  );
  if (fresh) {
    console.log("cron: recent run exists, skip", fresh.id, fresh.event, fresh.created_at);
    return { ok: true, skipped: true, runId: fresh.id, event: fresh.event };
  }
  const d = await fetch(`${API}/dispatches`, {
    method: "POST",
    headers: { ...h, "content-type": "application/json" },
    body: JSON.stringify({ ref: REF, inputs: { source } }),
  });
  console.log("cron: dispatched ingest", d.status, "last run", runs[0] && runs[0].created_at);
  return { ok: d.status === 204, status: d.status, skipped: false };
}

function authorized(req, env) {
  const secret = env.TRIGGER_SECRET;
  if (!secret) return false;
  const got = req.headers.get("authorization") || "";
  const want = `Bearer ${secret}`;
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= got.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

export default {
  async scheduled(ev, env, ctx) {
    ctx.waitUntil(dispatchIngest(env, "worker-cron"));
  },
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "GET" && url.pathname === "/") {
      return new Response("agent-incidents-cron", { status: 200 });
    }
    if (req.method === "POST" && url.pathname === "/run") {
      if (!authorized(req, env)) {
        return new Response("unauthorized", { status: 401 });
      }
      const result = await dispatchIngest(env, "worker-manual");
      const status = result.ok ? 200 : 502;
      return Response.json(result, { status });
    }
    return new Response("not found", { status: 404 });
  },
};
