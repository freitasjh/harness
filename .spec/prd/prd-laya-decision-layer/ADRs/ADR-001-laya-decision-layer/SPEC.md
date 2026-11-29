<!-- scope: adr/ADR-001 -->
# SPEC — ADR-001 Laya como camada de decisão consultiva por projeto

## 1. ADR e escopo

Fonte: `ADR.md` desta pasta. Unidade de entrega: este ADR. O PRD inteiro não
produz SPEC na raiz. O escopo é a camada de decisão, a ativação por projeto, a
telemetria e o eval; aprendizado contínuo fica fora (ADR I10).

## 2. Contexto e fontes

- Design aprovado: `.spec/design/2026-11-27-laya-decision-layer-design.md` (P1..P16).
- PRD: `.spec/prd/prd-laya-decision-layer/PRD.md` §16 aprovado em 2026-11-27.
- RESEARCH: `.spec/prd/prd-laya-decision-layer/RESEARCH.md` (A/B/C com fontes).
- Telemetria atual: `.codex/harness-telemetry.jsonl`, evento `gate_decision`.
- Config: `harness.config.json`, chaves existentes listadas no design §3.

## 3. Invariantes e transições

1. Modo efetivo nunca excede o modo configurado.
2. `route=auto` nunca substitui gate que negou.
3. Escalonamento é monotônico: `auto → review → human`.
4. Falha de runtime, timeout ou input inválido produz `review`.
5. Degradação de `active` vai para `shadow`, nunca para `auto`.
6. Nenhum payload contém prompt cru, args de ferramenta, segredo ou path absoluto.
7. `unbound` é sinal; `route` é o único campo de autorização.

Transição: `demanda → PICCO → decide → (auto|review|human) → delegação → gate → verificação`.

## 4. Interfaces congeladas do ADR

| Item | Interface | Origem no ADR |
|---|---|---|
| I1 | `decisionLayer.mode = off|shadow|active`, default `off`, por projeto | Decisão |
| I2 | `scripts/harness-decide.mjs`, JSON stdin/stdout | Decisão |
| I3 | Saída com `route`, `abstain`, `prediction_set`, `unbound`, `reason_codes`, `policy_version`, `agent`, `skill`, `phase` | Decisão |
| I4 | Gatear em `route`; `confidence` nunca autoriza | Decisão |
| I5 | Falha ⇒ `review`; degradação ⇒ `shadow` | Decisão |
| I6 | Evento `decision_route` sem payload sensível | Decisão |
| I7 | Bootstrap preserva `mode`/`policyVersion`/`evalReport` | Decisão |
| I8 | Doctor: off ignora, shadow avisa, active falha em pré-condição inválida | Decisão |
| I9 | Sem env kill switch | Decisão |
| I10 | Sem aprendizado contínuo | Decisão |
| I11 | Sem rede | Decisão |
| I12 | Paridade 3 hosts; `policy-mismatch` ⇒ `review` | Decisão |
| I13 | Eval ≥50 rótulos, held-out, precisão ≥0,95, CI verde | Decisão |
| I14 | Gates soberanos; decisor não escreve nem fecha ciclo | Decisão |

## 5. Requisitos funcionais

| ID | Requisito | Origem | Aceite executável |
|---|---|---|---|
| RF-01 | Aceitar `decisionLayer.mode` `off|shadow|active`, default `off` | I1 | Fixture sem bloco produz `off`; enum inválido é rejeitado pelo doctor |
| RF-02 | Não invocar decisor em `off` | I1 | Teste com spy: zero chamadas ao provider |
| RF-03 | Em `shadow`, registrar decisão sem alterar delegação | Decisão | Teste compara delegação antes/depois; evento existe |
| RF-04 | Em `active`, propor rota sob gates | I14 | Teste com gate negando: execução não ocorre |
| RF-05 | Comando aceita JSON em stdin e devolve JSON em stdout | I2 | Invocação real com fixture prova parse de entrada/saída |
| RF-06 | Saída contém todos os campos de I3 | I3 | Schema/asserção de chaves obrigatórias |
| RF-07 | `abstain` ou `prediction_set > 1` ⇒ `review` | I4 | Fixtures de cada condição |
| RF-08 | `unbound` nunca roteia sozinho | I4 | Fixture `unbound=true`, demais estáveis ⇒ não muda rota |
| RF-09 | Timeout/input inválido/erro ⇒ `review` | I5 | Três fixtures com `reason_code` esperado |
| RF-10 | Telemetria registra metadados e `payload_hash` | I6 | Varredura do JSONL: zero prompt/args/path |
| RF-11 | Bootstrap preserva config existente | I7 | `migrate/update` em fixture com `active` mantém `active` |
| RF-12 | Doctor valida modos | I8 | off/shadow/active com estados inválidos geram expected exit |
| RF-13 | Pré-condição faltante degrada para `shadow` | I5 | Cinco fixtures, uma por pré-condição |
| RF-14 | Eval usa fixtures humanas e roda sem rede | I13 | Relatório com held-out e zero chamada de rede |

## 6. Requisitos não funcionais

| ID | Requisito | Aceite executável |
|---|---|---|
| NFR-01 | Zero dependência não-comercial | Varredura de manifesto: nenhum `vegaml-learn` |
| NFR-02 | Zero rede nos checks | Teste com rede bloqueada ou spy de fetch |
| NFR-03 | Payload whitelistado e redacionado | Teste com segredo/path no input bruto: ausência na saída |
| NFR-04 | Contrato idêntico em 3 hosts | Mesma fixture executoria nos três adaptadores |
| NFR-05 | Telemetria 0600 e rotação preservadas | Teste de permissão e rotação existente |
| NFR-06 | Rastreabilidade ADR→RF→task→teste | Script de coverage sem órfãos |

## 7. Critérios de aceite

- `PRD-01`, `ADR-01`, `ADR-02` PASS.
- Todo RF/NFR acima com pelo menos uma task em `TASKS.md`.
- Suíte selada e `commands.suiteFull` verdes antes de qualquer `active`.
- Eval com ≥50 rótulos humanos, held-out separado e precisão de rota `auto` ≥ 0,95.
- Contrato executado com sucesso nos adaptadores de OpenCode, Codex e Claude.
- Auditoria de telemetria sem prompt, args ou path absoluto.
- Nenhuma mudança em path protegido sem trailer `Harness-Gate-Change`.

## 8. Delta Specs

Doc vivo afetado após a implementação aprovada:

| Ação | Alvo | Conteúdo |
|---|---|---|
| ADDED | `docs/FUNCIONAMENTO.md` | Seção “Camada de decisão” com modos, contrato e telemetria |
| ADDED | `docs/ref/sync.md` | Comandos `harness-decide` e checagens do doctor |
| MODIFIED | `AGENTS.md` | Uma linha no índice apontando a seção viva, sem duplicar o contrato |

Nenhuma regra em `.agents/rules/**` é reaberta neste ADR; skills continuam SSoT.

## 9. Estratégia de teste

TDD por task, com teste antes da implementação. Fixtures de telemetria real
para `reason_code` recorrentes. Testes de contrato para stdin/stdout, testes de
política para `route`, testes de segurança para redação e testes de paridade
para os três hosts. Nenhum teste depende de rede ou de weights baixados em tempo
de execução.
