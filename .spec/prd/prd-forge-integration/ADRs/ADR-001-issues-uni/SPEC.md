# SPEC — ADR-001 Issues uni

> prd: prd-forge-integration · adr: ADR-001-issues-uni

## 1. Objetivo
Espelhar issues uni GH→Jira mantendo JIRA_BOARD.md como SSoT.

## 2. Requisitos (RF-01, RF-02, RF-07)

- RF-01: `harness issue create --title --body` cria GH issue e Jira issue, grava GH# + JIRA key no JIRA_BOARD.md. Verificável: fixtures nock + GETs.
- RF-02: `harness issue transition --key FORGE-01 --status Done` move no Jira. Verificável: nock de transitions.
- RF-07: fixtures sem rede, doctor sem rede.

## 3. Contrato

- Config: `harness.config.json#forge {enabled:boolean, github:{owner,repo}, jira:{host,projectKey}}`
- Env: `GITHUB_TOKEN`, `JIRA_API_TOKEN`, `JIRA_EMAIL`
- CLI: `harness issue create|list|link|transition` (exit 2 + mensagem se disabled ou token ausente)
- JIRA_BOARD.md: adiciona colunas GH# + Jira (compatível com jira-microtask-breaker)

## 4. Não entra
Bidirecional, Jira Server, OAuth interativo.

## 5. Verificação
- `node --test` com nock para GH `POST /repos/:owner/:repo/issues` e Jira `POST /rest/api/3/issue`
- `rg` 0 segredos
- `doctor` sem rede valida forma

## 6. Segurança
Nunca logar token; Basic auth Jira via `email:token` base64 só em memória.
