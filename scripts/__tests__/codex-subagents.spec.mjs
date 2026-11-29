import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ALLOWED_TOOLS,
  canonicalToolName,
  isAllowedToolName,
  runAdapter,
} from "../../.codex/hooks/pre_tool_use.mjs";
import { tempScope } from "../test-temp.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCOPE = tempScope({ label: "codex-subagents" });
const VALID_PICCO = "prd-codex-port <open_questions></open_questions>";
const GATES_ENV_AT_START = process.env.HARNESS_GATES;

beforeEach(() => { delete process.env.HARNESS_GATES; });
afterEach(() => {
  if (GATES_ENV_AT_START === undefined) delete process.env.HARNESS_GATES;
  else process.env.HARNESS_GATES = GATES_ENV_AT_START;
  SCOPE.cleanup();
});

function adapterOpts() {
  const dir = SCOPE.tmp();
  const workflowStatePath = path.join(dir, "workflow-state.json");
  writeFileSync(workflowStatePath, JSON.stringify({
    current_feature: "prd-codex-port",
    current_phase: "Completed",
    harness_status: "passed",
    code_review_status: "passed",
  }));
  return { statePath: path.join(dir, "state.json"), workflowStatePath };
}

function toolEvent(toolName, prompt = VALID_PICCO) {
  return {
    hook_event_name: "PreToolUse",
    tool_name: toolName,
    sessionAgent: "orchestrator",
    tool_input: { prompt },
    session_id: "S1",
    cwd: ROOT,
  };
}

describe("Codex — ferramentas de subagent", () => {
  it("permitem spawn e controle de threads", () => {
    for (const name of ["Agent", "spawn_agent", "send_input", "wait_agent", "close_agent"]) {
      assert.ok(ALLOWED_TOOLS.has(name), `tool ausente: ${name}`);
      assert.equal(isAllowedToolName(name), true);
    }
  });

  it("mantêm task legado permitido", () => {
    assert.equal(isAllowedToolName("task"), true);
  });

  it("injeta condução orchestrator no SessionStart", () => {
    const file = fileURLToPath(new URL("../../.codex/hooks/pre_tool_use.mjs", import.meta.url));
    const source = readFileSync(file, "utf8");
    assert.match(source, /conduza a sessao como orchestrator/);
    assert.match(source, /spawn_agent/);
  });

  it("whenPrefixedMultiAgentNames_thenCanonicalToolNameStripsPrefix", () => {
    for (const tool of ["spawn_agent", "send_input", "wait_agent", "close_agent"]) {
      assert.equal(canonicalToolName(`multi_agent_v1_${tool}`), tool);
      assert.equal(canonicalToolName(`multi_agent_v1${tool}`), tool);
    }
    assert.equal(canonicalToolName("bash"), "bash");
  });

  it("whenRuntimeSendsPrefixedNames_thenAllowlistAcceptsBothSpellings", () => {
    for (const tool of ["spawn_agent", "send_input", "wait_agent", "close_agent"]) {
      for (const name of [`multi_agent_v1_${tool}`, `multi_agent_v1${tool}`]) {
        assert.equal(isAllowedToolName(name), true, `tool negado: ${name}`);
      }
    }
    assert.equal(isAllowedToolName("multi_agent_v1_unknown_tool"), false);
  });

  it("whenPrefixedDelegationTool_thenPiccoGateStillApplies", async () => {
    const result = await runAdapter(toolEvent("multi_agent_v1_spawn_agent", "sem picco"), adapterOpts());
    assert.equal(result.verdict, "deny");
    assert.equal(result.reason, "picco-tag-absent");
  });

  it("whenPrefixedOrchestrationTools_thenTheyAreNotClassifiedAsTask", async () => {
    const opts = adapterOpts();
    for (const name of [
      "multi_agent_v1_close_agent",
      "multi_agent_v1_wait_agent",
      "multi_agent_v1_send_input",
      "multi_agent_v1close_agent",
    ]) {
      const result = await runAdapter(toolEvent(name, "sem picco"), opts);
      assert.equal(result.verdict, "allow", `${name}: ${result.reason}`);
    }
  });

  it("whenThirdPrefixedDelegationOccurs_thenHitlStillPauses", async () => {
    const opts = adapterOpts();
    const event = toolEvent("multi_agent_v1_spawn_agent");
    for (let i = 0; i < 2; i += 1) {
      const result = await runAdapter(event, opts);
      assert.equal(result.verdict, "allow", `delegação ${i + 1}: ${result.reason}`);
    }
    const third = await runAdapter(event, opts);
    assert.equal(third.verdict, "deny");
    assert.equal(third.reason, "hitl-pause-required");
  });

  it("whenCanonicalDelegationName_thenPiccoGateStillApplies", async () => {
    const result = await runAdapter(toolEvent("spawn_agent", "sem picco"), adapterOpts());
    assert.equal(result.verdict, "deny");
    assert.equal(result.reason, "picco-tag-absent");
  });
});
