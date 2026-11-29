<!-- scope: adr/ADR-001 -->
# Execution Backlog: ADR-001 — Fronteira de conteúdo ADR→SDD

## 1. Traceability Context

- **Source ADR/SPEC**: `.spec/prd/prd-adr-sdd-fronteira/ADRs/ADR-001-fronteira-conteudo-adr-sdd/ADR.md` + `SPEC.md`
- **Goal**: verificar a fronteira no ADR piloto, corrigir o documento ainda desalinhado e provar que runtime, gates e estado permanecem intactos.
- **Unit**: `adr` (promoção da linha do índice após a criação destes artefatos).
- **Constraint**: alternativa A; sem gate novo, sem artefato de revisão, sem `PLAN.md` no caminho ativo.

## 2. Sprint Summary

| Phase | Task ID | Type | Priority | Risk | Complexity | Status |
|---|---|---|---|---|---|---|
| Phase 1 | `BOUNDARY-01` | Test | P0 | Medium | 1 | Done |
| Phase 1 | `TRACE-01` | Test | P0 | Medium | 1 | Done |
| Phase 2 | `DOC-01` | Doc | P0 | Medium | 2 | Done |
| Phase 2 | `GATES-01` | Test | P0 | High | 2 | Done |

## 3. Dependency Graph

```mermaid
graph TD
  BOUNDARY-01 --> TRACE-01
  TRACE-01 --> DOC-01
  DOC-01 --> GATES-01
```

---

## 4. Task Backlog

### BOUNDARY-01 — Verificar ausência de conteúdo executável no ADR
- **Constraint Ref**: ADR-001 I1, I4; SPEC RF-01, INV-1, T1, A1
- **Depends on (SPEC)**: —
- **Dependency Type**: Hard
- **Layer**: Docs/Decisão
- **Task Type**: Test
- **Priority**: P0
- **Risk Level**: Medium
- **Parallelizable**: No
- **Artifact**: `ADRs/ADR-001-fronteira-conteudo-adr-sdd/ADR.md §8`
- **Framework Detail**: leitura + grep escopado, sem novo script de gate

#### 📝 Context & Domain Impact
- **Description**: confirmar que `Interface congelada` contém apenas I1..I4 como invariantes.
- **Domain Impact**: impede que a decisão vire guia de implementação (R1 do parecer).

#### 🛡️ Technical Enforcement (DO NOT IGNORE)
- **Rule**: nenhum `RF-n`, `NFR-n`, comando, asserção, cronograma ou ordem dentro de `ADR.md §8`.
- **Failure Mode**: duplicação de conteúdo executável e falsa sensação de gate semântico.

#### ✅ Acceptance Criteria (BDD)
- **Scenario 1 (Success)**: dado o ADR aprovado, quando a seção é lida, então só I1..I4 aparecem como invariantes.
- **Scenario 2 (Failure Mode - conteúdo executável)**: dado um `RF-01` inserido na seção, quando o grep roda, então a checagem falha e o trecho é removido.
- **Scenario 3 (Edge Case - link)**: dado um link para `SPEC.md`, quando o grep roda, então o link é permitido e não conta como conteúdo executável.

#### 🛠️ Implementation Steps (TDD - Test First)
- [x] Executar primeiro o grep escopado em `ADR.md §8` por `RF-\d|NFR-\d|node |npm |mvn |assert`; esperar `SEM_MATCHES`.
- [x] Rodar `node .agents/skills/adr-authoring/scripts/check-adr.mjs <ADR>`; esperar exit 0.
- [x] Registrar o resultado em `VERIFY.md` quando a fase P5 abrir; não alterar o ADR aprovado.

#### 🏁 Definition of Done (DoD)
- [x] Teste executado antes de qualquer edição.
- [x] Nenhuma correspondência proibida.
- [x] `check-adr.mjs` com exit 0.

### TRACE-01 — Verificar rastreabilidade I-n → RF/NFR
- **Constraint Ref**: ADR-001 I3; SPEC RF-02, INV-2, T2, A2
- **Depends on (SPEC)**: BOUNDARY-01
- **Dependency Type**: Hard
- **Layer**: Docs/Especificação
- **Task Type**: Test
- **Priority**: P0
- **Risk Level**: Medium
- **Parallelizable**: No
- **Artifact**: `SPEC.md §11`
- **Framework Detail**: contagem manual, sem predicado novo no gate

#### 📝 Context & Domain Impact
- **Description**: garantir que todo invariante do ADR tenha destino executável na SPEC.
- **Domain Impact**: evita rastreabilidade duplicada ou órfã.

#### 🛡️ Technical Enforcement (DO NOT IGNORE)
- **Rule**: `I1..I4` devem aparecer em `SPEC.md §11` com ao menos um destino.
- **Failure Mode**: invariante sem RF/NFR vira texto sem efeito.

#### ✅ Acceptance Criteria (BDD)
- **Scenario 1 (Success)**: dada a SPEC, quando a tabela é lida, então I1, I2, I3 e I4 têm destinos.
- **Scenario 2 (Failure Mode - órfão)**: dado I3 sem destino, quando a contagem roda, então a checagem falha e a linha é adicionada.
- **Scenario 3 (Edge Case - many-to-many)**: dado um I com vários RFs, quando a contagem roda, então todos os destinos são aceitos sem duplicar o ADR.

#### 🛠️ Implementation Steps (TDD - Test First)
- [x] Contar as linhas de `SPEC.md §11` antes de qualquer alteração e comparar com `I1..I4`.
- [x] Ajustar somente a tabela da SPEC se algum invariante estiver órfão.
- [x] Rodar `node scripts/static-checks.mjs` e conferir `PRD-01` PASS.

#### 🏁 Definition of Done (DoD)
- [x] Contagem executada antes da edição.
- [x] Zero invariantes órfãos.
- [x] `PRD-01` PASS.

### DOC-01 — Alinhar `docs/FUNCIONAMENTO.md §5.2` ao caminho ativo
- **Constraint Ref**: ADR-001 I4; SPEC RF-05, §10, T5, A4; RESEARCH HITL-3
- **Depends on (SPEC)**: TRACE-01
- **Dependency Type**: Hard
- **Layer**: Docs
- **Task Type**: Doc
- **Priority**: P0
- **Risk Level**: Medium
- **Parallelizable**: No
- **Artifact**: `docs/FUNCIONAMENTO.md §5.2`
- **Framework Detail**: aplicar delta da SPEC; path protegido exige papel/trailer na execução

#### 📝 Context & Domain Impact
- **Description**: substituir `PROPOSAL/PLAN` do caminho ativo por `SPEC do ADR` e `TASKS do ADR`.
- **Domain Impact**: impede que prosa desatualizada guie o time para artefato inexistente.

#### 🛡️ Technical Enforcement (DO NOT IGNORE)
- **Rule**: modo legado permanece documentado; caminho ativo não cita `PROPOSAL.md`/`PLAN.md` como entregável.
- **Failure Mode**: leitor cria `PLAN.md` em feature nova e quebra `unit: adr`.

#### ✅ Acceptance Criteria (BDD)
- **Scenario 1 (Success)**: dado o delta aplicado, quando a seção é lida, então P1=SPEC do ADR e P2=TASKS do ADR.
- **Scenario 2 (Failure Mode - legadoPromovido)**: dado `PLAN.md` listado como artefato do caminho ativo, quando a checagem roda, então falha.
- **Scenario 3 (Edge Case - citação legada)**: dado `PLAN.md` citado apenas no modo legado, quando a checagem roda, então passa.

#### 🛠️ Implementation Steps (TDD - Test First)
- [x] Ler a seção atual e registrar a falha esperada antes da edição.
- [x] Aplicar o bloco `MODIFIED` de `SPEC.md §10`.
- [x] Re-ler a seção e conferir que o modo legado continua separado.

#### 🏁 Definition of Done (DoD)
- [x] Falha registrada antes da edição.
- [x] Delta aplicado sem tocar gate, estado ou runtime.
- [x] `docs/FUNCIONAMENTO.md §5.2` consistente com `.agents/skills/sdd-compiler/SKILL.md:8-11,34`.

### GATES-01 — Provar que gates e estado não mudaram
- **Constraint Ref**: ADR-001 I4; SPEC RF-04, NFR-01, INV-5, T4
- **Depends on (SPEC)**: DOC-01
- **Dependency Type**: Hard
- **Layer**: Verificação
- **Task Type**: Test
- **Priority**: P0
- **Risk Level**: High
- **Parallelizable**: No
- **Artifact**: saída dos checks canônicos
- **Framework Detail**: comandos do `harness.config.json`, sem novo gate

#### 📝 Context & Domain Impact
- **Description**: executar os checks existentes e diferenciar falha pré-existente de regressão.
- **Domain Impact**: mantém a alternativa A sem superfície nova de runtime.

#### 🛡️ Technical Enforcement (DO NOT IGNORE)
- **Rule**: `V14 NO_GIT` é conhecido; qualquer outra falha nova bloqueia.
- **Failure Mode**: falso "verde" por ignorar FAIL novo ou atribuí-lo ao baseline.

#### ✅ Acceptance Criteria (BDD)
- **Scenario 1 (Success)**: dados os checks executados, quando as saídas são lidas, então PRD-01/ADR-01/ADR-02/SDD-01..03/V21 PASS e só V14 falha.
- **Scenario 2 (Failure Mode - regressão)**: dado um FAIL além de V14, quando a saída é lida, então a tarefa fica BLOCKED.
- **Scenario 3 (Edge Case - baseline)**: dado V14 com `git=false remote=false ci=true`, quando classificado, então é registrado como pré-existente, não como regressão deste ciclo.

#### 🛠️ Implementation Steps (TDD - Test First)
- [x] Declarar antes da execução quais saídas são esperadas como PASS e quais são baseline conhecido.
- [x] Rodar `node --test ".opencode/plugins/__tests__/*.spec.mjs"`, `node --test "scripts/__tests__/*.spec.mjs"`, `node scripts/static-checks.mjs`, `node scripts/sdd-checks.mjs`, `node scripts/vendor-skills.mjs --check`.
- [x] Checar `git diff --name-only -- .opencode/** scripts/** workflow-state.json .codex/**` sem saída neste ciclo; drift pré-existente em `scripts/**` e `.opencode/**` permanece intacto.

#### 🏁 Definition of Done (DoD)
- [x] Expectativa escrita antes da execução.
- [x] Suíte completa verde fora do sandbox e sem `HARNESS_GATES` no processo de teste: plugins 25/25, scripts 416/416, `static-checks` e `sdd-checks` PASS, `vendor-skills` OK. As falhas anteriores eram `EPERM` de `spawnSync` no sandbox, não defeito de código.
- [x] Diff restrito ao diretório do PRD e ao documento alvo autorizado.

---

## 5. Coverage Validation

- [x] Todos os IDs da tabela têm seção 1:1.
- [x] Toda constraint da SPEC virou BDD com sucesso, falha e borda.
- [x] Toda task tem teste antes da implementação.
- [x] Grafo sem ciclos e sem órfãos.
- [x] Nenhuma macro-tarefa inventada fora da SPEC.
