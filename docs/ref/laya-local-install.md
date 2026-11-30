# Instalação e validação do provider local `laya-local`

Guia operacional para o consumidor do harness. A camada de decisão é consultiva:
os gates e o HITL continuam soberanos (`docs/FUNCIONAMENTO.md` §4.8, ADR-001
I14). Este documento não aprova `active`, não altera config e não distribui
binário de modelo.

## Roteiro em quatro partes

| Parte | Seção | O que responder |
|---|---|---|
| **Instalar** | §1 e §2 | venv, `pip install -U laya`, cópia de `scripts/laya-local` para o PATH e cache do modelo |
| **Configurar** | §3 | bloco `decisionLayer` em `harness.config.json`, modos, default `off`, sem env kill switch |
| **Usar no fluxo** | §4 | PICCO válido → `decide` → delegação; interpretação de `route` e `reason_codes` |
| **Validar/troubleshoot** | §5 e §6 | smoke, doctor, telemetria `0600`, eval com rótulos humanos e bloqueio de `active` |

## 0. Fontes versionadas e inferência

**Fato versionado (URL + data da consulta: 2026-11-29):**

- `https://pypi.org/pypi/laya/json` — pacote `laya` 0.5.7, `Requires-Python
  >=3.10`, console scripts `laya`, `laya-evals`, `laya-mcp-server`,
  `laya-serve`, `laya-train`. O wheel 0.5.7 inspecionado nessa data **não
  contém** `laya-local`.
- `https://raw.githubusercontent.com/NandhaKishorM/laya/main/README.md` — uso
  oficial do pacote e exemplo de `questions` do tipo `choice` com
  `instructions` e `criteria`. A chamada `agent.predict(state, questions)` e
  os campos `choice`/`prediction_set`/`abstain`/`unbound`/`route` vêm do wheel
  0.5.7 listado na fonte anterior.

**Inferência/adaptação local (não é fato do SDK):** o adaptador `scripts/laya-local`
deste repo converte a resposta do SDK para I3; a escolha de `route` (SDK) sobre
`choice`, o limite de 8 itens em `prediction_set` e o `reason_code`
`decision-error` em fallback são decisões do adaptador, não comportamento
documentado pelo pacote. Elas precisam de validação com modelo real antes de
qualquer conversa de `active`.

## 1. Parte 1 — Instalar: blocker do artefato (leia primeiro)

- `pip install -U laya` instala o **pacote e os CLIs oficiais**, não o provider
  `laya-local`. O executável do contrato é `scripts/laya-local`, um adaptador
  Python deste repo que importa `laya` de forma tardia (lazy). Copie esse
  adaptador para um diretório do PATH; nunca espere que o pip o crie.
- O que **continua bloqueado** é o modelo: o owner deve fornecer/validar o
  checkpoint (ou o cache já aquecido) e julgar se as respostas servem ao eval.
  Sem isso, o adaptador roda e devolve `review` por falha de SDK, mas não há
  evidência de decisão útil.
- Não há URL de download de peso, checksum ou token neste guia. Não invente
  nenhum deles. O adaptador não recebe argumentos, não lê segredo e não devolve
  prompt cru, args ou path: só metadados sanitizados.
- O módulo falso de `scripts/__tests__/laya-local-adapter.spec.mjs` serve só
  para testar o mecanismo. Ele está **NÃO APROVADO** para produção e nunca
  alimenta o eval de `active`.

## 2. Parte 1 — Instalar: pré-requisitos

1. Python >= 3.10 (exigência do wheel 0.5.7, fonte em §0). Use venv; não
   instale no Python do sistema.
2. Diretório já presente no PATH do processo que roda o harness, com permissão
   de gravação. O decisor passa ao provider **somente** `PATH`, então o
   `python3` do shebang precisa resolver o mesmo venv onde `laya` foi instalado.
3. Checkpoint/modelo validado pelo owner, com cache aquecido antes de chamar o
   harness (veja §2.2 e §5). Nenhum serviço de rede é necessário no runtime.
4. Node.js para rodar `scripts/harness-decide.mjs` e
   `scripts/harness-sync.mjs`.
5. Para `active`: rótulos humanos, eval verde, smoke manual nos três hosts
   (OpenCode, Codex, Claude Code; ADR-001 I12 e TASKS DL-09) e aprovação
   humana explícita. Nada disso é concedido por esta doc.

### 2.1 Instalação real (pacote + adaptador, sem modelo ainda)

Crie o venv recomendado e instale o pacote nele. Isto instala `laya` e os CLIs
da §0; **não** cria `laya-local`:

```sh
python3 -m venv ~/.venvs/laya
~/.venvs/laya/bin/python -m pip install -U laya
~/.venvs/laya/bin/laya --help
```

Substitua `<dir-da-PATH>` por um diretório que já esteja no PATH do harness e
que não esteja em `.codex/**`, `.agents/**`, `.opencode/**` nem `harness/**`.
O `python3` do shebang do adaptador deve vir do venv: mantenha
`~/.venvs/laya/bin` no PATH do processo que inicia o harness.

```sh
install -m 755 scripts/laya-local <dir-da-PATH>/laya-local
command -v laya-local
test -x "$(command -v laya-local)" && echo executavel-ok
command -v python3
```

Se `command -v` não mostrar o arquivo ou `test -x` falhar, o runtime continua
ausente: `resolveLayaExecutable` não o encontra e o decisor responde `review`
com `decision-error`. Se `command -v python3` apontar para outro Python, o
import lazy falha e o adaptador devolve `review` com `decision-error`.

### 2.2 Primeiro download e timeout (ANTES de ligar a camada)

`laya.Agent()` pode baixar o checkpoint na primeira chamada; o tempo não é
previsível e pode passar do `decisionLayer.timeoutMs` padrão (1500 ms). O
decisor mata o processo nesse limite e classifica como timeout ⇒ `review`.
Aqueça o cache **fora** do decisor, com o smoke da §5.1, e só então repita o
smoke via `harness-decide`. Se o modelo exigir mais tempo, o ajuste de
`timeoutMs` é decisão do owner com config temporária em tmp — este guia não
altera `harness.config.json`. O runtime do harness não repassa credenciais nem
variáveis de rede ao provider: o cache precisa estar pronto e legível sem
tokens adicionais.

## 3. Parte 2 — Configurar `decisionLayer`

O bloco vive em `harness.config.json` e é lido por `readDecisionLayer` com
valores de `DEFAULT_DECISION_LAYER`. Forma de referência — **não altere o
config deste repo**; para smoke use um arquivo em tmp (§5.2):

```json
{"decisionLayer":{"mode":"off","policyVersion":"decision-v1","provider":"laya-local","timeoutMs":1500,"evalReport":"harness/decision-layer-eval.json"}}
```

| Aspecto | Contrato | Fonte no código |
|---|---|---|
| `mode` | `off|shadow|active`; default `off`; enum fora disso falha na leitura | `MODES`, `DEFAULT_DECISION_LAYER`, `readDecisionLayer` |
| `provider` | somente `laya-local` | `readDecisionLayer` |
| `policyVersion` | default `decision-v1`; divergência com a entrada vira `review` com `policy-mismatch` | `POLICY_VERSION`, `applyDecisionPolicy`, `readDecisionLayer` |
| `timeoutMs` | inteiro positivo; default 1500 ms | `DEFAULT_DECISION_LAYER`, `readDecisionLayer` |
| `evalReport` | caminho relativo; default `harness/decision-layer-eval.json` | `readDecisionLayer`, `readEvalAllowed` |
| Pré-condições de `active` | eval com `activeAllowed`, runtime no PATH, versão igual e baseline verde; falta ⇒ modo efetivo `shadow` | `PREREQUISITES`, `resolveEffectiveMode`, `readEvalAllowed`, `readBaselineGreen` |
| Nome e resolução | arquivo executável `laya-local`, achado por `resolveLayaExecutable` percorrendo o PATH; a sonda não o invoca | `LAYA_EXECUTABLE`, `resolveLayaExecutable` em `scripts/lib/laya-provider.mjs` |
| Invocação | sem argumentos; `input` JSON em stdin, `encoding: "utf8"`, `timeout` de `decisionLayer.timeoutMs`, `maxBuffer` de 64 KiB e `env` com **somente** `PATH` | `defaultRunner` em `scripts/lib/laya-provider.mjs` |
| Payload recebido | `demand_id`, `agent_hint`, `skill_hint`, `phase_hint`, `policy_version` e `reason_codes` (no máximo 8), passados por `safeToken` | `buildLayaPayload`, `safeToken` em `scripts/lib/laya-provider.mjs` e `scripts/lib/decision-policy.mjs` |
| Resposta | exatamente uma linha JSON parseável, com `route` em `auto|review|human`, `abstain` e `unbound` booleanos, `prediction_set` e `reason_codes` arrays de strings, e `agent`, `skill`, `phase`, `policy_version` strings | `isTypedDecision` em `scripts/lib/laya-provider.mjs` |
| Adaptador | `scripts/laya-local` lê só stdin, importa `laya` dentro da chamada e devolve uma linha JSON; saída inválida/erro ⇒ `route=review` com `decision-error` | `main`, `decide`, `fallback` em `scripts/laya-local` |

| Modo | Comportamento |
|---|---|
| `off` (default) | `decide` não chama o provider e não grava evento |
| `shadow` | registra a decisão na telemetria sem alterar a delegação |
| `active` | propõe rota sob os gates; pré-condição faltante degrada para `shadow` com `decision-degraded` (`resolveEffectiveMode`, I5) |

**Não há env kill switch da camada** (ADR-001 I9): a única fonte de ativação é
`harness.config.json`. `HARNESS_GATES=off` desliga os gates do runtime, não a
camada de decisão. `init` cria `mode: off` e `update` preserva o bloco; nenhum
verbo liga a camada (I7). Erro, timeout, status diferente de zero, JSON
inválido, rota inválida, `abstain`, `prediction_set` com mais de um item, gate
negado e `shadow` forçam `review` em `applyDecisionPolicy`.

## 4. Parte 3 — Usar no fluxo

O consumo é do **orquestrador**, não dos hooks nem do gestor de delegação:
depois de um bloco PICCO válido (`checkPicco`, GATE-02) e **antes** de
`task`/`Agent`, ele monta a entrada descrita em §3 e chama
`scripts/harness-decide.mjs` (`main`, `decide`, I2). `emitDeny`,
`formatClaudeDeny`, `permission.task` e os gates permanecem intactos (I14).
Nível da garantia: **🟡 processo** — a rota é uma proposta, não veredito.

| `route` | Interpretação |
|---|---|
| `auto` | sugestão de rota; **não satisfaz nem substitui um gate** — PICCO, HITL, path e anchor continuam aplicando (I4/I14) |
| `review` | não delegar automaticamente: manter para revisão/HITL (I4/I14) |
| `human` | exigir julgamento/decisão humana explícita antes de delegar (I4/I14) |

`reason_codes` são sinais, não autorização: `decision-off`,
`decision-input-invalid`, `decision-timeout`, `decision-error`,
`decision-degraded`, `decision-shadow`, `decision-abstain`,
`ambiguous-prediction-set`, `unbound`, `policy-mismatch`, `gate-denied` e
`decision-invalid-route` vêm de `applyDecisionPolicy`. A integração consultiva
**não cria reason code novo**; códigos recebidos passam por
`safeReasonCode`/`safe_reason`. `abstain` e `prediction_set` com mais de um item
forçam `review`; `unbound` só é reportado. O provider não autoriza escrita,
delegação nem fechamento de ciclo.

## 5. Parte 4 — Validar e troubleshoot

### 5.1 Smoke do pacote e stdin/stdout do adaptador

Primeiro o smoke oficial do pacote, **fora** do decisor, para aquecer o cache:

```sh
tmp="$(mktemp -d)"
printf '%s\n' '{"route":{"type":"choice","instructions":"Escolha a rota do pedido do harness.","criteria":{"auto":" inequivoco ","review":" ambiguo ","human":" julgamento humano "}}}' > "$tmp/questions.json"
~/.venvs/laya/bin/laya "smoke" --questions "$tmp/questions.json" --json
```

Depois, com o adaptador no PATH, envie o payload mínimo e confira uma única
linha JSON com os campos da tabela do §3:

```sh
printf '%s\n' '{"demand_id":"smoke","agent_hint":"engineer","skill_hint":"harness/workflow","phase_hint":"P4","policy_version":"decision-v1","reason_codes":[]}' | laya-local
```

O adaptador devolve `agent`, `skill`, `phase` e `policy_version` já passados por
`safe_token` (a barra em `harness/workflow` vira `unknown`), nunca o prompt
cru. Se o SDK faltar, a resposta tiver campo inválido ou o processo falhar,
devolve `route=review`, `prediction_set=[]` e `reason_codes=["decision-error"]`
ou `["decision-input-invalid"]` — sem mensagem de erro, args ou path.

O teste `scripts/__tests__/laya-local-adapter.spec.mjs` usa módulo `laya` falso
em tmp (`PYTHONPATH`), sem rede e sem modelo: cobre sucesso tipado, resposta
inválida, erro do SDK e stdin inválido. Ele é **NÃO APROVADO** como eval e nunca
alimenta `active`.

### 5.2 `harness-decide` com config temporária

Não mude `harness.config.json` do repo. Use config e telemetria em tmp, com
`mode: shadow` para exercitar o provider sem propor rota automática:

```json
{"decisionLayer":{"mode":"shadow","policyVersion":"decision-v1","provider":"laya-local","timeoutMs":1500,"evalReport":"harness/decision-layer-eval.json"}}
```

```sh
printf '%s\n' '{"demand_id":"smoke","agent_hint":"engineer","skill_hint":"harness/workflow","phase_hint":"P4","policy_version":"decision-v1","reason_codes":[]}' \
  | node scripts/harness-decide.mjs --config <tmp>/config.json --telemetry <tmp>/telemetry.jsonl
```

Esperado em `shadow`: `route=review`, `mode=shadow`, `reason_codes` contendo
`decision-shadow`. Sem runtime ou com cache frio/timeout, `decision-error` ou
`decision-timeout`; sem eval aprovado em `active`,
`decision-degraded` com queda efetiva para `shadow`
(`resolveEffectiveMode`, ADR-001 I5).

Confira a telemetria gerada por `buildDecisionEvent`/`persistDecisionTelemetry`:

```sh
stat -c '%a %n' <tmp>/telemetry.jsonl   # macOS: stat -f '%Lp %N' <tmp>/telemetry.jsonl
```

A permissão deve ser `0600`. O evento contém `decision_route` com metadados
sanitizados, `reason_codes` e `payload_hash`; **não** deve conter prompt, args,
path absoluto nem segredo. O mesmo vale para o módulo falso do teste: telemetria
sintética não é evidência de avaliação humana.

### 5.3 Doctor

```sh
node scripts/harness-sync.mjs doctor --target <dir-do-projeto>
```

`checkDecisionLayer` é somente leitura e segue o config do alvo: bloco ausente
ou `off` sem checagem de decisão; `shadow` com `WARN` se runtime ou eval faltar;
`active` com `FAIL decisionLayer.runtime`, `FAIL decisionLayer.evalReport` ou
`FAIL decisionLayer.policyVersion` quando a pré-condição falta/diverge. A sonda
usa `decisionRuntimeAvailable` (mesma resolução do decisor), **sem executar** o
provider: doctor não prova stdin/stdout, por isso o §5.1 e o §5.2 continuam
obrigatórios.

### 5.4 Diagnóstico rápido

| Sintoma | Causa provável | Ação |
|---|---|---|
| `decision-error` | `laya-local` fora do PATH, shebang sem o venv, SDK ausente ou stdout inválido | repetir `command -v laya-local` e `command -v python3`, depois o stdin/stdout da §5.1 |
| `decision-timeout` | cache frio ou `timeoutMs` baixo | aquecer o cache fora do decisor (§2.2); ajustar `timeoutMs` só em config temporária de tmp |
| `policy-mismatch` | `policy_version` da entrada diverge de `decisionLayer.policyVersion` | alinhar os dois valores; não criar versão nova |
| `decision-shadow` com `mode: active` | pré-condição faltante (`decision-degraded`) | conferir eval, runtime, baseline e policy no doctor (§5.3) |
| telemetria ausente ou não `0600` | decisão em `off`, falha de escrita best-effort ou permissão alterada | usar `shadow` em tmp e conferir `stat` da §5.2; telemetria não muda a decisão |
| `FAIL decisionLayer.*` no doctor | pré-condição de `active` ausente/divergente | seguir o campo nomeado; `active` segue bloqueado até eval e aprovação (§6) |

## 6. Parte 4 — Eval, smoke e limite de `active`

```sh
node scripts/decision-eval.mjs --labels <jsonl-rotulado-por-humano> --out <json-de-relatorio>
```

O runner de `readLabels`/`evaluateLabels` exige pelo menos **50 rótulos
humanos**, com splits `train` e `held-out`, e precisão da rota `auto` no
held-out **≥ 0,95**; `expected_route` é verdade humana. O relatório precisa
trazer `status: "pass"`, `activeAllowed: true`, `blockers` vazios e `labels` ≥
50 para `decisionEvalReport` aceitá-lo. Hoje
`harness/decision-layer-eval.json` está `status: blocked`, `activeAllowed:
false`; rótulos de fixture/stub não mudam esse estado.

Mesmo com eval verde, `active` depende de smoke manual real nos três hosts e de
aprovação humana explícita. VERIFY (§Veredito e §Gaps que impedem fechamento)
registra `off`/`shadow` aprovados e `active` bloqueado; TASKS mantém DL-09
pendente. `init` cria `off`, `update` preserva o config existente e nenhum
comando deste guia liga a camada. Este documento **não autoriza** `active`.

## 7. Fontes locais

- Adaptador e contrato I3: `main`, `decide`, `fallback`, `QUESTIONS` em
  `scripts/laya-local`; `scripts/__tests__/laya-local-adapter.spec.mjs`.
- Configuração e modo: `MODES`, `DEFAULT_DECISION_LAYER`, `readDecisionLayer`,
  `resolveEffectiveMode`, `readEvalAllowed`, `readBaselineGreen` em
  `scripts/lib/decision-config.mjs`.
- Contrato do executável: `resolveLayaExecutable`, `defaultRunner`,
  `isTypedDecision` em `scripts/lib/laya-provider.mjs`.
- Política e degradação: `POLICY_VERSION`, `applyDecisionPolicy` em
  `scripts/lib/decision-policy.mjs`; `MODES`, `readDecisionLayer`,
  `resolveEffectiveMode` em `scripts/lib/decision-config.mjs`.
- Entrada/saída e telemetria: `main`, `decide` em
  `scripts/harness-decide.mjs`; `buildDecisionEvent`,
  `persistDecisionTelemetry` em `scripts/lib/decision-telemetry.mjs`.
- Eval e doctor: `readLabels`, `evaluateLabels`, `runEval` em
  `scripts/decision-eval.mjs`; `checkDecisionLayer`,
  `decisionRuntimeAvailable`, `decisionEvalReport` em
  `scripts/harness-sync.mjs`.
- Modos e autoridade dos gates: `docs/FUNCIONAMENTO.md` §4.8; ADR-001 I1..I14;
  SPEC §7; VERIFY §Veredito e §Gaps que impedem fechamento.

## 8. Estado deste guia

BLOQUEIO PARCIAL: o adaptador `scripts/laya-local` existe e seu contrato foi
testado com módulo falso; `pip install -U laya` em venv instala o SDK/CLI, não
o provider. Não houve instalação de pacote, download de peso nem execução com
modelo real neste checkout. Falta o owner fornecer/validar o modelo, aquecer o
cache e entregar o eval humano (50 rótulos, held-out, precisão ≥ 0,95) antes de
qualquer decisão de `active`. Nenhum comando aqui liga a camada.
