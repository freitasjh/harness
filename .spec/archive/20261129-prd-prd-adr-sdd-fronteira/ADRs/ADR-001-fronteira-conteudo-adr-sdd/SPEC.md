# SPEC — ADR-001: Fronteira de conteúdo ADR→SDD

> **prd-id**: `prd-adr-sdd-fronteira`
> **adr**: `ADRs/ADR-001-fronteira-conteudo-adr-sdd/ADR.md`
> **status do ADR**: `accepted` (owner, 2026-11-29)
> **fontes**: `PRD.md` (§5, §6, §9, §16), `RESEARCH.md` (§3, §5, §6), `ADR.md` (I1–I4), `ADR-HANDOFF.md`, `.agents/skills/sdd-compiler/SKILL.md:8-81`, `.agents/skills/adr-authoring/SKILL.md:93-109`, `docs/FUNCIONAMENTO.md §5.2`
> **escopo**: especificar, apenas para ADR-001, o conteúdo executável da fronteira ADR→SDD aprovada pela alternativa A. Não é especificação do produto inteiro e não cria artefato de revisão.

## 1. Propósito

Tornar verificável a separação aprovada: o ADR registra a decisão e seus limites; a SPEC detém requisitos executáveis e rastreabilidade; TASKS contém tickets TDD-ready; VERIFY prova completeness, correctness e coherence. Nenhum fato da fronteira pode ter dois donos.

## 2. Decisão de referência (ADR-001)

Adotamos a alternativa A: contrato em prosa, revisão do ADR piloto e gates existentes. A alternativa B (predicado novo no gate) foi descartada por tocar path protegido, exigir testes/trailer e acoplar prosa ao runtime; C (status quo) não resolve a dor aprovada em §16. O ADR permanece append-only: mudança posterior exige novo ADR com `superseded-by`.

## 3. Interface congelada (I1–I4)

Contrato derivado de `ADR.md §8`; nenhum item abaixo contém comando, asserção executável, cronograma ou ordem de implementação.

- **I1 — Escopo do registro**: uma decisão por ADR; drivers, alternativas, consequência boa e ruim, confirmação em nível de decisão e origem rastreável.
- **I2 — Dono do conteúdo derivado**: artefatos do ciclo SDD são o único destino de requisitos executáveis, aceite, testes e Delta Specs.
- **I3 — Identidade dos invariantes**: `I1..I4` são rastreados em `RF/NFR/INV` na SPEC, sem duplicação no ADR.
- **I4 — Estabilidade e mudança**: sem artefato novo de revisão; alterar `I1..I4` exige novo ADR com aprovação humana observável.

## 4. Requisitos funcionais (RF)

- **RF-01 (I1)** — O ADR contém exatamente uma decisão, com drivers, alternativas, consequência ruim, `depende-de`, `Interface congelada` e confirmação em nível de decisão. *Verificável*: `node .agents/skills/adr-authoring/scripts/check-adr.mjs <ADR>` com saída 0 e leitura da seção `Decision Outcome` sem `RF-n`/`NFR-n`.
- **RF-02 (I2, I3)** — A SPEC é o único destino de `RF/NFR`, aceite executável, estratégia de testes e rastreabilidade `I-n → RF-n`. *Verificável*: tabela em §11 com `I1..I4` mapeados e zero RF/NFR no ADR.
- **RF-03 (I2, I4)** — Toda tarefa em `TASKS.md` nasce de `RF/NFR` da SPEC, com BDD de sucesso, falha e borda e teste antes da implementação. *Verificável*: cada `### <ID> —` tem os três cenários e uma checklist TDD-first.
- **RF-04 (I4)** — Nenhum artefato novo de revisão é criado; `ADR-01/02`, `check-adr`, `check-prd` e `suiteFull` permanecem como mecanismo de verificação. *Verificável*: `git diff --name-only -- .opencode/** scripts/** workflow-state.json .codex/**` sem saída neste ciclo.
- **RF-05 (PRD §5, RESEARCH HITL-3)** — Os dois alvos documentais do caminho ativo ficam alinhados: `docs/FUNCIONAMENTO.md §5.2` sem `PROPOSAL/PLAN` como artefato do caminho e `.agents/skills/sdd-compiler/asserts/tasks-gate.md:5-9` com a nota v2. *Verificável*: leitura dos dois alvos; linha de base medida 1/2, meta 2/2.

## 5. Requisitos não funcionais (NFR)

- **NFR-01 (I4)** — Zero mudança em runtime, gates, estado, config ou smoke A6 neste ciclo.
- **NFR-02 (I1, I4)** — ADR `accepted` não é reescrito; divergência futura gera novo ADR com `superseded-by`.
- **NFR-03 (I3)** — Toda rastreabilidade usa identificadores estáveis (`I-n`, `RF-n`, `NFR-n`, `INV-n`, `T-n`, `A-n`) sem sinônimos.

## 6. Invariantes (INV)

| ID | Invariante | Verificação |
|---|---|---|
| INV-1 | O ADR não contém requisito numerado, critério de aceite, comando, asserção ou ordem de implementação | leitura de `ADR.md §8` + grep escopado |
| INV-2 | Cada `I-n` do ADR tem ao menos um `RF-n`/`NFR-n`/`INV-n` na SPEC | §11 |
| INV-3 | Cada tarefa referencia somente `RF/NFR/INV` existentes na SPEC | `TASKS.md` §4 |
| INV-4 | VERIFY cobre completeness, correctness e coherence | `.agents/skills/sdd-compiler/asserts/verify-gate.md:10-35` |
| INV-5 | Nenhum artefato novo de revisão é introduzido | `git status` limitado ao diretório do PRD |

## 7. Modelo de dados e eventos

N/A — mudança de contrato documental; sem entidade, migration, evento de domínio ou tenant novo (`spec-gate.md §2.1/§2.2/§2.3`).

## 8. Estratégia de testes (T)

| ID | Teste/checagem | Cobre | Execução |
|---|---|---|---|
| T1 | Forma do ADR | RF-01, INV-1 | `check-adr.mjs` + grep em `Interface congelada` |
| T2 | Rastreabilidade ADR→SPEC | RF-02, INV-2 | contagem em §11 |
| T3 | Forma das tarefas | RF-03, INV-3 | `extractTaskSections` via `node scripts/sdd-checks.mjs` |
| T4 | Gates e escopo | RF-04, NFR-01, INV-5 | `static-checks.mjs` + `git diff --name-only` |
| T5 | Alinhamento documental | RF-05 | leitura dos 2 alvos; delta em §10 |

## 9. Critérios de aceite executáveis (A)

- **A1** — Dado o ADR aprovado, quando `check-adr.mjs` roda, então a saída é 0 e nenhuma ocorrência de `RF-\d`/`NFR-\d` aparece em `ADR.md §8`.
- **A2** — Dada a SPEC, quando `I1..I4` são contados, então cada um aparece em §11 com pelo menos um destino `RF/NFR/INV`.
- **A3** — Dado `TASKS.md`, quando as seções `### <ID> —` são extraídas, então cada ID da tabela tem uma seção e cada seção traz sucesso, falha, borda e teste primeiro.
- **A4** — Dado o delta aplicado, quando os dois alvos documentais são lidos, então `docs/FUNCIONAMENTO.md §5.2` descreve P1=SPEC do ADR e P2=TASKS do ADR, e `tasks-gate.md:5-9` mantém a nota v2.

## 10. Delta Specs

### Delta: `docs/FUNCIONAMENTO.md`

#### MODIFIED
> **Seção alvo**: `§5.2 SDD P0..P6`

```text
P1→P2 | fim da Fase 1 | SPEC.md do ADR (com Delta Specs) | artifacts.spec
P2→P3 | fim da Fase 2 | TASKS.md do ADR (TDD-ready) | gates.P1_P2, gates.P2_P3
Etapas do ciclo por ADR: P1 SPEC, P2 TASKS, P3 implementação, P4 review/harness, P5 VERIFY, P6 archive.
```

> **Nota**: `PROPOSAL.md`/`PLAN.md` permanecem apenas no modo legado `unit: legacy`, documentado em `.agents/skills/sdd-compiler/SKILL.md`.

### Delta: `.agents/skills/sdd-compiler/asserts/tasks-gate.md`

Sem alteração: a nota v2 em `tasks-gate.md:5-9` já está presente; é a metade já alinhada da linha de base 1/2.

## 11. Rastreabilidade ADR → RF/NFR

| Item do ADR | Destino na SPEC |
|---|---|
| I1 | RF-01, NFR-02, INV-1, T1, A1 |
| I2 | RF-02, RF-03, INV-2, INV-3, T2, T3 |
| I3 | RF-02, NFR-03, INV-2, A2 |
| I4 | RF-04, RF-05, NFR-01, INV-4, INV-5, T4, T5 |
| Consequência ruim (sem predicado semântico) | NFR-02, INV-1, T1, A1 |
| Fora desta decisão (correção documental) | RF-05, §10, T5, A4 |

## 12. Portão spec-gate (auto-avaliação)

| # | Item | Status |
|---|---|---|
| 1.1 | ADRs | ✅ ADR-001 `accepted` com decisão, I1–I4 e rastreabilidade |
| 1.2 | DDD Modular | N/A — sem código ou módulos neste ciclo |
| 1.3 | Segurança/IAM | N/A — sem autenticação ou permissão de aplicação; NFR-01 cobre escopo |
| 2.1 | ERD | N/A — sem entidade nova |
| 2.2 | Event Registry | N/A — sem evento de domínio |
| 2.3 | Migrations | N/A — sem banco |
| 3.1 | Invariantes de entidade | N/A — sem entidade; INV-1..INV-5 cobrem o contrato |
| 3.2 | Invariantes de workflow | ✅ INV-1..INV-5 |
| 3.3 | Test strategy | ✅ T1..T5 e A1..A4 |
| 4.1 | Single file | ✅ SPEC.md único |
| 4.2 | Domínio claro | ✅ governança de conteúdo ADR→SDD no harness |
