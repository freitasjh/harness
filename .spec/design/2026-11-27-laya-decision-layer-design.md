# Design — Laya como camada de decisão consultiva do harness

Status: **proposto, aguardando aprovação**. Nenhuma implementação foi iniciada.

## 1. Intenção e por quê

Tornar o harness mais autônomo sem transformar o modelo em autoridade. Hoje o
orquestrador já classifica demanda, escolhe skills/agentes e conduz o ciclo, mas
faz isso por prosa e por heurísticas dos gates. Isso funciona para o caso óbvio e
fica frágil no caso ambíguo: demanda nova, agente errado, skill ociosa, pedido
que parece mudança mas é consulta, ou pedido que deve ir a humano.

Laya oferece decisões tipadas com `abstain`, `prediction_set`, `unbound` e
`route`. Isso é útil como **sinal de ambiguidade e roteamento**, não como
substituto de gate. O objetivo deste projeto é adicionar uma camada consultiva
que responda “qual agente/skill/fase e qual rota?” mantendo o determinismo de
`gate.js`, do estado HMAC e do HITL como autoridade final.

Por que agora: a telemetria local já mostra erros repetidos penalizando o fluxo
(`picco-tag-absent`, `agent-unknown`, `protected-path-write`,
`hitl-pause-required`) e o Brain já acumulou lições sobre drift documental e
aprendizado curado por hooks. Falta um mecanismo que una evidência, decisão e
evolução sem deixar que o modelo escreva regra sozinho.

## 2. Objetivos, não-objetivos e anti-objetivos

### Objetivos

- Classificar demanda e propor agente, skill e fase com saída tipada.
- Sinalizar ambiguidade antes da delegação, com rota explícita.
- Registrar decisões de roteamento sem prompt cru, args ou paths absolutos.
- Transformar erros recorrentes da telemetria em candidatos a fixture de eval.
- Manter paridade funcional em OpenCode, Codex e Claude Code.

### Não-objetivos

- Substituir `gate.js`, `checkAnchorB`, `checkPicco` ou `checkWriteAccess`.
- Autorizar escrita em `.agents/**`, `.opencode/**`, `.codex/**`, `.claude/**`,
  `harness.config.json` ou `opencode.json`.
- Fechar ciclo, criar commit, abrir PR ou aprovar entrega automaticamente.
- Treinar/modelo aprendizado contínuo nesta fase.
- Persistir prompt, transcrição, segredo ou caminho absoluto.

### Anti-objetivos

Será uma falha se:

- o decisor virar fonte de verdade e o gate passar a aceitar `route=auto` como
  prova;
- `unbound` sozinho desviar trabalho para humano em massa;
- skills passarem a se auto-alterar sem PRD/ADR e revisão humana;
- a camada nova funcionar em um host e silenciosamente não existir nos outros;
- a autonomia subir antes do baseline operacional estar verde.

## 3. Estado observado e restrições

Stack observada no repositório:

- Runtime: Node com scripts e hooks `.mjs`; testes com `node --test`.
- Config: `harness.config.json` com chaves `commands`, `evidence`, `gates`,
  `infra`, `mcp`, `moduleMap`, `project`, `protectedPaths`, `targets`,
  `version` e `e2e`.
- Estado: `workflow-state.json` com `current_phase=Testing`,
  `harness_status=passed`, `code_review_status=passed`. O gate `checkAnchorB`
  exige `Completed + passed + passed` para iniciar ciclo novo — foi isso que
  bloqueou a delegação nesta sessão.
- Telemetria: `.codex/harness-telemetry.jsonl`, 0600, rotação, evento
  `gate_decision` com `correlationId`, `session`, `gate`, `tool`, `agent`,
  `mode`, `decision`, `reason`; sem args ou paths.
- Agentes: `.codex/agents/*.toml` com 11 papéis; Claude publica
  `.claude/agents/`; OpenCode usa o registry próprio.
- Skills: `.agents/skills/` é SSoT; três skills de terceiros ficam travadas
  (`react-components`, `react-best-practices`, `nestjs-best-practices`).
- Critério de fechamento atual: `Completed` exige relatório no schema
  `.agents/schemas/harness-report.schema.json` e contraprova com `suiteFull`.
- Python 3.10.12 disponível; pacote `laya` **não** está instalado no ambiente.

Restrições já decididas pelo usuário e que este design preserva:

1. Skills próprias evoluem; terceiros travados não são editados.
2. Skills são SSoT; `.agents/rules/*.md` são stubs de compatibilidade.
3. Bootstrap/merge é a única via de escrita segura em projeto consumidor.
4. QA verifica e executa; testes são escritos por frontend/backend no TDD.
5. `1 ADR = 1 branch = 1 PR = 1 revisão humana`.
6. Gate é determinístico e fail-closed em input inválido ou ausente.

Baseline medido nesta sessão: suíte de plugins 25/25 passa; `static-checks`
falha em V14 (`NO_GIT`); alguns testes de `scripts/` e 9 cenários do aceite
clean-room falham. Este design **não autoriza implementação** antes dessa base
ser corrigida ou explicitamente aceita como exceção.

Fontes externas consultadas em 27/11/2026:

- Anthropic, *Building Effective Agents* — padrões simples, routing e
  evaluator-optimizer, necessidade de ground truth e guardrails.
- Anthropic, *Equipping agents with Agent Skills* — começar por eval, observar
  uso real, capturar sucessos e erros no skill.
- Laya, README e LICENSE — `abstain`, `prediction_set`, `unbound`, `route`;
  núcleo Apache-2.0; aprendizado contínuo em pacote separado não-comercial.

## 4. Abordagens consideradas

### A. Laya consultivo + eval interno — escolhida

Um decisor externo, isolado, recebe um resumo canônico da demanda e devolve
agente/skill/fase/rota. O eval interno roda na CI com fixtures derivadas da
telemetria. O gate continua soberano.

Trade-off: ganha sinal de ambiguidade sem mudar o contrato de enforcement; paga
o custo de um adaptador por host e de um conjunto de fixtures.

### B. Laya com `Learner`/`Escalator`

Erros confirmados viram rótulos; o decisor aprende e o `Escalator` manda só o
incerto para humano.

Trade-off: adaptação melhor, mas `vegaml-learn` é PolyForm Noncommercial. Em
uso comercial exige licença. Além disso, com poucos rótulos o `prediction_set`
fica largo e quase tudo volta para revisão. Fica como POC separada.

### C. Evaluator-optimizer interno, sem Laya

Scorecards determinísticos sobre telemetria e Brain, sem modelo de decisão.

Trade-off: mais barato e auditável; perde a calibração de ambiguidade. Vira
rede de segurança obrigatória mesmo na opção A.

### Escolha

O usuário escolheu a abordagem A. A C é incorporada como pré-requisito: sem
eval executável, a A não entra em modo automático. A B fica fora do escopo até
decisão de licenciamento.

## 5. Modelo, invariantes e transições

Entidades lógicas:

- `DecisionRequest`: `demand_id`, PICCO reencodificado, `policy_version`,
  resumo de `workflow-state`, roster de agentes/skills, contagens de telemetria.
- `DecisionResult`: `agent`, `skill`, `phase`, `route`, `abstain`,
  `prediction_set`, `unbound`, `reason_codes`, `policy_version`.
- `DecisionEvent`: registro append-only em telemetria com hash do payload.
- `PolicyVersion`: versão do contrato de decisão e do threshold de rota.

Invariantes:

1. O decisor nunca escreve arquivo nem chama ferramenta de mutação.
2. `route=auto` nunca autoriza passar por um gate que negou.
3. Escalonamento é monotônico: `auto → review → human`; nunca o contrário sem
   novo `demand_id`.
4. Toda decisão registrada carrega `policy_version` e correlaciona com a
   sessão.
5. Dados proibidos não entram no payload: segredo, prompt cru, args de
   ferramenta, path absoluto de usuário.

Transição prevista:

```text
demanda → PICCO válido → decide → route
  auto  → delega ao agente → gate valida → execução → verificação
  review → orquestrador revisa com dados citados → nova decisão ou humano
  human → pergunta ao usuário → resposta vira decisão registrada
```

Se `abstain=true` ou `prediction_set` tiver mais de um item, a rota é
`review`. `unbound=true` acrescenta `reason_code`, mas não decide rota sozinho.

## 6. Contrato de API e eventos

Interface proposta: comando local `harness-decide`, JSON em stdin, JSON em
stdout. Um adaptador fino em cada host chama o comando; nenhum host conhece
diretamente a API do Laya.

Saída mínima:

```json
{
  "demand_id": "...",
  "policy_version": "decision-v1",
  "decision": { "agent": "orchestrator", "skill": "harness-workflow", "phase": "P1_P2" },
  "route": "review",
  "abstain": false,
  "prediction_set": ["orchestrator", "engineer"],
  "unbound": false,
  "reason_codes": ["ambiguous-agent"]
}
```

Falhas e repetição:

- Timeout de 1500 ms: `route=review`, `reason_code=decision-timeout`.
- Payload inválido: `route=review`, `reason_code=decision-input-invalid`.
- Erro de runtime do Laya: `route=review`, `reason_code=decision-error`.
- Sem retry automático. Nova tentativa exige novo `demand_id` ou humano.
- Idempotência: mesmo `demand_id + policy_version + payload_hash` devolve a
  mesma decisão; cache é opcional e local.
- Dead-letter: evento `decision_error` na telemetria, sem conteúdo do payload.

Telemetria proposta: novo evento `decision_route` com os mesmos campos de
correlacionamento de `gate_decision`, mais `policy_version`, `route`,
`abstain`, `prediction_set_size`, `unbound`, `reason_codes` e `payload_hash`.
Nada de prompt, argumento ou path.

## 7. Persistência e migração

Não há banco de dados novo. Persistência é:

- `.codex/harness-telemetry.jsonl` para eventos de decisão, com a mesma
  disciplina atual: 0600, rotação e redação.
- Brain para lições duráveis, nunca para log cru. Gravar decisão e lição no
  momento em que mudam uma decisão; buscar antes de agir.

Migração é aditiva: consumidores antigos ignoram `decision_route`; consumidores
novos passam a ler o evento. Não há backfill obrigatório nem alteração de
schema existente. `workflow-state.json` não muda neste design.

## 8. Segurança, dados e observabilidade

- O payload é montado pelo orquestrador com campos whitelistados.
- Redação antes da inferência: segredo, path absoluto e argumento de ferramenta
  são removidos por construção, não por esperança de modelo.
- `route` é o único campo usado para autorizar revisão; `confidence` não é
  usado para nada.
- `unbound` é reportado, não roteado.
- Nenhuma skill/rule é editada pelo decisor. Proposta vira PRD/ADR/PR.
- Métricas: taxa de `auto`, `review`, `human`, `abstain`, acerto do agente
  sugerido, recorrência do `reason_code`, latência e taxa de erro.
- Sinais de saúde: aumento de `decision-timeout`, queda de precisão no eval,
  aumento de `review` sem aumento de ambiguidade real.

Licenciamento: `laya` base é Apache-2.0. `Learner`, `Escalator` e
`vllm_teacher` dependem de `vegaml-learn` PolyForm Noncommercial. Fora do escopo
até decisão explícita.

## 9. Eval e critérios de adoção

Fixtures vêm de telemetria real e de erros já documentados. Cada fixture tem:
entrada canônica, decisão esperada, rota esperada e `reason_codes` aceitáveis.

Scorecard por skill/agente:

- precisão e recall de ativação;
- taxa de handoff aceito sem rework;
- recorrência do mesmo `reason_code` após a mudança;
- testes e gates após a mudança;
- críticos de code review;
- `review` injustificado pelo modelo.

Critérios propostos para sair de shadow mode:

1. Pelo menos 50 decisões rotuladas, com held-out separado.
2. Precisão de rota `auto` ≥ 0,95 no held-out.
3. Zero regressão crítica nos gates e na suíte selada.
4. Mesmo contrato de saída validado nos três hosts.
5. Aprovação humana via ADR antes de qualquer delegação automática.

## 10. Decisões tomadas como proposta

- **P1:** decisor é CLI sidecar, não código dentro de `gate.js`. Razão: manter
  enforcement determinístico e auditável.
- **P2:** contrato é JSON stdin/stdout. Razão: funciona igual em Node, hooks e
  adaptadores de linguagem.
- **P3:** erro, timeout e input inválido caem em `review`, nunca em `auto`.
- **P4:** loga hash e metadados, não payload. Razão: telemetria atual já prova
  que esse desenho funciona.
- **P5:** shadow mode primeiro; modo automático só após ADR e thresholds.
- **P6:** nenhum aprendizado contínuo nesta fase. Razão: licença não-comercial
  e risco de drift.
- **P7:** o comando mora em `scripts/harness-decide.mjs`; adaptadores de host
  apenas o invocam. Razão: `scripts/**` não é path protegido e é o padrão atual.
- **P8:** a Fase 1 roda Laya localmente em Python 3.10 com dependências em
  ambiente isolado; sem API hospedada e sem rede. Razão: o próprio projeto exige
  zero rede nos checks de aceite.
- **P9:** `policy_version` diferente entre host e decisor produz `review` com
  `reason_code=policy-mismatch`. Razão: evita decisão muda entre plataformas.
- **P10:** rótulos dos 50 exemplos são feitos por humano; clustering é
  proposto pelo orquestrador. Razão: eval sem verdade de referência não prova
  precisão.
- **P11:** o eval roda com `node --test` e gates locais, sem serviços externos.
  Razão: reutiliza a suíte já selada do repositório.

## 11. Revisão do projeto de design

Auditoria feita com o `review-prompt.md` da skill de brainstorming. Como o gate
bloqueou novos subagentes nesta sessão, a auditoria foi executada pelo próprio
orquestrador.

Perguntas já respondidas pelo documento ou pelo projeto: autoridade do gate,
escopo de escrita, paridade entre hosts, ausência de persistência nova,
critérios de saída do shadow mode, licença do aprendizado contínuo.

Perguntas menores resolvidas como proposta: localização do comando (P7), modo de
execução do Laya (P8), divergência de `policy_version` (P9), quem rotula (P10),
onde o eval roda (P11).

Não restou pergunta para o humano além da aprovação deste documento.

## 12. Papéis e limites de escrita

| Papel | Permissão neste projeto |
|---|---|
| orchestrator | monta `DecisionRequest`, consome `DecisionResult`, escreve `.spec/**` e estado apenas via contrato existente |
| architect | parecer sobre contrato e fronteiras, sem escrita |
| security-engineer | parecer sobre redação, licença e abuso de rota, sem escrita |
| qa-engineer | executa eval e grava relatório em `harness/**`, sem escrever testes |
| frontend/backend engineers | escrevem testes e código do adaptador sob ADR aprovado |
| Laya | nenhuma escrita; somente decisão consultiva |

## 13. Ativação, desativação e escopo por projeto

A decisão é **por projeto**, no próprio `harness.config.json`, no mesmo espírito
do Brain: cada projeto consome o harness com o que faz sentido para ele. Não
haverá default global nesta versão. O bootstrap sempre escreve `off`; ligar é
decisão explícita do dono do projeto.

Bloco proposto:

```json
"decisionLayer": {
  "mode": "off",
  "policyVersion": "decision-v1",
  "provider": "laya-local",
  "timeoutMs": 1500,
  "evalReport": "harness/decision-layer-eval.json"
}
```

Estados:

| `mode` | Decisor executa? | Muda delegação? | Telemetria | `doctor` |
|---|---|---|---|---|
| `off` | não | não | nenhum evento novo | ignora o bloco |
| `shadow` | sim | não; só registra | `decision_route` | WARN se runtime ou eval faltar |
| `active` | sim | sim, sempre sob os gates | `decision_route` | FAIL se runtime, eval ou `policyVersion` estiver inválido |

Regra de modo efetivo:

```text
off se config.mode = off
senão active somente se mode = active
  E eval passou
  E runtime disponível
  E policyVersion confere
  E CI/baseline verde
senão shadow
```

Não haverá variável de ambiente de emergência. `harness.config.json` é
protegido, auditável e visível ao `doctor`; uma variável de ambiente seria
invisível ao CI e criaria dois estados divergentes. Para desligar, o dono muda
`mode` para `off` ou `shadow`. O efeito é imediato na próxima demanda; nada é
apagado e nenhum estado é migrado.

Comportamento do bootstrap:

- `init`: cria o bloco com `mode: "off"`.
- `migrate`: acrescenta campos ausentes com valores seguros; nunca altera um
  `mode` existente.
- `update`: preserva `mode`, `policyVersion` e `evalReport` do projeto.
- `doctor`: valida enum, tipos, existência do relatório de eval quando
  `mode != off` e disponibilidade do runtime quando `mode = active`.

Validação dos cenários que você levantou:

1. **Projeto A sem interesse:** `mode: off`. Nenhum processo Python, nenhuma
   chamada ao decisor, nenhum evento, nenhuma diferença de comportamento.
2. **Projeto B quer observar antes de confiar:** `mode: shadow`. O decisor roda,
   grava acerto/ambiguidade, mas o orquestrador continua decidindo como hoje.
3. **Projeto C quer autonomia:** `mode: active` só depois de eval verde e
   baseline verde. Se qualquer pré-condição cair, o modo efetivo volta para
   `shadow` com `reason_code=decision-degraded`.
4. **Projeto D com `policyVersion` divergente:** nunca `active`; cai em
   `review` com `reason_code=policy-mismatch`.
5. **Desligar após incidente:** `off` primeiro; `shadow` se o objetivo for só
   parar de influenciar e continuar medindo.

Decisões adicionais:

- **P12:** config por projeto, sem default global. Razão: para o harness, cada
  projeto tem risco e maturidade diferentes.
- **P13:** bootstrap nunca liga sozinho. Razão: ativação é decisão humana.
- **P14:** sem env kill switch. Razão: config protegida é a única fonte
  auditável pelo `doctor` e pelo CI.
- **P15:** degradação é para `shadow`, nunca para `auto`. Razão: perder o
  decisor não pode aumentar autonomia.
- **P16:** desativar não apaga telemetria nem Brain. Razão: histórico é o que
  permite avaliar a prática.

## 14. Próximos passos após aprovação

1. Corrigir ou aceitar explicitamente o baseline vermelho medido na seção 3.
2. Abrir PRD curto e ADR escolhendo A, com P1..P16 como decisões.
3. Especificar o comando `harness-decide` e os adaptadores por host.
4. Criar fixtures a partir dos `reason_code` mais frequentes.
5. Rodar shadow mode e medir o scorecard.
6. Só então propor delegação automática em novo ADR.

Este documento ainda precisa de aprovação humana. Não houve implementação,
instalação de dependência, alteração de gate, alteração de estado ou PR.
