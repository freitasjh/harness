import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, "..");

const FORBIDDEN = [
  /^\.opencode\//,
  /^opencode\.json$/,
  /^\.agents\//,
];

const ALLOWED_EXCEPTIONS = new Set([
  ".opencode/plugins/gate.js",
  ".opencode/plugins/lib/gate-core.mjs",
  // drift externo aceito pelo owner 2026-11-24 — delegação explícita deste
  // ciclo para alinhar o contrato executável ao SKILL v4.
  ".opencode/plugins/__tests__/prompt-optimizer.spec.mjs",
  ".opencode/plugins/__tests__/apply-patch-command.spec.mjs",
  ".opencode/plugins/__tests__/contraprove-counts.spec.mjs",
  ".opencode/plugins/__tests__/config-loader.spec.mjs",
  ".opencode/plugins/__tests__/agent-identity.spec.mjs",
  ".opencode/plugins/__tests__/gate-telemetry.spec.mjs",
  ".opencode/plugins/__tests__/v2-shims.spec.mjs",
  ".opencode/plugins/__tests__/opencode-v2-adapter.spec.mjs",
  ".opencode/plugins/__tests__/matrix-v1v2-parity.spec.mjs",
  ".opencode/plugins/__tests__/matrix-no-leak.spec.mjs",
  ".opencode/plugins/__tests__/matrix-gate-absent.spec.mjs",
  ".opencode/plugins/__tests__/gate.spec.mjs",
  ".opencode/commands/harness-migrate.md",
  ".agents/agents/code-reviewer/PROMPT.md",
  ".agents/agents/qa-engineer/AGENT.md",
  ".agents/agents/security-engineer/AGENT.md",
  ".agents/rules/deepsearch.md",
  ".agents/schemas/harness-report.schema.json",
  ".agents/rules/always-on.md",
  ".agents/rules/gate-contract.md",
  ".agents/rules/harness-config.md",
  ".agents/rules/prd-adr-pipeline.md",
  ".agents/rules/workflow-rules.md",
  ".agents/rules/workflow.md",
]);

// ADR-001 de prd-laya-decision-layer: a isenção vale SÓ para este conteúdo
// congelado. Qualquer diff posterior nos dois adaptadores volta a ser hit;
// o hash, não o comentário, é o escopo da aprovação.
const HASHED_EXCEPTIONS = new Map([
  [".opencode/plugins/decision.js", "43a1a77d3284f1ca2cd5c7b7652fa99cff0e132ad9b9aa8042537766516be5f2"],
  [".opencode/plugins/lib/decision-adapter.mjs", "56673f750c6ba20bcb9706e86afaed6efc87483a4cc24d6665c9cecc685b4b9c"],
  // Contrato Discovery (2026-11-27): a isenção vale SÓ para o conteúdo publicado
  // de PM; engineer segue na escolha A anterior e orchestrator foi republicado
  // no contrato P1 abaixo. Mutação volta a ser hit até nova delegação.
  [".agents/agents/product-manager/AGENT.md", "1747b446bff4e45d2b965bd6e3f507ae54586e40b3ab7eb73020b1aefda5e579"],
  // Contrato P1 (2026-11-27): architect passa a ter critérios observáveis e o
  // orchestrator roteia adr-authoring sob harness-adr. A isenção cobre SÓ estes
  // bytes publicados nos três hosts; qualquer mutação volta a ser hit.
  [".agents/agents/architect/AGENT.md", "7630ffafc310b6e0c45e5e7038471b9f88ae1385efd96a1236bfa409c4ebf4d8"],
  [".agents/agents/orchestrator/AGENT.md", "f1881602d3b9c7b5b27dfe41f553810b493d89f8909e60ea6f53ee9ca410f450"],
  [".agents/agents/engineer/AGENT.md", "6564d9304c6416ed6c42c3fc01fae02717f80873001b2cf5a61a05f7ada377ef"],
]);

export function isForbiddenPath(p, root = REPO_ROOT) {
  const n = p.replace(/\\/g, "/");
  if (HASHED_EXCEPTIONS.has(n)) {
    try {
      const content = readFileSync(path.join(root, n));
      if (createHash("sha256").update(content).digest("hex") === HASHED_EXCEPTIONS.get(n)) return false;
    } catch {
      // arquivo ausente/ilegível não é exceção: fail-closed
    }
    return FORBIDDEN.some((re) => re.test(n));
  }
  if (ALLOWED_EXCEPTIONS.has(n)) return false;
  // drift externo aceito pelo owner 2026-11-24 — pacote de skills é baseline.
  // Demais caminhos .agents/** (rules, schemas, agents) seguem proibidos.
  if (n.startsWith(".agents/skills/")) return false;
  return FORBIDDEN.some((re) => re.test(n));
}

export function collectChangedPaths(root = REPO_ROOT) {
  const opts = { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] };
  let tracked = [];
  let untracked = [];
  try {
    tracked = execSync("git diff --name-only HEAD", opts).split(/\r?\n/).filter(Boolean);
  } catch {
    tracked = [];
  }
  try {
    untracked = execSync("git ls-files --others --exclude-standard", opts).split(/\r?\n/).filter(Boolean);
  } catch {
    untracked = [];
  }
  return [...new Set([...tracked, ...untracked])];
}

export function checkCodexDualRun(root = REPO_ROOT) {
  const changed = collectChangedPaths(root);
  const hits = changed.filter((p) => isForbiddenPath(p, root));
  return { ok: hits.length === 0, hits, checked: changed.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = checkCodexDualRun();
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.ok ? 0 : 1;
}
