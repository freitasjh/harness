import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getForgeConfig, validateForgeEnv, formatBoardLine } from "../forge-issues.mjs";

describe("FORGE — config e issues uni", () => {
  it("disabled quando sem forge", () => {
    assert.equal(getForgeConfig({}).enabled, false);
    assert.equal(getForgeConfig({ forge: { enabled: false } }).enabled, false);
  });
  it("enabled quando completo", () => {
    const c = getForgeConfig({ forge: { enabled: true, github: { owner: "a", repo: "b" }, jira: { host: "x.atlassian.net", projectKey: "HARN" } } });
    assert.equal(c.enabled, true);
  });
  it("incompleto retorna disabled", () => {
    const c = getForgeConfig({ forge: { enabled: true, github: { owner: "a" }, jira: {} } });
    assert.equal(c.enabled, false);
  });
  it("validate env", () => {
    assert.ok(validateForgeEnv({}));
    assert.equal(validateForgeEnv({ GITHUB_TOKEN: "t", JIRA_API_TOKEN: "j", JIRA_EMAIL: "e@x" }), null);
  });
  it("format board line", () => {
    const line = formatBoardLine({ key: "FORGE-01", summary: "Criar issue", ghNum: 123, jiraKey: "HARN-1" });
    assert.ok(line.includes("FORGE-01") && line.includes("123") && line.includes("HARN-1"));
  });
  it("create fetches shape — mock", async () => {
    const { createGithubIssue, createJiraIssue } = await import("../forge-issues.mjs");
    const fakeFetch = async (url, opts) => ({ ok: true, json: async () => ({ id: 1, url, body: JSON.parse(opts.body) }) });
    const cfg = { forge: { enabled: true, github: { owner: "o", repo: "r" }, jira: { host: "x.atlassian.net", projectKey: "HARN" } } };
    const gh = await createGithubIssue({ title: "t", body: "b" }, { fetch: fakeFetch, config: cfg });
    assert.equal(gh.body.title, "t");
    const jira = await createJiraIssue({ summary: "s", description: "d" }, { fetch: fakeFetch, config: cfg, env: { JIRA_EMAIL: "e@x", JIRA_API_TOKEN: "tok" } });
    assert.equal(jira.body.fields.summary, "s");
  });
  it("FORGE-02 transition mock", async () => {
    const { getJiraTransitions, transitionJiraIssue } = await import("../forge-issues.mjs");
    const cfg = { forge: { enabled: true, github: { owner: "o", repo: "r" }, jira: { host: "x.atlassian.net", projectKey: "HARN" } } };
    const env = { JIRA_EMAIL: "e@x", JIRA_API_TOKEN: "tok" };
    const fakeFetch = async (url, opts) => {
      if (url.includes("/transitions") && (!opts || opts.method !== "POST")) {
        return { ok: true, json: async () => ({ transitions: [{ id: "31", name: "Done" }] }) };
      }
      if (opts?.method === "POST") return { ok: true, json: async () => ({}) };
      return { ok: false, status: 404 };
    };
    const tr = await getJiraTransitions("HARN-1", { fetch: fakeFetch, config: cfg, env });
    assert.ok(tr.transitions.some((x) => x.id === "31"));
    const ok = await transitionJiraIssue("HARN-1", "31", { fetch: fakeFetch, config: cfg, env });
    assert.equal(ok, true);
  });
});
