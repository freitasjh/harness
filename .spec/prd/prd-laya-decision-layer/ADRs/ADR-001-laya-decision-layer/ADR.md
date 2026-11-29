# ADR-001 — Laya como camada de decisão consultiva por projeto

- **prd-id**: `prd-laya-decision-layer` — `.spec/prd/prd-laya-decision-layer/PRD.md` (§16 **APROVADO** em 2026-11-27 pelo owner).
- **order**: 1 de 1 (`.spec/prd/prd-laya-decision-layer/ADR-INDEX.md`).
- **status**: `todo` — decisão redigida; `SPEC.md`/`TASKS.md` gerados pelo `sdd-compiler`.
- **branch**: `adr/prd-laya-decision-layer/01-laya-decision-layer`.
- **data**: 2026-11-27.
- **dono da decisão**: owner do harness.
- **insumo**: design aprovado `.spec/design/2026-11-27-laya-decision-layer-design.md`, `PRD.md`, `RESEARCH.md`, telemetria local e fontes externas datadas.

## Decisão

Adicionar uma camada de decisão consultiva, habilitada por projeto em
`harness.config.json`, com três modos: `off`, `shadow` e `active`. O padrão é
`off`. O decisor é um comando local `scripts/harness-decide.mjs` que recebe JSON
em stdin e devolve `agent`, `skill`, `phase`, `route`, `abstain`,
`prediction_set`, `unbound`, `reason_codes` e `policy_version` em stdout.

Laya é usada apenas como decisor de roteamento. `gate.js`, `checkAnchorB`,
`checkPicco`, `checkWriteAccess` e o HITL permanecem com autoridade final.
Nenhuma rota `auto` do decisor pode substituir um gate que negou. Em `active`,
qualquer pré-condição faltante degrada o modo efetivo para `shadow`; nunca para
`auto`.

## Motivo

O orquestrador decidia por prosa e por heurística. A telemetria local acumulou
sinais repetidos (`picco-tag-absent`, `agent-unknown`, `protected-path-write`,
`hitl-pause-required`) que indicam ambiguidade antes da delegação. Laya fornece
`abstain`, `prediction_set` e `route` com calibração, sem exigir que o harness
escreva um classificador próprio. A alternativa de aprendizado contínuo foi
descartada por licença não-comercial e risco de drift.

## Alternativas descartadas

- **Laya com `Learner`/`Escalator`** — exige `vegaml-learn` PolyForm
  Noncommercial para uso comercial; fica fora do PRD (RESEARCH, alternativa B).
- **Apenas scorecards internos** — úteis como rede de segurança, mas não dão
  sinal calibrado de ambiguidade; incorporados como pré-requisito, não como
  substituto (RESEARCH, alternativa C).
- **Colocar o decisor dentro de `gate.js`** — transformaria probabilidade em
  enforcement e quebraria o contrato determinístico/fail-closed.
- **Variável de ambiente de emergência** — invisível ao `doctor` e ao CI;
  criaria dois estados divergentes.

## depende-de

PRD `prd-laya-decision-layer` aprovado em 2026-11-27 (§16), RESEARCH.md, design
aprovado com decisões P1..P16 e a skill canônica `harness-prd`. Nenhuma ADR
anterior deste PRD.

## Interface congelada

Contrato consumível pelo implementador e pelos adaptadores. Nenhum item pode
ser emendado por prosa de implementação; mudança exige novo ADR.

**I1 — Modo por projeto.** `decisionLayer.mode` aceita `off|shadow|active`,
default `off`. Configuração por projeto, sem default global. 🟢 contrato.

**I2 — Local do comando.** `scripts/harness-decide.mjs`. JSON em stdin, JSON em
stdout. Adaptadores não conhecem a API do Laya. 🟢 contrato.

**I3 — Saída mínima.** `route`, `abstain`, `prediction_set`, `unbound`,
`reason_codes`, `policy_version`, mais `agent`, `skill` e `phase`. 🟢 contrato.

**I4 — Rota é autoridade, confiança não.** Gatear em `route`; `confidence`
nunca autoriza nada. `abstain` ou `prediction_set.length > 1` ⇒ `review`.
`unbound` é reportado, nunca roteia sozinho. 🟢 contrato.

**I5 — Falha segura.** Timeout, input inválido e erro de runtime ⇒ `route=review`.
Se pré-condição de `active` faltar, modo efetivo ⇒ `shadow` com
`reason_code=decision-degraded`. Nunca degradar para `auto`. 🟢 contrato.

**I6 — Telemetria.** Evento `decision_route` no JSONL existente, 0600 e rotação.
Somente metadados, `reason_codes` e `payload_hash`; nunca prompt, args ou path
absoluto. 🟢 contrato.

**I7 — Bootstrap.** `init` cria `mode: off`; `migrate` e `update` preservam
`mode`, `policyVersion` e `evalReport`. Nunca ligar sozinho. 🟢 contrato.

**I8 — Doctor.** Em `off`, ignora o bloco. Em `shadow`, avisa se runtime ou
eval faltar. Em `active`, falha se runtime, eval ou `policy_version` for
inválido. 🟢 contrato.

**I9 — Sem env kill switch.** A única fonte de ativação é `harness.config.json`.
🟢 contrato.

**I10 — Sem aprendizado contínuo.** `Learner`, `Escalator` e `vllm_teacher`
fora do escopo. Apenas Laya base Apache-2.0. 🟢 contrato.

**I11 — Sem rede.** Execução local em Python 3.10 isolado; nenhuma API
hospedada nos checks. 🟢 contrato.

**I12 — Paridade.** Mesmo contrato em OpenCode, Codex e Claude Code; divergência
de `policy_version` ⇒ `review` com `reason_code=policy-mismatch`. 🟢 contrato.

**I13 — Eval antes de `active`.** Pelo menos 50 decisões rotuladas por humano,
held-out separado, precisão de rota `auto` ≥ 0,95, zero regressão crítica e
CI/baseline verde. 🟢 contrato.

**I14 — Gates soberanos.** Nenhuma decisão do decisor autoriza escrita em path
protegido, fechamento de ciclo, commit, PR ou merge. 🟢 contrato.

## Fora desta decisão

- Implementação de aprendizado contínuo e negociação de licença comercial.
- Mudança em `gate.js`, `checkAnchorB`, `checkPicco` ou `checkWriteAccess`.
- Auto-mutação de skills/rules.
- Interface visual; o recurso é observável em `doctor`, status e telemetria.

## Consequências se estiver errado

- **R1 — Decisor tratado como autoridade:** mitigado por I4 e I14.
- **R2 — Degradação para `auto`:** mitigado por I5.
- **R3 — Vazamento de prompt/path:** mitigado por I6 e whitelist de payload.
- **R4 — Divergência entre hosts:** mitigado por I12.
- **R5 — `active` sem maturidade:** mitigado por I13 e I8.

## Status

`todo` — aguardando execução das tasks em `TASKS.md` sob este ADR.
