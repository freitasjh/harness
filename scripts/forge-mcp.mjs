/**
 * Adapter MCP uni — github-mcp-server + Atlassian Remote MCP
 * Primário MCP, fallback REST (forge-issues.mjs) para testes.
 * shortcut: adapter síncrono, sem retry/OAuth refresh; upgrade quando gateway exigir.
 */

// Configura os MCPs no projeto (exemplo para .codex/mcp.json ou opencode mcp)
export const MCP_PRESET = {
  github: {
    // https://github.com/github/github-mcp-server
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-github"],
    env: { GITHUB_PERSONAL_ACCESS_TOKEN: "${GITHUB_TOKEN}" },
  },
  atlassian: {
    // https://support.atlassian.com/atlassian-ai-gateway/docs/get-started-with-the-atlassian-remote-mcp-server/
    url: "https://mcp.atlassian.com",
    // auth via OAuth centralizado do gateway — sem PAT em env quando usar remote
  },
};

export function getMcpConfig(config) {
  const forge = config?.forge;
  if (!forge?.enabled) return { enabled: false };
  return {
    enabled: true,
    github: forge.mcp?.github ?? { preset: "github-mcp-server" },
    jira: forge.mcp?.jira ?? { preset: "atlassian-remote", host: forge.jira?.host },
  };
}

// Chamadas via MCP — o harness injeta `mcpCall(tool, args)` (stub em testes)
export async function createViaMcp({ title, body, jiraSummary }, { mcpCall, config }) {
  const gh = await mcpCall("github.create_issue", { owner: config.forge.github.owner, repo: config.forge.github.repo, title, body });
  const jira = await mcpCall("atlassian.createIssue", {
    host: config.forge.jira.host,
    projectKey: config.forge.jira.projectKey,
    summary: jiraSummary ?? title,
    description: body,
  });
  return { gh, jira };
}

export async function transitionViaMcp(jiraKey, transitionId, { mcpCall, config }) {
  return mcpCall("atlassian.transitionIssue", { issueKey: jiraKey, transitionId });
}
