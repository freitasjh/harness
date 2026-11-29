// DL-07 — doctor por modo (ADR-001 I8/I9). Somente leitura: off ignora o bloco,
// shadow avisa sem virar FAIL, active falha com runtime/eval/policy inválidos.
// A disponibilidade do runtime é simulada pelo mesmo `laya-local` executável
// que o provider resolve; a pasta é injetada no doctor, sem env kill switch.
import { describe, it, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runInit, runDoctor } from "../harness-sync.mjs";
import { resolveLayaExecutable } from "../lib/laya-provider.mjs";
import { tempScope } from "../test-temp.mjs";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SYNC = join(REPO_ROOT, "scripts", "harness-sync.mjs");
const CONFIG = "harness.config.json";
const MANIFEST = ".harness-manifest.json";

const TMP = tempScope({ label: "decision-doctor" });
afterEach(() => TMP.cleanup());
after(() => TMP.cleanup());

const VALID_EVAL = Object.freeze({
  version: 1,
  status: "pass",
  labels: 50,
  activeAllowed: true,
  blockers: [],
  split: { train: 25, heldOut: 25 },
});

function newTarget() {
  const target = TMP.tmp();
  const lines = [];
  const code = runInit(target, {
    frontend: "react",
    suite: "node --test",
    log: (line) => lines.push(String(line)),
  });
  assert.equal(code, 0, lines.join("\n"));
  return target;
}

function setDecisionLayer(target, decisionLayer) {
  const configPath = join(target, CONFIG);
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  writeFileSync(configPath, `${JSON.stringify({ ...config, decisionLayer }, null, 2)}\n`);
}

function addEvalReport(target, report = VALID_EVAL, rel = "harness/decision-layer-eval.json") {
  const file = join(target, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(report));
}

function providerPathFor(runtime) {
  const bin = TMP.tmp();
  if (runtime !== false) {
    const provider = join(bin, "laya-local");
    writeFileSync(provider, "#!/bin/sh\nexit 0\n");
    chmodSync(provider, runtime === "nonexec" ? 0o644 : 0o755);
  }
  return bin;
}

function doctor(target, { runtime = true } = {}) {
  const lines = [];
  const code = runDoctor(target, {
    frontend: "react",
    pathEnv: providerPathFor(runtime),
    log: (line) => lines.push(String(line)),
  });
  return { code, out: lines.join("\n") };
}

describe("DL-07 — doctor por modo", () => {
  it("off ignora um bloco inválido sem WARN nem FAIL de decisão", () => {
    const target = newTarget();
    setDecisionLayer(target, { mode: "off", policyVersion: null, evalReport: null });

    const res = doctor(target, { runtime: false });
    assert.equal(res.code, 0, res.out);
    assert.doesNotMatch(res.out, /decisionLayer|policyVersion|evalReport|runtime/);
  });

  it("config sem bloco é off por default", () => {
    const target = newTarget();
    const res = doctor(target, { runtime: false });
    assert.equal(res.code, 0, res.out);
    assert.doesNotMatch(res.out, /decisionLayer|policyVersion|evalReport|runtime/);
  });

  it("shadow sem runtime e sem eval WARN, sem FAIL e sem escrita", () => {
    const target = newTarget();
    setDecisionLayer(target, { mode: "shadow", policyVersion: "decision-v1" });
    const configPath = join(target, CONFIG);
    const manifestPath = join(target, MANIFEST);
    const before = [configPath, manifestPath].map((p) => readFileSync(p, "utf8"));

    const res = doctor(target, { runtime: false });
    assert.equal(res.code, 0, res.out);
    assert.match(res.out, /WARN decisionLayer: runtime/);
    assert.match(res.out, /WARN decisionLayer: evalReport/);
    assert.doesNotMatch(res.out, /FAIL decisionLayer/);
    assert.deepEqual([configPath, manifestPath].map((p) => readFileSync(p, "utf8")), before);
  });

  it("shadow com runtime e eval disponíveis passa sem WARN de decisão", () => {
    const target = newTarget();
    setDecisionLayer(target, {
      mode: "shadow",
      policyVersion: "decision-v1",
      evalReport: "harness/decision-layer-eval.json",
    });
    addEvalReport(target);

    const res = doctor(target, { runtime: true });
    assert.equal(res.code, 0, res.out);
    assert.doesNotMatch(res.out, /WARN decisionLayer|FAIL decisionLayer/);
  });

  it("active sem runtime e sem eval falha nomeando os campos", () => {
    const target = newTarget();
    setDecisionLayer(target, { mode: "active", policyVersion: "decision-v1" });

    const res = doctor(target, { runtime: false });
    assert.equal(res.code, 1, res.out);
    assert.match(res.out, /FAIL decisionLayer\.runtime/);
    assert.match(res.out, /FAIL decisionLayer\.evalReport/);
    assert.equal(existsSync(join(target, "harness", "decision-layer-eval.json")), false);
  });

  it("active com policyVersion divergente falha mesmo com runtime e eval", () => {
    const target = newTarget();
    setDecisionLayer(target, {
      mode: "active",
      policyVersion: "decision-v9",
      evalReport: "harness/decision-layer-eval.json",
    });
    addEvalReport(target);

    const res = doctor(target, { runtime: true });
    assert.equal(res.code, 1, res.out);
    assert.match(res.out, /FAIL decisionLayer\.policyVersion/);
    assert.doesNotMatch(res.out, /FAIL decisionLayer\.runtime|FAIL decisionLayer\.evalReport/);
  });

  it("active com runtime, eval e policy válidos passa", () => {
    const target = newTarget();
    setDecisionLayer(target, {
      mode: "active",
      policyVersion: "decision-v1",
      evalReport: "harness/decision-layer-eval.json",
    });
    addEvalReport(target);

    const res = doctor(target, { runtime: true });
    assert.equal(res.code, 0, res.out);
    assert.doesNotMatch(res.out, /decisionLayer/);
  });

  it("active com arquivo de eval existente mas sem activeAllowed falha", () => {
    const target = newTarget();
    setDecisionLayer(target, {
      mode: "active",
      policyVersion: "decision-v1",
      evalReport: "harness/decision-layer-eval.json",
    });
    addEvalReport(target, { status: "pass", labels: 50 });

    const res = doctor(target, { runtime: true });
    assert.equal(res.code, 1, res.out);
    assert.match(res.out, /FAIL decisionLayer\.evalReport.*activeAllowed/);
  });

  it("active com blockers não vazios falha nomeando o blocker", () => {
    const target = newTarget();
    setDecisionLayer(target, {
      mode: "active",
      policyVersion: "decision-v1",
      evalReport: "harness/decision-layer-eval.json",
    });
    addEvalReport(target, { ...VALID_EVAL, blockers: ["insufficient-labels"] });

    const res = doctor(target, { runtime: true });
    assert.equal(res.code, 1, res.out);
    assert.match(res.out, /FAIL decisionLayer\.evalReport.*insufficient-labels/);
  });

  it("active com status fail e activeAllowed incoerente falha", () => {
    const target = newTarget();
    setDecisionLayer(target, {
      mode: "active",
      policyVersion: "decision-v1",
      evalReport: "harness/decision-layer-eval.json",
    });
    addEvalReport(target, { ...VALID_EVAL, status: "fail" });

    const res = doctor(target, { runtime: true });
    assert.equal(res.code, 1, res.out);
    assert.match(res.out, /FAIL decisionLayer\.evalReport.*status/);
  });

  it("active com menos de 50 rótulos falha mesmo com activeAllowed true", () => {
    const target = newTarget();
    setDecisionLayer(target, {
      mode: "active",
      policyVersion: "decision-v1",
      evalReport: "harness/decision-layer-eval.json",
    });
    addEvalReport(target, { ...VALID_EVAL, labels: 49 });

    const res = doctor(target, { runtime: true });
    assert.equal(res.code, 1, res.out);
    assert.match(res.out, /FAIL decisionLayer\.evalReport.*labels/);
  });

  it("active com laya-local presente mas inexequível falha", () => {
    const target = newTarget();
    setDecisionLayer(target, {
      mode: "active",
      policyVersion: "decision-v1",
      evalReport: "harness/decision-layer-eval.json",
    });
    addEvalReport(target);

    const res = doctor(target, { runtime: "nonexec" });
    assert.equal(res.code, 1, res.out);
    assert.match(res.out, /FAIL decisionLayer\.runtime/);
  });

  it("shadow com eval inválido WARN, sem FAIL", () => {
    const target = newTarget();
    setDecisionLayer(target, {
      mode: "shadow",
      policyVersion: "decision-v1",
      evalReport: "harness/decision-layer-eval.json",
    });
    addEvalReport(target, { status: "pass", labels: 50 });

    const res = doctor(target, { runtime: false });
    assert.equal(res.code, 0, res.out);
    assert.match(res.out, /WARN decisionLayer: evalReport.*activeAllowed/);
    assert.doesNotMatch(res.out, /FAIL decisionLayer/);
  });

  it("enum inválido é rejeitado com o nome do campo", () => {
    const target = newTarget();
    setDecisionLayer(target, { mode: "turbo" });

    const res = doctor(target, { runtime: true });
    assert.equal(res.code, 1, res.out);
    assert.match(res.out, /FAIL decisionLayer\.mode.*turbo/);
  });

  it("doctor não consulta variável de ambiente para desligar a validação", () => {
    const source = readFileSync(SYNC, "utf8");
    assert.doesNotMatch(source, /process\.env\.(DECISION|LAYA|HARNESS_DECISION)/);
  });

  it("usa o mesmo resolvedor local de runtime do provider", () => {
    const pathEnv = providerPathFor(true);
    const executable = resolveLayaExecutable(pathEnv);
    assert.ok(executable, "provider não resolveu o executável falso");

    const target = newTarget();
    setDecisionLayer(target, {
      mode: "active",
      policyVersion: "decision-v1",
      evalReport: "harness/decision-layer-eval.json",
    });
    addEvalReport(target);
    const lines = [];
    const code = runDoctor(target, {
      frontend: "react",
      pathEnv,
      log: (line) => lines.push(String(line)),
    });
    assert.equal(code, 0, lines.join("\n"));
    assert.match(readFileSync(SYNC, "utf8"), /resolveLayaExecutable\(/);
  });
});
