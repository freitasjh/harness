# PRD — Forge: GitHub + Jira (issues uni) + commit/push/PR

> **prd-id**: `prd-forge-integration` (casa com `.spec/prd/prd-forge-integration/`)
> **Dono da aprovação**: owner do harness
> **Status**: approved — veredito do owner em `§16`; nenhuma `ADRs/**` existe antes disso (INV-3 do contrato PRD-01)
> **Tipo de rota**: feature (decisão de arquitetura + implementação futura). Este PRD não implementa nada.
> **Mapa das 16 seções**: §1, §2, §5, §6, §7, §9 e §16 são obrigatórias; §3, §4, §8, §10–§15 são recomendadas.
> `prd_version: 2`

## 1. Problema [obrigatória]
Hoje o harness simula Jira via `JIRA_BOARD.md` (skill `jira-microtask-breaker`) sem integração real com forge. Issues do GitHub e do Jira vivem desconectadas, e commit/push/PR são manuais fora do harness. Falta uma ponte uni auditável que crie/atualize issues e abra PRs sem quebrar o dual-run opencode/codex.
> ❓ Validação: a dor existe hoje e dói o bastante para justificar a mudança? (sim/não)

## 2. Objetivo [obrigatória]
Entregar ponte uni GitHub → Jira para issues + automação commit/push/PR pelo harness, com o mesmo `JIRA_BOARD.md` como fonte de verdade local e espelhamento remoto. Resultado observável: (a) criar issue no GitHub cria espelho no Jira; (b) transição local reflete no remoto; (c) `commit/push/PR` via harness com selo e trailer `Harness-Gate-Change` quando tocar path protegido.
> ❓ Validação: o objetivo é mensurável e descreve resultado, não solução? (sim/não)

## 3. Contexto e evidências
- **Estado atual**: `JIRA_BOARD.md` file-based em `.spec/**/JIRA_BOARD.md` (12 boards no repo); `workflow-state.json.program.prds[5]` = `prd-forge-integration` ordem 6 `planned` — fora deste ciclo até aqui.
- **Decisão owner 2026-12-04**: incluir tudo, fluxo **uni** (GitHub é origem, Jira é espelho), confirmar restrições com "sim", e criar PRD + issue.
- **harness.config.json**: `targets.backend: "node"`, `commands.suiteFull` selado; `protectedPaths` inclui `.github/workflows/**`, `harness.config.json`, `.opencode/**`, `.agents/**`.
- **Deepsearch (a preencher em RESEARCH.md)**: GitHub Issues REST + Jira Cloud REST v3, ambos com PAT/App.
> ❓ Validação: cada afirmação de contexto tem fonte ou medição? (sim/não)

## 4. Público e impacto
- **Owner** — decide se a ponte uni é aceitável e qual forge é primário.
- **Operador** — cria issue/PR sem sair do harness; ganha rastreabilidade `commit → issue → PR`.
- **Revisor/auditor** — vê link `JIRA key ↔ GitHub issue` no `JIRA_BOARD.md` e no PR.
- **Impacto**: fecha o ciclo `TASKS → JIRA_BOARD → issue remota → PR` sem duplicar board manual.

## 5. Métricas de sucesso [obrigatória]
| Métrica | Como medir | Meta |
|---|---|---|
| M1 — issue uni criada | criar issue via harness; `GET /repos/{owner}/{repo}/issues/{n}` + `GET /rest/api/3/issue/{key}` retornam com link | 100% |
| M2 — transição espelhada | mover `Todo→Done` no `JIRA_BOARD.md` reflete `status` no Jira | 0 divergências |
| M3 — PR com link | `gh pr create` via harness inclui `Closes #n` + `JIRA-123` no body | 100% |
| M4 — commit/push auditável | `git log --oneline` + trailer quando tocar `protectedPaths` | 0 pushes sem trailer quando exigido |
| M5 — suíte verde | `commands.suiteFull` | 0 falhas |
| M6 — sem segredo vazado | `rg -n "ghp_|jira.*token"` nos artefatos versionados | 0 ocorrências |
> ❓ Validação: toda métrica tem "Como medir" preenchido com sonda ou comando executável? (sim/não)

## 6. Escopo [obrigatória]
- **Issues uni (ADR-01)**: criar/listar/vincular/transicionar issue GitHub → Jira; `JIRA_BOARD.md` continua SSoT local; espelho remoto com `externalId`.
- **Commit/push/PR (ADR-02)**: comandos do harness para `commit`, `push`, `pr create` com validação de `protectedPaths` + trailer `Harness-Gate-Change`.
- **Config e credencial (ADR-03)**: bloco `forge` em `harness.config.json` (owner/repo, jira host/project), credencial via env (`GITHUB_TOKEN`, `JIRA_TOKEN`), `doctor` valida sem rede (só forma).
- **Verificação**: fixtures com `nock`/gravador para GitHub/Jira; `JIRA_BOARD.md` com colunas `Key | Summary | GH# | Jira | Status`.
- **Este PRD não altera código, só define** — ADRs virão depois.
> ❓ Validação: o escopo é fechado o bastante para caber em até 5 ADRs e não prescreve a solução? (sim/não)

## 7. NÃO entra [obrigatória]
- **Sync bidirecional** — fora deste ciclo (só uni GitHub→Jira).
- **Jira Server/Data Center** — só Cloud REST v3 neste ciclo.
- **OAuth flow interativo** — só PAT/App via env.
- **Board Jira nativo** — `JIRA_BOARD.md` permanece SSoT; não cria board no Jira.
- **Merge automático** — PR é criado, merge continua humano.
- **Rede no doctor** — `doctor` só valida forma/env, sem chamar API.
> ❓ Validação: as exclusões estão declaradas, não inferidas? (sim/não)

## 8. Riscos e mitigação
- **Token vazado em log/PR**: mitigação — nunca logar token, `rg` no CI, env only.
- **Rate limit GitHub/Jira**: mitigação — retry com backoff e `M6` sem retry infinito; documentado no RESEARCH.
- **Divergência JIRA_BOARD.md ↔ remoto**: mitigação — `externalId` + job de reconciliação manual (`doctor --check-forge`).
- **protectedPaths sem trailer**: mitigação — gate do harness nega `commit` sem trailer quando diff toca path protegido.
- **Uni virar bidirecional por pressão**: mitigação — ADR-01 congela direção; bidirecional exige novo PRD.

## 9. Requisitos funcionais [obrigatória]
- **RF-01**: criar issue via harness cria GitHub issue e espelho Jira com link bidirecional (`GH#` ↔ `JIRA-123`). *Verificável*: M1.
- **RF-02**: atualizar status no `JIRA_BOARD.md` propaga transição no Jira (To Do/In Progress/Done). *Verificável*: M2.
- **RF-03**: `harness commit/push` validam `protectedPaths` e exigem trailer quando necessário. *Verificável*: M4.
- **RF-04**: `harness pr create` abre PR com body contendo `Closes #n` e `JIRA-123`. *Verificável*: M3.
- **RF-05**: credenciais só via env, nunca em arquivo versionado; `doctor` avisa se ausente. *Verificável*: M6 + `doctor`.
- **RF-06**: bloco `forge` opcional em `harness.config.json` com `enabled:false` por default. *Verificável*: `rg forge harness.config.json`.
- **RF-07**: fixtures sem rede para GitHub/Jira (gravadas, não live). *Verificável*: `node --test` com nock.
> ❓ Validação: cada requisito é verificável por um teste? (sim/não)

## 10. Histórias de usuário
- **Como** operador, **Dado** `forge.enabled=true`, **Quando** rodo `harness issue create --title "fix login"`, **Então** vejo `GH#123` e `JIRA-45` vinculados e linha nova no `JIRA_BOARD.md`.
- **Como** operador, **Dado** issue `JIRA-45` em `Todo`, **Quando** marco `Done` no board, **Então** o Jira move para `Done`.
- **Como** operador, **Dado** diff que toca `.agents/rules/**`, **Quando** tento `harness commit`, **Então** sou bloqueado sem `--trailer 'Harness-Gate-Change: <nome>'`.
- **Como** revisor, **Dado** PR criado pelo harness, **Quando** abro o PR no GitHub, **Então** vejo `Closes #123` e link para `JIRA-45`.

## 11. UX / experiência
Fluxo: `harness issue create` → `JIRA_BOARD.md` atualizado → espelho remoto → `commit/push` → `pr create`. Estados: `forge.enabled=false` (comando avisa e não chama rede), `token ausente` (doctor amarelo), `rate limit` (mensagem com retry). Sem UI nova; saída é linha de tabela + URL da issue/PR.

## 12. Dependências
- `harness.config.json` — bloco `forge` (novo, opcional).
- `JIRA_BOARD.md` e skill `jira-microtask-breaker` — SSoT local.
- MCPs (novo, owner 2026-12-04): **github-mcp-server** (`https://github.com/github/github-mcp-server`) + **Atlassian Remote MCP** (`https://support.atlassian.com/atlassian-ai-gateway/docs/get-started-with-the-atlassian-remote-mcp-server/`) — OAuth/PAT centralizado; REST direto vira fallback de teste.
- APIs (fallback): GitHub REST `issues` + Jira Cloud REST `issue/search`, `issue/{key}/transitions`.
- `scripts/harness-sync.mjs` e `gate.js` — para `protectedPaths` e trailer.
- `gh` CLI ou `octokit` — substituídos por MCPs acima; `doctor` checa `mcp.json` + env sem rede.

**ADR-INDEX sugerido (3 ADRs, `unit: adr`, `prd_version: 2`):**
| order | id | title | status | depends_on | dir | branch | merge | unit |
|---|---|---|---|---|---|---|---|---|
| 1 | ADR-001 | Issues uni GitHub→Jira com JIRA_BOARD como SSoT | todo | PRD | ADRs/ADR-001-issues-uni | adr/prd-forge-integration/01-issues-uni | — | adr |
| 2 | ADR-002 | Commit/push/PR auditáveis com trailer | todo | ADR-001 | ADRs/ADR-002-commit-pr | adr/prd-forge-integration/02-commit-pr | — | adr |
| 3 | ADR-003 | Config forge e credencial via env + doctor | todo | ADR-002 | ADRs/ADR-003-forge-config | adr/prd-forge-integration/03-forge-config | — | adr |

## 13. Segurança
- Tokens nunca em repo, log ou PR body; só env (`GITHUB_TOKEN`, `JIRA_API_TOKEN`).
- `rg` no CI para `ghp_|jira.*token` (M6).
- `protectedPaths` + trailer continuam soberanos; forge não bypassa gate.
- Rate limit e 4xx viram `review`, nunca `auto` silencioso.

## 14. Perguntas abertas
1. **Qual Jira project padrão?** *A decidir no ADR-03* — default `HARN*` ou por repo?
2. **Transições Jira são custom?** *Medir no RESEARCH* — `Done` pode ser `31` ou `Done` por workflow.
3. **Usar `gh` CLI ou `octokit`?** *A decidir no RESEARCH* — `gh` já existe em CI, `octokit` dá fixtures melhores.
4. **Manter `JIRA_BOARD.md` como SSoT para sempre?** *Decisão do owner pós-piloto* — follow-up.

## 15. PICCO (prompt da demanda)
<task>Resgatar PRD prd-forge-integration: ponte uni GitHub→Jira (issues uni) + commit/push/PR auditáveis, com JIRA_BOARD.md como SSoT.</task>
<context>
- Repo: /home/joao/fusionlf/wsProjeto/harness. Estado: prd-forge-integration ordem 6 planned (workflow-state.json.program).
- Pedido literal: "Estavamos trabalhando em uma logica de issues com github e jira" + "pode resgatar" + "incluit tudo, uni / sim / criar um PRD e criar a issue" (2026-12-04).
- Histórico: boards file-based via jira-microtask-breaker; sem integração real até aqui.
- Decisão owner: incluir tudo, fluxo uni, criar PRD + issue, manter restrições (sem rede no doctor, dual-run, env para token).
</context>

## 16. Aprovação [obrigatória]
- **Veredito**: **aprovado** (sem ressalvas)
- **Data**: 2026-12-04
- **Portão**: **G2** (humano/HITL) — aprovação do owner libera a criação dos ADRs
- **Aprovador**: owner do harness
- **Nota**: o agente redigiu; o veredito é do owner. Aprovado **antes** de qualquer `ADRs/**` existir (INV-3 do contrato PRD-01) — a criação dos ADRs está liberada.
> ❓ Validação: o owner aprovou (veredito + data) antes de qualquer ADR? (sim/não)
> **Resposta**: **sim** — aprovado sem ressalvas em 2026-12-04.
