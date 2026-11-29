# PRD — prd-laya-decision-layer

> prd_version: 2

> Design aprovado pelo usuário em 2026-11-27:
> `.spec/design/2026-11-27-laya-decision-layer-design.md`.

## 1. Problema [obrigatória]

O orquestrador do harness classifica demanda, escolhe skill/agente e decide
quando delegar usando prosa e heurísticas dos gates. Isso funciona no caso
óbvio, mas falha no caso ambíguo: demanda nova, agente errado, skill ociosa ou
pedido que deveria ir ao humano. A telemetria atual já registra esse custo com
`picco-tag-absent`, `agent-unknown`, `protected-path-write` e
`hitl-pause-required`.

> ❓ Validação: o problema é a falta de sinal de ambiguidade antes da delegação, não a falta de mais gates?

## 2. Objetivo [obrigatória]

Adicionar uma camada de decisão consultiva, por projeto, que proponha
agente/skill/fase e rota (`auto`, `review`, `human`) com sinal explícito de
incerteza, sem transferir autoridade do `gate.js` para o modelo.

> ❓ Validação: o decisor deve permanecer consultivo mesmo em `active`, com os gates como autoridade final?

## 3. Contexto e evidências

- Design completo em `.spec/design/2026-11-27-laya-decision-layer-design.md`,
  com decisões P1..P16.
- `harness.config.json` não possui hoje bloco `decisionLayer`.
- `.codex/harness-telemetry.jsonl` tem evento `gate_decision`, 0600, rotação e
  sem args/paths; é a base para fixtures e scorecards.
- `workflow-state.json` está em `Testing`; o gate `checkAnchorB` bloqueia
  ciclo novo até `Completed + passed + passed`.
- Baseline medido nesta sessão: plugins 25/25, mas aceite 9/18 e V14 `NO_GIT`.
- `harness-prd` e `harness-adr` são as skills canônicas do pipeline.

## 4. Público e impacto

Dono do projeto consumidor, orquestrador e agentes especializados. Projetos
que não quiserem o recurso permanecem idênticos com `mode: off`. Projetos em
`shadow` ganham medição sem mudança de comportamento. Projetos em `active`
ganham roteamento assistido, ainda sob gates e HITL.

## 5. Métricas de sucesso [obrigatória]

| Métrica | Como medir | Meta |
|---|---|---|
| Precisão de rota `auto` | held-out com rótulos humanos no eval | ≥ 0,95 |
| Cobertura `auto` | razão entre rotas `auto` e decisões elegíveis | sem queda após adoção |
| Ambiguidade detectada | taxa de `abstain` ou `prediction_set > 1` | cai após fixtures |
| Recorrência de erro | contagem por `reason_code` antes/depois | tende a zero nos top 5 |
| Regressão de gates | suíte selada + `static-checks` + `sdd-checks` | zero crítico |
| Paridade de hosts | mesmo contrato em OpenCode, Codex e Claude | 3/3 |
| Vazamento de dados | auditoria do payload e da telemetria | zero prompt/args/path |

> ❓ Validação: a métrica primária é precisão da rota `auto`, não acerto bruto do agente?

## 6. Escopo [obrigatória]

- Bloco opcional `decisionLayer` em `harness.config.json`, com `off|shadow|active`.
- Comando `scripts/harness-decide.mjs`, JSON em stdin, JSON em stdout.
- Adaptadores finos nos três hosts, sem conhecimento da API do Laya.
- Evento `decision_route` na telemetria existente.
- Fixtures e scorecard derivados de `reason_code` reais.
- Comportamento do bootstrap: `init/migrate/update/doctor` preservando `mode`.
- ADR único para a decisão arquitetural; SPEC/TASKS geradas depois.

> ❓ Validação: o escopo é a camada de decisão + ativação + eval, deixando aprendizado contínuo fora?

## 7. NÃO entra [obrigatória]

- Substituir `gate.js`, `checkAnchorB`, `checkPicco` ou `checkWriteAccess`.
- Escrita em `.agents/**`, `.opencode/**`, `.codex/**`, `.claude/**`,
  `harness.config.json` ou `opencode.json` pelo decisor.
- Fechar ciclo, commit, PR ou merge automáticos.
- `Learner`, `Escalator`, `vllm_teacher` e qualquer dependência não-comercial.
- API hospedada, rede, prompt cru, args de ferramenta ou path absoluto no payload.
- Variável de ambiente de emergência.
- Auto-mutação de skills ou rules.

> ❓ Validação: nenhum item desta seção pode virar exceção sem novo ADR aprovado pelo dono?

## 8. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Modelo tratado como autoridade | gates continuam soberanos; `route=auto` não passa por gate que negou |
| `unbound` em excesso | reportado, nunca usado sozinho para rotear |
| Inatividade em projeto que não quer | default `off`, bootstrap nunca liga |
| Degradação silenciosa | modo efetivo cai para `shadow` com `decision-degraded` |
| Licença | apenas Laya base Apache-2.0; learning fora |
| Baseline vermelho | `active` exige CI verde |
| Divergência entre hosts | contrato único e `policy-mismatch` → `review` |

## 9. Requisitos funcionais [obrigatória]

- **RF-01** O harness SHALL aceitar `decisionLayer.mode` com enum `off|shadow|active`, default `off`.
- **RF-02** O harness SHALL não invocar o decisor quando `mode=off`.
- **RF-03** Em `shadow`, o decisor SHALL registrar `decision_route` e NÃO alterar delegação.
- **RF-04** Em `active`, o decisor SHALL propor rota, sempre sob validação dos gates.
- **RF-05** O comando SHALL aceitar JSON em stdin e devolver JSON em stdout.
- **RF-06** A saída SHALL conter `route`, `abstain`, `prediction_set`, `unbound`, `reason_codes` e `policy_version`.
- **RF-07** `abstain` ou `prediction_set` com mais de um item SHALL produzir `route=review`.
- **RF-08** `unbound` SHALL ser apenas `reason_code`, nunca gatilho de rota.
- **RF-09** Timeout, input inválido e erro de runtime SHALL produzir `route=review`.
- **RF-10** A telemetria SHALL registrar somente metadados e `payload_hash`.
- **RF-11** O bootstrap SHALL preservar `mode` e `policyVersion` em `migrate/update`.
- **RF-12** O `doctor` SHALL falhar em `active` com runtime/eval/policy inválidos e avisar em `shadow`.
- **RF-13** O harness SHALL degradar para `shadow` se qualquer pré-condição de `active` faltar.
- **RF-14** O eval SHALL usar fixtures rotuladas por humano e rodar sem rede.

> ❓ Validação: RF-09 impede que falha do decisor aumente autonomia?

## 10. Histórias de usuário

- Dado um projeto sem interesse, quando o harness inicia, então nenhum processo do decisor é criado.
- Dado um projeto em `shadow`, quando uma demanda chega, então a decisão é registrada sem mudar a delegação atual.
- Dado um projeto em `active` com eval verde, quando a demanda é ambígua, então a rota é `review`.
- Dado um `policyVersion` divergente, quando o decisor responde, então a rota é `review` com `policy-mismatch`.

## 11. UX / experiência

Sem superfície visual. A experiência é observável no relatório de status, no
`doctor` e na telemetria. `mode` inválido deve ser reportado pelo `doctor` com
o nome do campo, sem stack trace.

## 12. Dependências

- Laya base, Apache-2.0, execução local em Python 3.10 isolado.
- Node `.mjs` para o comando e os adaptadores.
- Brain MCP para decisões e lições duráveis.
- Skills canônicas: `harness-prd`, `harness-adr`, `harness-workflow`,
  `harness-review`, `codebase-analysis`, `deepsearch`.
- Gate e schema de evidência existentes, sem alteração de contrato.

## 13. Segurança

Payload whitelistado; redação de segredo, prompt cru, args e paths absolutos
antes da inferência; telemetria 0600 com rotação; `route` é o único campo de
autorização; `confidence` não é usado; nenhum aprendizado contínuo; nenhuma
chamada de rede.

## 14. Perguntas abertas

Nenhuma. O design aprovado respondeu ativação, escalonamento, licença e
critérios de adoção. Perguntas de implementação interna ficam para SPEC/TASKS.

## 15. PICCO (prompt da demanda)

<picco>
<role>Orquestrador do harness, responsável por conduzir o ciclo sem usurpar autoridade dos gates.</role>
<task>Implementar camada de decisão consultiva por projeto com Laya, modos off/shadow/active, telemetria decision_route, eval por fixtures e preservação de config no bootstrap, conforme o design aprovado.</task>
<context>Design `.spec/design/2026-11-27-laya-decision-layer-design.md`, P1..P16; telemetria `.codex/harness-telemetry.jsonl`; `harness.config.json` sem bloco atual; skills canônicas harness-prd/harness-adr/harness-workflow.</context>
<constraints>Gates continuam soberanos; sem escrita em paths protegidos pelo decisor; sem Learner/Escalator; sem rede; sem env kill switch; falha degrada para shadow; um ADR, um branch, um PR, revisão humana; português do Brasil.</constraints>
<acceptance>PRD-01/ADR-01/ADR-02 PASS; eval com held-out humanos e precisão de rota auto ≥ 0,95; suíte selada e checks verdes; contrato idêntico em OpenCode, Codex e Claude; zero prompt/args/path na telemetria.</acceptance>
<delivery><skills>harness-prd, harness-adr, harness-workflow, harness-review, security-review, codebase-analysis, deepsearch</skills><write_scope>.spec/** até aprovação; implementação posterior sob ADR aprovado</write_scope><handoff_schema>prd-laya-decision-layer</handoff_schema><stop_condition>PRD aprovado e ADR aberto; nenhuma implementação antes da aprovação.</stop_condition></delivery>
<open_questions></open_questions>
</picco>

## 16. Aprovação [obrigatória]

> ❓ Validação: você aprova este PRD para gerar o ADR-001 e, depois, SPEC/TASKS?

Veredito: aprovado pelo owner em 2026-11-27
Data: 2026-11-27
