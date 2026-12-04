/**
 * ADR-002 — commit/push/PR auditáveis (FORGE-03/04)
 * shortcut: valida trailer só por prefixo de protectedPaths, sem git diff real; upgrade usa git diff --name-only.
 */
import fs from "node:fs";

const PROTECTED_PREFIXES = [
  ".opencode/plugins/",
  ".agents/rules/",
  ".agents/schemas/",
  ".agents/agents/",
  ".github/workflows/",
  ".githooks/",
  ".codex/",
  "harness.config.json",
  "opencode.json",
];

export function touchesProtected(paths) {
  return paths.some((p) => PROTECTED_PREFIXES.some((pre) => p === pre || p.startsWith(pre)));
}

export function validateTrailer({ files, message }) {
  if (!touchesProtected(files)) return null;
  if (/Harness-Gate-Change:\s*\S+/.test(message)) return null;
  return "protected-path-write sem trailer Harness-Gate-Change: <nome>";
}

export async function createGithubPR({ title, body, head, base = "main" }, { fetch, config }) {
  const { github } = config.forge ?? {};
  if (!github?.owner || !github?.repo) throw new Error("forge.github ausente");
  const url = `https://api.github.com/repos/${github.owner}/${github.repo}/pulls`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GITHUB_TOKEN ?? ""}` },
    body: JSON.stringify({ title, body: `${body}\n\nCloses #${body.match(/#(\d+)/)?.[1] ?? ""}`.trim(), head, base }),
  });
  if (!res.ok) throw new Error(`github pr ${res.status}`);
  return res.json();
}

// ADR-003 — doctor
export function doctorForge({ config, env }) {
  const issues = [];
  if (!config?.forge?.enabled) return { ok: true, warnings: ["forge.enabled=false — sem rede"] };
  const cfgErr = !config.forge.github?.owner ? "forge.github.owner ausente" : !config.forge.jira?.host ? "forge.jira.host ausente" : null;
  if (cfgErr) issues.push(cfgErr);
  const envErr = !env.GITHUB_TOKEN ? "GITHUB_TOKEN ausente" : !env.JIRA_API_TOKEN ? "JIRA_API_TOKEN ausente" : null;
  if (envErr) issues.push(envErr);
  // nunca faz fetch
  return { ok: issues.length === 0, warnings: issues, checked: "forma+env sem rede" };
}
