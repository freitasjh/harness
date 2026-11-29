import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tempScope } from "../test-temp.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

// DL-09/I12: a mesma fixture, o mesmo comando, a mesma saída nos três hosts.
let FIXTURE;

const HOSTS = Object.freeze([
  { name: "opencode", file: ".opencode/plugins/decision.js" },
  { name: "codex", file: ".codex/hooks/decision.mjs" },
  { name: "claude", file: ".claude/hooks/decision.mjs" },
]);

const REQUIRED_KEYS = [
  "agent", "skill", "phase", "route", "abstain",
  "prediction_set", "unbound", "reason_codes", "policy_version",
];

async function adapter(host) {
  const file = path.join(ROOT, host.file);
  assert.ok(fs.existsSync(file), `adaptador ausente: ${host.name} (${host.file})`);
  const mod = await import(pathToFileURL(file).href);
  assert.equal(typeof mod.runDecision, "function", `runDecision ausente: ${host.name}`);
  return mod;
}

describe("DL-09 — paridade dos adaptadores de host", () => {
  let scope;
  let cli;
  let noConfigRoot;
  let badStatus;
  let badParse;
  let missingCommand;

  before(() => {
    scope = tempScope({ label: "dl-09-parity" });
    const config = JSON.parse(fs.readFileSync(path.join(ROOT, "harness.config.json"), "utf8"));
    config.decisionLayer = { mode: "shadow", policyVersion: "decision-v1" };
    const dir = scope.tmp({
      "harness.config.json": JSON.stringify(config),
      ".codex/harness-telemetry.jsonl": "",
      "bad-status.mjs": "process.exit(3)",
      "bad-parse.mjs": "process.stdout.write('not-json')",
    });
    noConfigRoot = scope.tmp();
    missingCommand = path.join(dir, "no-such-command.mjs");
    badStatus = path.join(dir, "bad-status.mjs");
    badParse = path.join(dir, "bad-parse.mjs");
    cli = {
      configPath: path.join(dir, "harness.config.json"),
      telemetryPath: path.join(dir, ".codex", "harness-telemetry.jsonl"),
    };
    FIXTURE = Object.freeze({
      demand_id: "dl-09-parity",
      policy_version: "decision-v1",
      policyVersion: "decision-v1",
      demand: "implementar adaptadores finos nos três hosts",
      picco: { role: "backend-engineer", open_questions: [] },
      agent: "backend-engineer",
      skill: "harness-workflow",
      phase: "P3",
      workflow: { current_phase: "Testing" },
      telemetry: { gate_decision: 0 },
      projectDir: dir,
      env: {},
    });
  });

  after(() => scope?.cleanup());

  // Nunca herdar env do host: nenhuma flag/kill-switch externa pode mudar o contrato.
  const invoke = (mod, payload) => mod.runDecision(payload, { env: {}, cwd: ROOT, ...cli });

  const assertCanonicalFailure = (value, host, label) => {
    assert.equal(value?.route, "review", `${host}: ${label} não caiu em review`);
    assert.ok(
      Array.isArray(value?.reason_codes) && value.reason_codes.includes("decision-error"),
      `${host}: ${label} não reportou decision-error`,
    );
    for (const key of REQUIRED_KEYS) {
      assert.ok(Object.hasOwn(value ?? {}, key), `${host}: ${label} sem chave ${key}`);
    }
  };

  it("whenSameFixtureInThreeHosts_thenOutputIsIdentical", async () => {
    const results = [];
    for (const host of HOSTS) {
      const value = invoke(await adapter(host), FIXTURE);
      assert.ok(value && typeof value === "object", `${host.name} não repassou JSON do comando`);
      results.push({ host: host.name, value });
    }
    for (const key of REQUIRED_KEYS) {
      assert.ok(Object.hasOwn(results[0].value, key), `chave de I3 ausente: ${key}`);
    }
    for (const result of results.slice(1)) {
      assert.deepEqual(result.value, results[0].value, `divergência de contrato: ${result.host}`);
    }
  });

  it("whenPolicyVersionDiverges_thenEveryHostReturnsReviewPolicyMismatch", async () => {
    const payload = {
      ...FIXTURE,
      policy_version: "decision-v0",
      policyVersion: "decision-v0",
    };
    for (const host of HOSTS) {
      const value = invoke(await adapter(host), payload);
      assert.equal(value?.route, "review", `${host.name} não caiu em review`);
      assert.ok(
        Array.isArray(value?.reason_codes) && value.reason_codes.includes("policy-mismatch"),
        `${host.name} não reportou policy-mismatch`,
      );
    }
  });

  it("whenDepsAreAbsent_thenRootComesFromPayloadAndParityHolds", async () => {
    const results = [];
    for (const host of HOSTS) {
      const value = (await adapter(host)).runDecision(FIXTURE);
      assert.ok(value && typeof value === "object", `${host.name} não repassou JSON sem deps`);
      results.push({ host: host.name, value });
    }
    assert.equal(results[0].value.mode, "shadow", "config do payload não foi derivada");
    for (const result of results.slice(1)) {
      assert.deepEqual(result.value, results[0].value, `divergência sem deps: ${result.host}`);
    }
  });

  it("whenConfigIsMissing_thenEveryHostFailsClosed", async () => {
    const payload = { ...FIXTURE, projectDir: noConfigRoot };
    for (const host of HOSTS) {
      const value = (await adapter(host)).runDecision(payload);
      assertCanonicalFailure(value, host.name, "config ausente");
    }
  });

  it("whenSpawnStatusOrParseFails_thenEveryHostReturnsCanonicalReview", async () => {
    const cases = [
      ["spawn", { command: missingCommand }],
      ["status", { command: badStatus }],
      ["parse", { command: badParse }],
    ];
    for (const [label, override] of cases) {
      for (const host of HOSTS) {
        const value = (await adapter(host)).runDecision(FIXTURE, { ...cli, ...override });
        assertCanonicalFailure(value, host.name, label);
      }
    }
  });

  it("whenAdaptersAreInspected_thenNoRoutePolicyIsDuplicated", () => {
    for (const host of HOSTS) {
      const src = fs.readFileSync(path.join(ROOT, host.file), "utf8");
      assert.doesNotMatch(src, /route\s*[:=]/, `política de rota duplicada: ${host.name}`);
      assert.doesNotMatch(src, /policy-mismatch|decision-timeout|decision-degraded/, `reason code duplicado: ${host.name}`);
    }
    const helper = fs.readFileSync(path.join(ROOT, ".opencode/plugins/lib/decision-adapter.mjs"), "utf8");
    assert.match(helper, /applyDecisionPolicy/, "fallback deve vir do builder canônico do núcleo");
    assert.doesNotMatch(helper, /\broute\s*[:=]\s*["']/, "adaptador não decide rota");
    assert.doesNotMatch(helper, /policy-mismatch|decision-timeout|decision-degraded/, "reason code duplicado no auxiliar");
  });
});
