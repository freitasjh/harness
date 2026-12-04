import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getMcpConfig, createViaMcp, transitionViaMcp } from "../forge-mcp.mjs";

describe("FORGE-MCP — adapter", () => {
  it("disabled quando forge off", () => {
    assert.equal(getMcpConfig({}).enabled, false);
  });
  it("enabled com forge", () => {
    const c = getMcpConfig({ forge: { enabled: true, github: { owner: "o", repo: "r" }, jira: { host: "x.atlassian.net", projectKey: "H" } } });
    assert.equal(c.enabled, true);
  });
  it("createViaMcp chama dois tools", async () => {
    const calls = [];
    const mcpCall = async (tool, args) => { calls.push(tool); return { tool, args }; };
    const cfg = { forge: { enabled: true, github: { owner: "o", repo: "r" }, jira: { host: "x.atlassian.net", projectKey: "H" } } };
    const r = await createViaMcp({ title: "t", body: "b" }, { mcpCall, config: cfg });
    assert.equal(calls[0], "github.create_issue");
    assert.equal(calls[1], "atlassian.createIssue");
    assert.ok(r.gh && r.jira);
  });
  it("transitionViaMcp", async () => {
    const mcpCall = async (tool, args) => ({ tool, args });
    const cfg = { forge: { enabled: true, github: { owner: "o", repo: "r" }, jira: { host: "x", projectKey: "H" } } };
    const r = await transitionViaMcp("H-1", "31", { mcpCall, config: cfg });
    assert.equal(r.tool, "atlassian.transitionIssue");
  });
});
