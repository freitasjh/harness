# RESEARCH — prd-forge-integration

> prd-id: prd-forge-integration — ponte uni GitHub → Jira + commit/push/PR

## 1. Questão de pesquisa
Como espelhar issues de forma uni GitHub→Jira e automatizar commit/push/PR sem vazar token nem quebrar dual-run?

## 2. Alternativas consideradas

| ID | Opção | Fonte (URL + data) | Prós | Contras | Veredito |
|---|---|---|---|---|---|
| A1 | GitHub REST `POST /repos/{owner}/{repo}/issues` + Jira Cloud REST `POST /rest/api/3/issue` via `octokit` | https://docs.github.com/en/rest/issues/issues#create-an-issue (2026-12-04) ; https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/#api-rest-api-3-issue-post (2026-12-04) | fixtures com nock, sem `gh` instalado | precisa dois clients | **escolhida** (base do ADR-01) |
| A2 | `gh` CLI (`gh issue create`, `gh pr create`) | https://cli.github.com/manual/gh_issue_create (2026-12-04) | já no CI, menos código | difícil mockar, depende de binário | descartada — fica como fallback doc |
| A3 | Jira Server REST | https://developer.atlassian.com/server/jira/platform/rest-apis/ (2026-12-04) | cobre on-prem | fora do escopo Cloud-only do PRD | descartada |
| B1 | `harness commit/push` via `simple-git` | https://github.com/steveukx/git-js (2026-12-04) | valida trailer antes de push | extra dep | a decidir no ADR-02 |
| B2 | `forge` bloco em `harness.config.json` opcional | observado: harness.config.json:version 2 | SSoT, doctor valida forma sem rede | — | escolhida |

## 3. Fontes com data
- S1 https://docs.github.com/en/rest/issues/issues (2026-12-04) — Issues API, PAT fine-grained, `externalId` via body
- S2 https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues (2026-12-04) — Create issue, transitions `GET /rest/api/3/issue/{key}/transitions`
- S3 https://cli.github.com/manual/gh_pr_create (2026-12-04) — PR create com `Closes #`
- S4 https://developer.atlassian.com/cloud/jira/platform/rest/v3/intro/#authentication (2026-12-04) — API token via Basic (email:token)

## 4. Riscos, reversibilidade e spike
- Token: Basic `email:token` base64 — nunca logar; `rg` no CI (PRD M6). Reversível: rotacionar token.
- Rate limit: GitHub 5000/h, Jira 10 req/s — backoff exponencial, M2 vira `review` em 429.
- Spike timeboxed (2h): criar issue GH + espelho Jira com nock, provar link `GH# ↔ JIRA-xxx` no `JIRA_BOARD.md`.

## 5. Parecer técnico anexo (engineer)
- **Status**: viável
- **Viabilidade**: alta — RESTs estáveis, sem SDK obrigatório.
- **Riscos**: vazamento de token (alto), divergência board↔remoto (médio), transições Jira custom (baixo).
- **Premissas/HITL**: `GITHUB_TOKEN` e `JIRA_API_TOKEN` via env; `JIRA_HOST` + `projectKey` no `forge` config; `doctor --check-forge` só forma.
- **Reversibilidade**: `enabled:false` desliga sem migrar dados; board local permanece.
- **Fontes**: S1..S4 acima (com data); sem inferência de URL.
