import { describe, it, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempScope } from "../test-temp.mjs";
import { POLICY_VERSION, applyDecisionPolicy } from "../lib/decision-policy.mjs";
import { TELEMETRY_MAX_BYTES, buildDecisionEvent, persistDecisionTelemetry } from "../lib/decision-telemetry.mjs";

const TMP = tempScope({ label: "decision-telemetry" });
afterEach(() => TMP.cleanup());
after(() => TMP.cleanup());

const RESULT = applyDecisionPolicy({
  decision: {
    agent: "orchestrator",
    skill: "harness-workflow",
    phase: "P1_P2",
    route: "auto",
    abstain: false,
    prediction_set: ["orchestrator", "backend-engineer"],
    unbound: true,
    reason_codes: ["unbound"],
    policy_version: POLICY_VERSION,
  },
});

describe("DL-05 — evento decision_route", () => {
  it("whenDecisionValid_thenEventHasMetadataAndPayloadHash", () => {
    const event = buildDecisionEvent({ demand_id: "DL-05", correlationId: "corr-1" }, RESULT);
    assert.equal(event.event, "decision_route");
    assert.equal(event.route, "review");
    assert.deepEqual(event.reason_codes, ["unbound", "ambiguous-prediction-set"]);
    assert.equal(event.prediction_set_size, 2);
    assert.equal(event.policy_version, POLICY_VERSION);
    assert.match(event.payload_hash, /^[0-9a-f]{64}$/);
  });

  it("whenInputHasSecrets_thenNothingLeaksToJsonl", () => {
    const dir = TMP.tmp();
    const file = join(dir, "telemetry.jsonl");
    const event = buildDecisionEvent({
      demand_id: "DL-05",
      correlationId: "corr-2",
      session: "sessao-1",
      prompt: "prompt-muito-secreto",
      args: ["--token=segredo-args"],
      configPath: "/tmp/caminho/secreto-absoluto",
    }, RESULT);
    persistDecisionTelemetry(event, file);
    const raw = readFileSync(file, "utf8");
    for (const needle of ["prompt-muito-secreto", "segredo-args", "/tmp/caminho/secreto-absoluto"]) {
      assert.equal(raw.includes(needle), false, needle);
    }
    assert.equal(raw.includes("\"prompt\""), false);
    assert.equal(raw.includes("\"args\""), false);
    assert.deepEqual(JSON.parse(raw.trim()), event);
  });

  it("whenPersisting_thenJsonlStays0600", () => {
    const dir = TMP.tmp();
    const file = join(dir, "telemetry.jsonl");
    const event = buildDecisionEvent({ demand_id: "DL-05" }, RESULT);
    persistDecisionTelemetry(event, file);
    persistDecisionTelemetry(event, file);
    assert.equal(readFileSync(file, "utf8").trim().split("\n").length, 2);
    assert.equal(statSync(file).mode & 0o777, 0o600);
  });

  it("whenFileReachesRotationLimit_thenRotatesAndKeepsJsonl", () => {
    const dir = TMP.tmp();
    const file = join(dir, "telemetry.jsonl");
    writeFileSync(file, "x".repeat(TELEMETRY_MAX_BYTES));
    persistDecisionTelemetry(buildDecisionEvent({ demand_id: "DL-05" }, RESULT), file);
    assert.ok(readFileSync(`${file}.1`, "utf8").length > 0);
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8").trim()).event, "decision_route");
  });
});
