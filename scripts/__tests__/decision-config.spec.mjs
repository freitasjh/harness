import { describe, it, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempScope } from "../test-temp.mjs";
import {
  DEFAULT_DECISION_LAYER,
  readBaselineGreen,
  readDecisionLayer,
  readEvalAllowed,
  resolveEffectiveMode,
} from "../lib/decision-config.mjs";

const TMP = tempScope({ label: "decision-config" });
afterEach(() => TMP.cleanup());
after(() => TMP.cleanup());

function configFile(config) {
  const dir = TMP.tmp();
  const file = join(dir, "harness.config.json");
  writeFileSync(file, JSON.stringify(config));
  return file;
}

const ALL_PREREQUISITES = {
  evalPassed: true,
  runtimeAvailable: true,
  policyVersionMatch: true,
  baselineGreen: true,
};

describe("DL-01 — config decisionLayer", () => {
  it("whenConfigHasNoBlock_thenModeDefaultsToOff", () => {
    const layer = readDecisionLayer(configFile({ version: 2 }));
    assert.deepEqual(layer, DEFAULT_DECISION_LAYER);
    assert.equal(layer.mode, "off");
  });

  it("whenModeIsInvalid_thenRejectsNamingTheField", () => {
    assert.throws(
      () => readDecisionLayer(configFile({ decisionLayer: { mode: "turbo" } })),
      /decisionLayer\.mode/,
    );
  });

  it("whenActiveLacksEval_thenEffectiveModeDegradesToShadow", () => {
    const layer = readDecisionLayer(configFile({ decisionLayer: { mode: "active" } }));
    assert.deepEqual(
      resolveEffectiveMode(layer, { ...ALL_PREREQUISITES, evalPassed: false }),
      { mode: "shadow", reasonCodes: ["decision-degraded"] },
    );
  });

  it("whenActiveHasAllPrerequisites_thenEffectiveModeIsActive", () => {
    const layer = readDecisionLayer(configFile({ decisionLayer: { mode: "active" } }));
    assert.deepEqual(resolveEffectiveMode(layer, ALL_PREREQUISITES), {
      mode: "active",
      reasonCodes: [],
    });
  });

  it("whenConfigHasUnknownKeys_thenWhitelistDropsThem", () => {
    const secret = "token-sensivel-abc123";
    const layer = readDecisionLayer(configFile({
      decisionLayer: {
        mode: "shadow",
        prompt: secret,
        args: ["--token", secret],
        configPath: "/tmp/segredo",
      },
    }));
    assert.deepEqual(Object.keys(layer).sort(), Object.keys(DEFAULT_DECISION_LAYER).sort());
    assert.equal(JSON.stringify(layer).includes(secret), false);
    assert.equal(JSON.stringify(layer).includes("/tmp/segredo"), false);
  });

  it("whenConfiguredOff_thenEffectiveModeNeverExceedsOff", () => {
    assert.equal(resolveEffectiveMode({ mode: "off" }, ALL_PREREQUISITES).mode, "off");
  });

  it("whenEvalReportAllowsActive_thenEvalPassed", () => {
    const dir = TMP.tmp();
    mkdirSync(join(dir, "harness"), { recursive: true });
    writeFileSync(join(dir, "harness", "eval.json"), JSON.stringify({ activeAllowed: true }));
    assert.equal(readEvalAllowed(dir, "harness/eval.json"), true);
  });

  it("whenEvalReportBlocksOrIsMissing_thenEvalPassedIsFalse", () => {
    const dir = TMP.tmp();
    mkdirSync(join(dir, "harness"), { recursive: true });
    writeFileSync(join(dir, "harness", "eval.json"), JSON.stringify({ activeAllowed: false }));
    assert.equal(readEvalAllowed(dir, "harness/eval.json"), false);
    assert.equal(readEvalAllowed(dir, "harness/missing.json"), false);
    assert.equal(readEvalAllowed(dir, "../fora.json"), false);
  });

  it("whenLocalStateIsGreen_thenBaselineGreen", () => {
    const dir = TMP.tmp();
    writeFileSync(join(dir, "workflow-state.json"), JSON.stringify({
      harness_status: "passed",
      code_review_status: "passed",
    }));
    assert.equal(readBaselineGreen(dir), true);
  });

  it("whenLocalStateIsMissingOrRed_thenBaselineGreenIsFalse", () => {
    const dir = TMP.tmp();
    assert.equal(readBaselineGreen(dir), false);
    writeFileSync(join(dir, "workflow-state.json"), JSON.stringify({
      harness_status: "passed",
      code_review_status: "failed",
    }));
    assert.equal(readBaselineGreen(dir), false);
  });
});
