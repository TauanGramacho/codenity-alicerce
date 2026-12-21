# Processos

## Ciclo de vida do contrato

A **etapa** é gravada. "A vencer" e "vencido" são **situações** calculadas a cada leitura a partir da etapa vigente e das datas (RN-02), por isso não precisam de tarefa para mudar.

```mermaid
stateDiagram-v2
    [*] --> Rascunho: cadastrar
    Rascunho --> EmAprovacao: enviar (exige PDF assinado)
    EmAprovacao --> Rascunho: devolver com motivo
    EmAprovacao --> Vigente: aprovar (outra pessoa)
    state Vigente {
        [*] --> EmDia
        EmDia --> AVencer: faltam 90 dias ou menos
        AVencer --> Vencido: passou do fim
        AVencer --> EmDia: aditivo de prazo
        Vencido --> EmDia: aditivo de prazo
        Vencido --> EmDia: renovação automática (tarefa diária)
    }
    Vigente --> Vigente: aditivo, reajuste, dados de gestão
    Vigente --> Encerrado: encerrar (data e motivo)
    Vigente --> Rescindido: rescindir (data e motivo)
    Rascunho --> Arquivado: arquivar
    Encerrado --> Arquivado: arquivar
    Rescindido --> Arquivado: arquivar
    Arquivado --> [*]
```

"Arquivado" não é uma etapa: é uma marca (`arquivado: true`) que esconde o contrato da lista. Restaurar tira a marca e o contrato volta na etapa em que estava.

| Etapa | Quem age | O que pode mudar |
|---|---|---|
| Rascunho | Gestor | Tudo; anexos; enviar; arquivar |
| Em aprovação | Gestor que não enviou | Nada; aprovar ou devolver |
| Vigente | Gestor | Dados de gestão; aditivos; reajuste; anexos; encerrar ou rescindir |
| Encerrado, rescindido | Gestor | Anexos; arquivar |

## Aprovação

```mermaid
sequenceDiagram
    actor A as Quem cadastra
    actor B as Quem aprova
    participant S as Sistema
    A->>S: cadastra (rascunho)
    A->>S: anexa PDF assinado
    S-->>A: confere o conteúdo e guarda SHA-256
    A->>S: envia para aprovação
    S-->>A: recusa se não há PDF assinado
    B->>S: abre o contrato
    alt precisa de ajuste
        B->>S: devolve com motivo
        S-->>A: rascunho com o motivo no topo
    else está certo
        B->>S: aprova
        S-->>B: recusa se B for quem enviou
        S-->>B: vigente, com quem aprovou e quando
    end
```

## Alertas e renovação automática (tarefa diária)

O DBOS dispara a tarefa `alertas-contratos-agenda` todo dia às 07:00 no horário de Brasília (`DBOS.applySchedules`). O administrador também pode disparar na hora pelo botão "Enviar alertas agora" no painel.

```mermaid
sequenceDiagram
    participant D as DBOS (07:00)
    participant T as Tarefa de alertas
    participant I as immudb
    participant E as Fila de e-mails
    D->>T: dispara com a data de hoje
    T->>I: lê contratos vigentes e não arquivados
    loop cada contrato
        opt renovação automática e fim já passou
            T->>I: novo fim + aditivo automático + auditoria (uma gravação)
        end
        T->>T: calcula alertas devidos (marcos)
        T->>I: grava as chaves dos alertas novos (tx: null)
        Note over T,I: se a chave já existe, o alerta já foi enviado e é ignorado
    end
    T->>E: um e-mail por pessoa, do mais urgente ao menos urgente
    E->>E: envia com novas tentativas (espera crescente)
```

### Marcos de alerta (RN-05)

| Prazo | Data | Marcos (dias antes) |
|---|---|---|
| Fim da vigência | `fim` | 90, 60, 30, 15, 7, 1, 0 |
| Aviso prévio | `fim − avisoPrevio` | 30, 15, 7, 3, 1, 0 |
| Reajuste | `dataBaseReajuste` | 30, 7, 0 |
| Garantia | `vencimentoGarantia` | 30, 7, 0 |

Vale o menor marco alcançado. Exemplo: se faltam 13 dias para o limite do aviso, vale o marco 15; amanhã (12 dias) não há marco novo; em 7 dias, sai o marco 7. Se o servidor ficar parado e pular de 61 para 29 dias, sai só o marco 30, sem repetir o 60. Quando o fim muda (aditivo ou renovação), a data muda e os marcos recomeçam.

## Reajuste anual

```mermaid
flowchart LR
    A[Data-base chega] --> B[Painel mostra reajuste pendente]
    B --> C[Gestor consulta o índice acumulado em 12 meses<br/>IPCA e INPC: IBGE · IGP-M: FGV]
    C --> D[Informa o percentual e vê a prévia]
    D --> E[Aplica]
    E --> F[Valor novo + registro do reajuste<br/>+ data-base + 12 meses + auditoria]
```

O índice vem do cadastro e não pode ser trocado no reajuste (trocar o índice exige aditivo). O registro do reajuste fica na chave `app/contrato-reajuste/<contrato>/<data-base>`, gravada com `tx: null`: o mesmo ano não pode ser reajustado duas vezes, nem por cliques simultâneos.

## Termo aditivo

| Campo | Efeito |
|---|---|
| Novo fim | Muda o fim; os alertas recomeçam para a nova data |
| Novo valor | Muda o valor; guarda a variação em % para o acompanhamento dos 25% |
| Só descrição | Registra a mudança de cláusula, sem mexer em prazo e valor |

Depois de registrar, anexe o PDF do aditivo assinado (tipo "Termo aditivo").

## Encerramento

| Caso | Etapa | Observação |
|---|---|---|
| Chegou ao fim e não vai renovar | Encerrado | Normalmente depois de dar o aviso prévio dentro do prazo |
| Termina antes do fim | Rescindido | A tela lembra a multa prevista e avisa se o limite do aviso prévio já passou |
