import { describe, it, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tempScope } from "../../../scripts/test-temp.mjs";
import {
  DenyError,
  DEFAULT_MODE,
  KILL_SWITCH_ENV,
  isKillSwitchOff,
  resolveGateMode,
  verifySealOrDeny,
  decide,
  runGatesShim,
  loadConfigOrDeny,
  ensureConfig,
  recordSessionAgent,
  resolveSessionAgent,
  clearSessionAgents,
  noteChatParams,
  noteTurnBoundary,
  isHumanMessage,
  checkPicco,
  extractPromptText,
  gatePiccoTask,
  normalizePath,
  matchGlob,
  parsePatchPaths,
  extractWriteTargets,
  checkWriteAccess,
  isCompletionWrite,
  runContraprova,
  clearContraproveCache,
  gateCompletionAnchorA,
  loadWorkflowState,
  checkAnchorB,
  inferNewCycle,
  gatePhaseAnchorB,
  createHitlTracker,
  hitlTrackerFor,
  resetHitlTracker,
  gateHitlBatch,
  extractBashCommand,
  isPkillF,
  bashProtectedWrites,
  gateShellHygiene,
  modeForGate,
  announceGateMode,
  isCacheableTreeHash,
  resetGateObservability,
} from "../gate.js";
// MODO-06/A1: namespace import so the removal proof catches EVERY export form
// — `export function`, `export const x = () => …`, an alias or a re-export. A
// textual grep only caught the first form (and false-positived on comments).
import * as gateNamespace from "../gate.js";
import { sealCommands } from "../lib/seal.mjs";

const PLUGIN_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const readSource = (file) => readFileSync(join(PLUGIN_DIR, file), "utf8");

// FU-43: um escopo de temp por prefixo de fixture, limpo em afterEach (cobre
// o caminho de falha) e no after do arquivo (vara final).
const FIXTURES = {
  fu08: tempScope({ label: "harness-fu08" }),
  fu11: tempScope({ label: "harness-fu11" }),
};
afterEach(() => {
  for (const scope of Object.values(FIXTURES)) scope.cleanup();
});
after(() => {
  for (const scope of Object.values(FIXTURES)) scope.cleanup();
});

// Contract literals are built by concatenation so the static greps
// (SPEC §12 V2/V7/V16) never self-match on this test file.
const ASK_HOOK = ["permission", "ask"].join(".");
const SYS_SCALAR_ASSIGN = ["output", "system"].join(".") + " =";
const BUS_FILTER = ["event", "type"].join(".") + " === ";
const DEAD_BUS_EVENT = ["tool", "execute", "after"].join(".");

function makeLogger() {
  const entries = [];
  return {
    entries,
    warn: (message) => entries.push({ level: "warn", message: String(message) }),
    error: (message) =>
      entries.push({ level: "error", message: message instanceof Error ? message.message : String(message) }),
  };
}

const denyingGate = (reason = "test-deny") => async () => {
  throw new DenyError(reason, { test: true });
};
const explodingGate = () => async () => {
  throw new Error("boom");
};

describe("gate.js core — GATE-01 (ADR-001/006/009)", () => {
  it("deny-throws: DenyError in enforce propagates with actionable reason", async () => {
    const logger = makeLogger();
    await assert.rejects(
      () => decide({ gateFn: denyingGate("sealed-command-mismatch"), mode: "enforce", env: {}, logger }),
      (err) => err instanceof DenyError && err.reason === "sealed-command-mismatch",
    );
  });

  it("deny-throws: DenyError in warn mode becomes allow + warn log", async () => {
    assert.equal(DEFAULT_MODE, "enforce");
    const logger = makeLogger();
    const verdict = await decide({ gateFn: denyingGate("picco-tag-absent"), mode: "warn", env: {}, logger });
    assert.equal(verdict.verdict, "allow");
    assert.equal(verdict.via, "warn");
    assert.equal(verdict.reason, "picco-tag-absent");
    assert.equal(logger.entries.length, 1);
    assert.equal(logger.entries[0].level, "warn");
    assert.match(logger.entries[0].message, /picco-tag-absent/);
  });

  it("plugin-throws: plain Error => allow + error log in enforce AND warn (ADR-006)", async () => {
    for (const mode of ["enforce", "warn"]) {
      const logger = makeLogger();
      const verdict = await decide({ gateFn: explodingGate(), mode, env: {}, logger });
      assert.equal(verdict.verdict, "allow");
      assert.equal(verdict.via, "plugin-error-fail-open");
      assert.equal(logger.entries.length, 1);
      assert.equal(logger.entries[0].level, "error");
    }
  });

  it("kill-switch: HARNESS_GATES=off allows even a denying gate (ADR-009)", async () => {
    const logger = makeLogger();
    const verdict = await decide({
      gateFn: denyingGate("anything"),
      mode: "enforce",
      env: { [KILL_SWITCH_ENV]: "off" },
      logger,
    });
    assert.equal(verdict.verdict, "allow");
    assert.equal(verdict.via, "kill-switch");
    assert.equal(logger.entries.length, 0);
  });

  it("kill-switch: absent or other value keeps gates armed", () => {
    assert.equal(isKillSwitchOff({}), false);
    assert.equal(isKillSwitchOff({ [KILL_SWITCH_ENV]: "on" }), false);
    assert.equal(isKillSwitchOff({ [KILL_SWITCH_ENV]: "off" }), true);
  });

  it("config gates.* never decides a mode: only the host env does (ADR-001/RF-01)", () => {
    // MODO-06: this replaces the legacy `resolveMode(config, gate)` contract
    // test — SAME inputs, new contract. A config object is not an env, so every
    // one of these resolves to the fail-closed default (enforce): a "warn" or
    // "off" sitting in gates.* changes nothing (it is merely audited, MODO-03).
    for (const config of [
      undefined,
      {},
      { gates: { picco: "off" } },
      { gates: { picco: "banana" } },
      { gates: { picco: "enforce" } },
    ]) {
      assert.equal(
        resolveGateMode("picco", config).mode,
        "enforce",
        `config ${JSON.stringify(config)} must not decide a mode`,
      );
      assert.equal(modeForGate(gatePiccoTask, config), "enforce");
    }
    // ADR-001 item 4: the legacy resolver is gone as an EXPORT, whatever the
    // form. The namespace probe catches `export function`, `export const x =
    // () => …`, an alias and a re-export — the textual check it replaced only
    // caught the first form, so an arrow-function reintroduction survived it.
    const legacyResolver = ["resolve", "Mode"].join("");
    assert.ok(
      !(legacyResolver in gateNamespace),
      "the legacy config→mode resolver must stay removed (any export form)",
    );
  });

  it("DenyError is an Error with name + reason + details", () => {
    const err = new DenyError("test-reason", { key: "task-1" });
    assert.ok(err instanceof Error);
    assert.ok(err instanceof DenyError);
    assert.equal(err.name, "DenyError");
    assert.equal(err.reason, "test-reason");
    assert.deepEqual(err.details, { key: "task-1" });
    assert.match(err.message, /test-reason/);
  });
});

describe("gate.js seal gate — FU-03 (reject empty commands/seal)", () => {
  it("empty commands object => DenyError sealed-command-mismatch", () => {
    assert.throws(() => verifySealOrDeny({}, { suiteFull: "x" }), (err) => err instanceof DenyError);
  });

  it("null/undefined commands or seal => DenyError", () => {
    assert.throws(() => verifySealOrDeny(null, { suiteFull: "x" }), DenyError);
    assert.throws(() => verifySealOrDeny({ suiteFull: "cmd" }, null), DenyError);
    assert.throws(() => verifySealOrDeny({ suiteFull: "cmd" }, {}), DenyError);
  });

  it("empty command value => DenyError (no silent allow)", () => {
    assert.throws(() => verifySealOrDeny({ suiteFull: "" }, { suiteFull: "x" }), DenyError);
  });

  it("tampered command => DenyError with mismatches", () => {
    const commands = { suiteFull: "node --test", unit: "node --test x/" };
    const seal = sealCommands(commands);
    assert.throws(
      () => verifySealOrDeny({ ...commands, suiteFull: "true" }, seal),
      (err) => err instanceof DenyError && err.reason === "sealed-command-mismatch",
    );
  });

  it("untampered commands + seal => true", () => {
    const commands = { suiteFull: "node --test", unit: "node --test x/" };
    assert.equal(verifySealOrDeny(commands, sealCommands(commands)), true);
  });
});

describe("gate.js runtime contract — no hook outside RUNTIME-CONTRACT §2/H1-H3", () => {
  const SOURCES = ["gate.js", "harness-validator.js", "hitl-guardrail.js"];

  it("no gate uses the forbidden ask hook (H1)", () => {
    for (const file of SOURCES) {
      assert.ok(!readSource(file).includes(ASK_HOOK), `${file} references the forbidden ask hook`);
    }
  });

  it("no scalar assign to the system-transform output (G14)", () => {
    for (const file of SOURCES) {
      assert.ok(!readSource(file).includes(SYS_SCALAR_ASSIGN), `${file} assigns the transform output as scalar`);
    }
  });

  it("no filter on the nonexistent bus event (N7/H3)", () => {
    for (const file of SOURCES) {
      const source = readSource(file);
      const filtersDeadEvent = source.includes(BUS_FILTER) && source.includes(DEAD_BUS_EVENT);
      assert.ok(!filtersDeadEvent, `${file} filters a bus event that does not exist`);
    }
  });

  it("legacy plugins expose no dead event handler key", () => {
    for (const file of ["harness-validator.js", "hitl-guardrail.js"]) {
      assert.ok(!/^\s*event\s*:/m.test(readSource(file)), `${file} still declares an event handler`);
    }
  });

  // (Retired in opencode-v2-only: the v1 `HarnessGate` doc-contract entry was
  // removed — the v2 loader never registered it, so its "chat.params" /
  // "chat.message" keys were a registered-but-dead surface. The v2 registration
  // surface is asserted in opencode-v2-adapter.spec.mjs and
  // v2-adapter-registration.spec.mjs, through the captured `setup` handler.)
});

// ---------------------------------------------------------------------------
// EX2-VAL-03 (opencode-v2-only) — the v2-only export contract lives in
// opencode-v2-adapter.spec.mjs (its dedicated spec: default shape for all three
// plugins, `await setup(ctx) === undefined`, the registration surface and the
// deny/allow matrix). The duplicate block that lived here was removed in the
// Batch 1 review (🟢-15) to keep a single owner for the contract.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Batch 4/7 — GATE-02..05 fixtures (SPEC §7.3 + v4). Every deny fixture runs
// in BOTH modes: enforce rejects with DenyError, warn allows via "warn".
// ---------------------------------------------------------------------------

const TEST_PROTECTED = [
  ".opencode/plugins/**",
  ".agents/rules/**",
  ".agents/schemas/**",
  "opencode.json",
  "harness.config.json",
];

const TEST_COMMANDS = {
  suiteFull: 'node --test ".opencode/plugins/__tests__/*.spec.mjs"',
  unit: 'node --test ".opencode/plugins/__tests__/*.spec.mjs"',
};

const TEST_CONFIG = {
  commands: TEST_COMMANDS,
  protectedPaths: TEST_PROTECTED,
  contraproveTimeoutMs: 900000,
  evidence: { path: "harness/" },
};

function testSeal(commands = TEST_COMMANDS) {
  return sealCommands(commands);
}

async function deniesBothModes(gateFn, ctx, reason) {
  const enforceLog = makeLogger();
  await assert.rejects(
    () => decide({ gateFn, mode: "enforce", env: {}, logger: enforceLog, ctx }),
    (err) => err instanceof DenyError && (!reason || err.reason === reason),
  );
  const warnLog = makeLogger();
  const verdict = await decide({ gateFn, mode: "warn", env: {}, logger: warnLog, ctx });
  assert.equal(verdict.verdict, "allow");
  assert.equal(verdict.via, "warn");
  if (reason) assert.equal(verdict.reason, reason);
}

async function allowsBothModes(gateFn, ctx) {
  for (const mode of ["warn", "enforce"]) {
    const verdict = await decide({ gateFn, mode, env: {}, logger: makeLogger(), ctx });
    assert.equal(verdict.verdict, "allow");
  }
}

// The real delegation shape of this repo (anti-false-positive, ADR-004).
const REAL_DELEGATION = [
  "Delegacao para developer-engineer",
  "<role>Implementa os gates com o contrato exato do SPEC.</role>",
  "<task>Implementar os 4 gates em `gate.js` via `registerCoreGate`.</task>",
  "<context>Repo: harness. Ja existe gate.js + suite 31/31.</context>",
  "<constraints>Escopo restrito a gate.js + testes.</constraints>",
  "<acceptance>Fixtures verdes em warn E enforce.</acceptance>",
  "<open_questions>",
  "</open_questions>",
].join("\n");

describe("GATE-02 PICCO (ADR-004, I1)", () => {
  it("picco-tag-absent: block without the tag => deny", async () => {
    const ctx = { tool: "task", args: { prompt: "<role>x</role>\n<task>y</task>" }, logger: makeLogger() };
    assert.equal(checkPicco(extractPromptText(ctx.args)).reason, "picco-tag-absent");
    await deniesBothModes(gatePiccoTask, ctx, "picco-tag-absent");
  });

  it("picco-tag-nonempty: tag with content => deny", async () => {
    const ctx = {
      tool: "task",
      sessionAgent: "orchestrator",
      args: { prompt: "<task>y</task>\n<open_questions>falta E2?</open_questions>" },
      logger: makeLogger(),
    };
    assert.equal(checkPicco(extractPromptText(ctx.args)).reason, "picco-tag-nonempty");
    await deniesBothModes(gatePiccoTask, ctx, "picco-tag-nonempty");
  });

  it("picco-tag-empty: empty tag => allow", async () => {
    const ctx = {
      tool: "task",
      sessionAgent: "orchestrator",
      args: { prompt: "<role>x</role>\n<task>y</task>\n<open_questions></open_questions>" },
      logger: makeLogger(),
    };
    await allowsBothModes(gatePiccoTask, ctx);
  });

  it("whitespace/comment-only tag => allow", async () => {
    const res = checkPicco("<task>y</task>\n<open_questions>\n  <!-- nada -->\n</open_questions>");
    assert.equal(res.verdict, "allow");
  });

  it("picco-e3-missing-tag-present: E3 absent but tag empty => allow + warning", async () => {
    const res = checkPicco("<role>x</role>\n<task>y</task>\n<open_questions></open_questions>");
    assert.equal(res.verdict, "allow");
    assert.ok(res.warnings.length > 0, "expected E3-E6 advisory warnings");
    const logger = makeLogger();
    await allowsBothModes(gatePiccoTask, {
      tool: "task",
      sessionAgent: "orchestrator",
      args: { prompt: "<role>x</role>\n<task>y</task>\n<open_questions></open_questions>" },
      logger,
    });
    assert.ok(logger.entries.some((e) => /picco-warning/.test(e.message)), "warnings must reach the log");
  });

  it("real delegation shape of this repo => allow (anti-false-positive)", async () => {
    const res = checkPicco(REAL_DELEGATION);
    assert.equal(res.verdict, "allow");
    assert.deepEqual(res.warnings, []);
    await allowsBothModes(gatePiccoTask, {
      tool: "task",
      sessionAgent: "orchestrator",
      args: { prompt: REAL_DELEGATION },
      logger: makeLogger(),
    });
  });

  it("query commands skip the gate (show status)", async () => {
    await allowsBothModes(gatePiccoTask, {
      tool: "task",
      sessionAgent: "orchestrator",
      args: { prompt: "show status" },
      logger: makeLogger(),
    });
  });

  it("non-task tools pass through the PICCO gate", async () => {
    await allowsBothModes(gatePiccoTask, {
      tool: "bash",
      args: { command: "ls" },
      logger: makeLogger(),
    });
  });

  it("task with no prompt text => deny (no tag present)", async () => {
    await deniesBothModes(gatePiccoTask, { tool: "task", args: {}, logger: makeLogger() }, "picco-tag-absent");
  });
});

describe("FU-05 config-unavailable (loader catch => DenyError)", () => {
  it("missing config maps to DenyError config-unavailable, never a bare Error", () => {
    assert.throws(
      () => loadConfigOrDeny("/nonexistent/harness.config.json"),
      (err) => err instanceof DenyError && err.reason === "config-unavailable",
    );
  });

  it("ensureConfig passes through an injected config, denies without one", () => {
    assert.equal(ensureConfig({ config: TEST_CONFIG }), TEST_CONFIG);
    assert.throws(() => ensureConfig({ configPath: "/nonexistent/harness.config.json" }), DenyError);
  });

  it("config-unavailable denies in enforce, warns in warn (fail-closed, RF-01)", async () => {
    await deniesBothModes(gateShellHygiene, { tool: "bash", args: { command: "ls" }, configPath: "/nonexistent/x.json" }, "config-unavailable");
  });
});

describe("GATE-03 anchor A: path-check + completion + contraprova (ADR-002/008)", () => {
  const okReport = (overrides = {}) => ({
    demand: "harness-v7-hardening",
    commands: [{ cmd: TEST_COMMANDS.suiteFull, exitCode: 0 }],
    counts: { unit: { passed: 31, failed: 0, skipped: 0 } },
    selfReported: true,
    ...overrides,
  });
  const okExec = (counts = { unit: { passed: 31, failed: 0, skipped: 0 } }) => async () => ({
    exitCode: 0,
    counts,
  });
  const stateCompleted = (phase = "Completed") =>
    JSON.stringify({ current_feature: "harness-v7-hardening", current_phase: phase });

  it("orch-write-inside-allowlist: state write (non-Completed) => allow", async () => {
    clearContraproveCache();
    await allowsBothModes(gateCompletionAnchorA, {
      tool: "write",
      args: { filePath: "workflow-state.json", content: JSON.stringify({ current_phase: "Execution" }) },
      config: TEST_CONFIG,
      logger: makeLogger(),
    });
  });

  it("spec write via orchestrator => allow", async () => {
    await allowsBothModes(gateCompletionAnchorA, {
      tool: "write",
      args: { path: ".spec/governance/harness-v7/SPEC.md", content: "# spec" },
      config: TEST_CONFIG,
      logger: makeLogger(),
    });
  });

  it("orch-write-outside-allowlist: orchestrator writes source => deny", async () => {
    await deniesBothModes(
      gateCompletionAnchorA,
      {
        tool: "write",
        args: { filePath: "frontend/src/x.ts", content: "x" },
        sessionAgent: "orchestrator",
        config: TEST_CONFIG,
        logger: makeLogger(),
      },
      "orch-write-outside-allowlist",
    );
  });

  it("both write arg shapes covered (filePath + path, U8=c)", async () => {
    for (const args of [
      { filePath: "frontend/src/x.ts", content: "x" },
      { path: "frontend/src/x.ts", content: "x" },
    ]) {
      assert.equal(extractWriteTargets("write", args).length, 1);
      await deniesBothModes(
        gateCompletionAnchorA,
        { tool: "write", args, sessionAgent: "orchestrator", config: TEST_CONFIG, logger: makeLogger() },
        "orch-write-outside-allowlist",
      );
    }
  });

  it("patch-protected-path: apply_patch touching the gate => deny", async () => {
    const patchText = "diff --git a/.opencode/plugins/gate.js b/.opencode/plugins/gate.js\n+++ b/.opencode/plugins/gate.js\n+// evil\n";
    assert.deepEqual(parsePatchPaths(patchText), [".opencode/plugins/gate.js"]);
    await deniesBothModes(
      gateCompletionAnchorA,
      {
        tool: "apply_patch",
        args: { patchText },
        config: TEST_CONFIG,
        logger: makeLogger(),
      },
      "protected-path-write",
    );
  });

  it("completed-no-evidence: Completed write without REPORT => deny", async () => {
    await deniesBothModes(
      gateCompletionAnchorA,
      {
        tool: "write",
        args: { filePath: "workflow-state.json", content: stateCompleted() },
        config: TEST_CONFIG,
        report: null,
        logger: makeLogger(),
      },
      "completed-no-evidence",
    );
  });

  it("completed-divergent-counts: REPORT claims green, re-run fails => deny", async () => {
    clearContraproveCache();
    const report = okReport();
    const execFn = async () => ({ exitCode: 1, counts: { unit: { passed: 30, failed: 1, skipped: 0 } } });
    await deniesBothModes(
      gateCompletionAnchorA,
      {
        tool: "write",
        args: { filePath: "workflow-state.json", content: stateCompleted() },
        config: TEST_CONFIG,
        report,
        demand: report.demand,
        publishedSeal: testSeal(),
        contraproveExec: execFn,
        treeHash: "tree-divergent",
        logger: makeLogger(),
      },
      "contraprove-divergent",
    );
  });

  it("completed-ok: REPORT matches re-run => allow (and caches)", async () => {
    clearContraproveCache();
    let calls = 0;
    const execFn = async () => {
      calls += 1;
      return { exitCode: 0, counts: { unit: { passed: 31, failed: 0, skipped: 0 } } };
    };
    const base = {
      tool: "write",
      args: { filePath: "workflow-state.json", content: stateCompleted() },
      config: TEST_CONFIG,
      report: okReport(),
      demand: "harness-v7-hardening",
      publishedSeal: testSeal(),
      contraproveExec: execFn,
      treeHash: "tree-ok",
    };
    await allowsBothModes(gateCompletionAnchorA, { ...base, logger: makeLogger() });
    await allowsBothModes(gateCompletionAnchorA, { ...base, logger: makeLogger() });
    assert.equal(calls, 1, "second identical contraprova must hit the (demand, reportHash, treeHash) cache");
  });

  it("sealed-command-mismatch: tampered suiteFull => deny before running", async () => {
    clearContraproveCache();
    let calls = 0;
    const execFn = async () => {
      calls += 1;
      return { exitCode: 0, counts: null };
    };
    await deniesBothModes(
      gateCompletionAnchorA,
      {
        tool: "write",
        args: { filePath: "workflow-state.json", content: stateCompleted() },
        config: { ...TEST_CONFIG, commands: { ...TEST_COMMANDS, suiteFull: "true" } },
        report: okReport(),
        demand: "harness-v7-hardening",
        publishedSeal: testSeal(),
        contraproveExec: execFn,
        treeHash: "tree-seal",
        logger: makeLogger(),
      },
      "sealed-command-mismatch",
    );
    assert.equal(calls, 0, "seal divergence must deny before executing anything");
  });

  it("contraprove-timeout: re-run exceeds budget => deny contraprove-timeout", async () => {
    clearContraproveCache();
    const timeoutExec = async () => ({ timedOut: true });
    await deniesBothModes(
      gateCompletionAnchorA,
      {
        tool: "write",
        args: { filePath: "workflow-state.json", content: stateCompleted() },
        config: TEST_CONFIG,
        report: { demand: "harness-v7-hardening", commands: [{ cmd: TEST_COMMANDS.suiteFull, exitCode: 0 }], selfReported: true },
        demand: "harness-v7-hardening",
        publishedSeal: testSeal(),
        contraproveExec: timeoutExec,
        treeHash: "tree-timeout",
        logger: makeLogger(),
      },
      "contraprove-timeout",
    );
    const throwingExec = async () => {
      throw Object.assign(new Error("t/o"), { code: "ETIMEDOUT" });
    };
    await assert.rejects(
      () =>
        runContraprova({
          demand: "d",
          report: { demand: "d", selfReported: true },
          commands: TEST_COMMANDS,
          seal: testSeal(),
          execFn: throwingExec,
          treeHash: "t2",
        }),
      (err) => err instanceof DenyError && err.reason === "contraprove-timeout",
    );
  });

  it("non-write tools pass through anchor A", async () => {
    await allowsBothModes(gateCompletionAnchorA, {
      tool: "bash",
      args: { command: "ls" },
      config: TEST_CONFIG,
      logger: makeLogger(),
    });
  });
});

describe("GATE-03 anchor A: frontend_evidence condicional (Q3=A)", () => {
  const FE_REASON = "frontend-evidence-missing";
  const feEvidence = () => ({
    stories: ["src/Button.stories.tsx"],
    screenshots: ["button-1280.png", "button-375.png"],
    a11y: { violations: 0 },
  });
  const feReport = (frontend_evidence) => ({
    demand: "f6b-frontend-evidence",
    commands: [{ cmd: TEST_COMMANDS.suiteFull, exitCode: 0 }],
    counts: { unit: { passed: 1, failed: 0, skipped: 0 } },
    selfReported: true,
    ...(frontend_evidence === undefined ? {} : { frontend_evidence }),
  });
  // Contraprova completa e válida: se o check de frontend for removido, os
  // fixtures (b)/(c) PASSAM — é isso que torna o teste sensível à mutação.
  const feCtx = ({ frontend = "react", report = feReport(feEvidence()), hash = "tree-fe" } = {}) => ({
    tool: "write",
    args: { filePath: "workflow-state.json", content: JSON.stringify({ current_phase: "Completed" }) },
    config: frontend === null ? TEST_CONFIG : { ...TEST_CONFIG, targets: { frontend, backend: "node" } },
    report,
    demand: "f6b-frontend-evidence",
    publishedSeal: testSeal(),
    contraproveExec: async () => ({ exitCode: 0, counts: { unit: { passed: 1, failed: 0, skipped: 0 } } }),
    treeHash: hash,
  });

  it("(a) targets sem frontend + relatório sem campo => allow", async () => {
    clearContraproveCache();
    await allowsBothModes(gateCompletionAnchorA, {
      ...feCtx({ frontend: null, report: feReport(undefined), hash: "tree-fe-a" }),
      logger: makeLogger(),
    });
  });

  it("(b) targets=react + relatório sem campo => deny frontend-evidence-missing", async () => {
    clearContraproveCache();
    await deniesBothModes(
      gateCompletionAnchorA,
      { ...feCtx({ report: feReport(undefined), hash: "tree-fe-b" }), logger: makeLogger() },
      FE_REASON,
    );
  });

  it("(c) stories vazio => deny frontend-evidence-missing", async () => {
    clearContraproveCache();
    await deniesBothModes(
      gateCompletionAnchorA,
      {
        ...feCtx({
          report: feReport({ ...feEvidence(), stories: [] }),
          hash: "tree-fe-c",
        }),
        logger: makeLogger(),
      },
      FE_REASON,
    );
  });

  it("(c2) screenshots vazio / a11y com violations > 0 / a11y ausente => deny", async () => {
    for (const [i, evidence] of [
      { ...feEvidence(), screenshots: [] },
      { ...feEvidence(), a11y: { violations: 2 } },
      { stories: feEvidence().stories, screenshots: feEvidence().screenshots },
    ].entries()) {
      clearContraproveCache();
      await deniesBothModes(
        gateCompletionAnchorA,
        {
          ...feCtx({ report: feReport(evidence), hash: `tree-fe-c2-${i}` }),
          logger: makeLogger(),
        },
        FE_REASON,
      );
    }
  });

  it("(d) evidência completa => allow", async () => {
    clearContraproveCache();
    await allowsBothModes(gateCompletionAnchorA, {
      ...feCtx({ hash: "tree-fe-d" }),
      logger: makeLogger(),
    });
  });

  it("(e) mutation guard: reason + chamada vivem no caminho de anchor A", () => {
    const source = readSource("gate.js");
    assert.match(source, /export const DENY_FRONTEND_EVIDENCE = "frontend-evidence-missing"/);
    const anchor = source.indexOf("export async function gateCompletionAnchorA");
    const end = source.indexOf("export function loadWorkflowState", anchor);
    const helper = source.indexOf("export function requireFrontendEvidence");
    assert.ok(anchor >= 0 && end > anchor && helper > end, "helper + anchor A encontradas no código-fonte");
    assert.match(
      source.slice(helper),
      /DENY_FRONTEND_EVIDENCE/,
      "o helper deve lançar a reason nova",
    );
    assert.match(
      source.slice(anchor, end),
      /requireFrontendEvidence\(report, config\?\.targets\?\.frontend\)/,
      "remover a chamada derruba os fixtures (b)/(c) — o guarde deve estar em anchor A",
    );
  });
});

describe("GATE-03 anchor A: utilization evidence (I14, bug qa-sem-utilizacao)", () => {
  const U_REASON = "utilization-evidence-missing";
  const uReport = (overrides = {}) => ({
    demand: "qa-sem-utilizacao",
    commands: [{ cmd: TEST_COMMANDS.suiteFull, exitCode: 0 }],
    counts: { unit: { passed: 1, failed: 0, skipped: 0 } },
    selfReported: true,
    ...overrides,
  });
  const okEval = () => ({ telas: "ok", negocio: "ok", logica: "ok", perf: "n/a" });
  const uCtx = ({ report = uReport({ evaluation: okEval() }), e2eCfg, hash = "tree-u" } = {}) => ({
    tool: "write",
    args: { filePath: "workflow-state.json", content: JSON.stringify({ current_phase: "Completed" }) },
    config: e2eCfg === undefined ? TEST_CONFIG : { ...TEST_CONFIG, e2e: e2eCfg },
    report,
    demand: "qa-sem-utilizacao",
    publishedSeal: testSeal(),
    contraproveExec: async () => ({ exitCode: 0, counts: { unit: { passed: 1, failed: 0, skipped: 0 } } }),
    treeHash: hash,
  });

  it("(a) evaluation ok sem e2e => deny utilization-evidence-missing", async () => {
    clearContraproveCache();
    await deniesBothModes(gateCompletionAnchorA, { ...uCtx({ hash: "tree-u-a" }), logger: makeLogger() }, U_REASON);
  });

  it("(b) browserRequired true sem e2e => deny mesmo sem ok", async () => {
    clearContraproveCache();
    await deniesBothModes(
      gateCompletionAnchorA,
      {
        ...uCtx({
          report: uReport({ evaluation: { logica: "n/a-docs" } }),
          e2eCfg: { baseUrl: "http://localhost:3000", steps: [], browserRequired: true, skipPolicy: "explicit" },
          hash: "tree-u-b",
        }),
        logger: makeLogger(),
      },
      U_REASON,
    );
  });

  it("(c) e2e.steps presente => allow", async () => {
    clearContraproveCache();
    await allowsBothModes(gateCompletionAnchorA, {
      ...uCtx({ report: uReport({ evaluation: okEval(), e2e: { steps: ["open /login", "snapshot"], consoleErrors: 0, screenshots: ["login-1280.png"] } }), hash: "tree-u-c" }),
      logger: makeLogger(),
    });
  });

  it("(d) n/a justificado sem ok => allow; e2e malformado => deny", async () => {
    clearContraproveCache();
    await allowsBothModes(gateCompletionAnchorA, {
      ...uCtx({
        report: uReport({ evaluation: { logica: "n/a-docs-sem-ui" }, e2e: { status: "n/a", reason: "docs-only sem comportamento" } }),
        hash: "tree-u-d1",
      }),
      logger: makeLogger(),
    });
    clearContraproveCache();
    await deniesBothModes(
      gateCompletionAnchorA,
      {
        ...uCtx({ report: uReport({ evaluation: { logica: "n/a-docs" }, e2e: {} }), hash: "tree-u-d2" }),
        logger: makeLogger(),
      },
      U_REASON,
    );
  });

  it("(e) mutation guard: reason + chamada vivem no caminho de anchor A", () => {
    const source = readSource("gate.js");
    assert.match(source, /export const DENY_UTILIZATION = "utilization-evidence-missing"/);
    const anchorFn = source.indexOf("export async function gateCompletionAnchorA");
    const end = source.indexOf("export function loadWorkflowState", anchorFn);
    const helper = source.indexOf("export function requireUtilizationEvidence");
    assert.ok(anchorFn >= 0 && end > anchorFn && helper > end, "helper + anchor A encontradas no código-fonte");
    assert.match(source.slice(helper), /DENY_UTILIZATION/, "o helper deve lançar a reason nova");
    assert.match(
      source.slice(anchorFn, end),
      /requireUtilizationEvidence\(report, config\)/,
      "remover a chamada derruba os fixtures (a)/(b) — o guarde deve estar em anchor A",
    );
  });
});

describe("GATE-03 anchor B: next task requires the previous cycle closed", () => {
  const closed = {
    current_feature: "harness-v7-hardening",
    current_phase: "Completed",
    harness_status: "passed",
    code_review_status: "passed",
  };
  const open = { ...closed, current_phase: "Execution", harness_status: "pending", code_review_status: "pending" };

  it("next-task-prev-not-completed: new cycle on an open state => deny", async () => {
    assert.throws(() => checkAnchorB({ state: open, startsNewCycle: true }), (err) => err instanceof DenyError && err.reason === "prev-cycle-not-completed");
    await deniesBothModes(
      gatePhaseAnchorB,
      {
        tool: "task",
        sessionAgent: "orchestrator",
        args: { prompt: `${REAL_DELEGATION}\nfeature: other-feature` },
        workflowState: { ...open, current_feature: "old-feature" },
        logger: makeLogger(),
      },
      "prev-cycle-not-completed",
    );
  });

  it("completed-no-state-write: prose claim without state write blocks the next task", async () => {
    // State still shows the old cycle open; the follow-up delegation for a new
    // feature must deny until the previous cycle is recorded closed.
    await deniesBothModes(
      gatePhaseAnchorB,
      {
        tool: "task",
        sessionAgent: "orchestrator",
        args: { prompt: REAL_DELEGATION },
        workflowState: { ...open, current_feature: "unrelated-old-cycle" },
        logger: makeLogger(),
      },
      "prev-cycle-not-completed",
    );
  });

  it("closed previous cycle => next task allows", async () => {
    await allowsBothModes(gatePhaseAnchorB, {
      tool: "task",
      sessionAgent: "orchestrator",
      args: { prompt: REAL_DELEGATION },
      workflowState: closed,
      logger: makeLogger(),
    });
  });

  it("same-cycle task on an open state => allow", async () => {
    await allowsBothModes(gatePhaseAnchorB, {
      tool: "task",
      sessionAgent: "orchestrator",
      args: { prompt: `${REAL_DELEGATION}\nfeature: harness-v7-hardening` },
      workflowState: { ...open, current_feature: "harness-v7-hardening" },
      logger: makeLogger(),
    });
  });

  it("no readable state (bootstrap) => allow", async () => {
    await allowsBothModes(gatePhaseAnchorB, {
      tool: "task",
      sessionAgent: "orchestrator",
      args: { prompt: REAL_DELEGATION },
      workflowState: null,
      statePath: "/nonexistent/workflow-state.json",
      logger: makeLogger(),
    });
  });

  it("inferNewCycle is explicit about its heuristic", () => {
    assert.equal(inferNewCycle("work on harness-v7-hardening now", { ...open, current_feature: "harness-v7-hardening" }), false);
    assert.equal(inferNewCycle("brand new thing", { ...open, current_feature: "harness-v7-hardening" }), true);
    assert.equal(inferNewCycle("anything", closed), false);
    assert.equal(inferNewCycle("anything", null), false);
  });
});

describe("GATE-04 HITL pause + correction-loop exemption (I6)", () => {
  // NOTE: each decide() invocation runs the gate once and pushes one task
  // onto the tracker. Both-modes helpers therefore push twice — allow
  // fixtures below assert per mode with a fresh tracker each time.
  async function allowsBothModesFresh(makeCtx) {
    for (const mode of ["warn", "enforce"]) {
      const verdict = await decide({ gateFn: gateHitlBatch, mode, env: {}, logger: makeLogger(), ctx: makeCtx() });
      assert.equal(verdict.verdict, "allow");
    }
  }

  it("correction-loop-exempt: developer -> reviewer immediates => allow", async () => {
    const tracker = createHitlTracker();
    await gateHitlBatch({ tool: "task", args: { subagent_type: "developer-engineer" }, hitlTracker: tracker });
    await gateHitlBatch({ tool: "task", args: { subagent_type: "code-reviewer" }, hitlTracker: tracker });
    assert.equal(tracker.pending(), 2);
    assert.deepEqual(tracker.sequence(), ["developer-engineer", "code-reviewer"]);
    await allowsBothModesFresh(() => ({
      tool: "task",
      sessionAgent: "orchestrator",
      args: { subagent_type: "developer-engineer" },
      hitlTracker: createHitlTracker(),
    }));
  });

  it("batch-chained-3rd-task: 3rd task without a human turn => deny", async () => {
    const tracker = createHitlTracker();
    tracker.onTask("developer-engineer");
    tracker.onTask("code-reviewer");
    await deniesBothModes(
      gateHitlBatch,
      { tool: "task", args: { subagent_type: "developer-engineer" }, hitlTracker: tracker },
      "hitl-pause-required",
    );
  });

  it("human turn resets the counter (via chat.message semantics)", async () => {
    assert.equal(isHumanMessage({ role: "user" }), true);
    assert.equal(isHumanMessage({ role: "assistant" }), false);
    const tracker = createHitlTracker();
    tracker.onTask("developer-engineer");
    tracker.onTask("code-reviewer");
    tracker.onHumanMessage();
    assert.equal(tracker.pending(), 0);
    await gateHitlBatch({ tool: "task", args: { subagent_type: "developer-engineer" }, hitlTracker: tracker });
    assert.equal(tracker.pending(), 1);
    await allowsBothModesFresh(() => ({
      tool: "task",
      sessionAgent: "orchestrator",
      args: { subagent_type: "developer-engineer" },
      hitlTracker: createHitlTracker(),
    }));
  });

  it("session trackers are isolated; reset clears", async () => {
    resetHitlTracker();
    const session = `test-session-${Date.now()}`;
    const tracker = hitlTrackerFor(session);
    tracker.onTask("developer-engineer");
    tracker.onTask("code-reviewer");
    assert.equal(hitlTrackerFor(session).pending(), 2);
    assert.equal(hitlTrackerFor(`${session}-other`).pending(), 0);
    resetHitlTracker(session);
    assert.equal(hitlTrackerFor(session).pending(), 0);
    resetHitlTracker();
  });

  it("FU-19 (a): the real human-turn boundary resets the tracker (v2 event stream)", async () => {
    // FU-19 (a): the official v1 chat.message input {sessionID,agent,model,...}
    // carries NO role; role lived in output.message.role. v2 has no chat.message
    // hook — the boundary arrives on the confirmed event stream, so the reset is
    // driven by noteTurnBoundary (the feed `setup` actually wires), not by a
    // dead handler. The pure predicate is still asserted on the legacy shape.
    const session = `fu19-a-${Date.now()}`;
    const realInput = { sessionID: session, agent: "orchestrator" };
    const realOutput = { message: { role: "user" }, parts: [] };
    assert.equal(
      isHumanMessage(realInput, realOutput),
      true,
      "the pure predicate still reads output.message.role",
    );
    hitlTrackerFor(session).onTask("developer-engineer");
    hitlTrackerFor(session).onTask("code-reviewer");
    assert.equal(hitlTrackerFor(session).pending(), 2);
    const boundary = {
      id: "fu19-evt",
      created: Date.now(),
      type: "message.updated",
      data: { sessionID: session, info: { role: "user" } },
    };
    assert.equal(noteTurnBoundary(boundary), true, "the measured boundary event resets");
    assert.equal(hitlTrackerFor(session).pending(), 0);
    resetHitlTracker();
  });

  it("non-task tools do not advance the HITL counter", async () => {
    const tracker = createHitlTracker();
    await allowsBothModes(gateHitlBatch, { tool: "bash", args: { command: "ls" }, hitlTracker: tracker });
    assert.equal(tracker.pending(), 0);
  });
});

describe("session map via chat.params (I11)", () => {
  it("records sessionID -> agent and resolves it for gates", async () => {
    clearSessionAgents();
    noteChatParams({ sessionID: "s-1", params: { agent: "qa-engineer" } });
    assert.equal(resolveSessionAgent({ sessionID: "s-1" }), "qa-engineer");
    assert.equal(resolveSessionAgent({ sessionID: "s-unknown" }), undefined);
    assert.equal(resolveSessionAgent({ sessionID: "s-1", sessionAgent: "orchestrator" }), "orchestrator");
    clearSessionAgents();
  });
});

describe("GATE-05 hygiene: pkill, protected bash, qa scope (I7/I9)", () => {
  it("pkill-f: bash with pkill -f => deny", async () => {
    assert.equal(isPkillF("pkill -f node"), true);
    assert.equal(isPkillF("pkill -9 -f opencode"), true);
    assert.equal(isPkillF("pkill node"), false);
    assert.equal(isPkillF("ls -la"), false);
    await deniesBothModes(
      gateShellHygiene,
      { tool: "bash", args: { command: "pkill -f node" }, config: TEST_CONFIG },
      "pkill-f",
    );
  });

  it("protected-path-bash: redirect into the gate => deny (parse)", async () => {
    const hits = bashProtectedWrites("cat > .opencode/plugins/gate.js", TEST_PROTECTED);
    assert.equal(hits.length, 1);
    await deniesBothModes(
      gateShellHygiene,
      { tool: "bash", args: { command: "cat > .opencode/plugins/gate.js" }, config: TEST_CONFIG },
      "protected-path-write",
    );
  });

  it("tee into a protected path => deny; clean commands => allow", async () => {
    assert.ok(bashProtectedWrites("echo x | tee .agents/rules/y.md", TEST_PROTECTED).length > 0);
    await deniesBothModes(
      gateShellHygiene,
      { tool: "bash", args: { command: "echo x | tee .agents/rules/y.md" }, config: TEST_CONFIG },
      "protected-path-write",
    );
    await allowsBothModes(gateShellHygiene, {
      tool: "bash",
      args: { command: "ls -la && node --test" },
      config: TEST_CONFIG,
    });
  });

  it("evasion is MEASURED, not claimed: interpreter indirection bypasses parse (CI backstop)", async () => {
    // python -c writing a protected path is invisible to the redirect/tee
    // parse. This test pins the honest boundary: allow + documented gap.
    const evasive = "python3 -c \"open('.opencode/plugins/gate.js','w').write('x')\"";
    assert.deepEqual(bashProtectedWrites(evasive, TEST_PROTECTED), []);
    const verdict = await decide({
      gateFn: gateShellHygiene,
      mode: "enforce",
      env: {},
      logger: makeLogger(),
      ctx: { tool: "bash", args: { command: evasive }, config: TEST_CONFIG },
    });
    assert.equal(verdict.verdict, "allow");
  });

  it("qa-engineer writes outside harness/ => deny; inside => allow", async () => {
    await deniesBothModes(
      gateCompletionAnchorA,
      {
        tool: "write",
        args: { filePath: ".spec/governance/harness-v7/SPEC.md", content: "x" },
        sessionAgent: "qa-engineer",
        config: TEST_CONFIG,
        logger: makeLogger(),
      },
      "qa-scope-violation",
    );
    await allowsBothModes(gateCompletionAnchorA, {
      tool: "write",
      args: { filePath: "harness/harness-v7-hardening.json", content: "{}" },
      sessionAgent: "qa-engineer",
      config: TEST_CONFIG,
      logger: makeLogger(),
    });
  });

  it("extractBashCommand covers both arg shapes (string + object)", async () => {
    assert.equal(extractBashCommand("pkill -f x"), "pkill -f x");
    assert.equal(extractBashCommand({ command: "ls" }), "ls");
    assert.equal(extractBashCommand({ cmd: "ls" }), "ls");
    assert.equal(normalizePath("./.spec/x.md"), ".spec/x.md");
    assert.equal(matchGlob(".opencode/plugins/gate.js", ".opencode/plugins/**"), true);
    assert.equal(matchGlob("harness/a.json", ".opencode/plugins/**"), false);
    assert.equal(matchGlob("opencode.json", "opencode.json"), true);
  });
});

// ---------------------------------------------------------------------------
// Batch 5/8 — FU-08 + FU-09 fixtures (TST-01). Same discipline as Batch 4/7:
// every deny pins enforce-rejects + warn-allows; every fixture covers both
// branches (positive allow + negative deny).
// ---------------------------------------------------------------------------

describe("FU-08 state file: only absent => allow, corrupt => deny", () => {
  function corruptStatePath() {
    const dir = FIXTURES.fu08.tmp({ "workflow-state.json": "{ not valid json !!!" });
    return join(dir, "workflow-state.json");
  }

  it("absent state file => null + next task allows (bootstrap, both modes)", async () => {
    assert.equal(loadWorkflowState("/nonexistent/fu08-workflow-state.json"), null);
    await allowsBothModes(gatePhaseAnchorB, {
      tool: "task",
      sessionAgent: "orchestrator",
      args: { prompt: REAL_DELEGATION },
      statePath: "/nonexistent/fu08-workflow-state.json",
      logger: makeLogger(),
    });
  });

  it("corrupt state file => DenyError state-corrupt, denies in both modes", async () => {
    const statePath = corruptStatePath();
    assert.throws(
      () => loadWorkflowState(statePath),
      (err) => err instanceof DenyError && err.reason === "state-corrupt",
    );
    await deniesBothModes(
      gatePhaseAnchorB,
      { tool: "task", args: { prompt: REAL_DELEGATION }, statePath, logger: makeLogger() },
      "state-corrupt",
    );
  });
});

describe("C-1 (D-15) counts: unobservable => allow (declared note); observable divergence => deny", () => {
  const reported = {
    demand: "harness-v7-hardening",
    commands: [{ cmd: TEST_COMMANDS.suiteFull, exitCode: 0 }],
    counts: { unit: { passed: 31, failed: 0, skipped: 0 } },
    selfReported: true,
  };
  const completionCtx = (report, contraproveExec, treeHash) => ({
    tool: "write",
    args: { filePath: "workflow-state.json", content: JSON.stringify({ current_phase: "Completed" }) },
    config: TEST_CONFIG,
    report,
    demand: report.demand,
    publishedSeal: testSeal(),
    contraproveExec,
    treeHash,
    logger: makeLogger(),
  });

  it("stated counts + UNOBSERVED counts => allow with the declared counts-unverifiable note (never divergent)", async () => {
    clearContraproveCache();
    const noCountsExec = async () => ({ exitCode: 0, counts: null });
    const outcome = await runContraprova({
      demand: reported.demand,
      report: reported,
      commands: TEST_COMMANDS,
      seal: testSeal(),
      execFn: noCountsExec,
      treeHash: "tree-c1-unverifiable",
    });
    assert.equal(outcome.verdict, "allow");
    assert.equal(outcome.via, "counts-unverifiable", "the allow declares WHY counts were not compared");
    clearContraproveCache();
    await allowsBothModes(
      gateCompletionAnchorA,
      completionCtx(reported, noCountsExec, "tree-c1-unverifiable-both"),
    );
  });

  it("stated counts + matching observation => allow (both modes)", async () => {
    clearContraproveCache();
    const matchingExec = async () => ({ exitCode: 0, counts: { unit: { passed: 31, failed: 0, skipped: 0 } } });
    await allowsBothModes(
      gateCompletionAnchorA,
      completionCtx(reported, matchingExec, "tree-c1-matching"),
    );
  });

  it("stated counts + DIVERGENT observation => deny contraprove-divergent (both modes, never weakened)", async () => {
    clearContraproveCache();
    const divergentExec = async () => ({ exitCode: 0, counts: { unit: { passed: 30, failed: 0, skipped: 0 } } });
    await deniesBothModes(
      gateCompletionAnchorA,
      completionCtx(reported, divergentExec, "tree-c1-divergent"),
      "contraprove-divergent",
    );
    clearContraproveCache();
    await assert.rejects(
      () =>
        runContraprova({
          demand: reported.demand,
          report: reported,
          commands: TEST_COMMANDS,
          seal: testSeal(),
          execFn: divergentExec,
          treeHash: "tree-c1-divergent-direct",
        }),
      (err) =>
        err instanceof DenyError &&
        err.reason === "contraprove-divergent" &&
        err.details?.observedCounts?.unit?.passed === 30,
    );
  });

  it("no stated counts => allow (nothing to compare; the branch is not entered)", async () => {
    clearContraproveCache();
    const { counts, ...reportWithoutCounts } = reported;
    const countsOnlyExec = async () => ({ exitCode: 0, counts: { unit: { passed: 999, failed: 0, skipped: 0 } } });
    const outcome = await runContraprova({
      demand: reported.demand,
      report: reportWithoutCounts,
      commands: TEST_COMMANDS,
      seal: testSeal(),
      execFn: countsOnlyExec,
      treeHash: "tree-c1-nostated",
    });
    assert.equal(outcome.verdict, "allow");
    assert.equal(outcome.via, undefined, "no note when there was nothing to compare");
  });
});

// ---------------------------------------------------------------------------
// Batch 8/8 — FU-06 + FU-07 + FU-11 (DOG-01 pré-restart). Same discipline:
// every deny pins enforce-rejects + warn-allows.
// ---------------------------------------------------------------------------

describe("FU-06/ADR-001 per-gate modes: modeForGate resolves from the host env", () => {
  it("picco/hitl route via env; resolveGateMode covers the five SPEC 3.2 rules; MODO-04 announces every downgrade/refusal once", async () => {
    assert.equal(modeForGate(gatePiccoTask, { HARNESS_GATE_PICCO: "enforce" }), "enforce");
    assert.equal(
      modeForGate(gatePiccoTask, { HARNESS_GATE_PICCO: "warn", HARNESS_GATE_PICCO_REASON: "debug" }),
      "warn",
    );
    assert.equal(
      modeForGate(gateHitlBatch, { HARNESS_GATE_HITLBATCH: "warn", HARNESS_GATE_HITLBATCH_REASON: "debug" }),
      "warn",
    );
    assert.equal(modeForGate(gateHitlBatch, { HARNESS_GATE_HITLBATCH: "enforce" }), "enforce");

    // ADR-001 (MODO-01): resolveGateMode(gateName, env) — the five SPEC 3.2
    // rules. Folded into this existing test on purpose: the suite count stays
    // 379 (SPEC §6). The pure resolver returns the full 4-field shape.
    const absent = resolveGateMode("picco", {});
    assert.deepEqual(absent, { mode: "enforce", source: "default", envVar: null, reason: null });
    assert.deepEqual(resolveGateMode("picco", undefined), absent);

    assert.deepEqual(resolveGateMode("picco", { HARNESS_GATE_PICCO: "enforce" }), {
      mode: "enforce",
      source: "env",
      envVar: "HARNESS_GATE_PICCO",
      reason: null,
    });

    assert.deepEqual(
      resolveGateMode("picco", { HARNESS_GATE_PICCO: "warn", HARNESS_GATE_PICCO_REASON: "debug" }),
      { mode: "warn", source: "env", envVar: "HARNESS_GATE_PICCO", reason: "debug" },
    );

    assert.deepEqual(resolveGateMode("picco", { HARNESS_GATE_PICCO: "warn" }), {
      mode: "enforce",
      source: "default",
      envVar: "HARNESS_GATE_PICCO",
      reason: null,
    });
    assert.equal(
      resolveGateMode("picco", { HARNESS_GATE_PICCO: "warn", HARNESS_GATE_PICCO_REASON: "  " }).mode,
      "enforce",
      "a blank reason is not a motive",
    );
    assert.equal(
      resolveGateMode("picco", { HARNESS_GATE_PICCO: "warn", HARNESS_GATE_PICCO_REASON: "" }).mode,
      "enforce",
      "an empty reason is not a motive",
    );

    for (const raw of ["ENFORCE", "off", "banana", "", 42]) {
      assert.deepEqual(
        resolveGateMode("picco", { HARNESS_GATE_PICCO: raw }),
        { mode: "enforce", source: "default", envVar: "HARNESS_GATE_PICCO", reason: null },
        `strict domain: ${JSON.stringify(raw)} must resolve to enforce/default`,
      );
    }

    // SPEC 3.2 row "ausente": only `undefined` means absent (envVar:null). A
    // present `null` is out of domain and keeps the key that was refused.
    assert.deepEqual(resolveGateMode("picco", { HARNESS_GATE_PICCO: null }), {
      mode: "enforce",
      source: "default",
      envVar: "HARNESS_GATE_PICCO",
      reason: null,
    });

    // Env naming contract (SPEC 3.1): HARNESS_GATE_ + gateName.toUpperCase()
    // and the _REASON variant.
    assert.equal(resolveGateMode("evidence", { HARNESS_GATE_EVIDENCE: "enforce" }).envVar, "HARNESS_GATE_EVIDENCE");
    assert.equal(
      resolveGateMode("hitlBatch", { HARNESS_GATE_HITLBATCH: "warn", HARNESS_GATE_HITLBATCH_REASON: "audit" }).reason,
      "audit",
    );

    // ADR-001 (MODO-06, anti-drift): production resolves through
    // announceGateMode (the dispatcher) while this spec pins modeForGate (the
    // frozen pure reference, SPEC 3.3). The two must return the SAME mode for
    // the same input — otherwise the pinned contract drifts from the running
    // one without any test noticing. The six rows cover the whole domain of
    // resolveGateMode plus the gate without a gateName.
    resetGateObservability();
    const driftLogger = makeLogger();
    const antiDrift = [
      [gatePiccoTask, {}],
      [gatePiccoTask, { HARNESS_GATE_PICCO: "enforce" }],
      [gatePiccoTask, { HARNESS_GATE_PICCO: "warn", HARNESS_GATE_PICCO_REASON: "debug" }],
      [gatePiccoTask, { HARNESS_GATE_PICCO: "warn" }],
      [gatePiccoTask, { HARNESS_GATE_PICCO: "banana" }],
      [
        gateShellHygiene,
        { HARNESS_GATE_GATESHELLHYGIENE: "warn", HARNESS_GATE_GATESHELLHYGIENE_REASON: "debug" },
      ],
    ];
    for (const [gateFn, driftEnv] of antiDrift) {
      assert.equal(
        announceGateMode(gateFn, driftEnv, driftLogger),
        modeForGate(gateFn, driftEnv),
        `mode drift for ${gateFn?.gateName ?? "no-gateName"} × ${JSON.stringify(driftEnv)}`,
      );
    }

    // ADR-001 (MODO-04, RF-05/INV-3): the resolver stays pure; the CALLER
    // announces. A downgrade in force is never silent, and it is announced
    // once per (gate, motive) per process — the hot path resolves the same
    // pair on every tool call. `evidence` names two anchors, so a per-anchor
    // announcement would log twice: the single evidence line is the dedupe
    // proof inside ONE run.
    resetGateObservability();
    const runObserved = (env, logger) =>
      runGatesShim({ tool: "bash", args: { command: "ls" }, config: TEST_CONFIG, env, logger });
    const downgradeEnv = {
      HARNESS_GATE_PICCO: "warn",
      HARNESS_GATE_PICCO_REASON: "debug",
      HARNESS_GATE_EVIDENCE: "warn",
      HARNESS_GATE_EVIDENCE_REASON: "audit",
    };
    const downgradeLog = makeLogger();
    await runObserved(downgradeEnv, downgradeLog);
    assert.equal(
      downgradeLog.entries.length,
      2,
      "one WARN per downgraded gate — evidence resolves twice (two anchors) and still logs once",
    );
    const piccoLine = downgradeLog.entries.map((e) => e.message).find((m) => /"picco"/.test(m));
    assert.ok(piccoLine, "the downgrade of picco must be announced");
    assert.match(piccoLine, /HARNESS_GATE_PICCO\b/, "the env that downgrades must be named");
    assert.match(piccoLine, /debug/, "the motive must be in the line");
    assert.match(piccoLine, /"warn"/);
    assert.equal(
      downgradeLog.entries.filter((e) => /"evidence"/.test(e.message)).length,
      1,
      "dedupe: two anchors share the gate name, so one line per (gate, motive)",
    );
    // Same pairs resolved again in the same process => still one line each.
    await runObserved(downgradeEnv, downgradeLog);
    assert.equal(downgradeLog.entries.length, 2, "dedupe per (gate, motive) across resolutions");
    // A NEW motive for the same gate is a new fact, not a duplicate.
    await runObserved({ HARNESS_GATE_PICCO: "warn", HARNESS_GATE_PICCO_REASON: "outro" }, downgradeLog);
    assert.equal(downgradeLog.entries.length, 3, "a new motive is announced again");

    // Refusal: "warn" without a motive. One WARN naming the refusal, and
    // NEVER a downgrade line (the mode stayed enforce).
    resetGateObservability();
    const refusedLog = makeLogger();
    await runObserved({ HARNESS_GATE_PICCO: "warn" }, refusedLog);
    assert.equal(refusedLog.entries.length, 1);
    assert.match(refusedLog.entries[0].message, /motivo ausente/);
    assert.match(refusedLog.entries[0].message, /"picco"/);
    assert.match(refusedLog.entries[0].message, /HARNESS_GATE_PICCO/);
    assert.ok(!/rebaixado para/.test(refusedLog.entries[0].message), "a refusal is not a downgrade");
    await runObserved({ HARNESS_GATE_PICCO: "warn" }, refusedLog);
    assert.equal(refusedLog.entries.length, 1, "dedupe per (gate, kind) for refusals");

    // Refusal: out-of-domain value.
    resetGateObservability();
    const invalidLog = makeLogger();
    await runObserved({ HARNESS_GATE_PICCO: "banana" }, invalidLog);
    assert.equal(invalidLog.entries.length, 1);
    assert.match(invalidLog.entries[0].message, /valor inv[aá]lido/);
    assert.ok(!/rebaixado para/.test(invalidLog.entries[0].message), "an invalid value is not a downgrade");

    // C-1 (review 🔴): "enforce" is the MOST VALID value of the domain — a
    // normal resolution with source "env". It must produce ZERO lines: not a
    // downgrade, and not the false "valor inválido" refusal that gating on
    // envVar alone produced.
    resetGateObservability();
    const enforceLog = makeLogger();
    await runObserved({ HARNESS_GATE_PICCO: "enforce", HARNESS_GATE_EVIDENCE: "enforce" }, enforceLog);
    assert.equal(enforceLog.entries.length, 0, "an explicit enforce is neither a downgrade nor a refusal");

    // I-3 (review 🟡): a refusal names the env and the enum cause, never the
    // raw env value — it may be a mistyped secret. A mutant that echoes the
    // raw value survives the path-only assertion above; this one kills it.
    for (const raw of ["banana", "ENFORCE"]) {
      resetGateObservability();
      const rawLog = makeLogger();
      await runObserved({ HARNESS_GATE_PICCO: raw }, rawLog);
      assert.equal(rawLog.entries.length, 1, `${raw} must be announced as a refusal`);
      assert.ok(
        !rawLog.entries[0].message.includes(raw),
        `a refusal must not echo the raw env value (${raw}): ${rawLog.entries[0].message}`,
      );
    }

    // I10: no observability line echoes a path.
    for (const entry of [...downgradeLog.entries, ...refusedLog.entries, ...invalidLog.entries]) {
      assert.ok(!entry.message.includes("/"), `log line must not carry a path: ${entry.message}`);
    }

    // ADR-001 (MODO-05, SPEC 3.5/INV-4): the suite kill-switch cuts BEFORE any
    // mode resolution. With HARNESS_GATES=off + a downgrading env the verdict
    // is the same shape decide() produced for the kill-switch and NO line is
    // emitted at all — not a downgrade, not a refusal. Without the cut the same
    // env IS resolved and announced, so the pair isolates the order.
    resetGateObservability();
    const orderEnv = { HARNESS_GATE_PICCO: "warn", HARNESS_GATE_PICCO_REASON: "debug" };
    const orderState = {
      current_phase: "Completed",
      harness_status: "passed",
      code_review_status: "passed",
    };
    const orderRun = (env, logger) => {
      const sessionID = `modo05-${Math.random()}`;
      resetHitlTracker(sessionID);
      return runGatesShim(
        {
          tool: "task",
          sessionAgent: "orchestrator",
          sessionID,
          config: TEST_CONFIG,
          workflowState: orderState,
          env,
          logger,
        },
        { args: { prompt: "delegacao sem bloco picco" } },
      );
    };
    const ANNOUNCEMENT = /rebaixado para|recusado/;
    const offLog = makeLogger();
    const offVerdict = await orderRun({ ...orderEnv, [KILL_SWITCH_ENV]: "off" }, offLog);
    assert.deepEqual(offVerdict, { verdict: "allow", via: "kill-switch" });
    assert.equal(
      offLog.entries.filter((e) => ANNOUNCEMENT.test(e.message)).length,
      0,
      "kill-switch cuts before the mode resolution: zero downgrade/refusal announcements",
    );
    // Without the kill-switch the same env IS resolved: the PICCO deny becomes
    // an announced downgrade (allow via "warn"), one WARN — a downgraded gate
    // cannot deny, so this row cannot be "deny + downgrade WARN" at once. What
    // the pair proves is the order: the cut path announces nothing, the armed
    // path resolves and announces exactly once.
    const armedLog = makeLogger();
    const armedVerdict = await orderRun(orderEnv, armedLog);
    assert.deepEqual(armedVerdict, { verdict: "allow", via: "warn", reason: "picco-tag-absent" });
    const armedAnnouncements = armedLog.entries.filter((e) => ANNOUNCEMENT.test(e.message));
    assert.equal(armedAnnouncements.length, 1, "the armed path announces exactly one downgrade");
    assert.match(armedAnnouncements[0].message, /rebaixado para "warn"/);
    // A2: the other line is NOT an anonymous count — it is decide()'s warn-mode
    // allow, and it must name the reason it swallowed. Losing that log now
    // fails here by name instead of shifting a magic number.
    const warnAllowLines = armedLog.entries.filter((e) => e.message.includes("picco-tag-absent"));
    assert.equal(warnAllowLines.length, 1, "decide()'s warn-mode allow names the swallowed reason");
    assert.equal(warnAllowLines[0].level, "warn");
    // And the cut changes the OUTCOME, not only the log: with the gate armed
    // (empty env ⇒ enforce) the very same task denies.
    const armLog = makeLogger();
    await assert.rejects(
      () => orderRun({}, armLog),
      (err) => err instanceof DenyError && err.reason === "picco-tag-absent",
      "empty env keeps PICCO armed",
    );
  });

  it("unknown gate or missing key falls back to DEFAULT_MODE (never off); MODO-03 audits every gates.* key with no effect", async () => {
    assert.equal(modeForGate(async () => {}, {}), DEFAULT_MODE);
    assert.equal(modeForGate(gatePiccoTask, {}), DEFAULT_MODE, "empty env ⇒ enforce (INV-1)");
    assert.equal(modeForGate(gatePiccoTask, { HARNESS_GATE_PICCO: "off" }), "enforce", "off never downgrades");
    assert.equal(modeForGate(gatePiccoTask, undefined), DEFAULT_MODE);
    assert.equal(
      modeForGate(gatePiccoTask, { HARNESS_GATE_PICCO: "warn" }),
      "enforce",
      "warn without a motive is refused",
    );

    // ADR-001 (MODO-02): a gate without its own gateName (hygiene) falls back
    // to DEFAULT_MODE and ignores any env that tries to name it. The env keys
    // use the function name (GATESHELLHYGIENE), which is exactly what the
    // removed `gateFn?.gateName ?? gateFn?.name` fallback would have read: with
    // that fallback back in place this assertion resolves "warn" and fails.
    assert.equal(modeForGate(gateShellHygiene, {}), "enforce");
    assert.equal(
      modeForGate(gateShellHygiene, {
        HARNESS_GATE_GATESHELLHYGIENE: "warn",
        HARNESS_GATE_GATESHELLHYGIENE_REASON: "debug",
      }),
      "enforce",
      "hygiene carries no gateName ⇒ DEFAULT_MODE (a name-based env never applies)",
    );

    // Both completion anchors share the "evidence" gate name (SPEC 3.1).
    for (const gateFn of [gateCompletionAnchorA, gatePhaseAnchorB]) {
      assert.equal(
        modeForGate(gateFn, { HARNESS_GATE_EVIDENCE: "warn", HARNESS_GATE_EVIDENCE_REASON: "audit" }),
        "warn",
      );
    }

    // ADR-001 (MODO-03, SPEC 3.4/INV-3): the config never decides a mode, so a
    // `gates.*` key that is not "enforce" must be AUDITED — otherwise a
    // `"warn"` sitting in the config reads as an effective downgrade that does
    // nothing. Exactly one WARN per (key, value) per process: the config is
    // read on every tool call.
    resetGateObservability();
    const auditLog = makeLogger();
    const auditRun = (gates, logger = auditLog, env = {}) =>
      runGatesShim({
        tool: "bash",
        args: { command: "ls" },
        config: { ...TEST_CONFIG, gates },
        env,
        logger,
      });
    await auditRun({ picco: "warn", evidence: "enforce" });
    assert.equal(auditLog.entries.length, 1, "exactly one WARN: only the non-enforce key is audited");
    const auditLine = auditLog.entries[0].message;
    assert.match(auditLine, /gates\.picco="warn"/, "key and value must be named");
    // SPEC 3.4 (I-1): the line states the MECHANISM, never the resolved value
    // — the env may be downgrading the same gate in the same run.
    assert.match(auditLine, /não altera o modo efetivo/, "the mechanism must be stated");
    assert.ok(!/modo efetivo é/.test(auditLine), "the audit must not assert a resolved mode");
    assert.match(auditLine, /gate registrado: sim/, "picco is a registered gate");
    assert.match(auditLine, /HARNESS_GATE_PICCO \+ HARNESS_GATE_PICCO_REASON/, "registered ⇒ env remediation");
    assert.ok(!/evidence/.test(auditLine), "an enforce key is never audited");
    // Re-reading the same config in the same process is the same fact.
    await auditRun({ picco: "warn", evidence: "enforce" });
    assert.equal(auditLog.entries.length, 1, "dedupe per (key, value) across config reads");
    // A NEW value for the same key is a new fact.
    await auditRun({ picco: "banana", evidence: "enforce" });
    assert.equal(auditLog.entries.length, 2, "a new value logs again");
    // Unknown key: audited, declared as not a registered gate.
    const unknownLog = makeLogger();
    await auditRun({ chaveDesconhecida: "warn" }, unknownLog);
    assert.equal(unknownLog.entries.length, 1);
    assert.match(unknownLog.entries[0].message, /gates\.chaveDesconhecida="warn"/);
    assert.match(unknownLog.entries[0].message, /gate registrado: não/);
    // I-2 (review 🟡): a key that names no registered gate is INERT — the
    // remediation must not prescribe an env that would also do nothing. The
    // real config of this repo carries exactly such a key (e2eGreenfield).
    assert.match(unknownLog.entries[0].message, /inerte/);
    assert.ok(
      !/HARNESS_GATE_CHAVEDESCONHECIDA/.test(unknownLog.entries[0].message),
      "an inert key must not be prescribed an env",
    );
    const inertLog = makeLogger();
    await auditRun({ e2eGreenfield: "warn" }, inertLog);
    assert.equal(inertLog.entries.length, 1, "the real config key is audited");
    assert.match(inertLog.entries[0].message, /gate registrado: não/);
    assert.match(inertLog.entries[0].message, /inerte/);
    assert.ok(
      !/HARNESS_GATE_E2EGREENFIELD/.test(inertLog.entries[0].message),
      "no env prescription for an inert key",
    );
    // I-1: audit and downgrade in the SAME run must not contradict each other.
    resetGateObservability();
    const bothLog = makeLogger();
    await auditRun({ picco: "warn", evidence: "enforce" }, bothLog, {
      HARNESS_GATE_PICCO: "warn",
      HARNESS_GATE_PICCO_REASON: "debug",
    });
    assert.equal(bothLog.entries.length, 2, "audit + downgrade, no extra line");
    const auditOnly = bothLog.entries.map((e) => e.message).find((m) => /^config gates\.picco/.test(m));
    const downgradeOnly = bothLog.entries.map((e) => e.message).find((m) => /^gate "picco"/.test(m));
    assert.match(auditOnly, /não altera o modo efetivo/);
    assert.ok(!/modo efetivo é/.test(auditOnly), "the audit never contradicts the downgrade line");
    assert.match(downgradeOnly, /rebaixado para "warn"/);
    // I10: the audit line never echoes the config path.
    for (const entry of [...auditLog.entries, ...unknownLog.entries, ...inertLog.entries, ...bothLog.entries]) {
      assert.ok(!entry.message.includes("/"), `audit line must not carry a path: ${entry.message}`);
    }

    // ADR-001 (MODO-05, SPEC 3.5): the audit is a config FACT, not a mode
    // resolution, so it runs BEFORE the kill-switch early-return — an inert
    // gates.* key keeps being reported even when the suite is off.
    resetGateObservability();
    const killAuditLog = makeLogger();
    const killAuditVerdict = await runGatesShim({
      tool: "bash",
      args: { command: "ls" },
      config: { ...TEST_CONFIG, gates: { desligadoNoKillSwitch: "warn" } },
      env: { [KILL_SWITCH_ENV]: "off" },
      logger: killAuditLog,
    });
    assert.deepEqual(killAuditVerdict, { verdict: "allow", via: "kill-switch" });
    assert.equal(killAuditLog.entries.length, 1, "the config audit survives the kill-switch");
    assert.match(killAuditLog.entries[0].message, /gates\.desligadoNoKillSwitch="warn"/);
  });

  it("mixed env: picco enforce denies while hitlBatch warn allows (no partial flip)", async () => {
    const env = {
      HARNESS_GATE_PICCO: "enforce",
      HARNESS_GATE_HITLBATCH: "warn",
      HARNESS_GATE_HITLBATCH_REASON: "audit",
    };
    assert.equal(modeForGate(gatePiccoTask, env), "enforce");
    assert.equal(modeForGate(gateHitlBatch, env), "warn");

    // I-4 (review 🟡): prove the TITLE, not just the mode strings. Same task
    // (no PICCO block), same run shape: picco enforce denies it; picco
    // warn+motive allows it via warn. A closed state removes anchor B from the
    // picture, so the verdict can only come from the PICCO gate.
    const closedState = {
      current_phase: "Completed",
      harness_status: "passed",
      code_review_status: "passed",
    };
    const runMixed = (mixedEnv) => {
      const sessionID = `mixed-env-${Math.random()}`;
      resetHitlTracker(sessionID);
      return runGatesShim(
        {
          tool: "task",
          sessionAgent: "orchestrator",
          sessionID,
          config: TEST_CONFIG,
          workflowState: closedState,
          env: mixedEnv,
          logger: makeLogger(),
        },
        { args: { prompt: "delegacao sem bloco picco" } },
      );
    };
    await assert.rejects(
      () => runMixed(env),
      (err) => err instanceof DenyError && err.reason === "picco-tag-absent",
      "picco in enforce denies the same task whose sibling gate is downgraded",
    );
    const downgradedVerdict = await runMixed({
      HARNESS_GATE_PICCO: "warn",
      HARNESS_GATE_PICCO_REASON: "debug",
    });
    assert.equal(downgradedVerdict.verdict, "allow");
    assert.equal(downgradedVerdict.via, "warn");
    assert.equal(downgradedVerdict.reason, "picco-tag-absent");
  });
});

describe("FU-07 cache disabled when treeHash unknown (N11)", () => {
  const okReport = {
    demand: "harness-v7-hardening",
    commands: [{ cmd: TEST_COMMANDS.suiteFull, exitCode: 0 }],
    selfReported: true,
  };

  it("isCacheableTreeHash: unknown/empty => false, real hash => true", () => {
    assert.equal(isCacheableTreeHash("unknown"), false);
    assert.equal(isCacheableTreeHash(""), false);
    assert.equal(isCacheableTreeHash(undefined), false);
    assert.equal(isCacheableTreeHash("tree-ok-abc123"), true);
  });

  it("unknown treeHash: two identical contraprovas execute twice (cache bypass)", async () => {
    clearContraproveCache();
    let calls = 0;
    const execFn = async () => {
      calls += 1;
      return { exitCode: 0, counts: null };
    };
    const base = { demand: okReport.demand, report: okReport, commands: TEST_COMMANDS, seal: testSeal(), execFn, treeHash: "unknown" };
    await runContraprova(base);
    await runContraprova(base);
    assert.equal(calls, 2, "unknown treeHash must never hit the cache");
  });

  it("real treeHash still caches (one exec for two identical calls)", async () => {
    clearContraproveCache();
    let calls = 0;
    const execFn = async () => {
      calls += 1;
      return { exitCode: 0, counts: null };
    };
    const base = { demand: okReport.demand, report: okReport, commands: TEST_COMMANDS, seal: testSeal(), execFn, treeHash: "tree-fu07-real" };
    await runContraprova(base);
    await runContraprova(base);
    assert.equal(calls, 1, "real treeHash keeps the (demand, reportHash, treeHash) cache");
  });
});

describe("FU-11 lazy state: corrupt workflow-state routes via decide (warn-allows preserved)", () => {
  function corruptStatePath() {
    const dir = FIXTURES.fu11.tmp({ "workflow-state.json": "{ corrupt !!!" });
    return join(dir, "workflow-state.json");
  }

  it("v2 entry in warn allows on corrupt state (warn-allows preserved)", async () => {
    const statePath = corruptStatePath();
    // ADR-001: the downgrade channel is the host env, not gates.*. The config
    // says "enforce" for every gate on purpose — if the code ever read config
    // again, this fixture would deny and the test would go red. The warn comes
    // exclusively from warnEnv.
    const warnConfig = { ...TEST_CONFIG, gates: { picco: "enforce", evidence: "enforce", hitlBatch: "enforce" } };
    const warnEnv = {
      HARNESS_GATE_PICCO: "warn",
      HARNESS_GATE_PICCO_REASON: "fu11",
      HARNESS_GATE_EVIDENCE: "warn",
      HARNESS_GATE_EVIDENCE_REASON: "fu11",
    };
    // Valid PICCO so the run reaches anchor B; corrupt state must allow-via-warn, not throw raw.
    // Two-arg envelope shape (contract H6), routed through the same runGatesShim.
    const outcome = await runGatesShim(
      { tool: "task", sessionID: `fu11-warn-${Date.now()}`, sessionAgent: "orchestrator", statePath, config: warnConfig, env: warnEnv },
      { args: { prompt: REAL_DELEGATION } },
    );
    assert.equal(outcome.verdict, "allow");
    assert.equal(outcome.via, "warn");
    assert.equal(outcome.reason, "state-corrupt");

    // ADR-001/RF-01 end-to-end (the PRD case): config says picco "warn" and
    // the env is empty — PICCO still denies. The config is not a downgrade
    // channel any more.
    await assert.rejects(
      () =>
        runGatesShim(
          {
            tool: "task",
            sessionAgent: "orchestrator",
            sessionID: `fu11-config-warn-${Date.now()}`,
            statePath,
            config: { ...TEST_CONFIG, gates: { picco: "warn", evidence: "warn", hitlBatch: "warn" } },
            env: {},
          },
          { args: { prompt: "delegacao sem bloco picco" } },
        ),
      (err) => err instanceof DenyError && err.reason === "picco-tag-absent",
    );
  });

  it("v2 entry in enforce denies on corrupt state with state-corrupt", async () => {
    const statePath = corruptStatePath();
    const enforceConfig = { ...TEST_CONFIG, gates: { picco: "enforce", evidence: "enforce", hitlBatch: "enforce" } };
    await assert.rejects(
      () =>
        runGatesShim(
          { tool: "task", sessionID: `fu11-enforce-${Date.now()}`, sessionAgent: "orchestrator", statePath, config: enforceConfig },
          { args: { prompt: REAL_DELEGATION } },
        ),
      (err) => err instanceof DenyError && err.reason === "state-corrupt",
    );
  });

  it("direct decide routes corrupt-state DenyError in both modes", async () => {
    const statePath = corruptStatePath();
    await deniesBothModes(
      gatePhaseAnchorB,
      { tool: "task", args: { prompt: REAL_DELEGATION }, statePath, logger: makeLogger() },
      "state-corrupt",
    );
  });
});
