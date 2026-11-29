import { test, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { checkCodexDualRun, isForbiddenPath, REPO_ROOT } from "../check-codex-dualrun.mjs";
import { tempScope } from "../test-temp.mjs";

const TMP = tempScope({ label: "dualrun-real" });
afterEach(() => TMP.cleanup());
after(() => TMP.cleanup());

test("dual-run: paths proibidos não aparecem no diff", () => {
  const r = checkCodexDualRun();
  assert.equal(r.ok, true, `hits: ${r.hits.join(", ")}`);
});

test("isForbiddenPath: .opencode/, opencode.json, .agents/", () => {
  assert.equal(isForbiddenPath(".opencode/plugins/gate.js"), false);
  assert.equal(isForbiddenPath(".opencode/plugins/lib/gate-core.mjs"), false);
  assert.equal(isForbiddenPath(".opencode/plugins/decision.js"), false);
  assert.equal(isForbiddenPath(".opencode/plugins/lib/decision-adapter.mjs"), false);
  assert.equal(isForbiddenPath("opencode.json"), true);
  assert.equal(isForbiddenPath(".agents/rules/always-on.md"), false);
  assert.equal(isForbiddenPath(".agents/skills/prompt-optimizer/SKILL.md"), false);
  assert.equal(isForbiddenPath("scripts/foo.mjs"), false);
  assert.equal(isForbiddenPath(".spec/prd/x/PRD.md"), false);
});

test("dual-run: alterar adaptador aprovado volta a gerar hit", () => {
  for (const rel of [".opencode/plugins/decision.js", ".opencode/plugins/lib/decision-adapter.mjs"]) {
    const root = TMP.tmp();
    const file = join(root, rel);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${readFileSync(join(REPO_ROOT, rel), "utf8")}\n// review-fix\n`);
    assert.equal(isForbiddenPath(rel, root), true, `${rel} alterado deveria ser hit`);
  }
});

test("dual-run: contratos PM/engineer isentos por hash, não por caminho", () => {
  for (const rel of [
    ".agents/agents/product-manager/AGENT.md",
    ".agents/agents/engineer/AGENT.md",
  ]) {
    const source = readFileSync(join(REPO_ROOT, rel), "utf8");
    const hash = createHash("sha256").update(source).digest("hex");
    assert.equal(isForbiddenPath(rel), false, `${rel} (${hash}) deveria estar isento`);
    const root = TMP.tmp();
    const file = join(root, rel);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${source}\n// review-fix\n`);
    assert.equal(isForbiddenPath(rel, root), true, `${rel} alterado deveria ser hit`);
  }
});
