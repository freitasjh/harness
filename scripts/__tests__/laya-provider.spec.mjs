import { describe, it, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tempScope } from "../test-temp.mjs";
import { POLICY_VERSION } from "../lib/decision-policy.mjs";
import {
  buildLayaPayload,
  hashDecisionPayload,
  predictLaya,
  resolveLayaExecutable,
} from "../lib/laya-provider.mjs";

const SOURCE = join(dirname(fileURLToPath(import.meta.url)), "..", "lib", "laya-provider.mjs");
const TMP = tempScope({ label: "laya-provider" });
afterEach(() => TMP.cleanup());
after(() => TMP.cleanup());

const TYPED_DECISION = {
  agent: "orchestrator",
  skill: "harness-workflow",
  phase: "P1_P2",
  route: "auto",
  abstain: false,
  prediction_set: ["orchestrator"],
  unbound: false,
  reason_codes: [],
  policy_version: POLICY_VERSION,
};

describe("DL-04 — provider local Laya", () => {
  it("whenRunnerReturnsTypedDecision_thenPayloadIsWhitelisted", async () => {
    let seen;
    const runner = async (payload) => { seen = payload; return TYPED_DECISION; };
    const result = await predictLaya({
      demand_id: "DL-04",
      policy_version: POLICY_VERSION,
      prompt: "senha-super-secreta",
      args: ["--token=abc"],
      configPath: "/tmp/prompt-secreto",
    }, { runner, timeoutMs: 1500 });
    assert.deepEqual(result, { decision: TYPED_DECISION });
    assert.deepEqual(Object.keys(seen).sort(), [
      "agent_hint", "demand_id", "phase_hint", "policy_version", "reason_codes", "skill_hint",
    ]);
    assert.equal(JSON.stringify(seen).includes("senha-super-secreta"), false);
    assert.equal(JSON.stringify(seen).includes("--token=abc"), false);
    assert.equal(JSON.stringify(seen).includes("/tmp/prompt-secreto"), false);
  });

  it("whenRuntimeUnavailable_thenReturnsErrorCodeWithoutNetwork", async () => {
    const runner = async () => { throw Object.assign(new Error("runtime ausente"), { code: "decision-unavailable" }); };
    const result = await predictLaya({ demand_id: "DL-04" }, { runner });
    assert.equal(result.errorCode, "decision-error");
    assert.equal(readFileSync(SOURCE, "utf8").match(/\bfetch\s*\(|https?:\/\//), null);
  });

  it("whenRunnerTimesOut_thenReturnsTimeout", async () => {
    const runner = async () => { throw Object.assign(new Error("timeout"), { code: "decision-timeout" }); };
    const result = await predictLaya({ demand_id: "DL-04" }, { runner });
    assert.equal(result.errorCode, "decision-timeout");
  });

  it("whenPayloadIsLong_thenStringsAreTruncated", () => {
    const payload = buildLayaPayload({ demand_id: "x".repeat(500), reason_codes: ["y".repeat(500)] });
    assert.ok(payload.demand_id.length <= 80);
    assert.ok(payload.reason_codes[0].length <= 80);
    assert.equal(hashDecisionPayload(payload).length, 64);
    assert.equal(hashDecisionPayload(payload), hashDecisionPayload(buildLayaPayload({ demand_id: payload.demand_id, reason_codes: payload.reason_codes })));
  });

  it("whenResponseIsUntyped_thenReturnsDecisionError", async () => {
    const runner = async () => ({ route: "auto", confidence: 0.99 });
    const result = await predictLaya({ demand_id: "DL-04" }, { runner });
    assert.equal(result.errorCode, "decision-error");
    assert.equal("confidence" in result, false);
  });

  it("whenPathHasExecutable_thenResolverReturnsAbsolutePath", () => {
    const bin = TMP.tmp();
    const executable = join(bin, "laya-local");
    writeFileSync(executable, "#!/bin/sh\nexit 0\n");
    chmodSync(executable, 0o755);
    const pathEnv = [join(bin, "vazio"), bin].join(delimiter);
    assert.equal(resolveLayaExecutable(pathEnv), executable);
    assert.equal(isAbsolute(resolveLayaExecutable(pathEnv)), true);
    assert.equal(resolveLayaExecutable(""), null);
  });

  it("whenDefaultRunnerIsUsed_thenSpawnReceivesAbsoluteExecutableAndSamePath", async () => {
    const bin = TMP.tmp();
    const executable = join(bin, "laya-local");
    writeFileSync(executable, "#!/bin/sh\nexit 0\n");
    chmodSync(executable, 0o755);
    const calls = [];
    const spawn = (command, args, options) => {
      calls.push({ command, args, options });
      return { status: 0, stdout: JSON.stringify(TYPED_DECISION), error: null };
    };
    const result = await predictLaya({ demand_id: "DL-04" }, { pathEnv: bin, spawn });
    assert.deepEqual(result, { decision: TYPED_DECISION });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].command, executable);
    assert.ok(isAbsolute(calls[0].command));
    assert.equal(calls[0].options.env.PATH, bin);
  });
});
