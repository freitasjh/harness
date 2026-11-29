// DL-08 — eval local de rótulos humanos para a camada de decisão (ADR-001 I13).
// O runner NÃO produz rótulos: a fixture abaixo é dados de teste determinísticos.
// Contrato provado aqui: ≥50 rótulos, held-out separado, precisão de rota auto
// no held-out, scorecards por reason_code/agente/skill e zero rede.
import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tempScope } from "../test-temp.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const RUNNER = join(ROOT, "scripts", "decision-eval.mjs");
const SCOPE = tempScope({ label: "decision-eval" });

afterEach(() => SCOPE.cleanup());

const REASON_CODES = [
  "picco-tag-absent",
  "agent-unknown",
  "protected-path-write",
  "hitl-pause-required",
];
const AGENTS = ["orchestrator", "backend-engineer", "qa-engineer"];
const SKILLS = ["harness-workflow", "harness-adr", "security-review"];
const ROUTES = ["auto", "review", "human"];

function makeLabels({ total = 50, heldOutEvery = 5, wrongAuto = 0 } = {}) {
  let flipped = 0;
  return Array.from({ length: total }, (_, i) => {
    const split = heldOutEvery > 0 && i % heldOutEvery === 0 ? "held-out" : "train";
    const expectedRoute = ROUTES[i % ROUTES.length];
    let observedRoute = expectedRoute;
    if (split === "held-out" && expectedRoute !== "auto" && flipped < wrongAuto) {
      observedRoute = "auto";
      flipped += 1;
    }
    return {
      id: `label-${String(i + 1).padStart(3, "0")}`,
      split,
      reason_code: REASON_CODES[i % REASON_CODES.length],
      agent: AGENTS[i % AGENTS.length],
      skill: SKILLS[i % SKILLS.length],
      expected_route: expectedRoute,
      observed_route: observedRoute,
    };
  });
}

function writeFixture(labels) {
  const dir = SCOPE.tmp();
  const labelsPath = join(dir, "labels.jsonl");
  const outPath = join(dir, "report.json");
  writeFileSync(labelsPath, `${labels.map((row) => JSON.stringify(row)).join("\n")}\n`);
  return { labelsPath, outPath };
}

function runEvalCli({ labelsPath, outPath, nodeArgs = [] }) {
  return spawnSync(
    process.execPath,
    [...nodeArgs, RUNNER, "--labels", labelsPath, "--out", outPath],
    { cwd: ROOT, encoding: "utf8" },
  );
}

describe("DL-08 — runner de eval da camada de decisão", () => {
  it("when50LabelsWithHeldOut_thenReportHasAutoPrecisionAndScorecards", () => {
    const { labelsPath, outPath } = writeFixture(makeLabels());
    const result = runEvalCli({ labelsPath, outPath });
    assert.equal(result.status, 0, result.stderr || result.stdout);

    const report = JSON.parse(readFileSync(outPath, "utf8"));
    assert.equal(report.thresholds.minimumLabels, 50);
    assert.equal(report.thresholds.minimumAutoPrecision, 0.95);
    assert.equal(report.status, "pass");
    assert.equal(report.labels, 50);
    assert.equal(report.split.train, 40);
    assert.equal(report.split.heldOut, 10);
    assert.equal(report.heldOut.total, 10);
    assert.equal(report.heldOut.autoPrecision, 1);
    assert.equal(typeof report.metrics.autoPrecision, "number");
    assert.equal(report.activeAllowed, true);
    assert.deepEqual(report.blockers, []);

    for (const code of REASON_CODES) {
      assert.ok(report.metrics.byReasonCode[code].count > 0, `contagem ausente: ${code}`);
      assert.equal(typeof report.metrics.byReasonCode[code].accuracy, "number");
    }
    for (const agent of AGENTS) {
      assert.ok(report.metrics.byAgent[agent].count > 0, `contagem ausente: ${agent}`);
    }
    for (const skill of SKILLS) {
      assert.ok(report.metrics.bySkill[skill].count > 0, `contagem ausente: ${skill}`);
    }
  });

  it("whenFewerThan50Labels_thenActiveIsBlocked", () => {
    const { labelsPath, outPath } = writeFixture(makeLabels({ total: 49 }));
    const result = runEvalCli({ labelsPath, outPath });
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, /insufficient-labels/);

    const report = JSON.parse(readFileSync(outPath, "utf8"));
    assert.equal(report.status, "fail");
    assert.equal(report.labels, 49);
    assert.equal(report.activeAllowed, false);
    assert.ok(report.blockers.includes("insufficient-labels"));
  });

  it("whenHeldOutIsMissing_thenActiveIsBlocked", () => {
    const { labelsPath, outPath } = writeFixture(makeLabels({ heldOutEvery: 0 }));
    const result = runEvalCli({ labelsPath, outPath });
    assert.equal(result.status, 1, result.stdout);

    const report = JSON.parse(readFileSync(outPath, "utf8"));
    assert.equal(report.split.heldOut, 0);
    assert.equal(report.activeAllowed, false);
    assert.ok(report.blockers.includes("missing-held-out"));
  });

  it("whenHeldOutAutoPrecisionBelowThreshold_thenActiveIsBlocked", () => {
    const { labelsPath, outPath } = writeFixture(makeLabels({ wrongAuto: 1 }));
    const result = runEvalCli({ labelsPath, outPath });
    assert.equal(result.status, 1, result.stdout);

    const report = JSON.parse(readFileSync(outPath, "utf8"));
    assert.equal(report.heldOut.autoPrecision, 0.8);
    assert.equal(report.activeAllowed, false);
    assert.ok(report.blockers.includes("held-out-auto-precision-below-threshold"));
  });

  it("whenNetworkIsForbidden_thenRunnerStillSucceedsWithoutFetch", () => {
    const dir = SCOPE.tmp();
    const preloadPath = join(dir, "no-network.mjs");
    writeFileSync(
      preloadPath,
      'globalThis.fetch = () => { throw new Error("network-forbidden"); };\n',
    );
    const { labelsPath, outPath } = writeFixture(makeLabels());
    const result = runEvalCli({ labelsPath, outPath, nodeArgs: ["--import", preloadPath] });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.doesNotMatch(result.stderr, /network-forbidden/);
    assert.doesNotMatch(
      readFileSync(RUNNER, "utf8"),
      /\bfetch\s*\(|node:http|node:https|node:net|node:dns|node:dgram|XMLHttpRequest/,
    );
  });

  it("whenLabelHasInvalidRoute_thenRunnerFailsClosedWithoutReport", () => {
    const rows = makeLabels();
    rows[0].observed_route = "turbo";
    const { labelsPath, outPath } = writeFixture(rows);
    const result = runEvalCli({ labelsPath, outPath });
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, /observed_route inválido/);
    assert.equal(existsSync(outPath), false);
  });
});
