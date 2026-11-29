# Design — P1 com adr-authoring sob harness-adr

Status: escolha A aprovada pelo owner em 2026-11-27.

## Intenção

Integrar `adr-authoring` ao P1 como detalhe de conteúdo do ADR, sem trocar a
skill canônica `harness-adr` e sem criar nova ADR. `architect` passa a ter
contrato observável e decide arquitetura a partir de PRD aprovado e do parecer
técnico do `engineer`.

## Decisões

- Cadeia: `PRD §16 aprovado → RESEARCH/parecer engineer → architect → ADR proposed + ADR-INDEX todo → humano → sdd-compiler`.
- `harness-adr` continua dona de `ADR.md`/`ADR-INDEX.md` e dos gates `ADR-01/02`.
- `adr-authoring` vira detalhe de conteúdo: A1..A9 são checklist semântico;
  `check-adr.mjs` é auto-checagem de forma, não prova do gate.
- Template adaptado ao harness: literal `Interface congelada`, `status:
  proposed` no rascunho mapeado para `todo` no índice, sem auto-aprovação.
- Entrada canônica do handoff é `.agents/skills/product-discovery-prd/assets/adr-handoff.md`;
  o inexistente `adr-authoring/assets/adr-handoff.md` deixa de ser citado.
- Ponte obrigatória do parecer do engineer: status, viabilidade, riscos,
  premissas/HITL, fontes e reversibilidade.
- `sdd-architecture-board` vira lente read-only; delta de arquitetura vai em
  `SPEC.md` e é mesclado por `sdd-compiler archive`.
- Arquiteto para em `ADR.md` + índice; não escreve `SPEC.md`, `TASKS.md`,
  código, branch ou commit.

## Aceite

- `harness-workflow` P1 e `harness-adr` referenciam `adr-authoring` sem duplicar dono.
- `architect` e `orchestrator` com critérios sequenciais ≤10 e paridade nos três hosts.
- Novo teste estrutural cobre handoff, template, board read-only e paridade.
- Suítes plugins/scripts, static/sdd/vendor e aceite clean-room verdes; dual-run sem hits.

## Fora do escopo

- Nova skill, nova ADR, mudança de gates, branch/commit/PR e validação semântica por LLM.
