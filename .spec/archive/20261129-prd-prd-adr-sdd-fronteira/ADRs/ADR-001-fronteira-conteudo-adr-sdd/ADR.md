---
status: accepted
date: 2026-11-29
decision-makers: architect (autoria P1); owner (aprovação em 2026-11-29)
consulted: engineer (parecer em RESEARCH.md §6); owner (HITL-1, 2026-11-29)
informed: product-manager; orchestrator
confidence: medium-high — forma verificada; semântica depende de revisão humana
prd: .spec/prd/prd-adr-sdd-fronteira/PRD.md
origin: RF-01, RF-02, RF-05, RF-07 e PRD §4, §6, §8
approved-by: owner humano (autorização explícita "aprovado" em conversa)
approved-at: 2026-11-29
superseded-by: ""
---

# ADR-001 — Fronteira de conteúdo ADR→SDD

## 1. Context and Problem Statement

O ADR do harness vem acumulando conteúdo executável que também é reivindicado
pela SPEC. A direção aprovada pelo owner separa decide e executa
(`PRD.md:20,143-146`) e veda fundir ADR com SPEC ou criar artefato novo de
revisão (`PRD.md:28`); o handoff registra a decisão proposta em
`ADR-HANDOFF.md:14-16`.

As forças em tensão são: registro curto e verificável versus rastreabilidade
executável sem duplicação; disciplina de conteúdo versus ausência de predicado
semântico no gate. A1..A9 são checklist semântico e `check-adr` mede só forma
(`.agents/skills/adr-authoring/SKILL.md:93-109`,
`.agents/skills/adr-authoring/scripts/check-adr.mjs:2,103-143`); `ADR-01` mede
só a presença dos rótulos `depende-de` e `interface congelada`
(`.opencode/plugins/lib/prd-adr-pipeline/checks.mjs:384-388`). A prosa ativa
ainda descreve `PROPOSAL.md`/`PLAN.md` no caminho corrente
(`docs/FUNCIONAMENTO.md §5.2`), com correção parcial em
`.agents/skills/sdd-compiler/asserts/tasks-gate.md:5-9`.

Restrições deste turno: parecer técnico é insumo, não aprovação
(`RESEARCH.md §6`); nenhum gate, estado, branch ou commit; write scope limitado
a este `ADR.md` e ao `ADR-INDEX.md` do PRD.

## 2. Decision Drivers

- Uma decisão significativa por ADR, com origem rastreável ao PRD e ao handoff
  (`.agents/skills/adr-authoring/SKILL.md:97-105`).
- Zero duplicação de requisitos executáveis no ADR e rastreabilidade única na
  SPEC (`PRD.md:51-52,101-102`).
- Verificação pelos mecanismos existentes, sem gate, runtime ou artefato novo
  (`RESEARCH.md §3`; `PRD.md:105`).
- Reversibilidade antes da aprovação humana; mudança depois do aceite exige
  novo ADR com `superseded-by` (`RESEARCH.md §6`).
- Separação de papéis: arquiteto registra, engineer atesta viabilidade, owner
  aprova (`ADR-HANDOFF.md:34-41`).

## 3. Considered Options

- A — contrato de conteúdo em prosa, revisão documental do ADR piloto e gates
  atuais (`RESEARCH.md §3`, alternativa A).
- B — predicado novo no gate para rejeitar conteúdo executável no ADR e exigir
  cobertura na SPEC (`RESEARCH.md §3`, alternativa B).
- C — manter o contrato atual e decidir a fronteira caso a caso
  (`RESEARCH.md §3`, alternativa C).

## 4. Decision Outcome

Adotamos a alternativa A porque atende aos drivers com menos acoplamento: o
ADR registra uma decisão com drivers, alternativas, consequência ruim,
`depende-de`, `Interface congelada` como IDs e invariantes, e confirmação em
nível de decisão; a SPEC é o único dono de requisitos executáveis, aceite,
testes, Delta Specs e rastreabilidade `I-n → RF-n`; TASKS é TDD-ready e VERIFY
evidencia as três dimensões. Não há fusão ADR/SPEC nem artefato de revisão
novo. O owner aceitou A em 2026-11-29 (HITL-1, afirmado no pedido); o registro
foi aprovado pelo owner em 2026-11-29, conforme frontmatter; a linha do índice
continua `todo`/`legacy` até a geração de `SPEC.md`/`TASKS.md`
(`docs/FUNCIONAMENTO.md §5.5`).

## 5. Consequences

- Good, because a rastreabilidade executável passa a ter um único dono e a
  decisão deixa de duplicar conteúdo da SPEC; `ADR-01/02`, `check-adr` e
  `suiteFull` seguem como mecanismo de verificação
  (`.opencode/plugins/lib/prd-adr-pipeline/checks.mjs:384-388`; `RESEARCH.md §6`).
- Bad, because a fronteira semântica não é atestada por gate: um ADR pode
  continuar virando guia de implementação e a cobertura `I-n → RF-n` depende de
  revisão documental (`RESEARCH.md §4, §5`; `PRD.md:59-62`). A mitigação é a
  confirmação em nível de decisão, com dono e link na §7; HITL-2, HITL-3 e
  HITL-4 seguem abertos.
- Bad, because a linha do índice fica `unit: legacy` até a SPEC e as TASKS
  existirem: neste turno há decisão proposta, não unidade de entrega completa.

## 6. Pros and Cons of the Options

### A — prosa + revisão do piloto, gates existentes

- Good, because usa A1..A9, `sdd-compiler`/asserts e `ADR-01/02` como estão,
  sem superfície nova de runtime (`RESEARCH.md §3`, linha A; `RESEARCH.md §6`).
- Bad, because exige disciplina de revisão: "zero requisitos no ADR" e
  "sem comando em `Interface congelada`" não têm predicado executorio
  (`RESEARCH.md §4`, S-01).

### B — predicado novo no gate

- Good, because daria falha determinística em CI se o predicado estiver correto
  (`RESEARCH.md §3`, linha B).
- Bad, because toca path protegido, exige testes, trailer e nova decisão, além
  de acoplar prosa do ADR ao gate e arriscar falso positivo ou falsa garantia
  (`RESEARCH.md §3, §5`; `PRD.md:88`). Descartada neste turno pelo write scope
  e pela escolha A do owner.

### C — manter contrato atual

- Good, because não exige mudança imediata (`RESEARCH.md §3`, linha C).
- Bad, because não resolve a dor aprovada em §16: ADR volta a ser guia de
  implementação e a rastreabilidade duplica (`RESEARCH.md §3`, linha C;
  `PRD.md:38`). Descartada por insuficiência, não por falta de informação.

## 7. Confirmation

Confirmação em nível de decisão, não de implementação: revisão documental de
architect sobre este registro e sobre a linha do índice, com sinal de
falsificação, dono e link. Sinal de falsificação: presença, neste ADR ou em
`Interface congelada`, de requisito executável numerado, critério de aceite,
comando, asserção, cronograma ou ordem de implementação; ou aparecimento de
novo artefato de revisão. Dono da revisão: architect. Link do insumo e do
parecer: [ADR-HANDOFF.md](../ADR-HANDOFF.md) e
[RESEARCH.md §6](../RESEARCH.md#6-parecer-técnico-anexo). A verificação de
forma é [check-adr.mjs](../../../../../.agents/skills/adr-authoring/scripts/check-adr.mjs)
e `ADR-01/02`, que não atestam a semântica da fronteira.

## 8. Implicações para desenvolvimento

- depende-de: PRD aprovado em §16, handoff, parecer em RESEARCH.md, skills
  `harness-adr`/`adr-authoring`/`sdd-compiler` e gates atuais inalterados.
- Interface congelada: I1, I2, I3 e I4 abaixo são a única interface desta
  decisão.

  **I1 — Escopo do registro.** Uma decisão por ADR, com drivers, alternativas,
  consequência boa e ruim, confirmação em nível de decisão e origem rastreável.

  **I2 — Dono do conteúdo derivado.** Os artefatos do ciclo SDD são o único
  destino do conteúdo executável; o registro fica na camada de decisão.

  **I3 — Identidade dos invariantes.** I1..I4 são rastreados no artefato
  derivado, sem duplicação no registro.

  **I4 — Estabilidade e mudança.** Sem artefato novo de revisão; alterar
  I1..I4 exige novo ADR com `superseded-by` e aprovação humana observável.

- Dev respeitar: nenhum conteúdo executável é adicionado a este registro; a
  derivação para o ciclo SDD é feita pelo dono do artefato correspondente.
- Fora desta decisão: [SPEC.md](../SPEC.md) (requisitos executáveis, aceite,
  Delta Specs e rastreabilidade), [TASKS.md](../TASKS.md) (tickets TDD-ready) e
  [VERIFY.md](../VERIFY.md) (completeness, correctness e coherence), segundo
  `.agents/skills/sdd-compiler/SKILL.md:21-81` — nenhum escrito neste turno. A
  correção documental pendente está em
  [docs/FUNCIONAMENTO.md §5.2](../../../../../docs/FUNCIONAMENTO.md#52-sdd-p0p6)
  e em
  [.agents/skills/sdd-compiler/asserts/tasks-gate.md:5-9](../../../../../.agents/skills/sdd-compiler/asserts/tasks-gate.md),
  com dono orchestrator (HITL-3).

## 9. Rastreabilidade

- PRD: `.spec/prd/prd-adr-sdd-fronteira/PRD.md`
- PRD §16: aprovado pelo owner em 2026-11-29 (`PRD.md:143-146`)
- Handoff: `.spec/prd/prd-adr-sdd-fronteira/ADR-HANDOFF.md`
- Requisito ou seção de origem: RF-01, RF-02, RF-05 e RF-07 em `PRD.md:101-107`;
  PRD §4, §6, §8; handoff `ADR-HANDOFF.md:14-16,43-45`.
- Parecer técnico: `RESEARCH.md §6` — insumo, não aprovação
  (`ADR-HANDOFF.md:34-41`).
- Decisão HITL-1:owner aceitou A em 2026-11-29, afirmado no pedido; registrado
  em `ADR-HANDOFF.md:37-39`.

## 10. Desvio do PRD

| ID | O que desvia | Motivo | Aprovação | Guarda |
|---|---|---|---|---|
| DV-01 | Abertura deste ADR com `prd-codex-port` em Testing e A6 pendente | Autorização humana de 2026-11-29 (`PRD.md:95`, `ADR-HANDOFF.md:45`) | owner, 2026-11-29 | Nenhum artefato do ciclo anterior tocado; write scope restrito a `ADR.md` e `ADR-INDEX.md`; gates executados antes da entrega |

## 11. Perguntas abertas

| ID | Pergunta | Dono | Prazo |
|---|---|---|---|
| HITL-2 | Como fixar o padrão de parecer do engineer em 100% dos handoffs sem tratar parecer como aprovação (PRE-03)? | product-manager | 2026-12-02 |
| HITL-3 | Quem autoriza papel e trailer para a correção documental de `docs/FUNCIONAMENTO.md §5.2` e da nota v2 em `tasks-gate.md:5-9` sem tocar gate ou estado (PRE-05)? | orchestrator | 2026-12-04 |
| HITL-4 | A conferência humana de que `Interface congelada` não traz comando, asserção, requisito numerado ou ordem de implementação (PRE-04) fecha sem predicado executorio? | architect | 2026-12-02 |
| Q-04 | Promoção da linha para `unit: adr`: owner decidiu em 2026-11-29 que aguarda a geração de SPEC/TASKS pelo `sdd-compiler` | architect e owner | 2026-12-02 |

## 12. More Information

- Fundamento da forma do registro, com URL e data de consulta, conforme
  `RESEARCH.md §2.1`: MADR, https://adr.github.io/madr/ (2026-11-29; release
  4.0.0 em 2024-09-17); Nygard, *Documenting Architecture Decisions*,
  https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions
  (publicado em 2011-11-15; consultado em 2026-11-29); MADR, *ADR Template*,
  https://adr.github.io/madr/decisions/adr-template.html (2026-11-29). Nenhuma
  fonte externa prescreve a fronteira ADR/SPEC: ela é decisão local de produto
  em `PRD.md:9,143-146`.
- Custos de A e B (1–2 h e 1 dia) são inferência de engenharia sem fonte, com
  alvo de verificação em S-02 (`RESEARCH.md §4`); não sustentam esta decisão.
- A cadeia `§16 → RESEARCH com parecer → ADR proposed + índice todo → humano →
  sdd-compiler` está em `docs/FUNCIONAMENTO.md §5.5`. Revisão futura: quando o
  humano aprovar, o `sdd-compiler` deriva SPEC/TASKS/VERIFY e a linha do índice
  é promovida; mudança de conteúdo da fronteira gera novo ADR, não reescrita.
