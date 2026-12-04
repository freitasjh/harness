# ADR-003 — Config forge e credencial via env + doctor

- **Status**: `proposed`
- **Data**: 2026-12-04
- **Ciclo**: `prd-forge-integration`
- **Fonte**: PRD §9 RF-05,RF-06 + §12 dependências

## Contexto
Forge precisa de `owner/repo` e `jira host/project` sem vazar token. Doctor não pode fazer rede.

## Decisão
Bloco `forge` opcional em `harness.config.json`:
`{enabled:false, github:{owner,repo}, jira:{host,projectKey}}`
Credencial só via env `GITHUB_TOKEN`, `JIRA_API_TOKEN`, `JIRA_EMAIL`. Doctor valida forma/env, nunca chama API.

## Alternativas descartadas
- **.env file versionado**: vaza segredo; descartada.
- **OAuth interativo**: fora do escopo §7.

## Consequências
- Boa: enabled:false desliga sem migrar board.
- Ruim: usuário precisa exportar env.

## Interface congelada
`harness.config.json#forge`, envs, `doctor --check-forge` (só forma).

**depende-de**: ADR-002.

## Confirmação
`doctor` sem rede + `rg` 0 segredos.

## Fora desta decisão
—
