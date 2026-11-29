import { describe, it, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { tempScope } from "../test-temp.mjs";
import { POLICY_VERSION } from "../lib/decision-policy.mjs";
import {
  decide,
  main,
  DEFAULT_ROOT_DIR,
  DEFAULT_CONFIG_PATH,
  DEFAULT_TELEMETRY_PATH,
} from "../harness-decide.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT = join(ROOT, "scripts", "harness-decide.mjs");
const TMP = tempScope({ label: "harness-decide" });
afterEach(() => TMP.cleanup());
after(() => TMP.cleanup());

function setup(mode = "shadow", { evidence = false } = {}) {
  const dir = TMP.tmp();
  const configPath = join(dir, "harness.config.json");
  const telemetryPath = join(dir, "telemetry.jsonl");
  writeFileSync(configPath, JSON.stringify({
    version: 2,
    decisionLayer: { mode, policyVersion: POLICY_VERSION, provider: "laya-local" },
  }));
  let pathEnv = "";
  if (evidence) {
    mkdirSync(join(dir, "harness"), { recursive: true });
    writeFileSync(join(dir, "harness", "decision-layer-eval.json"), JSON.stringify({
      activeAllowed: true,
      status: "pass",
      labels: 50,
    }));
    writeFileSync(join(dir, "workflow-state.json"), JSON.stringify({
      harness_status: "passed",
      code_review_status: "passed",
    }));
    const bin = join(dir, "bin");
    mkdirSync(bin, { recursive: true });
    const executable = join(bin, "laya-local");
    writeFileSync(executable, "#!/bin/sh\nexit 0\n");
    chmodSync(executable, 0o755);
    pathEnv = bin;
  }
  return { configPath, telemetryPath, rootDir: dir, pathEnv };
}

function decideWith(input, paths, overrides = {}) {
  return decide(input, {
    configPath: paths.configPath,
    telemetryPath: paths.telemetryPath,
    rootDir: paths.rootDir,
    pathEnv: paths.pathEnv,
    ...overrides,
  });
}

function typedDecision() {
  return {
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
}

function spyProvider(decision = typedDecision()) {
  const calls = [];
  const predict = async (payload, options) => { calls.push({ payload, options }); return { decision }; };
  return { calls, predict };
}

async function runCli(input, { configPath, telemetryPath }, extra = {}) {
  let out = "";
  const result = await main({
    argv: [SCRIPT, "--config", configPath, "--telemetry", telemetryPath],
    stdin: Readable.from([input]),
    stdout: { write: (chunk) => { out += chunk; return true; } },
    ...extra,
  });
  return { result, out };
}

describe("DL-02 — comando harness-decide", () => {
  it("whenDefaultsAreRead_thenTheyPointToRepoRootAndConfigExists", () => {
    assert.equal(DEFAULT_ROOT_DIR, ROOT);
    assert.equal(DEFAULT_CONFIG_PATH, join(ROOT, "harness.config.json"));
    assert.equal(DEFAULT_TELEMETRY_PATH, join(ROOT, ".codex", "harness-telemetry.jsonl"));
    assert.equal(existsSync(DEFAULT_CONFIG_PATH), true);
  });

  it("whenConfigPathIsOmitted_thenDecisionReadsRootConfig", async () => {
    const telemetryPath = join(TMP.tmp(), "telemetry.jsonl");
    const input = typedDecision();
    const actual = await decide(input, { telemetryPath, pathEnv: "" });
    const expected = await decide(input, { configPath: DEFAULT_CONFIG_PATH, telemetryPath, pathEnv: "" });
    assert.deepEqual(actual, expected);
    assert.equal(actual.reason_codes.includes("decision-error"), false);
  });

  it("whenScriptIsExecuted_thenEntrypointWritesFullDecisionContract", () => {
    const probe = spawnSync(process.execPath, [SCRIPT], {
      input: JSON.stringify({ demand_id: "DL-02", policy_version: POLICY_VERSION }),
      env: {},
      cwd: ROOT,
      encoding: "utf8",
    });
    assert.equal(probe.error ?? null, null);
    assert.equal(probe.status, 0);
    assert.equal(probe.stderr, "");
    assert.notEqual(probe.stdout.trim(), "");
    const result = JSON.parse(probe.stdout);
    for (const key of [
      "agent", "skill", "phase", "route", "abstain", "prediction_set",
      "unbound", "reason_codes", "policy_version",
    ]) assert.ok(key in result, key);
    assert.ok(Array.isArray(result.reason_codes));
    assert.equal(result.reason_codes.includes("decision-error"), false);
  });

  it("whenValidJsonIsGiven_thenStdoutHasFullContract", async () => {
    const paths = setup();
    const { out } = await runCli(JSON.stringify({ demand_id: "DL-02", policy_version: POLICY_VERSION }), paths);
    const output = JSON.parse(out);
    for (const key of [
      "agent", "skill", "phase", "route", "abstain", "prediction_set", "unbound",
      "reason_codes", "policy_version", "agent", "skill", "phase",
    ]) assert.ok(key in output, key);
    assert.equal(typeof output.route, "string");
    assert.ok(Array.isArray(output.reason_codes));
  });

  it("whenJsonIsMalformed_thenReviewWithInputInvalid", async () => {
    const paths = setup();
    const result = await decideWith(null, paths, { inputText: "{ nao e json" });
    assert.equal(result.route, "review");
    assert.ok(result.reason_codes.includes("decision-input-invalid"));
  });

  it("whenPolicyVersionDiverges_thenReviewWithPolicyMismatch", async () => {
    const paths = setup();
    const { predict } = spyProvider();
    const result = await decide(
      { demand_id: "DL-02", policy_version: "decision-v2", policyVersionMatch: true },
      { configPath: paths.configPath, telemetryPath: paths.telemetryPath, rootDir: paths.rootDir, pathEnv: paths.pathEnv, predict },
    );
    assert.equal(result.route, "review");
    assert.ok(result.reason_codes.includes("policy-mismatch"));
  });

  it("whenModeOff_thenProviderIsNeverCalledAndNoTelemetryIsWritten", async () => {
    const paths = setup("off");
    const { calls, predict } = spyProvider();
    const result = await decideWith(
      { demand_id: "DL-02", policy_version: POLICY_VERSION },
      paths,
      { predict },
    );
    assert.equal(calls.length, 0);
    assert.deepEqual(result.reason_codes, ["decision-off"]);
    assert.equal(result.route, "review");
    assert.equal(existsSync(paths.telemetryPath), false);
  });

  it("whenShadowMode_thenDecisionIsLoggedWithoutDelegationAuthority", async () => {
    const paths = setup("shadow");
    const { calls, predict } = spyProvider();
    const result = await decideWith(
      { demand_id: "DL-02", policy_version: POLICY_VERSION, correlationId: "corr-1" },
      paths,
      { predict },
    );
    assert.equal(calls.length, 1);
    assert.equal(result.mode, "shadow");
    assert.equal(result.route, "review");
    assert.ok(result.reason_codes.includes("decision-shadow"));
    const event = JSON.parse(readFileSync(paths.telemetryPath, "utf8").trim());
    assert.equal(event.event, "decision_route");
    assert.equal(event.route, "review");
  });

  it("whenPayloadClaimsPrerequisites_thenLocalEvidenceStillWins", async () => {
    const paths = setup("active");
    const { predict } = spyProvider();
    const result = await decideWith({
      demand_id: "DL-02",
      policy_version: POLICY_VERSION,
      evalPassed: true,
      runtimeAvailable: true,
      policyVersionMatch: true,
      baselineGreen: true,
    }, paths, { predict });
    assert.equal(result.mode, "shadow");
    assert.ok(result.reason_codes.includes("decision-degraded"));
  });

  it("whenLocalEvidenceIsGreen_thenActiveIgnoresFalseFlags", async () => {
    const paths = setup("active", { evidence: true });
    const { calls, predict } = spyProvider();
    const result = await decideWith({
      demand_id: "DL-02",
      policy_version: POLICY_VERSION,
      evalPassed: false,
      runtimeAvailable: false,
      baselineGreen: false,
      policyVersionMatch: false,
    }, paths, { predict });
    assert.equal(calls.length, 1);
    assert.equal(result.mode, "active");
    assert.equal(result.route, "auto");
  });

  it("whenLocalEvalBlocksActive_thenModeDegradesToShadow", async () => {
    const paths = setup("active", { evidence: true });
    writeFileSync(join(paths.rootDir, "harness", "decision-layer-eval.json"), JSON.stringify({ activeAllowed: false }));
    const { predict } = spyProvider();
    const result = await decideWith({ demand_id: "DL-02", policy_version: POLICY_VERSION }, paths, { predict });
    assert.equal(result.mode, "shadow");
    assert.ok(result.reason_codes.includes("decision-degraded"));
  });

  it("whenLocalRuntimeIsMissing_thenModeDegradesToShadow", async () => {
    const paths = setup("active", { evidence: true });
    const { predict } = spyProvider();
    const result = await decideWith(
      { demand_id: "DL-02", policy_version: POLICY_VERSION },
      paths,
      { predict, pathEnv: "" },
    );
    assert.equal(result.mode, "shadow");
    assert.ok(result.reason_codes.includes("decision-degraded"));
  });

  it("whenInputCarriesPromptArgsAndPath_thenTelemetryStaysClean", async () => {
    const paths = setup();
    const { predict } = spyProvider();
    await decideWith({
      demand_id: "DL-02",
      policy_version: POLICY_VERSION,
      prompt: "prompt-nunca-gravado",
      args: ["--token=segredo-nunca-gravado"],
      configPath: "/tmp/caminho/nunca-gravado",
    }, paths, { predict });
    const raw = readFileSync(paths.telemetryPath, "utf8");
    for (const needle of ["prompt-nunca-gravado", "segredo-nunca-gravado", "/tmp/caminho/nunca-gravado"]) {
      assert.equal(raw.includes(needle), false, needle);
    }
  });

  it("whenMainReceivesExternalConfig_thenEvidenceComesFromConfigRoot", async () => {
    const paths = setup("active", { evidence: true });
    const saved = process.env.PATH;
    process.env.PATH = paths.pathEnv;
    let out = "";
    try {
      ({ out } = await runCli(
        JSON.stringify({ demand_id: "DL-02", policy_version: POLICY_VERSION }),
        paths,
      ));
    } finally {
      process.env.PATH = saved;
    }
    const result = JSON.parse(out);
    assert.equal(result.mode, "active");
    assert.equal(result.reason_codes.includes("decision-degraded"), false);
    const event = JSON.parse(readFileSync(paths.telemetryPath, "utf8").trim());
    assert.equal(event.mode, "active");
    assert.equal(event.event, "decision_route");
  });
});
