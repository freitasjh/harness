# RESEARCH — prd-adr-sdd-fronteira

> Insumo técnico (P0, md-only) para o ADR que definirá a fronteira de conteúdo ADR→SPEC no harness.
> PRD §16 aprovado pelo owner em 2026-11-29 (`.spec/prd/prd-adr-sdd-fronteira/PRD.md:142-146`).
> O parecer técnico anexo ao fim **não aprova** produto, arquitetura nem aceite; decisão de produto em §16 não é reaberta.

## 1. Pergunta investigada

Qual mecanismo torna **conferível** a fronteira de conteúdo ADR→SPEC sem fundir artefatos, sem criar artefato novo de revisão e sem depender de decisão de produto ainda não tomada? A pergunta é de mecanismo/verificação: o conteúdo da fronteira já foi fixado pelo owner (`PRD.md:9`; nota `regras/projetos/harness/adr-sdd-fronteira-conteudo`), e este documento apenas avalia como sustentá-lo.

Fora de comparação, por decisão de produto já tomada: fundir ADR+SPEC e criar novo artefato de revisão (`PRD.md:142-146`, `ADR-HANDOFF.md:14-20`).

## 2. Evidência — separada por origem

### 2.1 Fontes externas consultadas (URL + data de consulta)

| ID | Fonte | O que sustenta | O que **não** sustenta |
|---|---|---|---|
| X1 | MADR — https://adr.github.io/madr/ (consultado em 2026-11-29; release 4.0.0 em 2024-09-17) | ADR documenta **uma** decisão de arquitetura com justificativa; template enxuto, com `status` | Não prescreve divisão de conteúdo entre ADR e SPEC |
| X2 | Nygard, *Documenting Architecture Decisions* — https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions (publicado em 2011-11-15; consultado em 2026-11-29) | Registro curto (1–2 páginas), forças em tensão, decisão única, **todas** as consequências | Não define gates nem rastreabilidade `I-n → RF-n` |
| X3 | MADR — *ADR Template* — https://adr.github.io/madr/decisions/adr-template.html (consultado em 2026-11-29) | Formato canônico: `Decision Drivers`, `Considered Options`, `Decision Outcome`, `Consequences`, `Confirmation`; confirmação pode ser revisão ou teste de biblioteca | Não diz que confirmação precisa ser gate de runtime |

### 2.2 Evidência local (fato de repositório, `arquivo:linha` / seção para `docs/**`)

| ID | Evidência | Leitura |
|---|---|---|
| L1 | `.agents/skills/sdd-compiler/SKILL.md:8-11` | Unidade de entrega é o ADR; ciclo `PRD → RESEARCH → ADR-INDEX → ADR → SPEC → TASKS → VERIFY → archive` |
| L2 | `.agents/skills/sdd-compiler/SKILL.md:26-37` | `spec-from-adr` lê decisão/`depende-de`/`interface congelada`, numera `RF-n`/`NFR-n` rastreáveis, exige aceite executável e Delta Specs; **não cria `PLAN.md`** |
| L3 | `.agents/skills/sdd-compiler/SKILL.md:44-60,64-81` | `tasks-from-adr` produz tickets TDD-ready com BDD de sucesso/falha/borda; `verify` prova completeness, correctness e coherence |
| L4 | `.agents/skills/sdd-compiler/asserts/spec-gate.md:6-9,30-33`; `.agents/skills/sdd-compiler/asserts/verify-gate.md:5-8,22,28` | Asserts são checklist documental: RF/NFR rastreáveis à decisão e aceite executável; VERIFY liga requisitos da SPEC ao código e a interface congelada ao código |
| L5 | `.agents/skills/adr-authoring/SKILL.md:93-109`; `.agents/skills/adr-authoring/scripts/check-adr.mjs:103-143` | A1..A9 são **checklist semântico**; `check-adr` cobre forma (drivers, ≥2 opções, consequências boa/ruim, confirmação preenchida, `depende-de`, PRD/origem) e não atesta verdade |
| L6 | `.opencode/plugins/lib/prd-adr-pipeline/checks.mjs:384-388,428-437`; `harness.config.json:13-15` | `ADR-01` exige literal `depende-de` e `interface congelada` na mesma linha e ≥2 URLs em RESEARCH quando há ADRs; os checks entram em `commands.suiteFull` |
| L7 | `docs/FUNCIONAMENTO.md §5.2`; `docs/FUNCIONAMENTO.md §5.5` | Prosa ativa ainda lista `PROPOSAL.md`/`PLAN.md` nos portões P1→P2/P2→P3; §5.5 fixa a cadeia `§16 → RESEARCH com parecer → ADR proposed + índice → humano → sdd-compiler` |
| L8 | `.agents/skills/sdd-compiler/asserts/tasks-gate.md:5-9` | Já contém nota v2: "não há `PLAN.md`; onde este gate diz PLAN, leia `SPEC.md` do ADR" — a correção documental está **parcialmente** feita |
| L9 | `.agents/skills/product-discovery-prd/assets/adr-handoff.md:34-41`; `.spec/prd/prd-adr-sdd-fronteira/ADR-HANDOFF.md:34-41` | Template do handoff prevê seção de parecer; o handoff atual a mantém, mas com `Status: pendente` (`ADR-HANDOFF.md:36`) |
| L10 | `.spec/prd/prd-adr-sdd-fronteira/PRD.md:22,58-61` | Métrica de linha de base 0/2 e premissas PRE-02..PRE-05 com donos e critérios de refutação |

### 2.3 Inferências declaradas

Custos em horas, esforço de revisão e probabilidade de falsos positivos em gate novo são **inferência de engenharia**, sem fonte consultada; alvo de verificação: spike S-02 (§4). A divisão ADR(decide)/SPEC(executa) é decisão de produto registrada em `PRD.md:9` e na nota brain, **não** derivada das fontes X1..X3.

## 3. Alternativas comparadas

### Matriz

| Dimensão | A — prosa + revisão do piloto, gates existentes | B — predicado novo no gate | C — manter contrato atual |
|---|---|---|---|
| Custo | Baixo: editar prosa de contrato e revisar 1 ADR piloto; estimativa 1–2 h (inferência) | Alto: código em path protegido + testes + trailer + docs; estimativa 1 dia (inferência) | Zero imediato; custo recorrente de re-decidir por ADR |
| Acoplamento | Baixo com runtime; alto com disciplina de revisão | Alto: regex de conteúdo cola prosa do ADR a gate e a `suiteFull` | Baixo com runtime; alto com interpretação individual |
| Testabilidade | Média: forma é medida (L5/L6), semântica depende de checklist humano (L4) | Alta: falha determinística em CI, se o predicado estiver correto | Baixa: sem critério observável novo (L7/L8) |
| Segurança | Sem superfície nova; risco é governança (texto executável tratado como decidido) | Toca superfície fail-closed; falso positivo bloqueia ciclos, falso negativo dá falsa garantia | Sem superfície nova; drift documental pode guiar o time (L7) |
| Aderência ao harness | Alta: usa A1..A9, `sdd-compiler`/asserts e `ADR-01/02` como estão (L1–L6) | Média-baixa: contraria premissa "gates permanecem como mecanismo de verificação" (`PRD.md:88`) e exige papel de implementação + trailer | Baixa: não resolve a dor aprovada em §16 |
| Reversibilidade | Fácil: reverter prosa antes do piloto; depois de `accepted`, exige novo ADR (`superseded-by`, A8 em `.agents/skills/adr-authoring/SKILL.md:104`) | Difícil: revert exige código, testes, docs e nova decisão; afeta todos os PRDs | Fácil (não fazer nada), mas adia o custo para o primeiro ADR |

### A — contrato de conteúdo em prosa + verificação documental (recomendação técnica condicionada)

- **Mecanismo**: ADR com uma decisão, drivers, alternativas, consequência ruim, `depende-de`, `Interface congelada` como IDs/invariantes e confirmação em nível de decisão; SPEC como único dono de RF/NFR executáveis, aceite, testes, Delta Specs e `I-n → RF-n`; handoff enxuto com link do parecer; correção de `docs/FUNCIONAMENTO.md §5.2` e da nota v2 em `.agents/skills/sdd-compiler/asserts/tasks-gate.md:5-9`.
- **Evidência**: X1/X2/X3 para a forma do registro; L1–L6 para o mecanismo já existente; L7/L8 para o alvo da correção.
- **Risco**: A1..A9 e "zero RF/NFR no ADR" não são atestados por gate (L5); sem checklist de conteúdo no piloto, a fronteira vira intenção. Mitigação: checklist explícito na confirmação do ADR piloto, com dono architect.
- **Custo/acoplamento/reversibilidade**: ver matriz; nenhuma mudança de runtime, gate ou estado neste turno.

### B — predicado novo no gate

- **Mecanismo**: novo check estático que rejeita `RF-n`/`NFR-n` e seções de tarefa no ADR e exige cobertura `I-n → RF-n` na SPEC; integrado a `commands.suiteFull` (`harness.config.json:13-15`).
- **Evidência**: L6 mostra que hoje só existe verificação de presença; o resto é inferência. Os próprios checks já mostram o risco de acoplamento a literal de prosa (`.opencode/plugins/lib/prd-adr-pipeline/checks.mjs:384-388` exige rótulo na mesma linha).
- **Risco**: falso positivo bloqueia ciclo; falso negativo gera garantia enganosa; path protegido exige papel de implementação e trailer `Harness-Gate-Change`; muda contrato de gates para todos os PRDs (PRE-05).
- **Posição**: não é a via deste turno — fora do write scope e depende de HITL-1. Fica registrada como alternativa, não descartada por mérito.

### C — manter contrato atual

- **Mecanismo**: nenhum; aceitar drift e decidir fronteira caso a caso.
- **Evidência**: L7/L8 mostram prosa mista; `ADR-HANDOFF.md:16-20` já registra essa opção e seus contras.
- **Risco**: ADR volta a virar guia de implementação (RF-01) e a rastreabilidade duplica; sem critério novo, PRE-02 não fecha.
- **Posição**: insuficiente para a dor aprovada em §16; serve apenas de linha de base.

## 4. Spikes com timebox (C3)

| ID | Timebox | Objetivo | Resultado registrado |
|---|---|---|---|
| S-01 | 30 min, 2026-11-29 | Mapear cada campo crítico da fronteira para mecanismo de verificação existente | **Executado por leitura**: `depende-de`/`interface congelada` medidos por `ADR-01` (`checks.mjs:384-388`); drivers/opções/consequências/confirmação medidos por `check-adr` na forma (`check-adr.mjs:103-143`); `I-n → RF-n`, "zero RF/NFR no ADR" e "sem comandos em interface congelada" **sem predicado executorio** (L4/L5). Não houve execução com ADR piloto: não existe ADR neste PRD e isso está fora do write scope. |
| S-02 | 45 min, a iniciar só se B for escolhida | Prototipar predicado de conteúdo contra fixture descartável e medir falsos positivos/negativos | **Não executado**: depende de HITL-1 e de papel de implementação; custo de B segue como inferência até lá. Dono: engineer + architect. |

## 5. Premissas PRE-02..PRE-05 — tratamento explícito

| ID | Status neste parecer | Evidência | O que falta / dono | HITL |
|---|---|---|---|---|
| PRE-02 | **Parcialmente validada; permanece aberta** | L4/L5/L6: parte dos campos tem verificação de forma; subconjunto crítico não tem predicado e depende de revisão documental. Zero gate mudou neste turno | Checklist de conteúdo no ADR piloto; engineer (mapa) e architect (aceite) | HITL-1: aceitar verificação documental como suficiente **ou** autorizar gate novo |
| PRE-03 | **Permanece aberta** | L9: handoff já contém seção de parecer, mas diz `Status: pendente` (`ADR-HANDOFF.md:36`) e RESEARCH só existe agora; "100% dos handoffs" não é verificável com 1 amostra | Confirmar link e status no próximo handoff; dono product-manager | HITL-2: product-manager atualizar o handoff (fora do escopo deste turno) |
| PRE-04 | **Permanece aberta, com evidência local favorável** | `.agents/skills/adr-authoring/SKILL.md:88-90` manda manter detalhe de design fora do ADR; L2 usa interface congelada como origem de `RF-n`; `checks.mjs:387` mede só o rótulo | Revisar 1 ADR piloto; dono architect | HITL-4: architect conferir ausência de comando/asserção/RF no campo |
| PRE-05 | **Permanece aberta** | L7/L8: alvos são prosa; L6 mostra gates em `.opencode/**` e `scripts/**`, intactos; `.agents/**` é path protegido e exige trailer | Diff dos docs contra gates/estado; dono orchestrator | HITL-3: orchestrator autorizar papel/trailer para a correção documental |

**Divergência ao orquestrador (C6)**: `PRD.md:22` registra linha de base 0/2, mas `.agents/skills/sdd-compiler/asserts/tasks-gate.md:5-9` já traz nota v2 equivalente à correção pretendida. A linha de base pode ser **1/2**; não alterei PRD nem a métrica — solicito confirmação do orquestrador. Segunda divergência: `ADR-HANDOFF.md:36` marca o parecer como pendente enquanto este documento o emite; a atualização cabe ao product-manager.

## 6. Parecer técnico anexo

- **Status**: emitido como insumo de P0; **parecer, não veredito** — não aprova produto, arquitetura, ADR nem aceite, e não assina PRD/ADR.
- **Viabilidade**: tecnicamente viável seguir a alternativa **A**, condicionada a HITL-1 (verificação documental aceita como suficiente) e ao checklist de conteúdo no ADR piloto. B é viável, mas exige mudança de path protegido, testes, trailer e nova decisão; C não resolve a dor.
- **Riscos**: (R1) ADR virar guia de implementação — semântica não é atestada por gate (L5); mitigação: confirmação com dono e link no ADR piloto. (R2) Falsa garantia de rastreabilidade — `I-n → RF-n` não tem predicado executorio (L4); mitigação: contagem manual na SPEC do piloto. (R3) Handoff perder ou tratar parecer como aprovação (L9); mitigação: HITL-2. (R4) Correção documental esbarrar em path protegido/métrica errada (L7/L8; divergência em §5); mitigação: HITL-3.
- **Premissas não validadas**: PRE-02 parcial; PRE-03, PRE-04 e PRE-05 abertas, com donos em §5. Custos de A/B permanecem inferência até S-01/S-02.
- **Fontes**: X1, X2, X3 (URL + data em §2.1); L1–L10 (§2.2). Nenhuma fonte externa prescribe a fronteira ADR/SPEC — ela é decisão local de produto (`PRD.md:9,142-146`).
- **Ponto de HITL**: HITL-1 (owner/architect: documento vs gate novo), HITL-2 (product-manager: parecer no handoff), HITL-3 (orchestrator: correção documental e métrica), HITL-4 (architect: conteúdo do ADR piloto). Nenhum deles é decidido por este parecer.
- **Reversibilidade**: A é reversível por edição textual antes do piloto; após `accepted`, exige novo ADR com `superseded-by` (A8, `.agents/skills/adr-authoring/SKILL.md:104`). Nenhum artefato fora deste diretório foi alterado neste turno.

## Handoff 2026-11-29
- Objetivo: parecer técnico da fronteira ADR→SPEC.
- Decisões: recomendação A (prosa+revisão piloto, sem gate novo); B/C registradas; PRE-02 parcial e PRE-03..05 abertas → §5/§6.
- Onde paramos: RESEARCH.md entregue; ADR/gates intactos; portão humano pendente.
- Próximos passos: HITL-1..4; architect abre ADR piloto com checklist de conteúdo.
