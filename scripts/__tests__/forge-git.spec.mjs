import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { touchesProtected, validateTrailer, createGithubPR, doctorForge } from "../forge-git.mjs";

describe("FORGE-03/04/05 — git/pr/doctor", () => {
  it("touchesProtected", () => {
    assert.equal(touchesProtected([".agents/rules/x.md"]), true);
    assert.equal(touchesProtected(["scripts/x.mjs"]), false);
  });
  it("validateTrailer exige trailer quando protegido", () => {
    assert.ok(validateTrailer({ files: [".agents/rules/x.md"], message: "fix" }));
    assert.equal(validateTrailer({ files: [".agents/rules/x.md"], message: "fix\n\nHarness-Gate-Change: joao" }), null);
    assert.equal(validateTrailer({ files: ["scripts/x.mjs"], message: "fix" }), null);
  });
  it("create PR mock inclui Closes", async () => {
    const fakeFetch = async (url, opts) => ({ ok: true, json: async () => JSON.parse(opts.body) });
    const cfg = { forge: { github: { owner: "o", repo: "r" } } };
    const pr = await createGithubPR({ title: "feat", body: "desc #123", head: "feat/x" }, { fetch: fakeFetch, config: cfg });
    assert.equal(pr.title, "feat");
    assert.ok(pr.body.includes("Closes #123"));
  });
  it("doctor sem rede", () => {
    assert.equal(doctorForge({ config: {}, env: {} }).ok, true);
    const r = doctorForge({ config: { forge: { enabled: true, github: {}, jira: {} } }, env: {} });
    assert.equal(r.ok, false);
    assert.equal(r.checked, "forma+env sem rede");
  });
});
