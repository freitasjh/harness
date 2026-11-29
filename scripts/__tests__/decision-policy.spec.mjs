import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { POLICY_VERSION, applyDecisionPolicy } from "../lib/decision-policy.mjs";

const CONTRACT_KEYS = [
  "abstain", "agent", "mode", "phase", "policy_version", "prediction_set",
  "reason_codes", "route", "skill", "unbound",
].sort();

const CLEAN_DECISION = {
  agent: "orchestrator",
  skill: "harness-workflow",
  phase: "P1_P2",
  route: "auto",
  abstain: false,
  prediction_set: ["orchestrator"],
  unbound: false,
  reason_codes: ["ambiguous-agent"],
  policy_version: POLICY_VERSION,
};

describe("DL-03 — política de rota e falha segura", () => {
  it("whenAbstain_thenRouteReview", () => {
    const result = applyDecisionPolicy({ decision: { ...CLEAN_DECISION, abstain: true } });
    assert.equal(result.route, "review");
    assert.ok(result.reason_codes.includes("decision-abstain"));
    assert.deepEqual(Object.keys(result).sort(), CONTRACT_KEYS);
  });

  it("whenPredictionSetHasMultipleEntries_thenRouteReview", () => {
    const result = applyDecisionPolicy({
      decision: { ...CLEAN_DECISION, prediction_set: ["orchestrator", "backend-engineer"] },
    });
    assert.equal(result.route, "review");
    assert.ok(result.reason_codes.includes("ambiguous-prediction-set"));
  });

  it("whenUnboundAlone_thenRouteIsUnchanged", () => {
    const result = applyDecisionPolicy({ decision: { ...CLEAN_DECISION, unbound: true }, mode: "active" });
    assert.equal(result.route, "auto");
    assert.ok(result.reason_codes.includes("unbound"));
  });

  it("whenShadow_thenRouteIsAlwaysReview", () => {
    const result = applyDecisionPolicy({ decision: CLEAN_DECISION, mode: "shadow" });
    assert.equal(result.route, "review");
    assert.ok(result.reason_codes.includes("decision-shadow"));
  });

  it("whenGateDenied_thenRouteNeverAuto", () => {
    const result = applyDecisionPolicy({ decision: CLEAN_DECISION, gateDenied: true });
    assert.equal(result.route, "review");
    assert.ok(result.reason_codes.includes("gate-denied"));
  });

  it("whenRuntimeFails_thenReviewWithReasonCode", () => {
    for (const [errorCode, reason] of [
      ["decision-timeout", "decision-timeout"],
      ["decision-input-invalid", "decision-input-invalid"],
      ["decision-error", "decision-error"],
      ["decision-off", "decision-off"],
    ]) {
      const result = applyDecisionPolicy({ decision: CLEAN_DECISION, errorCode });
      assert.equal(result.route, "review", errorCode);
      assert.ok(result.reason_codes.includes(reason), errorCode);
    }
  });

  it("whenPolicyVersionDiverges_thenReviewWithPolicyMismatch", () => {
    const result = applyDecisionPolicy({
      decision: { ...CLEAN_DECISION, policy_version: "decision-v2" },
      expectedPolicyVersion: POLICY_VERSION,
    });
    assert.equal(result.route, "review");
    assert.ok(result.reason_codes.includes("policy-mismatch"));
    assert.equal(result.policy_version, POLICY_VERSION);
  });

  it("whenPreviousRouteIsHuman_thenEscalationNeverLowers", () => {
    const result = applyDecisionPolicy({ decision: CLEAN_DECISION, mode: "active", previousRoute: "human" });
    assert.equal(result.route, "human");
  });

  it("whenProviderAddsConfidenceAndPrompt_thenOutputIsWhitelisted", () => {
    const result = applyDecisionPolicy({
      decision: {
        ...CLEAN_DECISION,
        confidence: 0.99,
        prompt: "segredo-do-prompt",
        args: ["--senha=abc"],
        agent: "/tmp/segredo",
        reason_codes: ["ok", "senha=abc", "x".repeat(200)],
      },
    });
    assert.equal(JSON.stringify(result).includes("segredo-do-prompt"), false);
    assert.equal(JSON.stringify(result).includes("--senha=abc"), false);
    assert.equal(JSON.stringify(result).includes("/tmp/segredo"), false);
    assert.equal(result.agent, "unknown");
    assert.equal("confidence" in result, false);
    for (const code of result.reason_codes) assert.match(code, /^[a-z][a-z0-9-]{0,63}$/);
  });

  it("whenDegraded_thenReasonCodeMarksShadowWithoutRaisingAutonomy", () => {
    const result = applyDecisionPolicy({ decision: CLEAN_DECISION, mode: "shadow", degraded: true });
    assert.equal(result.mode, "shadow");
    assert.ok(result.reason_codes.includes("decision-degraded"));
    assert.equal(result.route, "review");
    assert.ok(result.reason_codes.includes("decision-shadow"));
  });
});
