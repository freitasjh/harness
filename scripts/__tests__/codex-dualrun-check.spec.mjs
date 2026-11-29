import { describe, it, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { checkCodexDualRun, isForbiddenPath, REPO_ROOT } from "../check-codex-dualrun.mjs";
import { tempScope } from "../test-temp.mjs";

const TMP = tempScope({ label: "dualrun-check" });
afterEach(() => TMP.cleanup());
after(() => TMP.cleanup());

const APPROVED_HASHES = new Map([
  [".opencode/plugins/decision.js", "43a1a77d3284f1ca2cd5c7b7652fa99cff0e132ad9b9aa8042537766516be5f2"],
  [".opencode/plugins/lib/decision-adapter.mjs", "56673f750c6ba20bcb9706e86afaed6efc87483a4cc24d6665c9cecc685b4b9c"],
]);

// Contrato Discovery delegado em 2026-11-27: a exceção vale para o CONTEÚDO
// publicado, não para o caminho. O hash é lido do próprio artefato para que o
// teste prove escopo por conteúdo sem duplicar o literal do checker.
for (const rel of [
  ".agents/agents/product-manager/AGENT.md",
  ".agents/agents/engineer/AGENT.md",
]) {
  APPROVED_HASHES.set(rel, sha256(readFileSync(join(REPO_ROOT, rel))));
}

function sha256(content) {
  return createHash("sha256").update(content).digest("hex");
}

function fixture(rel, content) {
  const root = TMP.tmp();
  if (content !== null) {
    const file = join(root, rel);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  return root;
}

describe("ADR-003 DUALRUN-01 — verificação dual-run", () => {
  it("caminho opencode é proibido (exceto as exceções declaradas)", () => {
    assert.equal(isForbiddenPath(".opencode/plugins/gate.js"), false);
    assert.equal(isForbiddenPath(".opencode/plugins/lib/gate-core.mjs"), false);
    assert.equal(isForbiddenPath(".opencode/plugins/decision.js"), false);
    assert.equal(isForbiddenPath(".opencode/plugins/lib/decision-adapter.mjs"), false);
    assert.equal(isForbiddenPath(".opencode/plugins/__tests__/prompt-optimizer.spec.mjs"), false);
    assert.equal(isForbiddenPath(".opencode/plugins/outro.mjs"), true);
    assert.equal(isForbiddenPath("opencode.json"), true);
    assert.equal(isForbiddenPath(".agents/rules/always-on.md"), false);
    // drift externo aceito em .agents/skills/**; demais .agents/** seguem proibidos
    assert.equal(isForbiddenPath(".agents/skills/prompt-optimizer/SKILL.md"), false);
    assert.equal(isForbiddenPath(".agents/skills/brainstorming/scripts/helper.js"), false);
    assert.equal(isForbiddenPath(".agents/schemas/harness-report.schema.json"), false);
  });

  it("camada .codex é permitida", () => {
    assert.equal(isForbiddenPath(".codex/agents/architect.toml"), false);
    assert.equal(isForbiddenPath(".codex/config.toml"), false);
    assert.equal(isForbiddenPath(".codex/harness-state.json"), false);
  });

  it("adaptadores aprovados só são exceção quando o conteúdo casa com o hash", () => {
    for (const [rel, expected] of APPROVED_HASHES) {
      const source = readFileSync(join(REPO_ROOT, rel));
      assert.equal(sha256(source), expected, `hash aprovado mudou para ${rel}`);
      assert.equal(isForbiddenPath(rel, fixture(rel, source)), false);
      const changed = fixture(rel, `${source.toString("utf8")}\n// mutação\n`);
      assert.equal(isForbiddenPath(rel, changed), true, `${rel} alterado voltou a ser hit`);
      assert.equal(isForbiddenPath(rel, fixture(rel, null)), true, `${rel} ausente é hit`);
    }
  });

  it("contratos PM e engineer são exceção apenas no conteúdo delegado", () => {
    for (const rel of [
      ".agents/agents/product-manager/AGENT.md",
      ".agents/agents/engineer/AGENT.md",
    ]) {
      const source = readFileSync(join(REPO_ROOT, rel), "utf8");
      assert.equal(isForbiddenPath(rel), false, `${rel} deveria estar isento`);
      const mutated = fixture(rel, `${source}\n// mutação\n`);
      assert.equal(isForbiddenPath(rel, mutated), true, `${rel} alterado voltou a ser hit`);
      assert.equal(isForbiddenPath(rel, fixture(rel, null)), true, `${rel} ausente é hit`);
    }
  });

  it("exceções legadas continuam isentas mesmo com conteúdo diferente", () => {
    assert.equal(isForbiddenPath(".opencode/plugins/gate.js", fixture(".opencode/plugins/gate.js", "qualquer coisa")), false);
    assert.equal(isForbiddenPath(".opencode/plugins/lib/gate-core.mjs", fixture(".opencode/plugins/lib/gate-core.mjs", "qualquer coisa")), false);
    assert.equal(isForbiddenPath(".opencode/plugins/gate.js", fixture(".opencode/plugins/gate.js", null)), false);
  });

  it("diff de working tree não toca caminho opencode (exceto exceções declaradas)", () => {
    const result = checkCodexDualRun();
    assert.deepEqual(result.hits, [], JSON.stringify(result));
  });
});
