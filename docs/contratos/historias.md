# Histórias de usuário

Cada história tem critérios de aceite no formato "Dado / Quando / Então" e aponta para os requisitos e regras.

## H1. Cadastrar um contrato (RF-01, RN-09, RN-10, RN-11, RN-19)

Como gestor, quero cadastrar um contrato com todas as datas e valores, para que o sistema cuide dos prazos por mim.

| # | Dado | Quando | Então |
|---|---|---|---|
| 1 | Um cliente ativo com papel cliente | Salvo um contrato de receita com os campos obrigatórios | O contrato nasce como rascunho, com valor inicial igual ao valor |
| 2 | Um cadastro com papel cliente | Tento um contrato de despesa com ele | Vejo "Contrato de despesa precisa de um cadastro com papel de fornecedor." |
| 3 | Um contrato 001/2026 já existe | Cadastro outro com " 001/2026 " | Vejo que o número já existe (409) |
| 4 | Fim antes do início | Salvo | Vejo "Revise o campo fim." |
| 5 | Índice IPCA sem data-base | Salvo | Vejo "Revise o campo dataBaseReajuste." |
| 6 | Perfil usuário | Tento cadastrar | Recebo 403 e não vejo o botão "Novo contrato" |

## H2. Anexar o contrato assinado (RF-03, RN-12, RN-17)

Como gestor, quero guardar o PDF assinado junto do contrato, para nunca mais procurar a via em pastas.

| # | Dado | Quando | Então |
|---|---|---|---|
| 1 | Um rascunho | Envio um PDF de até 10 MB | O anexo aparece com tamanho, quem enviou e o SHA-256 |
| 2 | Um arquivo HTML renomeado para .pdf | Envio | Vejo "O arquivo não é um PDF. O conteúdo é conferido, não só o nome." |
| 3 | Um PDF com outra extensão | Envio | É recusado |
| 4 | Um contrato vigente com um único PDF assinado | Tento retirar o PDF | Vejo que é o único e preciso enviar a versão correta antes |
| 5 | Qualquer perfil | Clico em baixar | O arquivo baixa com o nome original |

## H3. Aprovar com segregação (RF-04, RN-12, RN-13, RN-14)

Como gestor, quero que outra pessoa confira o contrato antes de ele valer, para evitar erro de digitação e fraude.

| # | Dado | Quando | Então |
|---|---|---|---|
| 1 | Rascunho sem PDF assinado | Envio para aprovação | Vejo "Anexe o PDF do contrato assinado antes de seguir." |
| 2 | Rascunho com PDF | Envio | Fica "Em aprovação" e não pode ser editado |
| 3 | Eu enviei | Tento aprovar | Recebo 403: quem enviou não aprova |
| 4 | Outra pessoa revisa | Devolve com motivo | Volta a rascunho e o motivo aparece no topo do contrato |
| 5 | Outra pessoa revisa | Aprova | Fica vigente, com quem aprovou e quando |

## H4. Prorrogar ou mudar o valor por aditivo (RF-05, RN-07, RN-14, RN-15)

Como gestor, quero registrar termos aditivos, para que o contrato no sistema seja igual ao assinado.

| # | Dado | Quando | Então |
|---|---|---|---|
| 1 | Contrato vigente | Tento mudar o valor em "Editar" | Vejo que prazo, valor e cláusulas só mudam por aditivo ou reajuste |
| 2 | Contrato vigente | Registro aditivo com novo fim e novo valor | O contrato muda, o aditivo recebe o próximo número e guarda o antes e o depois |
| 3 | Aditivos que somam mais de 25% | Abro o contrato | Vejo o aviso do limite da Lei 14.133 |
| 4 | Contrato encerrado | Tento registrar aditivo | Recebo 409 |

## H5. Aplicar o reajuste anual (RF-06, RN-04, RN-06)

Como financeiro, quero ser lembrado do reajuste e aplicá-lo com o índice certo, para não perder receita.

| # | Dado | Quando | Então |
|---|---|---|---|
| 1 | Data-base chegou | Abro o painel | O contrato aparece em "Reajustes pendentes" |
| 2 | Valor R$ 18.500,00 | Informo IPCA de 4,68% | Vejo a prévia R$ 19.365,80 e, ao aplicar, o valor muda e a data-base vai para o ano seguinte |
| 3 | Reajuste do ano já aplicado | Tento aplicar de novo | Vejo que a data-base ainda não chegou |
| 4 | Contrato sem índice | Abro o contrato | Não aparece o botão de reajuste |

## H6. Não perder o prazo de aviso prévio (RF-09, RN-03, RN-05, RN-20)

Como responsável pelo contrato, quero ser avisado antes do limite do aviso prévio, para decidir com tempo se renovo.

| # | Dado | Quando | Então |
|---|---|---|---|
| 1 | Fim em 30 dias e aviso de 30 dias | A tarefa das 7h roda | Recebo um e-mail dizendo que o prazo de aviso termina hoje e que a vigência termina em 30 dias, com link para o contrato |
| 2 | Vários contratos meus com prazos | A tarefa roda | Recebo um só e-mail, do mais urgente ao menos urgente |
| 3 | A tarefa já rodou hoje | Roda de novo | Nenhum e-mail repetido |
| 4 | Uma pessoa em "Avisar também" | A tarefa roda | Ela recebe o mesmo alerta |

## H7. Renovação automática registrada (RF-10, RN-08)

Como gestor, quero que o sistema reflita a renovação automática prevista no contrato, para o painel não mostrar vencido o que continua valendo.

| # | Dado | Quando | Então |
|---|---|---|---|
| 1 | Contrato com renovação automática de 12 meses e fim ontem | A tarefa roda | O fim avança 12 meses e aparece um aditivo "automático" feito pelo Sistema |
| 2 | Contrato sem renovação automática e fim ontem | Abro o painel | Ele aparece como "Vencido sem renovação" |

## H8. Ver o que vence (RF-08, RF-11)

Como diretoria, quero ver numa tela o que vence nos próximos 30, 60 e 90 dias e quanto entra e sai por mês.

| # | Dado | Quando | Então |
|---|---|---|---|
| 1 | Contratos vigentes | Abro o início | Vejo os indicadores e a lista dos próximos 90 dias ordenada por data |
| 2 | Lista de contratos | Busco "locacao" | Acho "Locação de impressoras" (sem diferença de acento e maiúsculas) |
| 3 | Filtro "Vence em até 30 dias" | Aplico | Só aparecem vigentes com fim nos próximos 30 dias |

## H9. Encerrar e arquivar (RF-07, RN-16)

| # | Dado | Quando | Então |
|---|---|---|---|
| 1 | Contrato vigente | Rescindo com data e motivo | Fica "Rescindido"; se o aviso prévio já passou ou há multa, a tela avisa antes |
| 2 | Contrato vigente | Tento arquivar | Recebo 409: encerre antes |
| 3 | Cliente com contrato vigente | Tento arquivar o cliente | Vejo quais contratos impedem |
| 4 | Contrato arquivado | Filtro "Ver arquivados" e restauro | Volta para a lista |
