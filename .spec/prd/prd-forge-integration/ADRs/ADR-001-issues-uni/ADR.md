# ADR-001 — Issues uni GitHub→Jira com JIRA_BOARD como SSoT

- **Status**: `proposed`
- **Data**: 2026-12-04
- **Ciclo**: `prd-forge-integration`
- **Fonte**: PRD `prd-forge-integration` §6/§9 RF-01,RF-02 + RESEARCH S1,S2 (2026-12-04) + decisão owner "incluit tudo, uni"

## Contexto

`JIRA_BOARD.md` é SSoT file-based sem espelho remoto. PRD exige ponte uni GitHub (origem) → Jira Cloud (espelho) para criar/listar/vincular/transicionar issues, mantendo `JIRA_BOARD.md` como verdade local e nunca board nativo no Jira. Credencial só via env, `forge.enabled:false` por default.

## Decisão

Implementar `forge/issues` **via MCP** (owner 2026-12-04):

1. `forge.enabled` + `forge.github {owner,repo}` + `forge.jira {host,projectKey}` + `forge.mcp {github, jira}` em `harness.config.json` (opcional, `enabled:false` default).
2. Comando `harness issue create|list|link|transition` que: valida `enabled` e **MCP disponível**, cria GH issue via **github-mcp-server** (`create_issue`) e espelho Jira via **Atlassian Remote MCP** (`createIssue`), grava `GH#` + `JIRA-xxx` + `externalId` no `JIRA_BOARD.md`. Fallback REST só para testes nock.
3. Transição `JIRA_BOARD.md` → Jira via MCP `getTransitions` + `transitionIssue` (Atlassian Remote MCP).
4. Fixtures nock + stubs MCP, sem rede no `doctor` (só forma/env + checa `mcp.json`).

## Alternativas descartadas

- **REST direto como primário**: mantido como fallback de teste, mas primário virou MCP — REST exige PAT em env e não aproveita OAuth centralizado do Atlassian Remote MCP + GitHub MCP (docs 2026-12-04).
- **Bidirecional já**: dobra complexidade e exige webhook Jira→GH fora do escopo uni do PRD §7; adiado para novo PRD.
- **gh CLI como primário**: depende de binário no CI e dificulta fixtures; fica como fallback doc, não como motor.
- **Jira Server**: fora do escopo Cloud-only (§7).
- **MCPs separados sem abstração**: descartado — harness expõe adapter único `forge/mcp` (ver `scripts/forge-mcp.mjs`).

## Consequências

- Boa: ciclo `TASKS → JIRA_BOARD → GH → Jira` fechado sem duplicar board.
- Ruim: `externalId` precisa reconciliação manual se GH/Jira divergirem; `doctor --check-forge` só avisa.
- Risco: vazamento de token mitigado por `rg` no CI e nunca logar token.

## Invariantes preservados

- `commands.suiteFull` selado intocado; `protectedPaths` + trailer continuam soberanos.
- `JIRA_BOARD.md` permanece SSoT; não cria board nativo no Jira.
- Sem rede no `doctor`.

## Interface congelada

`harness.config.json#forge` (opcional), `JIRA_BOARD.md` colunas `Key | Summary | GH# | Jira | Status`, comandos `harness issue *`.

**depende-de**: PRD. **Bloqueia**: ADR-002, ADR-003.

## Confirmação

`node --test` com nock para GH/Jira + `rg -n "ghp_|jira.*token"` 0 ocorrências + `doctor` valida forma sem rede.

## Fora desta decisão

Commit/push/PR (ADR-002); config detalhada de env (ADR-003).
