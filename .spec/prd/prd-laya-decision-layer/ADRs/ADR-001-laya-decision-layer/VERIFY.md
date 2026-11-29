# VERIFY — ADR-001 Laya como camada de decisão consultiva por projeto

Data: 2026-11-27 · Branch prevista: `adr/prd-laya-decision-layer/01-laya-decision-layer` · Papel: `orchestrator` (verificação com evidência executável).

## Veredito

**APROVADO para `off` e `shadow`. BLOQUEADO para `active`.**

O núcleo, o bootstrap/doctor, os três adaptadores, o eval runner, o relatório de
bloqueio e o delta de docs estão implementados e revisados. `active` não pode
ser habilitado porque não existem 50 rótulos humanos com split `held-out`; o
relatório em `harness/decision-layer-eval.json` registra `status=blocked` e
`activeAllowed=false` sem inventar métrica.

## 1. Completeness

⚠️ **Parcial, por decisão declarada.** `TASKS.md` tem 34 de 35 checkboxes
marcados. O item pendente é o smoke real nos três hosts antes de marcar
`active` (DL-09). A paridade foi provada pela fixture congelada nos adaptadores,
mas não houve smoke manual no Claude Code, no Codex e no OpenCode. Os demais
itens — incluindo publicação no bootstrap, doctor, telemetria, eval e delta de
docs — foram executados.

## 2. Correctness

✅ **Verde com `HARNESS_GATES` unset, fora do sandbox.**

- `.opencode/plugins/__tests__`: 503/503.
- `scripts/__tests__`: 387/387.
- `node scripts/check-codex-dualrun.mjs`: `ok: true`, `hits: []`, 34 paths.
- `node scripts/static-checks.mjs`: sem `FAIL`; `PRD-01`, `ADR-01`, `ADR-02` PASS.
- `node scripts/sdd-checks.mjs`: PASS.
- `node scripts/vendor-skills.mjs --check`: OK.
- `node scripts/acceptance-clean-room.mjs`: 18/18.
- `git diff --check`: limpo.

O code-reviewer final emitiu `APPROVED` após a correção da publicação de
`scripts/harness-decide.mjs` e `scripts/decision-eval.mjs` no payload e da
derivação de `rootDir` a partir de `--config`.

## 3. Coherence

✅ **Contrato congelado refletido no código e nos docs.**

- `decisionLayer.mode` é por projeto, com default `off`; bootstrap nunca liga.
- `route` é a única autoridade; `confidence` não autoriza; `unbound` só sinal.
- `shadow` força `review` com `decision-shadow`; falha jamais vira `auto`.
- Pré-condições de `active` vêm de evidência local, não do payload.
- Telemetria `decision_route` usa 0600, rotação e metadados sem prompt/args/path.
- Adaptadores dos três hosts invocam o mesmo comando, sem política duplicada.
- `docs/FUNCIONAMENTO.md` §4.8, `docs/ref/sync.md` e o índice de `AGENTS.md`
  apontam a seção viva sem duplicar regra em `.agents/rules/**`.

## Gaps que impedem fechamento

1. Smoke real nos três hosts (DL-09).
2. 50 rótulos humanos com `held-out` separado e precisão de rota `auto` ≥ 0,95
   no relatório do runner (I13/DL-08).
3. Marcação do checkout de branch, PR e revisão humana; nenhum commit, branch,
   tag ou PR foi criado nesta sessão.

## Conclusão

A implementação pode ser usada em `off` e `shadow` nos três runtimes. `active`
deve permanecer fechado até os dois gaps de evidência acima serem satisfeitos e
o relatório de eval ser substituído pela saída real do runner.
