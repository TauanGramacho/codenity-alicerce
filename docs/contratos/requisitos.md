# Requisitos

## Perfis de usuário

Os perfis são os do boilerplate (`packages/shared/src/perfis.ts`). O que cada um faz em contratos:

| Perfil | Quem é na prática | Em contratos |
|---|---|---|
| Administrador | TI ou gestão do sistema | Tudo, inclusive disparar os alertas na hora, auditoria e usuários |
| Gestor | Comercial, compras, jurídico, financeiro | Cadastrar, anexar, enviar, aprovar (o que outra pessoa enviou), aditivos, reajustes, encerrar, arquivar |
| Usuário | Fiscal do contrato, diretoria, consulta | Ver contratos, painel, anexos e histórico |

Pessoas fora do sistema (financeiro externo, jurídico terceirizado) podem receber os alertas pelo campo "Avisar também".

## Requisitos funcionais (RF)

| Código | Requisito | Prioridade |
|---|---|---|
| RF-01 | Cadastrar contrato como rascunho com número, natureza, parte, objeto, categoria, vigência, valor e periodicidade, renovação automática, aviso prévio, índice e data-base, multa, garantia, responsável, pessoas a avisar, centro de custo e observações | MVP |
| RF-02 | Editar o rascunho por completo; no contrato vigente, editar só os dados de gestão (responsável, avisar, centro de custo, categoria, observações) | MVP |
| RF-03 | Anexar PDF (até 10 MB, conteúdo conferido), guardar a impressão digital SHA-256, baixar e retirar anexos sem apagar | MVP |
| RF-04 | Enviar o rascunho para aprovação, aprovar ou devolver com motivo | MVP |
| RF-05 | Registrar termos aditivos numerados, que mudam o fim, o valor ou outras cláusulas | MVP |
| RF-06 | Aplicar o reajuste anual pelo índice do contrato, com histórico (índice, data-base, percentual, valor antes e depois) | MVP |
| RF-07 | Encerrar ou rescindir o contrato vigente com data e motivo; arquivar e restaurar | MVP |
| RF-08 | Listar com busca (número, objeto, parte, centro de custo, responsável) e filtros (natureza, situação, parte, vence em 30/60/90 dias, arquivados) | MVP |
| RF-09 | Enviar alertas por e-mail todo dia para o responsável e as pessoas a avisar: fim da vigência, limite do aviso prévio, data-base do reajuste e vencimento da garantia | MVP |
| RF-10 | Renovar automaticamente o contrato com renovação automática quando a vigência passar, registrando um aditivo do sistema | MVP |
| RF-11 | Painel com vigentes, receita e despesa mensal, em aprovação, vencimentos em 30/60/90 dias, avisos prévios em 30 dias, reajustes pendentes, vencidos e a lista dos próximos 90 dias | MVP |
| RF-12 | Mostrar o histórico de versões de cada contrato e registrar toda mudança na auditoria | MVP |
| RF-13 | Cadastrar clientes e fornecedores com papel (cliente, fornecedor ou os dois) | MVP |
| RF-14 | Permitir ao administrador disparar a verificação de alertas na hora | MVP |
| RF-15 | Buscar os índices oficiais automaticamente | Depois |
| RF-16 | Obrigações e entregas do contrato, com alertas próprios | Depois |
| RF-17 | Exportar a lista filtrada para planilha | Depois |
| RF-18 | Assinatura eletrônica | Depois |

## Regras de negócio (RN)

| Código | Regra | Onde |
|---|---|---|
| RN-01 | Datas são guardadas como AAAA-MM-DD e "hoje" é calculado no fuso de Brasília | `packages/shared/src/contratos.ts` |
| RN-02 | Situação: um vigente com até 90 dias para o fim é "a vencer"; depois do fim é "vencido" | `situacao()` |
| RN-03 | Limite do aviso prévio = fim − dias de aviso. Com aviso 0, não há limite | `limiteDoAviso()` |
| RN-04 | Reajuste só com índice e data-base, a partir da data-base, uma vez por data-base. Depois de aplicado, a data-base avança 12 meses | rota `reajustes` |
| RN-05 | Alertas por marcos: fim em 90, 60, 30, 15, 7, 1 e 0 dias; aviso prévio em 30, 15, 7, 3, 1 e 0; reajuste e garantia em 30, 7 e 0. Vale o menor marco alcançado, e cada marco é enviado uma única vez. Os alertas de uma pessoa vão num só e-mail, do mais urgente ao menos urgente | `alertasDevidos()`, `tarefas/contratos.ts` |
| RN-06 | Reajuste arredonda para centavos. Índice negativo é aceito (de −50% a +100%); se reduz o valor, depende do contrato | `reajustar()` |
| RN-07 | Aditivo de valor guarda a variação em %. Quando os acréscimos somam mais de 25%, a tela avisa (limite da Lei 14.133, art. 125, para contratos públicos) | rota `aditivos`, tela do contrato |
| RN-08 | Renovação automática: quando o fim passa, o fim avança pelo prazo de renovação até ficar depois de hoje, com um aditivo "automático" feito pelo "Sistema" | `renovarAte()`, `tarefas/contratos.ts` |
| RN-09 | Fim não pode ser antes do início; índice exige data-base; garantia exige vencimento | `validacao.ts` |
| RN-10 | Receita só com parte de papel cliente (ou ambos); despesa só com fornecedor (ou ambos). O papel de um cadastro não muda se deixar contratos incompatíveis | `papelAceito()`, rotas de clientes e contratos |
| RN-11 | O número é único entre os contratos (sem diferença de maiúsculas e espaços nas pontas) | chave `app/contrato-numero/` |
| RN-12 | Para enviar e para aprovar, o contrato precisa de um PDF do tipo "contrato assinado" | rotas `enviar` e `aprovar` |
| RN-13 | Quem enviou para aprovação não pode aprovar o mesmo contrato (segregação de funções) | rota `aprovar` |
| RN-14 | Em aprovação, o contrato não muda. Vigente, prazo, valor e cláusulas só mudam por aditivo ou reajuste | rota `PUT` |
| RN-15 | Aditivo, reajuste e encerramento só em contrato vigente | rotas |
| RN-16 | Só rascunho, encerrado e rescindido podem ser arquivados. Cliente ou fornecedor com contrato em andamento não pode ser arquivado | rotas `arquivar` |
| RN-17 | O único PDF assinado de um contrato vigente ou em aprovação não pode ser retirado | rota `anexos/:anexo/arquivar` |
| RN-18 | Nada é apagado: arquivar e retirar só escondem; o immudb guarda todas as versões | regra de ouro 1 do `AGENTS.md` |
| RN-19 | O responsável precisa ter conta ativa no sistema | `validarResponsavel()` |
| RN-20 | Alertas só são registrados quando o e-mail está configurado, para não marcar como enviado o que não saiu | `verificarContratos()` |

## Requisitos não funcionais (RNF)

| Código | Requisito | Como é atendido |
|---|---|---|
| RNF-01 | Integridade: nenhum dado se perde nem é sobrescrito | immudb guarda todas as versões; histórico por contrato |
| RNF-02 | Rastreabilidade: toda mudança feita por pessoa ou pelo sistema fica registrada | `auditar()` na mesma gravação atômica |
| RNF-03 | Concorrência: duas pessoas não sobrescrevem uma à outra | Versão (`tx`) em toda escrita; a API responde 409 |
| RNF-04 | Confiabilidade dos alertas: rodam mesmo após queda do servidor, sem duplicar | Agenda do DBOS (07:00, America/Sao_Paulo), chaves de alerta gravadas com `tx: null`, e-mail em workflow com novas tentativas |
| RNF-05 | Segurança: só quem pode vê e muda | Permissões na API (`perfis.ts`), proteção de origem (CSRF), anexo conferido pelo conteúdo, download como anexo com `nosniff`, sessão HttpOnly |
| RNF-06 | Desempenho: lista e painel em menos de 1 segundo até cerca de 5.000 contratos | Leitura por prefixo no immudb. Acima disso, chaves de índice (roadmap) |
| RNF-07 | Usabilidade: português do Brasil, datas dd/mm/aaaa, valores em reais, mensagens que dizem o que fazer | Telas e mensagens da API |
| RNF-08 | Acessibilidade: rótulos em todos os campos, uso por teclado | Componentes shadcn com Base UI, `Campo` com `label` |
| RNF-09 | Testabilidade: regras de negócio sem banco, testadas à parte | Funções puras em `packages/shared/src/contratos.ts` |
| RNF-10 | Privacidade (LGPD): só dados necessários; documentos só para quem entrou | Rotas de anexos exigem login e permissão |
| RNF-11 | Operação: mudança de dados com migração reversível | Migração 2 em `apps/api/src/migracoes.ts`, aplicada pela CLI |
| RNF-12 | Arquivos: PDF até 10 MB, guardado no volume `arquivos` | `limiteAnexo`, `maxRequestBodySize` de 11 MB |
