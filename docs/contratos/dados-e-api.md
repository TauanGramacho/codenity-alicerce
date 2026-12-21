# Dados, API e permissões

## Modelo de dados

```mermaid
erDiagram
    CLIENTE ||--o{ CONTRATO : "é a parte de"
    CONTRATO ||--o{ ADITIVO : tem
    CONTRATO ||--o{ REAJUSTE : tem
    CONTRATO ||--o{ ANEXO : tem
    CONTRATO ||--o{ ALERTA : "gerou"
    CLIENTE {
        uuid id
        string nome
        string papel "cliente, fornecedor, ambos"
    }
    CONTRATO {
        uuid id
        string numero "único"
        string natureza "receita, despesa"
        uuid parte
        string etapa
        date inicio
        date fim
        number valor
        number valorInicial
        bool renovacaoAutomatica
        int avisoPrevio
        string indice
        date dataBaseReajuste
        string responsavel
    }
    ADITIVO {
        int numero
        date novoFim
        number novoValor
        number percentual
        bool automatico
    }
    REAJUSTE {
        date dataBase
        string indice
        number percentual
        number valorAnterior
        number valorNovo
    }
    ANEXO {
        uuid id
        string tipo
        string sha256
        bool arquivado
    }
    ALERTA {
        string tipo
        date data
        int marco
    }
```

Os tipos completos estão em `packages/shared/src/tipos.ts` e as validações em `packages/shared/src/validacao.ts`.

## Chaves no immudb

O immudb é chave-valor e imutável. Cada gravação vira uma versão nova; nada é apagado.

| Chave | Valor | Gravada |
|---|---|---|
| `app/cliente/<id>` | Cliente ou fornecedor (`papel`) | Cadastro, edição, arquivar |
| `app/contrato/<id>` | Contrato | Toda mudança, sempre com a versão (`tx`) lida |
| `app/contrato-numero/<NÚMERO>` | `{ id }` | Criação com `tx: null` (garante número único); troca de número no rascunho |
| `app/contrato-aditivo/<contrato>/<001>` | Aditivo | Junto com o contrato, `tx: null` |
| `app/contrato-reajuste/<contrato>/<data-base>` | Reajuste | Junto com o contrato, `tx: null` (um por data-base) |
| `app/contrato-anexo/<contrato>/<id>` | Metadados do PDF | Envio; retirar marca `arquivado` |
| `app/contrato-alerta/<contrato>/<tipo>/<data>/<marco>` | Alerta enviado | Tarefa diária, `tx: null` (um por marco) |
| `sistema/auditoria/<quando>/<id>` | Registro de auditoria | Na mesma gravação de cada mudança |

O PDF fica no volume de arquivos, em `arquivos/contratos/<contrato>/<anexo>.pdf`. O registro guarda nome, tamanho e SHA-256. Faça backup desse volume junto com o do immudb.

## Rotas da API

Todas exigem login. Escritas exigem a origem do próprio sistema e mandam a `versao` lida (se outra pessoa mudou antes, a resposta é 409).

| Método e rota | Permissão | O que faz |
|---|---|---|
| `GET /api/contratos` | `contratos.ver` | Lista com `prazos` calculados. Filtros: `q`, `natureza`, `situacao`, `parte`, `responsavel`, `vence`, `arquivados` |
| `POST /api/contratos` | `contratos.editar` | Cria rascunho |
| `GET /api/contratos/painel` | `contratos.ver` | Indicadores e compromissos dos próximos 90 dias |
| `POST /api/contratos/alertas` | `contratos.alertas` | Roda a verificação de alertas e renovações agora |
| `GET /api/contratos/:id` | `contratos.ver` | Contrato com aditivos, reajustes, anexos e acréscimo acumulado |
| `PUT /api/contratos/:id` | `contratos.editar` | Edita (rascunho: tudo; vigente: só gestão) |
| `POST /api/contratos/:id/enviar` | `contratos.editar` | Rascunho → em aprovação |
| `POST /api/contratos/:id/aprovar` | `contratos.aprovar` | Em aprovação → vigente |
| `POST /api/contratos/:id/devolver` | `contratos.aprovar` | Em aprovação → rascunho, com `motivo` |
| `POST /api/contratos/:id/aditivos` | `contratos.editar` | Registra aditivo (`descricao`, `assinadoEm`, `novoFim`, `novoValor`) |
| `POST /api/contratos/:id/reajustes` | `contratos.editar` | Aplica reajuste (`percentual`, `observacao`) |
| `POST /api/contratos/:id/encerrar` | `contratos.encerrar` | `tipo` encerrado ou rescindido, `data`, `motivo` |
| `POST /api/contratos/:id/arquivar` | `contratos.encerrar` | Esconde da lista |
| `POST /api/contratos/:id/restaurar` | `contratos.encerrar` | Volta para a lista |
| `GET /api/contratos/:id/historico` | `contratos.ver` | Todas as versões |
| `POST /api/contratos/:id/anexos` | `contratos.editar` | Formulário com `arquivo` (PDF), `tipo`, `descricao` |
| `GET /api/contratos/:id/anexos/:anexo` | `contratos.ver` | Baixa o PDF |
| `POST /api/contratos/:id/anexos/:anexo/arquivar` | `contratos.editar` | Retira o anexo (fica no histórico) |

Respostas de erro seguem o padrão do boilerplate: `{ "erro": "mensagem para a pessoa" }` com 400 (dado inválido), 403 (sem permissão), 404, 409 (conflito ou regra de negócio), 413 (arquivo grande) ou 415 (formato).

## Permissões por perfil

| Permissão | Administrador | Gestor | Usuário |
|---|:-:|:-:|:-:|
| `contratos.ver` | ✓ | ✓ | ✓ |
| `contratos.editar` | ✓ | ✓ | |
| `contratos.aprovar` | ✓ | ✓ | |
| `contratos.encerrar` | ✓ | ✓ | |
| `contratos.alertas` | ✓ | | |

Além do perfil, a regra RN-13 impede que quem enviou aprove o mesmo contrato. Para mudar quem pode o quê, altere só `packages/shared/src/perfis.ts`.

## Migração de dados

A migração 2 (`apps/api/src/migracoes.ts`) dá o papel "cliente" aos cadastros antigos de Clientes. Ela se desfaz guardando o papel em `papelGuardado` e é recusada se já houver contrato de despesa. No servidor:

```
cd /opt/alicerce/atual && docker compose exec app bun apps/api/src/migrar.ts aplicar
```

Até ela ser aplicada, o sistema trata cadastros sem papel como cliente.
