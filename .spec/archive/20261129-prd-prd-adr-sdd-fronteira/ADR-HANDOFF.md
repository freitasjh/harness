# Handoff ADR: fronteira de conteúdo ADR → SDD

- PRD de origem: `.spec/prd/prd-adr-sdd-fronteira/PRD.md`
- PRD §16: aprovado pelo owner em 2026-11-29; handoff `proposed`, ADR ainda não aberto
- Seção ou requisito de origem: PRD §4, §6 (escopo), §9 (RF-01..RF-07), §8 (DV-01)
- Status: proposed (handoff mínimo; nenhum ADR aberto)
- Decisor técnico: architect, após §16
- Data: 2026-11-29

## Contexto e problema

O ADR vem acumulando conteúdo executável que pertence à SPEC, enquanto docs ativos ainda descrevem `PROPOSAL.md`/`PLAN.md` no caminho ADR→SPEC→TASKS (`docs/FUNCIONAMENTO.md §5.2`; `.agents/skills/sdd-compiler/asserts/tasks-gate.md:8-12,23`). Sem fronteira explícita, a decisão vira guia de implementação e a rastreabilidade se duplica.

## Decisão proposta

ADR registra uma decisão com drivers, alternativas, consequência ruim, `depende-de`, `Interface congelada` como IDs/invariantes e confirmação em nível de decisão; SPEC é o único dono de RF/NFR executáveis, aceite, testes, Delta Specs e `I-n → RF-n`; TASKS é TDD-ready; VERIFY evidencia as 3 dimensões. Não fundir ADR com SPEC nem criar novo artefato de revisão.

## Opções consideradas

| Opção | Prós | Contras |
|---|---|---|
| Manter o contrato atual | Nenhuma mudança de docs agora | Redundância e drift permanecem (PRD §4) |
| Realinhar fronteira sem fundir artefatos | Rastreabilidade única na SPEC; decisão enxuta no ADR | Exige corrigir prosa e revisar o primeiro ADR piloto |

## Consequências

- Boa: menos duplicação conceitual entre ADR e SPEC; verificação continua em `ADR-01/02`, `check-adr` e `suiteFull` (`.agents/skills/adr-authoring/SKILL.md:93-109`; `.opencode/plugins/lib/prd-adr-pipeline/checks.mjs:384-388`).
- Ruim: o primeiro ADR piloto precisa de revisão de conteúdo; PRE-02 e PRE-05 seguem abertas até essa revisão (PRD §5).

## Confirmação

Revisar o ADR piloto: uma decisão, sem RF/NFR ou tarefas, `depende-de` e `Interface congelada` presentes; conferir na SPEC que todo `I-n` tem `RF-n` e que os docs alvos não citam PROPOSAL/PLAN no caminho ativo.

## Parecer técnico do engineer (anexo em RESEARCH.md)

- Status: emitido como insumo em `.spec/prd/prd-adr-sdd-fronteira/RESEARCH.md §6`; parecer não aprova produto, arquitetura nem aceite
- Viabilidade: tecnicamente viável a alternativa A (prosa + revisão do ADR piloto, sem gate novo); HITL-1 resolvido pelo owner em 2026-11-29 (afirmado no pedido), restando checklist de conteúdo no piloto. B exige path protegido, testes, trailer e nova decisão; C não resolve a dor (RESEARCH.md §3/§6)
- Riscos: R1 ADR virar guia de implementação (semântica não atestada por gate) — mitigação: confirmação com dono e link no piloto; R2 falsa garantia de `I-n → RF-n` sem predicado executorio — mitigação: contagem manual na SPEC; R3 handoff tratar parecer como aprovação — mitigação: HITL-2 (pendente); R4 correção documental esbarrar em path protegido/métrica errada — mitigação: HITL-3 (pendente) e baseline 1/2 corrigida em PRD §5 (RESEARCH.md §5/§6)
- Premissas e HITL: PRE-01 validada; PRE-02 parcial, PRE-03/04/05 abertas com donos em RESEARCH.md §5. HITL-1 resolvido; HITL-2 (product-manager: padrão do parecer em 100% dos handoffs) e HITL-4 (architect: ausência de comando/asserção/RF em `Interface congelada`) seguem pendentes; HITL-3 (orchestrator: correção documental) também pendente
- Fontes: X1 https://adr.github.io/madr/ (2026-11-29), X2 https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions (publicado 2011-11-15; consultado 2026-11-29), X3 https://adr.github.io/madr/decisions/adr-template.html (2026-11-29); locais em RESEARCH.md §2.1/§2.2, §5 e §6; `.agents/skills/sdd-compiler/asserts/tasks-gate.md:5-9`
- Reversibilidade: A é reversível por edição textual antes do piloto; após `accepted`, exige novo ADR com `superseded-by` (RESEARCH.md §6). Nenhum artefato fora deste diretório foi alterado

## Desvio do PRD

DV-01 (PRD §8): abertura com `prd-codex-port` em Testing/A6 pendente, autorizada pelo owner em 2026-11-29; guarda = nenhum artefato do ciclo anterior tocado, nenhum ADR/RESEARCH criado e `check-prd.mjs` executado antes da entrega.
