# Riscos e roadmap

## Riscos

| Risco | Impacto | Probabilidade | Como é tratado |
|---|---|---|---|
| SMTP fora do ar no horário da tarefa | Alerta atrasa | Média | O envio é um workflow do DBOS com até 6 tentativas e espera crescente; o painel mostra os prazos mesmo sem e-mail |
| Servidor cai no meio da verificação diária | Um alerta já marcado pode não sair (o sistema prefere não repetir a repetir) | Baixa | O DBOS retoma a tarefa; o painel continua mostrando o prazo. Melhoria: marcar o alerta só depois de o e-mail entrar na fila (roadmap) |
| E-mail não configurado | Ninguém recebe alertas | Média em instalações novas | Os alertas só são marcados com e-mail ligado (RN-20); o painel funciona sem e-mail |
| Percentual do índice digitado errado | Cobrança a mais ou a menos | Média | Prévia do valor, campo de observação com a fonte, auditoria; busca automática dos índices no roadmap |
| Contrato encerrado fora do sistema continua com renovação automática | O sistema renova algo que acabou | Média | Processo: encerrar no sistema ao dar o aviso. A renovação fica registrada como aditivo automático, fácil de achar e corrigir |
| Responsável sai da empresa | Alertas vão para uma conta desativada | Média | Lista "Avisar também"; filtro por responsável para redistribuir. Melhoria: aviso ao gestor quando o responsável está inativo (roadmap) |
| Volume de contratos cresce muito | Lista e painel ficam lentos | Baixa no início | Leitura por prefixo atende alguns milhares; acima disso, chaves de índice (receita 2 de `docs/receitas.md`) |
| Perda do volume de arquivos | PDFs somem (o registro continua) | Baixa | Backup do volume `arquivos` junto com o do immudb; o SHA-256 prova se um PDF restaurado é o mesmo |
| Fuso horário | Alerta um dia antes ou depois | Baixa | "Hoje" sempre no fuso de Brasília; agenda com `cronTimezone` |
| Uso em contrato público com regras próprias | Limites legais diferentes | Média | Aviso dos 25% (Lei 14.133, art. 125); regras de prorrogação e empenho no roadmap |

## Roadmap

| Ordem | Item | Por quê |
|---|---|---|
| 1 | Buscar IPCA, INPC e IGP-M automaticamente (API SGS do Banco Central) num workflow do DBOS | Tira o erro humano do reajuste |
| 2 | Exportar a lista filtrada para planilha | Pedido comum do financeiro |
| 3 | Aviso ao gestor quando o responsável está inativo ou quando um prazo de aviso chega a 0 sem decisão | Escalonamento |
| 4 | Obrigações e entregas do contrato (SLA, relatórios, medições) com alertas próprios | Gestão do que foi prometido, não só das datas |
| 5 | Alçadas de aprovação por valor (dois níveis acima de um limite) | Controle interno |
| 6 | Assinatura eletrônica integrada | Fecha o ciclo sem papel |
| 7 | Modelos de contrato e geração do documento | Padroniza cláusulas |
| 8 | Leitura do PDF (OCR) para sugerir datas e valores | Cadastro mais rápido de contratos antigos |
| 9 | Calendário (arquivo ICS) com os prazos | Prazos na agenda de cada pessoa |
| 10 | Regras de contratos públicos (prazo máximo de 10 anos, empenho, fiscal designado) | Clientes do setor público |
| 11 | Ver o PDF na própria tela | Hoje ele é baixado |
| 12 | Chaves de índice por parte e por fim, se o volume passar de alguns milhares | Desempenho |
