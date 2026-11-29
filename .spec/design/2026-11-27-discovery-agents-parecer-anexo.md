# Design — Discovery com parecer técnico anexo

Status: escolha A aprovada pelo owner em 2026-11-27.

## Intenção

Tornar `product-manager` e `engineer` contratos observáveis, não personas
decorativas, sem criar novos papéis. PM continua dono do `PRD.md`; engineer
continua dono do `RESEARCH.md` e passa a emitir **parecer técnico anexo** em vez
de “co-assinar” `PRD.md`/`ADR.md` sem semântica.

## Decisões

- `PRD.md`: propriedade exclusiva de `product-manager`, com §16 como aprovação
  humana. PM recomenda valor; owner decide; humano aprova.
- `RESEARCH.md`: propriedade de `engineer`. Nele vive o parecer técnico com
  `status`, viabilidade, riscos, premissas, fonte e ponto de HITL.
- Engineer não edita `PRD.md`, `ADR.md`, `SPEC.md` ou `TASKS.md`; registra
  divergência no parecer e a envia ao orquestrador.
- `AGENT.md` é SSoT. `.codex/agents/*.toml` e `.claude/agents/*.md` são
  publicações com o mesmo contrato; teste de paridade de conteúdo é adicionado.
- `harness-prd` e o roteiro do orquestrador passam a refletir essa posse.

## Aceite

- Teste estrutural novo valida os marcadores de comportamento e a paridade.
- Suíte de plugins/scripts, static/sdd/vendor e aceite clean-room permanecem verdes.
- Nenhum commit, branch, tag ou PR é criado sem pedido explícito.

## Fora do escopo

- Criar `product-owner` ou `business-analyst`.
- Permitir que engineer aprove produto, arquitetura ou aceite.
- Mudança de gates ou do schema de relatório.
