import { describe, it, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { tempScope } from "../test-temp.mjs";
import { checkCodexInventory, countAgents, countRules, countSkills, countInventoryRows, REPO_ROOT } from "../check-codex-inventory.mjs";

const TMP = tempScope({ label: "codex-inventory" });
afterEach(() => TMP.cleanup());
after(() => TMP.cleanup());

describe("IC-01 — inventário de superfícies (7) + contagens", () => {
  it("repo real: 7 linhas de inventário", () => {
    assert.equal(countInventoryRows(REPO_ROOT), 7);
  });

  it("repo real: agentes=11, regras=8, skills=41", () => {
    assert.equal(countAgents(REPO_ROOT), 11);
    assert.equal(countRules(REPO_ROOT), 8);
    assert.equal(countSkills(REPO_ROOT), 41);
  });

  it("checkCodexInventory ok no repo real", () => {
    const res = checkCodexInventory(REPO_ROOT);
    assert.equal(res.ok, true, res.problems.join("; "));
    assert.deepEqual(res.counts.agents, 11);
  });

  it("inventário parcial reprova", async () => {
    const root = TMP.tmp({
      ".spec/prd/prd-codex-port/ADRs/ADR-001-inventario-contrato/ADR.md": "# ADR\n\nSem tabela\n",
      "opencode.json": JSON.stringify({ agent: { orchestrator: {} } }),
    });
    // create rules/skills minimal dirs
    const { mkdirSync, writeFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    mkdirSync(join(root, ".agents", "rules"), { recursive: true });
    mkdirSync(join(root, ".agents", "skills", "s"), { recursive: true });
    writeFileSync(join(root, ".agents", "rules", "r.md"), "x");
    const res = checkCodexInventory(root);
    assert.equal(res.ok, false);
    assert.ok(res.problems.some((p) => /inventário|Superfície opencode|agentes|skills/.test(p)));
  });

  it("skill própria publicada no Claude e referenciada pelo PM nos três hosts", () => {
    const source = readFileSync(join(REPO_ROOT, ".agents/skills/product-discovery-prd/SKILL.md"), "utf8");
    const published = readFileSync(join(REPO_ROOT, ".claude/skills/product-discovery-prd/SKILL.md"), "utf8");
    assert.equal(published, source, "corpo da skill divergiu na publicação Claude");
    for (const rel of [
      ".agents/agents/product-manager/AGENT.md",
      ".codex/agents/product-manager.toml",
      ".claude/agents/product-manager.md",
    ]) {
      const text = readFileSync(join(REPO_ROOT, rel), "utf8");
      assert.match(text, /product-discovery-prd/, `${rel} sem referência da skill`);
      assert.equal((text.match(/^- C\d+\. /gm) ?? []).length, 9, `${rel} perdeu critério behavioral`);
    }
    const claudePm = readFileSync(join(REPO_ROOT, ".claude/agents/product-manager.md"), "utf8");
    assert.match(claudePm, /^  - product-discovery-prd$/m, "frontmatter Claude sem a skill");
  });
});
