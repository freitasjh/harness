// DL-06 — bootstrap init/migrate/update da camada de decisão (ADR-001 I7).
// Contrato congelado: init nasce `off`; migrate acrescenta campos ausentes sem
// ligar nem alterar valores do projeto; update nunca reescreve config existente;
// migrate com config corrompida falha antes de qualquer byte.
// Os verbos são chamados em processo (mesma função do CLI), com log capturado:
// o spawn de node perde stdout neste sandbox e não é assunto destas tasks.
import { describe, it, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runInit, runMigrate, runUpdate } from "../harness-sync.mjs";
import { tempScope } from "../test-temp.mjs";

const CONFIG = "harness.config.json";
const MANIFEST = ".harness-manifest.json";

const TMP = tempScope({ label: "decision-bootstrap" });
afterEach(() => TMP.cleanup());
after(() => TMP.cleanup());

function call(verb, target) {
  const lines = [];
  const log = (line) => lines.push(String(line));
  const options = { frontend: "react", log };
  if (verb === "init") options.suite = "node --test";
  const run = { init: runInit, migrate: runMigrate, update: runUpdate }[verb];
  const code = run(target, options);
  return { code, out: lines.join("\n") };
}

function readConfig(target) {
  return JSON.parse(readFileSync(join(target, CONFIG), "utf8"));
}

function writeConfig(target, config) {
  writeFileSync(join(target, CONFIG), `${JSON.stringify(config, null, 2)}\n`);
}

describe("DL-06 — bootstrap da camada de decisão", () => {
  it("init cria decisionLayer com mode off e valores seguros", () => {
    const target = TMP.tmp();
    const res = call("init", target);
    assert.equal(res.code, 0, res.out);
    assert.deepEqual(readConfig(target).decisionLayer, {
      mode: "off",
      policyVersion: "decision-v1",
      provider: "laya-local",
      timeoutMs: 1500,
      evalReport: "harness/decision-layer-eval.json",
    });
  });

  it("init publica scripts/lib para o doctor importar o resolvedor do provider", () => {
    const target = TMP.tmp();
    const res = call("init", target);
    assert.equal(res.code, 0, res.out);
    const provider = join(target, "scripts", "lib", "laya-provider.mjs");
    assert.equal(existsSync(provider), true);
    const manifest = JSON.parse(readFileSync(join(target, MANIFEST), "utf8"));
    assert.equal("scripts/lib/laya-provider.mjs" in manifest.files, true);
  });

  it("init e update publicam o decisor e o runner de eval no manifesto", () => {
    const target = TMP.tmp();
    assert.equal(call("init", target).code, 0);
    const published = ["scripts/harness-decide.mjs", "scripts/decision-eval.mjs"];
    for (const rel of published) {
      assert.equal(existsSync(join(target, rel)), true, rel);
      const manifest = JSON.parse(readFileSync(join(target, MANIFEST), "utf8"));
      assert.equal(rel in manifest.files, true, rel);
    }

    const before = published.map((rel) => readFileSync(join(target, rel), "utf8"));
    const res = call("update", target);
    assert.equal(res.code, 0, res.out);
    const manifest = JSON.parse(readFileSync(join(target, MANIFEST), "utf8"));
    for (const rel of published) assert.equal(rel in manifest.files, true, rel);
    assert.deepEqual(published.map((rel) => readFileSync(join(target, rel), "utf8")), before);
  });

  it("migrate preserva mode active, policyVersion e evalReport e completa o que falta", () => {
    const target = TMP.tmp();
    assert.equal(call("init", target).code, 0);
    const config = readConfig(target);
    config.project = "meu-projeto";
    config.decisionLayer = {
      mode: "active",
      policyVersion: "decision-v2",
      evalReport: "harness/eval-do-projeto.json",
    };
    writeConfig(target, config);

    const res = call("migrate", target);
    assert.equal(res.code, 0, res.out);
    const migrated = readConfig(target);
    assert.equal(migrated.project, "meu-projeto");
    assert.equal(migrated.decisionLayer.mode, "active");
    assert.equal(migrated.decisionLayer.policyVersion, "decision-v2");
    assert.equal(migrated.decisionLayer.evalReport, "harness/eval-do-projeto.json");
    assert.equal(migrated.decisionLayer.provider, "laya-local");
    assert.equal(migrated.decisionLayer.timeoutMs, 1500);

    const bytes = readFileSync(join(target, CONFIG), "utf8");
    const second = call("migrate", target);
    assert.equal(second.code, 0, second.out);
    assert.match(second.out, /update: 0 file\(s\) written/);
    assert.equal(readFileSync(join(target, CONFIG), "utf8"), bytes);
  });

  it("migrate de config sem bloco acrescenta off, nunca liga", () => {
    const target = TMP.tmp();
    assert.equal(call("init", target).code, 0);
    const config = readConfig(target);
    delete config.decisionLayer;
    writeConfig(target, config);

    const res = call("migrate", target);
    assert.equal(res.code, 0, res.out);
    assert.equal(readConfig(target).decisionLayer.mode, "off");
  });

  it("update não altera uma config existente com mode active", () => {
    const target = TMP.tmp();
    assert.equal(call("init", target).code, 0);
    const config = readConfig(target);
    config.decisionLayer.mode = "active";
    writeConfig(target, config);
    const bytes = readFileSync(join(target, CONFIG), "utf8");

    const res = call("update", target);
    assert.equal(res.code, 0, res.out);
    assert.equal(readFileSync(join(target, CONFIG), "utf8"), bytes);
    assert.equal(readConfig(target).decisionLayer.mode, "active");
  });

  it("migrate com config corrompida falha sem sobrescrever nada", () => {
    const target = TMP.tmp();
    assert.equal(call("init", target).code, 0);
    const configPath = join(target, CONFIG);
    const manifestPath = join(target, MANIFEST);
    writeFileSync(configPath, "{ nao e json");
    const configBytes = readFileSync(configPath, "utf8");
    const manifestBytes = readFileSync(manifestPath, "utf8");

    const res = call("migrate", target);
    assert.equal(res.code, 1);
    assert.match(res.out, /config inválido/);
    assert.equal(readFileSync(configPath, "utf8"), configBytes);
    assert.equal(readFileSync(manifestPath, "utf8"), manifestBytes);
  });
});
