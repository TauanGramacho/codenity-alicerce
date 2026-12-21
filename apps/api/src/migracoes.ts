import { MigracaoRecusada, type Escrita, type Passo } from "@codenity/db";
import type { Cliente, Contrato } from "@codenity/shared";

export const instalacao = (): Escrita[] => [{ chave: "sistema/instalacao", valor: { em: new Date().toISOString() }, tx: null }];

type ClienteGuardado = Cliente & { papelGuardado?: Cliente["papel"] };

export const passos: Passo[] = [
  {
    versao: 2,
    nome: "Clientes ganham papel (cliente ou fornecedor)",
    muda: "Cada cadastro de Clientes passa a dizer se é cliente, fornecedor ou os dois, para ligar contratos de receita e de despesa. Os existentes começam como cliente.",
    desfaz: "Os cadastros deixam de mostrar o papel. Ele fica guardado e volta ao refazer. Recusado se já houver contrato de despesa.",
    preserva: "Nome, documento, contatos, marca e logo dos clientes.",
    aplicar: async db => (await db.listar<ClienteGuardado>("app/cliente/"))
      .filter(r => !r.valor.papel)
      .map(({ chave, valor: { papelGuardado, ...resto }, tx }) => ({ chave, valor: { ...resto, papel: papelGuardado ?? "cliente" }, tx })),
    desfazer: async db => {
      if ((await db.listar<Contrato>("app/contrato/")).some(c => c.valor.natureza === "despesa"))
        throw new MigracaoRecusada("Há contratos de despesa ligados a fornecedores. Arquive-os antes de desfazer.");
      return (await db.listar<ClienteGuardado>("app/cliente/"))
        .filter(r => r.valor.papel)
        .map(({ chave, valor: { papel, ...resto }, tx }) => ({ chave, valor: { ...resto, papelGuardado: papel }, tx }));
    },
  },
];
