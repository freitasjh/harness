# PRD: Realinhamento da fronteira de conteúdo ADR → SDD

> prd-id: `prd-adr-sdd-fronteira`
> Dono da aprovação: owner humano (§16)
> Status: approved — veredito do owner em §16 (2026-11-29)
> Mapa das 16 seções: §1, §2, §5, §6, §7, §9 e §16 são obrigatórias.

## 1. Cabeçalho e problema [obrigatória]

- Status: proposed
- Decisor: owner humano (produto)
- Aprovador: owner humano (§16, ainda não preenchido)
- Data: 2026-11-29
- Release alvo: a definir pelo owner após §16
- Fontes: afirmado pelo owner em 2026-11-29; notas `regras/projetos/harness/adr-sdd-fronteira-conteudo` e `regras/projetos/harness/override-prd-adr-sdd-fronteira`; fontes locais em §4
> ❓ Validação: a dor (redundância ADR→SDD e desalinhamento conceitual) foi afirmada pelo owner? Sim, em 2026-11-29.

## 2. Contexto, objetivo e métricas [obrigatória]

Resultado desejado: ADR decide, SPEC detém o que é executável, TASKS executa em TDD e VERIFY prova o fechamento — sem duplicar RF/NFR e sem novo artefato de revisão. Direção aprovada em 2026-11-29 e registrada em `regras/projetos/harness/adr-sdd-fronteira-conteudo`.

- Métrica de sucesso: linha de base 1/2 documentos de contrato alinhados (medido em `.agents/skills/sdd-compiler/asserts/tasks-gate.md:5-9`, que já contém a nota v2; correção em §5) → 2/2 em 1 ciclo de contrato após §16; dono: engineer; detalhe em §5.
- Sinal de rollback: se o ADR piloto passar a conter RF/NFR ou tarefas, ou se surgir novo artefato de revisão, parar e reapresentar a fronteira ao owner em até 5 dias úteis.
> ❓ Validação: o objetivo é mensurável e não descreve solução? Sim — métrica e rollback ficam em §5.

## 3. Não-goals e fora de escopo

- Não fundir ADR com SPEC e não criar novo artefato de revisão (afirmado pelo owner em 2026-11-29).
- Não escrever RESEARCH.md, ADR.md, SPEC.md, TASKS.md, código, gates, estado, `.codex/**`, `.agents/**`, branch ou commit neste turno (`.agents/agents/product-manager/AGENT.md:3,16`).
- Não tocar `prd-codex-port`, smoke A6 nem `workflow-state.json`; reconsiderar só após §16 e delegação explícita.

## 4. Evidência e oportunidade-alvo

Oportunidade-alvo (na voz do owner): "Tava vendo a nossa logica de PRD -> ADR e SDD e acho que podemos melhorar ... evitando um desalinhamento conceitual" — afirmado em 2026-11-29.

| Oportunidade | Fonte | Data | Sinal observado |
|---|---|---|---|
| Redundância ADR→SDD complica mais do que ajuda | Afirmado pelo owner, 2026-11-29 | 2026-11-29 | Direção aprovada: ADR decide, SPEC executa |
| Caminho ativo é ADR→SPEC→TASKS | `.agents/skills/sdd-compiler/SKILL.md:8-11,34,46-47` | 2026-11-29 | SPEC não nasce de PROPOSAL/PLAN |
| A1..A9 são semânticos; `check-adr` só prova forma | `.agents/skills/adr-authoring/SKILL.md:93-109` | 2026-11-29 | Conteúdo da decisão não é atestado por gate |
| ADR-01 exige `depende-de` + `interface congelada` | `.opencode/plugins/lib/prd-adr-pipeline/checks.mjs:384-388` | 2026-11-29 | Campo obrigatório medido por forma |
| Docs ativos ainda citam PROPOSAL/PLAN | `docs/FUNCIONAMENTO.md §5.2`; `.agents/skills/sdd-compiler/asserts/tasks-gate.md:5-9,23` | 2026-11-29 | 1 documento de contrato em drift (medido; `tasks-gate.md:5-9` já traz nota v2) |
| PRD detém a aprovação; §16 é humana | `.agents/skills/harness-prd/SKILL.md:8,19,22` | 2026-11-29 | Nenhum ADR antes da aprovação |
| Handoff atual repete contexto/opções/parecer | `.agents/skills/product-discovery-prd/assets/adr-handoff.md:3-45` | 2026-11-29 | Espaço para enxugar a metadados + RF/seção + decisão + desvio + link |

## 5. Premissas, testes e métricas de sucesso [obrigatória]

| Métrica | Como medir | Meta |
|---|---|---|
| Documentos de contrato sem PROPOSAL/PLAN no caminho ativo | Busca literal nos 2 alvos de §4; antes: 1/2 (medido; `tasks-gate.md:5-9` já contém a nota v2) | 2/2 |
| Rastreabilidade `I-n → RF-n` no piloto | Contar cada `I-n` do ADR com `RF-n` correspondente na SPEC | 100% |
| Duplicação de RF/NFR no ADR | Revisar o ADR piloto; zero RF/NFR no ADR | 0 ocorrências |
> ❓ Validação: ao menos uma métrica tem "como medir" preenchida? Sim — as três.
> Correção 2026-11-29: linha de base 0/2 → 1/2 (medido) conforme `.agents/skills/sdd-compiler/asserts/tasks-gate.md:5-9` e `RESEARCH.md §5`; meta 2/2 e §16 inalterados.

| ID | Premissa | Categoria | Teste | Critério de parada | Responsável | Status | Refutação observável |
|---|---|---|---|---|---|---|---|
| PRE-01 | Separar decide/executa reduz confusão sem perder rastreabilidade | desejabilidade | Decisão do owner | Direção aprovada em 2026-11-29 | owner | validada | Owner reverter a direção em §16 ou aprovar fusão ADR/SPEC |
| PRE-02 | A fronteira pode ser conferida sem mudar runtime | técnica | Mapear ADR-01, `check-adr` e `suiteFull` para os campos da fronteira | Todo campo crítico tem verificação documental; zero mudança de gate | engineer | aberta | Campo crítico sem verificação exige gate novo |
| PRE-03 | Handoff enxuto não perde o parecer do engineer | técnica | Revisar `ADR-HANDOFF.md` e RESEARCH.md | Parecer anexo e linkado em 100% dos handoffs | product-manager | aberta | Parecer ausente ou tratado como aprovação |
| PRE-04 | `Interface congelada` significa IDs/invariantes, não comandos | usabilidade | Revisão de 1 ADR piloto | Nenhum comando ou asserção no campo | architect | aberta | Campo traz RF/NFR ou ordem de implementação |
| PRE-05 | Correção documental não altera contrato de gates aprovados | negócio | Diff dos docs contra `.opencode/**` e `scripts/**` | Nenhuma mudança em gate ou estado | orchestrator | aberta | Diff toca gate, estado ou smoke A6 |

## 6. Escopo [obrigatória]

Contrato-alvo para o próximo ADR. Neste turno só RF-07 é entregue, como handoff; os demais aguardam §16.

Índice de escopo (detalhe em §9):

| ID | Critério observável |
|---|---|
| RF-01..RF-07 | Ver tabela em §9; neste turno só RF-07 é entregue |
> ❓ Validação: o escopo é fechado o bastante para um ADR? Sim — contrato de conteúdo delimitado em §9.

## 7. NÃO entra [obrigatória]

- RESEARCH.md, ADR.md, SPEC.md, TASKS.md, VERIFY.md e ADR-INDEX.md neste turno.
- Código, runtime, gates, `workflow-state.json`, `.codex/**` e `.agents/**`.
- Smoke A6, branch, commit e qualquer alteração em `prd-codex-port`.
- Fundir ADR com SPEC ou criar novo artefato de revisão.
> ❓ Validação: o que não entra está declarado, não inferido? Sim — lista fechada acima.

## 8. Dependências, desvios e ADRs

Dependências: owner aprovar §16; architect abrir o ADR; engineer emitir parecer em RESEARCH.md; gates atuais permanecem como mecanismo de verificação.

ADRs relacionados: nenhum aberto. Candidato em `ADR-HANDOFF.md`, status `proposed`, aguardando §16.

Riscos e mitigação: drift documental (RF-06) e ADR virar plano (RF-01); mitigação é revisão de conteúdo no ADR piloto, sem mudança de gate (PRE-02/PRE-05).

### Desvios

| ID | O que desvia do PRD | Motivo | Aprovação | Guarda |
|---|---|---|---|---|
| DV-01 | Abertura deste PRD com `prd-codex-port` em Testing/A6 pendente | Autorização humana de 2026-11-29 para esta delegação; `HARNESS_GATES=off` verificado pelo aceite do spawn_agent do product-manager após o reinício do host em 2026-11-29 | Owner, 2026-11-29 (afirmado no pedido) | Nenhum artefato do ciclo anterior tocado; nenhum RESEARCH/ADR criado; `check-prd.mjs` executado antes da entrega |

## 9. Requisitos funcionais [obrigatória]

| ID | História | Critério observável | Prioridade | Motivo | Origem | Risco |
|---|---|---|---|---|---|---|
| RF-01 | Arquiteto precisa de ADR com uma decisão para não duplicar a especificação | ADR piloto traz drivers, alternativas, consequência ruim, `depende-de`, `Interface congelada` com IDs/invariantes e confirmação com sinal+dono+link; zero RF/NFR/tarefas | alta | Owner pediu menos redundância em 2026-11-29; ADR-01 mede `depende-de`/interface em `.opencode/plugins/lib/prd-adr-pipeline/checks.mjs:384-388` | Owner 2026-11-29 + checks.mjs:384-388 | ADR vira guia de implementação |
| RF-02 | Engineer precisa de SPEC como único dono executável para rastrear a decisão | SPEC piloto traz RF/NFR, aceite executável, test strategy, Delta Specs e cada `I-n` ligado a `RF-n` | alta | Direção aprovada; `.agents/skills/sdd-compiler/SKILL.md:26-37` | Owner 2026-11-29 + sdd-compiler/SKILL.md:26-37 | Rastreabilidade quebrada |
| RF-03 | Dev precisa de TASKS TDD-ready para implementar sem re-decidir | Cada ticket tem BDD de sucesso, falha e borda, com teste antes da implementação; sem PLAN.md no caminho ativo | média | `.agents/skills/sdd-compiler/SKILL.md:44-60`; `.agents/skills/sdd-compiler/asserts/tasks-gate.md:8-12,23` | sdd-compiler/SKILL.md:44-60 + tasks-gate.md:8-12,23 | Ticket sem critério |
| RF-04 | QA precisa de VERIFY com 3 dimensões para provar o fechamento | VERIFY registra completeness, correctness e coherence com ✅/❌ e gaps | média | `.agents/skills/sdd-compiler/SKILL.md:64-81` | sdd-compiler/SKILL.md:64-81 | Evidência incompleta |
| RF-05 | Time precisa de fronteira estável para não criar novo artefato | Nenhum artefato novo de revisão; A1..A9 continuam no ADR (`.agents/skills/adr-authoring/SKILL.md:93-109`) | alta | Owner aprovou "não fundir e não criar artefato" em 2026-11-29 | Owner 2026-11-29 + adr-authoring/SKILL.md:93-109 | Revisão sem dono |
| RF-06 | Time precisa que os docs reflitam o caminho ativo | `docs/FUNCIONAMENTO.md §5.2` e `.agents/skills/sdd-compiler/asserts/tasks-gate.md:8-12,23` não citam PROPOSAL/PLAN como artefato do caminho | média | Drift observado em 2026-11-29 | Observação local 2026-11-29 | Prosa desatualizada guia o time |
| RF-07 | Arquiteto precisa de handoff mínimo para decidir sem repetir discovery | `ADR-HANDOFF.md` traz metadados + RF-n/seção + decisão + desvio + link do parecer; contexto fica no PRD | alta | Nota `regras/projetos/harness/adr-sdd-fronteira-conteudo`; `.agents/skills/product-discovery-prd/assets/adr-handoff.md:3-45` | Nota brain + adr-handoff.md:3-45 | Contexto duplicado |

Decisões de produto que não viraram requisito: nenhuma — a direção aprovada foi desdobrada em RF-01, RF-02, RF-05 e RF-07; o resto é contexto em §4.
> ❓ Validação: todo RF tem origem e critério observável, e não há nenhuma pergunta aberta nesta seção? Sim; pendências ficam em §14.

## 10. Histórias de usuário e aprovação preparada

- Dado que o owner quer menos redundância, Quando o arquiteto escreve ADR com uma decisão e `Interface congelada` só com IDs/invariantes, Então a SPEC deriva RF/NFR rastreáveis sem repetir contexto.
- Dado que o handoff mínimo traz RF-n/seção e link do parecer, Quando o engenheiro avalia viabilidade, Então o parecer permanece em RESEARCH.md e não aprova o ADR.
- Dado que §16 está pendente, Quando alguém tentar abrir um ADR, Então nenhum ADR ou RESEARCH é criado neste turno e o handoff fica `proposed`.

## 11. UX / experiência

Fluxo de conteúdo: PRD → handoff mínimo → RESEARCH com parecer → ADR (decisão) → SPEC (RF/NFR) → TASKS (TDD) → VERIFY (3 dimensões).

Sem tela. Restrição preservada: nenhum estado novo de revisão e nenhuma duplicação de RF/NFR entre ADR e SPEC.

## 12. Dependências

Dependências operacionais já listadas em §8; release alvo depende somente da aprovação em §16.

## 13. Segurança

Sem dado sensível, credencial ou superfície nova neste PRD. O parecer técnico é insumo e não vira aprovação (`.agents/skills/harness-prd/SKILL.md:8`).

## 14. Perguntas abertas

Nenhuma pergunta aberta. PRE-02 a PRE-05 seguem abertas em §5 até a decisão técnica posterior a §16.

## 15. PICCO (prompt da demanda)

<task>Validar e entregar o PRD prd-adr-sdd-fronteira com 16 seções, ledger de premissas, evidências citadas e handoff mínimo, sem RESEARCH nem ADR.</task>
<context>Projeto harness; direção aprovada pelo owner em 2026-11-29; write scope restrito a .spec/prd/prd-adr-sdd-fronteira; §16 pendente de humano; validador .agents/skills/product-discovery-prd/scripts/check-prd.mjs executado antes da entrega.</context>

## 16. Aprovação [obrigatória]

- **Veredito**: aprovado pelo owner em 2026-11-29
- Aprovado por: owner humano (autorização explícita "pode iniciar" em conversa)
- Data: 2026-11-29
- **Portão**: RESEARCH.md liberado; ADR aguarda parecer técnico e handoff
- Reservas: PRE-02..PRE-05 seguem abertas como premissas a validar no RESEARCH/ADR, não como reserva de aprovação
> ❓ Validação: o owner aprovou antes de qualquer ADR? Sim — veredito registrado em 2026-11-29; nenhum ADR aberto.

## 17. Archive

- **Data**: 2026-11-29.
- **Duração**: mesmo turno; duração exata não medida — registro honesto, não inferida.
- **Motivo**: owner aprovou o archive P6 em 2026-11-29 após `VERIFY APPROVED`.
- **Artefatos movidos**: `PRD.md`, `RESEARCH.md`, `ADR-HANDOFF.md`, `ADR-INDEX.md`, `ADR.md`, `SPEC.md`, `TASKS.md` e `VERIFY.md` de `.spec/prd/prd-adr-sdd-fronteira/` para `.spec/archive/20261129-prd-prd-adr-sdd-fronteira/`.
- **Delta mesclado**: `docs/FUNCIONAMENTO.md §5.2` passou a descrever P1=`SPEC.md` do ADR e P2=`TASKS.md` do ADR, com `PROPOSAL/PLAN` restritos ao modo legado. `.agents/skills/sdd-compiler/asserts/tasks-gate.md:5-9` já estava alinhado e não foi alterado (linha de base 1/2→2/2).
- **ADR**: `ADR-001` marcado `merged` no índice; `merge=owner-approved-2026-11-29 (sem PR)`. Nenhuma branch ou PR foi criada e nenhum commit foi feito.
- **Verificação final**: `VERIFY APPROVED`; `commands.suiteFull` verde fora do sandbox e sem `HARNESS_GATES` no processo de teste (plugins 25/25, scripts 416/416, static/sdd/vendor PASS).

Commit sugerido, **não executado**:

```text
feat: archive prd-adr-sdd-fronteira — SDD per ADR complete

Spec: .spec/archive/20261129-prd-prd-adr-sdd-fronteira/
Delta merged into: docs/FUNCIONAMENTO.md §5.2
```
