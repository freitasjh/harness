/**
 * Forge uni GH->Jira — ADR-001 minimal.
 * Pure functions, fetch injected, sem I/O de config aqui.
 * shortcut: sem retry/backoff, sem paginação; upgrade quando rate limit real.
 */
export function getForgeConfig(config) {
  const forge = config?.forge;
  if (!forge) return { enabled: false };
  if (forge.enabled !== true) return { enabled: false };
  if (!forge.github?.owner || !forge.github?.repo) return { enabled: false, error: "forge.github.owner/repo required" };
  if (!forge.jira?.host || !forge.jira?.projectKey) return { enabled: false, error: "forge.jira.host/projectKey required" };
  return { enabled: true, github: forge.github, jira: forge.jira };
}

export function validateForgeEnv(env) {
  if (!env.GITHUB_TOKEN) return "GITHUB_TOKEN ausente";
  if (!env.JIRA_API_TOKEN || !env.JIRA_EMAIL) return "JIRA_API_TOKEN/JIRA_EMAIL ausente";
  return null;
}

export async function createGithubIssue({ title, body }, { fetch, config }) {
  const { github } = getForgeConfig(config);
  const url = `https://api.github.com/repos/${github.owner}/${github.repo}/issues`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GITHUB_TOKEN ?? ""}` },
    body: JSON.stringify({ title, body }),
  });
  if (!res.ok) throw new Error(`github ${res.status}`);
  return res.json();
}

export async function createJiraIssue({ summary, description }, { fetch, config, env }) {
  const { jira } = getForgeConfig(config);
  const url = `https://${jira.host}/rest/api/3/issue`;
  const auth = Buffer.from(`${env.JIRA_EMAIL}:${env.JIRA_API_TOKEN}`).toString("base64");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Basic ${auth}` },
    body: JSON.stringify({
      fields: {
        project: { key: jira.projectKey },
        summary,
        description: { type: "doc", version: 1, content: [{ type: "paragraph", content: [{ type: "text", text: description }] }] },
        issuetype: { name: "Task" },
      },
    }),
  });
  if (!res.ok) throw new Error(`jira ${res.status}`);
  return res.json();
}

// Atualiza JIRA_BOARD.md: insere linha se não existir FORGE key

// FORGE-02 — transição board → Jira
export async function getJiraTransitions(jiraKey, { fetch, config, env }) {
  const { jira } = getForgeConfig(config);
  const url = `https://${jira.host}/rest/api/3/issue/${jiraKey}/transitions`;
  const auth = Buffer.from(`${env.JIRA_EMAIL}:${env.JIRA_API_TOKEN}`).toString("base64");
  const res = await fetch(url, { headers: { Authorization: `Basic ${auth}` } });
  if (!res.ok) throw new Error(`jira transitions ${res.status}`);
  return res.json();
}

export async function transitionJiraIssue(jiraKey, transitionId, { fetch, config, env }) {
  const { jira } = getForgeConfig(config);
  const url = `https://${jira.host}/rest/api/3/issue/${jiraKey}/transitions`;
  const auth = Buffer.from(`${env.JIRA_EMAIL}:${env.JIRA_API_TOKEN}`).toString("base64");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Basic ${auth}` },
    body: JSON.stringify({ transition: { id: transitionId } }),
  });
  if (!res.ok) throw new Error(`jira transition ${res.status}`);
  return true;
}

export function formatBoardLine({ key, summary, ghNum, jiraKey, status = "Todo" }) {
  return `| ${key} | ${summary} | RF-01 | P0 | Alto | — | ${ghNum ?? "—"} | ${jiraKey ?? "—"} | ${status} |`;
}
