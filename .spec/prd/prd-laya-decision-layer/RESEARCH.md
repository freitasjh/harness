# RESEARCH — prd-laya-decision-layer

## Pergunta

Como adicionar sinal de ambiguidade ao roteamento de agentes/skills do harness
sem transferir autoridade para o modelo e sem criar dependência que não sirva
em OpenCode, Codex e Claude?

## Evidência local

- `.codex/harness-telemetry.jsonl`: evento `gate_decision` com 0600, rotação e
  sem args/paths. Motivos recorrentes medidos: `picco-tag-absent` (80),
  `pkill-f` (56), `orch-write-outside-allowlist` (26),
  `protected-path-write` (16), `prev-cycle-not-completed` (16),
  `hitl-pause-required` (16), `agent-unknown` (10).
- `harness.config.json`: config por projeto já é o mecanismo de ativação de
  capacidades (`gates`, `mcp`, `e2e`, `evidence`); `decisionLayer` ainda não existe.
- `workflow-state.json`: `current_phase=Testing`; `checkAnchorB` barra ciclo
  novo até `Completed + passed + passed`.
- Baseline observado: plugins 25/25; aceite 9/18; `static-checks` V14 `NO_GIT`.

## Alternativa A — Laya consultivo + eval interno

CLI sidecar com saída tipada; eval local com fixtures de telemetria. Mantém
`gate.js` como autoridade. Custo: adaptador por host e manutenção das fixtures.

Fonte: Anthropic, *Building Effective Agents* — recomenda padrões simples,
routing e evaluator-optimizer quando há critério claro, além de ground truth e
guardrails. https://www.anthropic.com/engineering/building-effective-agents (27/11/2026).

Fonte: Anthropic, *Equipping agents with Agent Skills* — começar por eval,
observar uso real, capturar sucessos e erros. https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills (27/11/2026).

## Alternativa B — Laya com aprendizado contínuo

`fit`/`calibrate`/`Escalator` melhoram o roteador com rótulos confirmados. Custo:
`vegaml-learn` é PolyForm Noncommercial, exige licença para uso comercial; com
poucos rótulos o `prediction_set` fica largo.

Fonte: Laya, README e LICENSE. https://github.com/NandhaKishorM/laya e https://github.com/NandhaKishorM/laya/blob/main/LICENSE (27/11/2026).

## Alternativa C — evaluator-optimizer interno sem modelo de decisão

Scorecards determinísticos sobre telemetria e Brain. Custo zero de dependência,
mas perde calibração de ambiguidade. Vira rede de segurança obrigatória.

Fonte: OpenAI, *Working with evals* — evals testam saídas contra critérios e
o processo é análogo a especificar comportamento antes de implementar.
https://platform.openai.com/docs/guides/evals (27/11/2026).

## Comparação

| Critério | A | B | C |
| --- | --- | --- | --- |
| Sinal de ambiguidade | alto | alto | baixo |
| Autoridade do gate | preservada | preservada | preservada |
| Licença comercial | Apache-2.0 | exige licença | nenhuma |
| Custo operacional | médio | alto | baixo |
| Risco de drift | controlado por eval | real | baixo |
| Paridade multiplataforma | boa via CLI | boa via CLI | natural |

## Recomendação

Adotar **A com C como pré-requisito**. B fica fora do PRD até decisão de
licenciamento. Esta recomendação foi aceita pelo usuário e virou o design
`.spec/design/2026-11-27-laya-decision-layer-design.md`.
