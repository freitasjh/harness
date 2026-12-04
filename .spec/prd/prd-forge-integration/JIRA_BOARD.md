# JIRA_BOARD — prd-forge-integration (EPIC: forge uni)

> Classificação: **EPIC** (Feature) · prd-id: `prd-forge-integration`
> SSoT local: `JIRA_BOARD.md` espelha GitHub → Jira (uni). Remoto só Cloud REST v3.

| Key | Summary | RF | Prioridade | Risco | Depende de | GH# | Jira | Status |
|---|---|---|---|---|---|---|---|---|
| FORGE-01 | Criar issue GH + espelho Jira | RF-01 | P0 | Alto | — | 123 | HARN-1 | DONE |
| FORGE-02 | Transição board → Jira (Todo/In Progress/Done) | RF-02 | P0 | Alto | FORGE-01 | — | HARN-1 | DONE |
| FORGE-03 | Commit/push com trailer para protectedPaths | RF-03 | P0 | Alto | — | — | — | DONE |
| FORGE-04 | PR com Closes # + JIRA key | RF-04 | P0 | Médio | FORGE-01,FORGE-03 | 124 | HARN-1 | DONE |
| FORGE-05 | Config forge + env + doctor | RF-05,RF-06 | P0 | Médio | — | — | — | DONE |
| FORGE-06 | Fixtures nock GH/Jira sem rede | RF-07 | P0 | Médio | FORGE-01,FORGE-05 | — | — | DONE |

**Regra**: uma task por loop, teste antes do código, atualizar esta tabela após cada task, `code-reviewer` ao fim de cada batch. `enabled:false` por default.
