# Plano de testes

## Níveis

| Nível | Onde | O que cobre | Precisa de |
|---|---|---|---|
| Regras (unidade) | `packages/shared/tests/contratos.test.ts` | Datas, situação, aviso prévio, marcos de alerta, reajuste, renovação, validação | Nada |
| API de ponta a ponta | `apps/api/tests/api.test.ts`, bloco "contratos" | Permissões, validação, fluxo de aprovação, anexos, aditivos, reajustes, busca, alertas por e-mail via DBOS, migração | immudb e Postgres (`IMMUDB_EXE` e `DBOS_SYSTEM_DATABASE_URL`) |
| Telas (manual) | Front local (`bun run dev` e `bun run web`) | Painel, lista e filtros, cadastro, detalhe, reajuste, aditivo, anexos | SMTP falso para ver os e-mails |

Rode tudo com `bun run check` e `bun test`. O CI do GitHub roda os mesmos testes a cada envio.

## Rastreabilidade

| Requisito ou regra | Teste automático | Verificação nas telas |
|---|---|---|
| RF-01, RN-09, RN-10, RN-11, RN-19 | "RF-01 cadastro: permissões, validação, papel da parte e número único"; "RN-09 …"; "RN-10 …" | Novo contrato: a lista de partes muda com a natureza |
| RF-02, RN-14 | "RF-03 e RF-04 aprovação …" (edição em aprovação = 409); "RF-05 a RF-07 …" (vigente só gestão) | Editar vigente: campos de prazo e valor travados |
| RF-03, RN-12, RN-17 | "RF-03 e RF-04 aprovação …" (PDF falso, extensão errada, download, último PDF) | Anexar e baixar PDF |
| RF-04, RN-13 | "RF-03 e RF-04 aprovação …" | Botão Aprovar desabilitado para quem enviou |
| RF-05, RN-07, RN-15 | "RF-05 a RF-07 …" (aditivo +30%, acréscimo acumulado, aditivo em rescindido) | Aviso dos 25% no contrato |
| RF-06, RN-04, RN-06 | "RF-05 a RF-07 …"; "RN-04 …"; "RN-06 …" | Prévia do valor no reajuste |
| RF-07, RN-16 | "RF-05 a RF-07 …" (rescindir, arquivar, cliente com contrato) | Encerrar, arquivar, restaurar |
| RF-08 | "RF-08 busca e filtros" | Filtros da lista |
| RF-09, RN-05, RN-20 | "RF-09 a RF-11 …" (e-mail, texto, link, não repetir); "RN-05 …" | E-mail no SMTP falso |
| RF-10, RN-08 | "RF-09 a RF-11 …" (renovação e aditivo automático); "RN-08 …" | Aditivo "automático" no contrato |
| RF-11 | "RF-09 a RF-11 …" (painel) | Tela inicial |
| RF-12, RN-18 | "RF-05 a RF-07 …" (histórico com 8 versões e auditoria) | Botão Histórico |
| RF-13, RN-10 | "RF-01 …" (mudar papel com contrato incompatível = 409); migração | Clientes e fornecedores: coluna Papel |
| RF-14 | "RF-09 a RF-11 …" (gestor = 403, admin = 200 sem repetir) | Botão "Enviar alertas agora" |
| RN-01, RN-02, RN-03 | "datas" e "situação e prazos" | — |
| RNF-03 | Versão antiga = 409 em "RF-01 …" | Mensagem "Outra pessoa alterou este contrato" |
| RNF-11 | "migração 2: cadastros antigos viram cliente …" | `bun run migrar situacao` |

## Casos manuais de aceite

| # | Passos | Esperado |
|---|---|---|
| 1 | Entrar como administrador, abrir o início | Indicadores e lista dos próximos 90 dias |
| 2 | Contratos → filtro "Vence em até 30 dias" | Só contratos vigentes que terminam em até 30 dias |
| 3 | Abrir um contrato com reajuste pendente, aplicar 4,68% | Prévia certa; valor e data-base atualizados; linha em Reajustes |
| 4 | Registrar aditivo com valor 35% maior | Aviso dos 25% no topo |
| 5 | Clicar "Enviar alertas agora" com SMTP falso | Um e-mail por pessoa, prazos do mais urgente ao menos urgente, botão "Abrir no sistema" |
| 6 | Entrar como usuário comum | Sem botões de edição; consegue baixar anexos |

## SMTP falso para testar e-mails

Qualquer servidor SMTP local serve (por exemplo, o Mailpit em `127.0.0.1:1025`, como diz o `.env.example`). Configure `SMTP_HOST=127.0.0.1` e `SMTP_PORTA=1025`, sem usuário e senha.
