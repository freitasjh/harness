// laya-local-adapter.spec.mjs — contrato I3 do adaptador Python, com módulo
// `laya` falso em tmp: nenhuma rede, nenhum peso de modelo, nenhuma instalação.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { openSync, closeSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { tempScope } from "../test-temp.mjs";

const ADAPTER = fileURLToPath(new URL("../laya-local", import.meta.url));
const PAYLOAD = {
  demand_id: "smoke",
  agent_hint: "engineer",
  skill_hint: "harness/workflow",
  phase_hint: "P4",
  policy_version: "decision-v1",
  reason_codes: [],
};

// O módulo falso também barra estado com hint cru: `safeToken` rejeita a barra
// e devolve "unknown", nunca "harness/workflow".
const FAKE_OK = `
class Agent:
    def predict(self, state, questions):
        assert state["agent_hint"] == "engineer"
        assert state["skill_hint"] == "unknown"
        assert state["phase_hint"] == "P4"
        assert questions["route"]["type"] == "choice"
        return {"answers": {"route": {
            "choice": "auto", "route": "auto", "prediction_set": ["auto"],
            "abstain": False, "unbound": False,
            "route_reason": "conformal singleton",
        }}}
`;

const FAKE_INVALID = `
class Agent:
    def predict(self, state, questions):
        return {"answers": {"route": {
            "choice": "auto", "route": "turbo", "prediction_set": ["auto"],
            "abstain": "no", "unbound": False,
        }}}
`;

const FAKE_ERROR = `
class Agent:
    def __init__(self):
        raise RuntimeError("boom-segredo")
`;

function invoke(dir, input) {
  const inputPath = join(dir, "input.json");
  writeFileSync(inputPath, input);
  const fd = openSync(inputPath, "r");
  try {
    return spawnSync(ADAPTER, [], {
      stdio: [fd, "pipe", "pipe"],
      encoding: "utf8",
      env: { ...process.env, PYTHONPATH: dir },
      timeout: 5000,
    });
  } finally {
    closeSync(fd);
  }
}

function run(payload, { module = FAKE_OK, input } = {}) {
  const scope = tempScope({ label: "laya-local-adapter" });
  try {
    const dir = scope.tmp(module === null ? {} : { "laya.py": module });
    const result = invoke(dir, input ?? JSON.stringify(payload));
    assert.equal(result.status, 0, `stderr: ${result.stderr}`);
    const lines = result.stdout.trimEnd().split("\n");
    assert.equal(lines.length, 1, "stdout deve ter exatamente uma linha JSON");
    return { decision: JSON.parse(lines[0]), stdout: result.stdout };
  } finally {
    scope.cleanup();
  }
}

describe("scripts/laya-local — adaptador mínimo do SDK", () => {
  it("whenSDKRetornaDecisaoTipada_thenContractI3EhRespeitado", () => {
    const { decision, stdout } = run(PAYLOAD);
    assert.ok(statSync(ADAPTER).mode & 0o111, "adaptador precisa ser executável");
    assert.deepEqual(decision, {
      route: "auto",
      abstain: false,
      unbound: false,
      prediction_set: ["auto"],
      reason_codes: ["conformal-singleton"],
      agent: "engineer",
      skill: "unknown",
      phase: "P4",
      policy_version: "decision-v1",
    });
    assert.ok(!stdout.includes("harness/workflow"), "hint cru não pode vazar");
  });

  it("whenSDKRetornaDecisaoInvalida_thenFallbackFailClosedParaReview", () => {
    const { decision } = run(PAYLOAD, { module: FAKE_INVALID });
    assert.equal(decision.route, "review");
    assert.deepEqual(decision.prediction_set, []);
    assert.ok(decision.reason_codes.includes("decision-error"));
  });

  it("whenSDKFalha_thenFallbackNaoVazaMensagemNemPath", () => {
    const scope = tempScope({ label: "laya-local-error" });
    let result;
    try {
      const dir = scope.tmp({ "laya.py": FAKE_ERROR });
      result = invoke(dir, JSON.stringify(PAYLOAD));
    } finally {
      scope.cleanup();
    }
    assert.equal(result.status, 0, `stderr: ${result.stderr}`);
    const decision = JSON.parse(result.stdout.trimEnd());
    assert.equal(decision.route, "review");
    assert.ok(decision.reason_codes.includes("decision-error"));
    assert.ok(!result.stdout.includes("boom-segredo"));
    assert.ok(!result.stdout.includes("laya-local-error"));
  });

  it("whenInputInvalido_thenFallbackParaReviewSemChamarSDK", () => {
    const { decision } = run(null, { module: null, input: "{nao-json" });
    assert.equal(decision.route, "review");
    assert.ok(decision.reason_codes.includes("decision-input-invalid"));
    assert.equal(decision.agent, "unknown");
  });
});
