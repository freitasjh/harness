# ADR-002 — Commit/push/PR auditáveis com trailer

- **Status**: `proposed`
- **Data**: 2026-12-04
- **Ciclo**: `prd-forge-integration`
- **Fonte**: PRD §9 RF-03,RF-04 + §6 escopo commit/push/PR

## Contexto
Commit/push/PR hoje são manuais fora do harness, sem validação de `protectedPaths` nem trailer `Harness-Gate-Change`. PRD exige automação auditável sem bypass de gate.

## Decisão
`harness commit|push|pr create` com:
1. Validação de `protectedPaths` antes de commit; sem trailer quando diff toca path protegido → nega com `protected-path-write`.
2. `harness pr create --title --body` inclui `Closes #<GH#>` + `JIRA-xxx` e link para board.
3. Push só após commit válido; PR via GH REST `POST /repos/{owner}/{repo}/pulls`.

## Alternativas descartadas
- **Merge automático**: fora do escopo §7; merge continua humano.
- **simple-git como única via**: viável mas a decidir na implementação; não congelado neste ADR.

## Consequências
- Boa: trilha `commit → push → PR → issue` auditável.
- Ruim: mais um comando para aprender.

## Interface congelada
Comandos `harness commit|push|pr create`, trailer `Harness-Gate-Change: <nome>`.

**depende-de**: ADR-001. **Bloqueia**: ADR-003.

## Confirmação
Fixtures + `git log --oneline` + `gh pr view` mock.

## Fora desta decisão
Config forge detalhada (ADR-003).
