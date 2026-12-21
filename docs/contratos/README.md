# Controle de contratos

Sistema para cadastrar, aprovar e acompanhar contratos com clientes (receita) e com fornecedores (despesa), construído sobre o Alicerce, a base dos sistemas da Codenity. É o primeiro uso real do modelo: tudo aqui segue as regras do `AGENTS.md`.

## Documentos

| Documento | O que tem |
|---|---|
| [Visão e problema](#visão) (este arquivo) | Por que o sistema existe, o que resolve, o que fica de fora |
| [requisitos.md](requisitos.md) | Perfis de usuário, requisitos funcionais (RF), não funcionais (RNF) e regras de negócio (RN) |
| [historias.md](historias.md) | Histórias de usuário com critérios de aceite |
| [processo.md](processo.md) | Ciclo de vida do contrato, aprovação, alertas, reajuste e renovação, com diagramas |
| [dados-e-api.md](dados-e-api.md) | Modelo de dados, chaves no immudb, rotas da API e permissões por perfil |
| [testes.md](testes.md) | Plano de testes ligado aos requisitos e às regras |
| [riscos-e-roadmap.md](riscos-e-roadmap.md) | Riscos, como são tratados e o que fica para depois |

## Visão

Uma empresa assina dezenas ou centenas de contratos: vende serviços (receita) e compra serviços, licenças, locações (despesa). O contrato assinado vira um PDF numa pasta, e as datas importantes vão para uma planilha, quando vão. Os problemas aparecem meses depois.

## O problema

Pesquisa feita em sistemas de gestão de contratos (CLM) e em material sobre contratos no Brasil. As falhas que mais custam são sempre as mesmas:

| Falha comum | O que acontece | Como o sistema evita |
|---|---|---|
| Renovação automática esquecida | O contrato renova sozinho por mais 12 meses, com o preço antigo ou com aumento, porque ninguém avisou a outra parte | Alerta do **prazo de aviso prévio**, que é a data que importa, e não só do fim da vigência |
| Prazo de aviso prévio perdido | A janela de 30, 60 ou 90 dias passa e a empresa fica presa ao contrato | Data-limite calculada (fim − dias de aviso), alertas em 30, 15, 7, 3, 1 e 0 dias |
| Reajuste não aplicado | A empresa deixa de cobrar o IPCA ou o IGP-M do ano, ou aplica o índice errado | Índice e data-base no cadastro, aviso de reajuste pendente, cálculo com histórico e auditoria |
| Documento perdido | Ninguém acha a via assinada quando precisa | PDF assinado obrigatório para aprovar; arquivo conferido pelo conteúdo e com impressão digital (SHA-256) |
| Dono indefinido | "Todo mundo cuida" vira "ninguém cuida" | Responsável obrigatório, que recebe os alertas, mais uma lista de quem também deve ser avisado |
| Mudança sem registro | O valor ou o prazo muda e não se sabe quando, nem por quê | Contrato vigente só muda por termo aditivo ou reajuste; tudo fica no histórico imutável e na auditoria |

A WorldCC estima, em estudo com a Deloitte, perda média de cerca de 8,6% do valor anual dos contratos por falhas de gestão ("value leakage"). Os números variam entre as fontes e quase todas vendem uma solução, mas as falhas listadas acima aparecem em todas.

## Objetivos

| Objetivo | Como medir |
|---|---|
| Nenhum prazo de aviso prévio perdido | Todo contrato vigente com aviso prévio gera alerta antes do limite |
| Nenhum reajuste esquecido | Reajustes pendentes aparecem no painel até serem aplicados |
| Todo contrato vigente com documento | Não há contrato aprovado sem PDF do contrato assinado |
| Saber o que vence em 30, 60 e 90 dias em um olhar | Painel na tela inicial |
| Rastrear quem mudou o quê | Histórico por contrato e auditoria geral |

## Escopo do MVP (esta entrega)

| Dentro | Fora (ver [roadmap](riscos-e-roadmap.md)) |
|---|---|
| Cadastro de contratos ligados a clientes e fornecedores | Assinatura eletrônica |
| Aprovação com segregação de funções | Busca automática dos índices no IBGE, FGV ou Banco Central |
| Termos aditivos (prazo, valor, cláusulas) | Obrigações e entregas do contrato (SLA, medições) |
| Reajuste por índice (IPCA, IGP-M, INPC, outro) com histórico | Faturamento e pagamentos |
| Anexos em PDF, conferidos e com SHA-256 | Leitura automática do PDF (OCR) |
| Alertas por e-mail via DBOS, todo dia às 7h (Brasília) | Alçadas de aprovação por valor |
| Renovação automática registrada pelo sistema | Exportação para planilha |
| Painel 30/60/90 dias, busca e filtros | |
| Histórico, auditoria e arquivamento (nada é apagado) | |

## Glossário

| Termo | Significado |
|---|---|
| Natureza | Receita (contrato com cliente, a empresa recebe) ou despesa (com fornecedor, a empresa paga) |
| Parte | O cliente ou o fornecedor do contrato, cadastrado em Clientes e fornecedores |
| Vigência | Período entre o início e o fim do contrato |
| Aviso prévio | Antecedência, em dias, para avisar que não vai renovar ou que vai rescindir |
| Limite do aviso | Última data para dar o aviso prévio: fim da vigência menos os dias de aviso |
| Data-base | Data a partir da qual o reajuste anual pode ser aplicado |
| Termo aditivo | Documento que muda o contrato (prazo, valor ou cláusulas) |
| Reajuste | Atualização do valor pelo índice acumulado em 12 meses |
| Rescisão | Fim do contrato antes do prazo |
| Etapa | Estado gravado: rascunho, em aprovação, vigente, encerrado, rescindido |
| Situação | O que a tela mostra: a etapa, mas um vigente vira "a vencer" (até 90 dias do fim) ou "vencido" |

## Fontes consultadas

- [Zoho Contracts: gestão de renovações](https://www.zoho.com/contracts/impact/contract-renewal-management.html) (cita o estudo WorldCC/Deloitte)
- [Ironclad: auditoria de renovações automáticas de fornecedores](https://ironcladapp.com/resources/articles/auditing-supplier-auto-renewals)
- [Juro: renovação de contratos](https://juro.com/learn/contract-renewal)
- [Jurídico Certo: renovação automática e reajuste](https://juridicocerto.com/p/thiago-reis2/artigos/renovacao-automatica-e-reajuste-como-o-contrato-vira-lock-in-7847)
- [Jus.com.br: reajustes em contratos](https://jus.com.br/artigos/105508/entendendo-os-reajustes-em-contratos-guia-completo-para-negociacoes-e-melhores-praticas)
- [Jornal Contábil: reajuste de contrato](https://jornalcontabil.com.br/noticia/reajuste-de-contrato-tudo-o-que-voce-precisa-saber-sobre-o-tema/)
- [Jus.com.br: aditivos de prazo e valor em contratos administrativos](https://jus.com.br/artigos/118306/aditivos-de-prazo-e-valor-em-contratos-administrativos-de-servicos-continuados)
- [AGU: parecer referencial sobre prorrogação (Lei 14.133)](https://www.gov.br/cnen/pt-br/acesso-a-informacao/auditorias/PARECERREFERENCIALn.000022025DCADPFCNENPGFAGU.pdf/@@display-file/file)

As regras jurídicas citadas servem de referência para o desenho do sistema. Para um caso concreto, confira o contrato e a legislação com o jurídico.
