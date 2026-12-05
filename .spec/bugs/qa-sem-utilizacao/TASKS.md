# TASKS — Bugfix: QA declara entrega sem teste de utilização (browser/devTools)

> **Contexto**: `.spec/bugs/qa-sem-utilizacao/`
> **Tipo**: `bugfix` · **Classificação**: P0 (falsa sensação de entrega)
> **Origem**: relato do owner 2026-12-05 — QA não faz teste de utilização; funcionalidade entregue não funciona no uso real

## 1. Bug

O gate de Completed aceita `workflow-state.json → Completed` com suite unitária verde e nenhum exercício real da funcionalidade (browser via chrome-devtools, MCP real ou transcript de uso).

**Esperado**: alegar `evaluation.{telas,negocio,logica} = ok` exige prova de utilização (`report.e2e`); sem isso o gate nega `utilization-evidence-missing`.
**Atual**: `gateCompletionAnchorA` checa relatório + `frontend_evidence` (só quando `targets.frontend` é string não vazia; aqui é `null`) + contraprova de `suiteFull` com mocks. `report.e2e` é opcional e ninguém o exige.

## 2. Evidência (reproduzida, R1)

Gate chamado direto: report com `evaluation.logica ok`, sem campo `e2e`, contraprova stub verde ⇒ ALLOW (deveria negar).

| Peça | Valor medido | Efeito |
|---|---|---|
| `harness.config.json:e2e` | `baseUrl null, steps [], browserRequired false, skipPolicy n/a-explicit` | H3 vira "n/a justificado" por default |
| `targets.frontend` | `null` | `requireFrontendEvidence` retorna true sem checar (Q3=A) |
| schema `harness-report` | `e2e` opcional | relatório sem utilização é válido |
| `forge-*.spec.mjs` | `fetch`/`mcpCall` mockados | suite verde sem tocar GitHub/Jira/browser |

## 3. Causa raiz

`report.e2e` declarativo e opcional, sem mecanismo que o exija quando há alegação de funcionamento. `n/a justificado` virou permissão silenciosa.

## 4. Decisão

- `browserRequired true` ou `e2e.steps` não vazio ⇒ `report.e2e` com passos obrigatório.
- Backend puro alegando `ok` em `evaluation` sem `report.e2e` ⇒ deny.
- `report.e2e = { status: n/a, reason >= 10 chars }` permite `n/a` explícito justificado.

## 5. Tarefas (TDD)

- [x] QA-01 — Reprodução congelada (§2).
- [x] QA-02 — `requireUtilizationEvidence` em `gate.js` + `DENY_UTILIZATION` no core; chamada em anchor A; linha I14 no contrato.
- [x] QA-03 — Testes no `gate.spec.mjs` (deny sem e2e+ok; allow com steps; allow n/a justificado; mutation guard).
- [x] QA-04 — Verde: gate.spec do anchor + static-checks + sdd-checks.

## 6. Fora deste bugfix

- Browser real no CI; migração forge-git para MCP; tornar `e2e` required no schema.

## 7. Resultado (2026-12-04)

- R1 agora nega: ALLOW virou DENY `utilization-evidence-missing`.
- Matriz 5 cenários: deny/deny/allow/allow/deny + legado (sem evaluation) allow.
- Suites: plugins 25/25, gate.spec ok, forge ok, static-checks ok (só V14 NO_GIT ambiental), sdd-checks 7/7.
- Pré-existentes no HEAD (não causados por este fix): codex-adapter stdin vazio, acceptance-clean-room A1/A8+ (sem git remote no sandbox).
- Commit exige trailer `Harness-Gate-Change: <aprovador>` (paths protegidos tocados).
