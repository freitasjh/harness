# Instalação e validação do provider local `laya-local`

Guia operacional para o consumidor do harness. A camada de decisão é consultiva:
os gates e o HITL continuam soberanos (`docs/FUNCIONAMENTO.md` §4.8, ADR-001
I14). Este documento não aprova `active`, não altera config e não distribui
binário.

## 1. Blocker do artefato (leia primeiro)

- O harness **NÃO fornece** o executável `laya-local`. Instalar significa
  disponibilizar, no PATH, um executável construído a partir de artefato
  interno/local **fornecido pelo owner do provider**.
- Neste checkout `command -v laya-local` não resolve e não há artefato do
  provider no repositório. Sem esse artefato, a instalação real está
  **bloqueada**: pare aqui e peça o artefato ao owner.
- Não há URL, comando de download nem implementação de provider autorizada neste
  guia. Não invente nenhum deles; não substitua o artefato por um gerador
  improvisado e o chame de instalação.
- Um **provider sintético** (stub temporário que só devolve JSON válido) serve
  exclusivamente para testar o mecanismo do harness. Ele está **NÃO APROVADO**
  para produção e seus rótulos/saídas nunca entram no eval de `active`.

## 2. Contrato exigido do executável

| Aspecto | Contrato | Fonte no código |
|---|---|---|
| Nome e resolução | arquivo executável chamado `laya-local`, encontrado por `resolveLayaExecutable` percorrendo o PATH; sem invocação na sondagem | `LAYA_EXECUTABLE`, `resolveLayaExecutable` em `scripts/lib/laya-provider.mjs` |
| Invocação | sem argumentos; `input` JSON em stdin, `encoding: "utf8"`, `timeout` vindo de `decisionLayer.timeoutMs`, `maxBuffer` de 64 KiB e `env` com **somente** `PATH` | `defaultRunner` em `scripts/lib/laya-provider.mjs` |
| Payload recebido | `demand_id`, `agent_hint`, `skill_hint`, `phase_hint`, `policy_version` e `reason_codes` (no máximo 8), passados por `safeToken` | `buildLayaPayload`, `safeToken` em `scripts/lib/laya-provider.mjs` e `scripts/lib/decision-policy.mjs` |
| Resposta | exatamente uma linha JSON parseável, com `route` em `auto|review|human`, `abstain` e `unbound` booleanos, `prediction_set` e `reason_codes` arrays de strings, e `agent`, `skill`, `phase`, `policy_version` strings | `isTypedDecision` em `scripts/lib/laya-provider.mjs` |
| Versão da política | `policy_version` igual a `decision-v1`; divergência vira `review` com `policy-mismatch` | `POLICY_VERSION`, `applyDecisionPolicy` em `scripts/lib/decision-policy.mjs` |
| Configuração | `decisionLayer` com `mode` `off|shadow|active`, `provider: "laya-local"`, `timeoutMs` inteiro positivo e `evalReport` relativo; default é `off` | `MODES`, `DEFAULT_DECISION_LAYER`, `readDecisionLayer` em `scripts/lib/decision-config.mjs` |

Erro, timeout, status diferente de zero, JSON inválido, rota inválida,
`abstain`, `prediction_set` com mais de um item, gate negado e `shadow` forçam
`review` em `applyDecisionPolicy`. O provider não autoriza escrita, delegação nem
fechamento de ciclo; `route` é proposta, nunca veredito.

## 3. Pré-requisitos

1. Artefato real do owner, com origem e integridade conferidas pelo próprio
   owner (este guia não inventa fonte, checksum nem comando de download).
2. Diretório já presente no PATH do processo que roda o harness; gravação
   nesse diretório e permissão de execução.
3. Node.js para rodar `scripts/harness-decide.mjs` e
   `scripts/harness-sync.mjs`; nenhum serviço de rede é necessário.
4. Para `active`: rótulos humanos, eval verde, smoke manual nos três hosts
   (OpenCode, Codex, Claude Code; ADR-001 I12 e TASKS DL-09) e aprovação
   humana explícita. Nada disso é concedido por esta doc.

## 4. Instalação real (somente com o artefato do owner)

Substitua `<artefato-local>` pelo caminho do artefato recebido e
`<dir-da-PATH>` por um diretório que já esteja no PATH do harness. Mantenha o
binário fora de `.codex/**`, `.agents/**`, `.opencode/**` e `harness/**`.

```sh
cp <artefato-local> <dir-da-PATH>/laya-local
chmod 755 <dir-da-PATH>/laya-local
command -v laya-local
test -x "$(command -v laya-local)" && echo executavel-ok
```

Se `command -v` não mostrar o arquivo ou `test -x` falhar, o runtime continua
ausente: `resolveLayaExecutable` não o encontra e o decisor responde `review`
com `decision-error`. Como o provider recebe apenas `PATH` no `env`, bibliotecas
ou wrappers dos quais ele depende precisam estar disponíveis sem variáveis
adicionais.

## 5. Validação

### 5.1 stdin/stdout do executável

Com o artefato real instalado, envie um payload mínimo e confira uma única
linha JSON com os campos da tabela do §2:

```sh
printf '%s\n' '{"demand_id":"smoke","agent_hint":"engineer","skill_hint":"harness-workflow","phase_hint":"P4","policy_version":"decision-v1","reason_codes":[]}' | laya-local
```

Para testar apenas o mecanismo sem artefato, crie em diretório temporário um
executável `laya-local` que leia o stdin e devolva uma linha JSON tipada com
`route: "review"` e `policy_version: "decision-v1"`. Esse stub é
**NÃO APROVADO**, deve ficar só no tmp usado pelo teste e nunca substitui o
artefato real nem alimenta o eval.

### 5.2 `harness-decide` com config temporária

Não mude `harness.config.json` do repo. Use config e telemetria em tmp, com
`mode: shadow` para exercitar o provider sem propor rota automática:

```json
{"decisionLayer":{"mode":"shadow","policyVersion":"decision-v1","provider":"laya-local","timeoutMs":1500,"evalReport":"harness/decision-layer-eval.json"}}
```

```sh
printf '%s\n' '{"demand_id":"smoke","agent_hint":"engineer","skill_hint":"harness-workflow","phase_hint":"P4","policy_version":"decision-v1","reason_codes":[]}' \
  | node scripts/harness-decide.mjs --config <tmp>/config.json --telemetry <tmp>/telemetry.jsonl
```

Esperado em `shadow`: `route=review`, `mode=shadow`, `reason_codes` contendo
`decision-shadow`. Sem runtime, `decision-error`; sem eval aprovado em `active`,
`decision-degraded` com queda efetiva para `shadow`
(`resolveEffectiveMode`, ADR-001 I5).

Confira a telemetria gerada por `buildDecisionEvent`/`persistDecisionTelemetry`:

```sh
stat -c '%a %n' <tmp>/telemetry.jsonl   # macOS: stat -f '%Lp %N' <tmp>/telemetry.jsonl
```

A permissão deve ser `0600`. O evento contém `decision_route` com metadados
sanitizados, `reason_codes` e `payload_hash`; **não** deve conter prompt, args,
path absoluto nem segredo. Isto também vale para o stub: telemetria sintética
não é evidência de avaliação humana.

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

## 6. Eval, smoke e limite de `active`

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

BLOCKER: sem artefato fornecido pelo owner, não há instalação real nem
validação com provider real executada. A documentação foi escrita a partir do
contrato implementado; a aprovação de `active` segue pendente de evidência e
decisão humana.
