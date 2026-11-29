# ADR-INDEX — prd-adr-sdd-fronteira

> Ledger 1:1 com `ADRs/**`: uma linha por ADR; a ordem é a de merge.
> Contrato das colunas: `order` inteiro ≥1 · `status` ∈ todo|in-progress|merged|dropped ·
> `depends_on` declarado · `dir` = `ADRs/ADR-00N-{slug}/` · `branch` =
> `adr/{prd-id}/{nn}-{slug}` · `merge` preenchido somente quando `status=merged` ·
> `unit` ∈ `adr`|`legacy` (`.opencode/plugins/lib/prd-adr-pipeline/checks.mjs:61-71`).
>
> `unit: adr` desde que `SPEC.md` e `TASKS.md` foram gerados pelo `sdd-compiler`
> para ADR-001; antes disso a linha era `todo`/`legacy` para não reprovar
> `ADR-01` (`.opencode/plugins/lib/prd-adr-pipeline/checks.mjs:392-408`). O ADR
> foi aprovado pelo owner em 2026-11-29. `branch` é o nome planejado, não branch
> criada; não houve PR. O campo `merge` registra a aprovação humana de archive
> em 2026-11-29, sem inventar PR ou commit. A linha nasce junto com o `ADR.md`.

| order | id | title | status | depends_on | dir | branch | merge | unit |
|---|---|---|---|---|---|---|---|---|
| 1 | ADR-001 | Fronteira de conteúdo ADR→SDD: decisão no ADR, execução na SPEC | merged | PRD | ADRs/ADR-001-fronteira-conteudo-adr-sdd | adr/prd-adr-sdd-fronteira/01-fronteira-conteudo-adr-sdd | owner-approved-2026-11-29 (sem PR) | adr |
