<!-- scope: adr/ADR-001 -->
# Execution Backlog — ADR-001 Laya decision layer

## 1. Traceability Context

- **Source ADR/SPEC**: `.spec/prd/prd-laya-decision-layer/ADRs/ADR-001-laya-decision-layer/ADR.md` + `SPEC.md`.
- **Goal**: entregar a camada consultiva por projeto, com `off|shadow|active`,
  telemetria segura, eval e paridade entre OpenCode, Codex e Claude.
- **Regra de ouro**: teste antes de implementação; nenhum task autoriza gate.

## 2. Sprint Summary

| Phase | Task ID | Type | Priority | Risk | Complexity | Status |
|---|---|---|---|---|---|---|
| 1 | DL-01 | Config | P0 | High | 3 | Todo |
| 1 | DL-02 | API | P0 | High | 3 | Todo |
| 2 | DL-03 | Domain | P0 | High | 3 | Todo |
| 2 | DL-04 | Infra | P1 | High | 3 | Todo |
| 2 | DL-05 | Event | P0 | Medium | 2 | Todo |
| 3 | DL-06 | Infra | P0 | Medium | 2 | Todo |
| 3 | DL-07 | Infra | P0 | High | 3 | Todo |
| 3 | DL-08 | Test | P0 | High | 5 | Todo |
| 4 | DL-09 | Integration | P0 | High | 5 | Todo |
| 4 | DL-10 | Security | P0 | High | 3 | Todo |

## 3. Dependency Graph

```mermaid
graph TD
    DL-01 --> DL-02
    DL-02 --> DL-03
    DL-02 --> DL-04
    DL-03 --> DL-05
    DL-01 --> DL-06
    DL-01 --> DL-07
    DL-06 --> DL-07
    DL-03 --> DL-08
    DL-05 --> DL-08
    DL-03 --> DL-09
    DL-07 --> DL-09
    DL-05 --> DL-10
    DL-08 --> DL-10
    DL-09 --> DL-10
```

## 4. Task Backlog

### DL-01 — Config `decisionLayer` e modo efetivo

- **Constraint Ref**: RF-01, RF-02, RF-13; ADR I1, I5.
- **Depends on**: nenhuma.
- **Layer**: config/runtime.
- **Task Type**: Config.
- **Priority/Risk**: P0 / High.
- **Files**: `scripts/__tests__/decision-config.spec.mjs`, `scripts/lib/decision-config.mjs`.

#### BDD
- **Sucesso**: dado projeto sem bloco, quando a config é lida, então `mode=off`.
- **Falha**: dado `mode="turbo"`, quando valida, então rejeita com nome do campo.
- **Borda**: dado `active` sem eval verde, quando calcula modo efetivo, então `shadow` com `decision-degraded`.

#### TDD
- [x] Escrever teste para default, enum e degradação antes do módulo.
- [x] Implementar leitura whitelistada e cálculo de modo efetivo.
- [x] Rodar `node --test scripts/__tests__/decision-config.spec.mjs`.

### DL-02 — Comando `harness-decide` com contrato JSON

- **Constraint Ref**: RF-05, RF-06; ADR I2, I3, I12.
- **Depends on**: DL-01.
- **Layer**: scripts.
- **Task Type**: API.
- **Priority/Risk**: P0 / High.
- **Files**: `scripts/__tests__/harness-decide.spec.mjs`, `scripts/harness-decide.mjs`.

#### BDD
- **Sucesso**: dado JSON válido em stdin, quando executa, então stdout é JSON com todas as chaves de I3.
- **Falha**: dado JSON malformado, quando executa, então `route=review` com `decision-input-invalid`.
- **Borda**: dado `policyVersion` divergente, quando executa, então `route=review` com `policy-mismatch`.

#### TDD
- [x] Escrever teste de contrato, stdin inválido e policy mismatch.
- [x] Implementar comando com validação e saída determinística.
- [x] Rodar `node --test scripts/__tests__/harness-decide.spec.mjs`.

### DL-03 — Política de rota e falha segura

- **Constraint Ref**: RF-03, RF-04, RF-07, RF-08, RF-09; ADR I4, I5, I14.
- **Depends on**: DL-02.
- **Layer**: domain policy.
- **Task Type**: Domain.
- **Priority/Risk**: P0 / High.
- **Files**: `scripts/__tests__/decision-policy.spec.mjs`, `scripts/lib/decision-policy.mjs`.

#### BDD
- **Sucesso**: dado decisão inequívoca em `shadow`, quando calcula rota, então `auto` sem mudar delegação.
- **Falha**: dado `abstain=true`, quando calcula, então `review`; dado timeout, então `review` com `decision-timeout`.
- **Borda**: dado `unbound=true` com demais estáveis, quando calcula, então rota permanece a mesma.

#### TDD
- [x] Escrever testes para `abstain`, `prediction_set`, `unbound`, timeout e erro.
- [x] Implementar política com escalonamento monotônico.
- [x] Provar que gate negado nunca vira `auto`.

### DL-04 — Provider local Laya

- **Constraint Ref**: RF-02, RF-14; ADR I10, I11.
- **Depends on**: DL-02.
- **Layer**: provider.
- **Task Type**: Infra.
- **Priority/Risk**: P1 / High.
- **Files**: `scripts/__tests__/laya-provider.spec.mjs`, `scripts/lib/laya-provider.mjs`.

#### BDD
- **Sucesso**: dado ambiente isolado com Laya base, quando prediz, então devolve decisão tipada.
- **Falha**: dado runtime ausente, quando prediz, então sinaliza indisponibilidade sem rede.
- **Borda**: dado payload longo, quando prediz, então reduz antes da inferência sem prompt cru.

#### TDD
- [x] Escrever teste com provider fake e contrato de indisponibilidade.
- [x] Implementar adapter local sem `Learner`/`Escalator` e sem rede.
- [x] Verificar manifesto sem dependência não-comercial.

### DL-05 — Evento `decision_route` na telemetria

- **Constraint Ref**: RF-10; ADR I6.
- **Depends on**: DL-03.
- **Layer**: observabilidade.
- **Task Type**: Event.
- **Priority/Risk**: P0 / Medium.
- **Files**: `scripts/__tests__/decision-telemetry.spec.mjs`, `scripts/lib/decision-telemetry.mjs`.

#### BDD
- **Sucesso**: dado decisão válida, quando registra, então evento contém metadados e `payload_hash`.
- **Falha**: dado payload com segredo, quando registra, então segredo não aparece no arquivo.
- **Borda**: dado arquivo em rotação, quando registra, então permissão 0600 e forma do JSONL permanecem.

#### TDD
- [x] Escrever teste de formato, redação e permissão.
- [x] Implementar escrita atômica reusando disciplina da telemetria atual.
- [x] Rodar varredura de zero prompt/args/path.

### DL-06 — Bootstrap init/migrate/update preservando `mode`

- **Constraint Ref**: RF-11; ADR I7.
- **Depends on**: DL-01.
- **Layer**: installer.
- **Task Type**: Infra.
- **Priority/Risk**: P0 / Medium.
- **Files**: `scripts/__tests__/decision-bootstrap.spec.mjs`, `scripts/harness-sync.mjs`.

#### BDD
- **Sucesso**: dado projeto sem bloco, quando roda `init`, então cria `mode=off`.
- **Falha**: dado config corrompida, quando roda `migrate`, então falha sem sobrescrever.
- **Borda**: dado `mode=active`, quando roda `update`, então `mode` e `policyVersion` permanecem.

#### TDD
- [x] Escrever teste de init, preservação e falha.
- [x] Implementar merge aditivo no bootstrap existente.
- [x] Rodar aceite clean-room sem regressão.

### DL-07 — Doctor por modo

- **Constraint Ref**: RF-12; ADR I8, I9.
- **Depends on**: DL-01, DL-06.
- **Layer**: doctor.
- **Task Type**: Infra.
- **Priority/Risk**: P0 / High.
- **Files**: `scripts/__tests__/decision-doctor.spec.mjs`, `scripts/harness-sync.mjs`.

#### BDD
- **Sucesso**: dado `off`, quando roda doctor, então bloco é ignorado.
- **Falha**: dado `active` sem eval, quando roda doctor, então exit 1 com campo nomeado.
- **Borda**: dado `shadow` sem runtime, quando roda doctor, então WARN sem virar FAIL.

#### TDD
- [x] Escrever três fixtures de modo antes do código.
- [x] Implementar validação no doctor sem escrita.
- [x] Verificar que nenhuma env de emergência foi introduzida.

### DL-08 — Eval por fixtures e scorecard

- **Constraint Ref**: RF-14; ADR I13, NFR-06.
- **Depends on**: DL-03, DL-05.
- **Layer**: QA/eval.
- **Task Type**: Test.
- **Priority/Risk**: P0 / High.
- **Files**: `harness/decision-layer-eval.json`, `scripts/__tests__/decision-eval.spec.mjs`, `scripts/decision-eval.mjs`.

#### BDD
- **Sucesso**: dado 50 rótulos com held-out, quando avalia, então relatório traz precisão de rota `auto`.
- **Falha**: dado menos de 50 rótulos, quando avalia, então `active` é bloqueado.
- **Borda**: dado rede disponível, quando avalia, então nenhuma chamada é feita.

#### TDD
- [x] Escrever teste de threshold, held-out e zero rede.
- [x] Implementar scorecard por `reason_code` e agente/skill.
- [x] Gerar relatório em `harness/decision-layer-eval.json`.

### DL-09 — Adaptadores OpenCode, Codex e Claude

- **Constraint Ref**: RF-03, RF-04; ADR I12.
- **Depends on**: DL-03, DL-07.
- **Layer**: hosts.
- **Task Type**: Integration.
- **Priority/Risk**: P0 / High.
- **Files**: adaptadores finos nos três runtimes, `scripts/__tests__/decision-host-parity.spec.mjs`.

#### BDD
- **Sucesso**: dado a mesma fixture, quando executada nos três hosts, então saída é idêntica.
- **Falha**: dado adaptador de um host ausente, quando roda paridade, então FAIL nomeia o host.
- **Borda**: dado `policy-mismatch`, quando qualquer host responde, então `review`.

#### TDD
- [x] Escrever teste de paridade com fixture congelada.
- [x] Implementar adaptadores que apenas invocam `harness-decide`.
- [ ] Rodar smoke real nos três hosts antes de marcar `active`.

### DL-10 — Segurança, VERIFY e delta de docs

- **Constraint Ref**: NFR-01..NFR-05, RF-10; ADR I6, I10, I11, I14.
- **Depends on**: DL-05, DL-08, DL-09.
- **Layer**: segurança/documentação.
- **Task Type**: Security.
- **Priority/Risk**: P0 / High.
- **Files**: `VERIFY.md`, `docs/FUNCIONAMENTO.md`, `docs/ref/sync.md`, `AGENTS.md` (linha de índice).

#### BDD
- **Sucesso**: dado payload hostil, quando processa, então nenhum segredo/path chega ao modelo ou telemetria.
- **Falha**: dado manifesto com dependência não-comercial, quando audita, então FAIL.
- **Borda**: dado contrato aprovado, quando gera VERIFY, então completeness/correctness/coherence são ✅.

#### TDD
- [x] Escrever teste de redação e auditoria de dependência antes da doc.
- [x] Aplicar Delta Specs da SPEC sem duplicar regra em `.agents/rules/**`.
- [x] Preencher `VERIFY.md` com as três dimensões e evidência executável.

## 5. Coverage Validation

| Requisito | Task |
|---|---|
| RF-01, RF-02, RF-13 | DL-01 |
| RF-05, RF-06 | DL-02 |
| RF-03, RF-04, RF-07, RF-08, RF-09 | DL-03 |
| RF-14 (provider) | DL-04 |
| RF-10 | DL-05, DL-10 |
| RF-11 | DL-06 |
| RF-12 | DL-07 |
| RF-14 (eval) | DL-08 |
| RF-03, RF-04 (paridade) | DL-09 |
| NFR-01..NFR-05 | DL-10 |
| NFR-06 | DL-08 |

- [x] Todo RF/NFR da SPEC possui task.
- [x] Toda task possui cenário de falha.
- [x] Teste vem antes da implementação em todas as tasks.
- [x] Grafo sem ciclo e sem task órfã.
- [x] Nenhuma task autoriza gate, commit, PR ou merge.

## 6. Plan Feedback

Não há inconsistência entre ADR, SPEC e este backlog. Implementação só começa
após `ADR-INDEX` em `todo`, branch `adr/prd-laya-decision-layer/01-laya-decision-layer`,
1 PR e revisão humana. `VERIFY.md` é pré-condição de merge.
