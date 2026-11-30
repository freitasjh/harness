// P1 (2026-11-27): adr-authoring é detalhe de conteúdo sob harness-adr.
// O teste é estrutural e de forma: gates A1..A9 continuam semânticos.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isForbiddenPath } from "../check-codex-dualrun.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const norm = (text) => text.trim();
const CHECK_ADR = ".agents/skills/adr-authoring/scripts/check-adr.mjs";

function markers(text, expected, label) {
  for (const item of expected) {
    assert.ok(
      typeof item === "string" ? text.includes(item) : item.test(text),
      `${label}: marcador ausente — ${item}`,
    );
  }
}

function numbered(text, prefix) {
  return [...text.matchAll(new RegExp(`^- ${prefix}(\\d+)\\. `, "gm"))].map((m) => Number(m[1]));
}

function publishedCodex(role) {
  const match = read(`.codex/agents/${role}.toml`).match(
    /^developer_instructions\s*=\s*'''\n([\s\S]*?)'''\s*$/m,
  );
  assert.ok(match, `${role}: developer_instructions ausente`);
  return match[1];
}

function publishedClaude(role) {
  const match = read(`.claude/agents/${role}.md`).match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  assert.ok(match, `${role}: frontmatter ausente`);
  return { frontmatter: match[1], body: match[2] };
}

function skillFiles(dir) {
  const walk = (base, rel = "") =>
    fs.readdirSync(path.join(dir, base), { withFileTypes: true }).flatMap((entry) => {
      const child = path.join(base, entry.name);
      return entry.isDirectory() ? walk(child, child) : [child];
    });
  return walk("").sort();
}

describe("P1 — adr-authoring integrado sob harness-adr", () => {
  it("when architect contract is read_then ten sequential criteria cover the ADR chain", () => {
    const text = read(".agents/agents/architect/AGENT.md");
    markers(text, [
      "§16",
      "RF-nn",
      "RESEARCH.md",
      "parecer técnico anexo",
      "deepsearch.md",
      "Uma decisão por ADR",
      "≥2 opções",
      "Decision Drivers",
      "consequência ruim",
      "confidence",
      "depende-de",
      "Interface congelada",
      "confirmação executável",
      "proposed",
      "superseded-by",
      "ADR-INDEX.md",
      "Não escrevo `SPEC.md`, `TASKS.md`",
      "branch",
      "commit",
      /sem\s+auto-aprovação/i,
    ], "architect");
    assert.deepEqual(numbered(text, "A"), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], "architect: critérios A1..A10");
  });

  it("when orchestrator routes P1_then adr-authoring is loaded without moving ADR ownership", () => {
    const text = read(".agents/agents/orchestrator/AGENT.md");
    markers(text, [
      "adr-authoring",
      "harness-adr",
      "§16",
      "RESEARCH.md",
      "parecer técnico anexo",
      "Dona de `ADR.md`",
      /C7\. Em P1 carrego `adr-authoring`/,
    ], "orchestrator");
    assert.doesNotMatch(text, /Dona de `ADR\.md` pelo orchestrator/i);
  });

  it("when decision route is published_then the three prompts keep it advisory", () => {
    const prompts = [
      ["canonical", read(".agents/agents/orchestrator/AGENT.md")],
      ["codex", publishedCodex("orchestrator")],
      ["claude", publishedClaude("orchestrator").body],
    ];
    for (const [label, text] of prompts) {
      markers(text, [
        /^- C3\.1\. Após PICCO válido/m,
        "PICCO válido",
        "`spawn_agent`/`task`",
        "`decisionLayer.mode != off`",
        "`demand_id`",
        "`agent_hint`",
        "`skill_hint`",
        "`phase_hint`",
        "`policy_version`",
        "`reason_codes`",
        "node scripts/harness-decide.mjs",
        "`agent`/`skill`/`phase`/`route`",
        "`route=review`",
        "`route=human`",
        "antes de delegar",
        "`route=auto`",
        "`shadow`",
        "`off`",
        "PICCO, gate, HITL, âncora B e write-access continuam soberanos",
        "`route` não autoriza escrita, ciclo, commit, PR ou gate",
      ], label);
      assert.doesNotMatch(text, /`route=auto`[^.\n]*(autoriza|satisfaz|substitui|libera)/i, `${label}: rota como autorização`);
    }
  });

  it("when workflow and harness-adr are read_then P1 names adr-authoring without swapping owner", () => {
    const workflow = read(".agents/skills/harness-workflow/SKILL.md");
    assert.match(workflow, /P1 Planning[^\n]*adr-authoring[^\n]*antes de delegar/m, "P1 não carrega adr-authoring");
    const adr = read(".agents/skills/harness-adr/SKILL.md");
    markers(adr, [
      "adr-authoring",
      "Dona de ADR-INDEX.md e ADR.md",
      /detalhe de conte[uú]do/,
      "proposed",
      "todo",
      "check-adr",
      "forma",
    ], "harness-adr");
  });

  it("when adr-authoring is read_then handoff, template and mapping follow the harness", () => {
    const skill = read(".agents/skills/adr-authoring/SKILL.md");
    markers(skill, [
      ".agents/skills/product-discovery-prd/assets/adr-handoff.md",
      "§16",
      "Interface congelada",
      "todo",
      "A1..A9",
      /semântico/,
      "check-adr.mjs",
      "não edita",
      "ADR aceito",
    ], "adr-authoring");
    const template = read(".agents/skills/adr-authoring/assets/adr-template.md");
    markers(template, ["status: proposed", "Interface congelada", "superseded-by", "§16"], "template");
    const mapping = read(".agents/skills/adr-authoring/references/handoff-mapping.md");
    markers(mapping, [
      "product-discovery-prd/assets/adr-handoff.md",
      "§16",
      "Interface congelada",
      "Parecer técnico do engineer",
      /proposed[^\n]*todo/m,
      "A1..A9",
      "check-adr",
      "não edita",
    ], "handoff-mapping");
    const fixture = read(".agents/skills/adr-authoring/fixtures/02-adr-valido.md");
    markers(fixture, ["Interface congelada", "§16"], "fixture válido");
  });

  it("when check-adr runs_then fixtures keep their expected verdicts", () => {
    const cases = [
      ["02-adr-valido.md", true],
      ["03-sem-alternativas.md", false],
      ["04-aceito-sem-aprovacao.md", false],
    ];
    for (const [name, valid] of cases) {
      const file = path.join(ROOT, ".agents/skills/adr-authoring/fixtures", name);
      const run = spawnSync(process.execPath, [path.join(ROOT, CHECK_ADR), file], { encoding: "utf8" });
      assert.equal(run.status === 0, valid, `${name}: veredito inesperado — ${run.stdout}${run.stderr}`);
    }
  });

  it("when engineer opinion bridge is read_then all six fields are required", () => {
    const handoff = read(".agents/skills/product-discovery-prd/assets/adr-handoff.md");
    markers(handoff, [
      /^-\s+Status:/im,
      /^-\s+Viabilidade:/im,
      /^-\s+Riscos:/im,
      /^-\s+Premissas e HITL:/im,
      /^-\s+Fontes:/im,
      /^-\s+Reversibilidade:/im,
      "§16",
      "Parecer técnico do engineer",
    ], "adr-handoff");
  });

  it("when board skill is read_then it is a read-only lens", () => {
    const text = read(".agents/skills/sdd-architecture-board/SKILL.md");
    markers(text, ["read-only", "lente", "delta proposto", "SPEC.md", "sdd-compiler", "Não escrevo"], "board");
    assert.doesNotMatch(text, /Gerar\/Atualizar `AGENTS\.md`/);
    assert.doesNotMatch(text, /Atualizar `AGENTS\.md` e `\.agents\/rules\/`/);
  });

  it("when contracts are published_then bodies and skills are byte-identical", () => {
    for (const role of ["architect", "orchestrator"]) {
      const expected = norm(read(`.agents/agents/${role}/AGENT.md`));
      assert.equal(norm(publishedCodex(role)), expected, `${role}: divergência .codex`);
      assert.equal(norm(publishedClaude(role).body), expected, `${role}: divergência .claude`);
    }
    const keys = {
      architect: ["name", "description", "tools", "permissionMode", "skills"],
      orchestrator: ["name", "description", "tools", "permissionMode", "initialPrompt", "skills"],
    };
    for (const role of Object.keys(keys)) {
      const found = publishedClaude(role).frontmatter
        .split("\n")
        .filter((line) => /^[a-zA-Z]+:/.test(line))
        .map((line) => line.split(":")[0]);
      assert.deepEqual(found, keys[role], `${role}: frontmatter Claude alterado`);
    }
    for (const name of [
      "adr-authoring",
      "harness-adr",
      "harness-workflow",
      "product-discovery-prd",
      "sdd-architecture-board",
    ]) {
      const canonical = skillFiles(path.join(ROOT, ".agents/skills", name));
      assert.deepEqual(
        canonical,
        skillFiles(path.join(ROOT, ".claude/skills", name)),
        `${name}: conjunto de arquivos divergente`,
      );
      for (const rel of canonical) {
        assert.equal(
          read(`.agents/skills/${name}/${rel}`),
          read(`.claude/skills/${name}/${rel}`),
          `${name}/${rel}: divergência de bytes`,
        );
      }
    }
  });

  it("when protected contracts change_then dual-run hashes match the published bytes", () => {
    for (const role of ["architect", "orchestrator"]) {
      const rel = `.agents/agents/${role}/AGENT.md`;
      assert.equal(isForbiddenPath(rel), false, `${rel}: hash aprovado divergente`);
      const root = fs.mkdtempSync(path.join(os.tmpdir(), "p1-dualrun-"));
      try {
        const file = path.join(root, rel);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, `${read(rel)}\n// mutação\n`);
        assert.equal(isForbiddenPath(rel, root), true, `${rel}: mutação deveria virar hit`);
      } finally {
        fs.rmSync(root, { recursive: true, force: true });
      }
    }
  });
});
