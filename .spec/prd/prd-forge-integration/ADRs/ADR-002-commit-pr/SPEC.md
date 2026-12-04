# SPEC — ADR-002 Commit/PR
> prd: prd-forge-integration · adr: ADR-002-commit-pr
## Requisitos RF-03,RF-04
- RF-03: commit/push validam protectedPaths, exigem trailer.
- RF-04: pr create com Closes # e JIRA key.
## Contrato
- `harness commit -m "..." --trailer "Harness-Gate-Change: <nome>"`
- `harness pr create --title --issue GH#`
## Verificação
git log + nock para POST /pulls
