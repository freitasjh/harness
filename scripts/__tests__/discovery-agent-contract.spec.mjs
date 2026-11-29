// Contrato Discovery (escolha A, 2026-11-27): AGENT.md é SSoT; Codex e Claude
// publicam o MESMO corpo. O teste é estrutural — não há runner de LLM na suite.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isForbiddenPath } from "../check-codex-dualrun.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const norm = (text) => text.trim();
const ROLES = ["product-manager", "engineer", "orchestrator"];

function source(role) {
  return read(`.agents/agents/${role}/AGENT.md`);
}

function publishedCodex(role) {
  const match = read(`.codex/agents/${role}.toml`).match(
    /^developer_instructions\s*=\s*'''\n([\s\S]*?)'''\s*$/m,
  );
  assert.ok(match, `${role}: developer_instructions ausente ou com delimitador inesperado`);
  return match[1];
}

function publishedClaude(role) {
  const match = read(`.claude/agents/${role}.md`).match(
    /^---\n([\s\S]*?)\n---\n([\s\S]*)$/,
  );
  assert.ok(match, `${role}: frontmatter ausente`);
  return { frontmatter: match[1], body: match[2] };
}

function criteria(text) {
  return [...text.matchAll(/^- C(\d+)\. /gm)].map((m) => Number(m[1]));
}

function assertMarkers(text, markers, role) {
  for (const marker of markers) {
    assert.ok(
      typeof marker === "string" ? text.includes(marker) : marker.test(text),
      `${role}: marcador ausente — ${marker}`,
    );
  }
}

describe("Discovery — contratos comportamentais (SSoT AGENT.md)", () => {
  it("when PM contract is read_then ownership, evidence and stop rules are explicit", () => {
    const text = source("product-manager");
    assertMarkers(text, [
      "PRD.md",
      "§16",
      "no máximo 3 perguntas E1/E2",
      "ledger de premissas",
      "path:linha",
      "URL + data",
      "critério de refutação",
      "Dado/Quando/Então",
      "prioridade",
      "origem",
      "baseline",
      "fonte",
      "janela",
      "meta",
      "dono",
      "sem §16",
      "product-discovery-prd",
      "G1..G7",
      "check-prd",
    ], "product-manager");
    assert.deepEqual(criteria(text), [1, 2, 3, 4, 5, 6, 7, 8, 9], "product-manager: critérios sequenciais alterados");
    assert.match(text, /C1\. Carrego `product-discovery-prd` antes de escrever PRD/, "product-manager: C1 sem discovery");
  });

  it("when engineer contract is read_then parecer anexo replaces co-assinatura", () => {
    const text = source("engineer");
    assertMarkers(text, [
      "RESEARCH.md",
      ".agents/rules/deepsearch.md",
      "≥2 alternativas",
      "spike",
      "timebox",
      "risco",
      "custo",
      "reversibilidade",
      "parecer técnico anexo",
      "status",
      "viabilidade",
      "premissas",
      "HITL",
      "Não edito PRD.md, ADR.md, SPEC.md ou TASKS.md",
      "não aprovo",
    ], "engineer");
    assert.doesNotMatch(text, /co-assina/i, "engineer não co-assina mais");
  });

  it("when orchestrator is read_then it routes PM/engineer ownership without approval field", () => {
    const text = source("orchestrator");
    assertMarkers(text, [
      "dono de `PRD.md`",
      "§16",
      "dono de `RESEARCH.md`",
      "parecer técnico anexo",
      "não aprova",
      "<delivery>",
      "product-discovery-prd",
      "G1..G7",
      "check-prd",
    ], "orchestrator");
    assert.doesNotMatch(text, /co-assina/i, "orchestrator não delega co-assinatura");
    assert.match(text, /C6\. Em P0 carrego `product-discovery-prd`/, "orchestrator: P0 sem skill de discovery");
  });

  it("when any role is read_then it has 1..10 numbered criteria", () => {
    for (const role of ROLES) {
      const ids = criteria(source(role));
      assert.ok(ids.length >= 1 && ids.length <= 10, `${role}: ${ids.length} critérios`);
      assert.deepEqual(ids, ids.map((_, i) => i + 1), `${role}: critérios não sequenciais`);
    }
  });

  it("when skill harness-prd is read_then it assigns PRD and RESEARCH to distinct owners", () => {
    const text = read(".agents/skills/harness-prd/SKILL.md");
    assertMarkers(text, [
      "product-manager",
      "PRD.md",
      "engineer",
      "RESEARCH.md",
      "parecer técnico anexo",
      "§16",
      "contrato de artefato/gate",
      "G1..G7",
      "check-prd",
    ], "harness-prd");
    assert.doesNotMatch(text, /dona de PRD\.md e RESEARCH\.md/i);
  });

  it("when P0 workflow is read_then product-discovery-prd is loaded before PRD delegation", () => {
    const text = read(".agents/skills/harness-workflow/SKILL.md");
    assert.match(text, /P0 Discovery[^\n]*product-discovery-prd[^\n]*antes de delegar/m, "P0 não carrega a skill antes de delegar");
    assert.match(text, /check-prd/, "P0 não checa o PRD");
  });

  it("when canonical skills are published to Claude_then bytes match", () => {
    for (const name of ["harness-workflow", "harness-prd"]) {
      assert.equal(
        read(`.claude/skills/${name}/SKILL.md`),
        read(`.agents/skills/${name}/SKILL.md`),
        `${name}: divergência .claude`,
      );
    }
  });

  it("when PM or orchestrator changes_then dual-run exception becomes a hit", () => {
    for (const rel of [
      ".agents/agents/product-manager/AGENT.md",
      ".agents/agents/orchestrator/AGENT.md",
    ]) {
      const source = read(rel);
      assert.equal(isForbiddenPath(rel), false, `${rel}: hash aprovado divergente`);
      const root = fs.mkdtempSync(path.join(os.tmpdir(), "discovery-dualrun-"));
      try {
        const file = path.join(root, rel);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, `${source}\n// mutação\n`);
        assert.equal(isForbiddenPath(rel, root), true, `${rel}: mutação deveria virar hit`);
      } finally {
        fs.rmSync(root, { recursive: true, force: true });
      }
    }
  });

  it("when published to either host_then the body matches AGENT.md byte for byte", () => {
    for (const role of ROLES) {
      const expected = norm(source(role));
      assert.equal(norm(publishedCodex(role)), expected, `${role}: divergência .codex`);
      const claude = publishedClaude(role);
      assert.equal(norm(claude.body), expected, `${role}: divergência .claude`);
    }
  });

  it("when published to Claude_then frontmatter keys are preserved", () => {
    const expected = {
      "product-manager": ["name", "description", "tools", "permissionMode", "skills"],
      engineer: ["name", "description", "tools", "permissionMode", "skills"],
      orchestrator: ["name", "description", "tools", "permissionMode", "initialPrompt", "skills"],
    };
    for (const role of ROLES) {
      const keys = publishedClaude(role).frontmatter
        .split("\n")
        .filter((line) => /^[a-zA-Z]+:/.test(line))
        .map((line) => line.split(":")[0]);
      assert.deepEqual(keys, expected[role], `${role}: frontmatter alterado`);
    }
  });

  it("when contracts are published_then no approval field is invented", () => {
    for (const role of ROLES) {
      const texts = [source(role), publishedCodex(role), publishedClaude(role).body];
      for (const text of texts) {
        assert.doesNotMatch(text, /approval[_-]?status|aprovado_por|co-assina/i, `${role}: campo de aprovação inventado`);
      }
    }
  });
});
