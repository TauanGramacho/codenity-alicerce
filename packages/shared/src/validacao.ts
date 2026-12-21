import { z } from "zod";
import { alcances, perfis } from "./perfis";
import { categorias, dataValida, garantias, indices, naturezas, papeis, periodicidades, tiposAnexo } from "./contratos";

export const texto = (maximo: number) => z.string().trim().min(1).max(maximo);
export const opcional = (maximo: number) => z.string().trim().max(maximo);
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const senhaNova = z.string().min(12, "Use pelo menos 12 caracteres.").max(128);
export const id = z.uuid();

export const login = z.object({ email, senha: z.string().min(1).max(128), lembrar: z.boolean().default(false) });
export const trocaSenha = z.object({ atual: z.string().min(1).max(128), nova: senhaNova });
export const pedidoSenha = z.object({ email });
export const redefinicao = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), nova: senhaNova });

export const desafio = z.object({ desafio: z.string().regex(/^[a-f0-9]{64}$/) });
export const codigoAcesso = desafio.extend({ codigo: z.string().trim().regex(/^\d{6}$/), confiar: z.boolean().default(false) });
export const seguranca = z.object({ duasEtapas: z.enum(alcances) });
export const ativar = z.object({ ativo: z.boolean() });

export const usuario = z.object({
  email,
  nome: texto(120),
  perfil: z.enum(perfis),
  ativo: z.boolean().default(true),
  senha: z.union([z.literal(""), senhaNova]).default(""),
});

export const cliente = z.object({
  nome: texto(160),
  documento: opcional(20).default(""),
  email: z.union([z.literal(""), email]).default(""),
  telefone: opcional(30).default(""),
  observacoes: opcional(2000).default(""),
  titulo: opcional(60).default(""),
  frase: opcional(140).default(""),
  cor: z.union([z.literal(""), z.string().regex(/^#[0-9a-fA-F]{6}$/)]).default(""),
  papel: z.enum(papeis).default("cliente"),
});

export const versao = z.object({ versao: z.string().regex(/^\d+$/) });
export const data = z.string().refine(dataValida, "Data inválida.");
const dataOpcional = z.union([z.literal(""), data]).default("");
const dinheiro = z.number().nonnegative().max(1e12);

const camposContrato = z.object({
  numero: texto(40),
  objeto: texto(300),
  natureza: z.enum(naturezas),
  categoria: z.enum(categorias).default("servico"),
  parte: z.uuid(),
  responsavel: email,
  avisar: z.array(email).max(5).default([]),
  centroCusto: opcional(40).default(""),
  inicio: data,
  fim: data,
  valor: dinheiro,
  periodicidade: z.enum(periodicidades).default("mensal"),
  renovacaoAutomatica: z.boolean().default(false),
  prazoRenovacao: z.number().int().min(1).max(120).default(12),
  avisoPrevio: z.number().int().min(0).max(365).default(30),
  indice: z.enum(indices).default("nenhum"),
  dataBaseReajuste: dataOpcional,
  multa: opcional(300).default(""),
  garantia: z.enum(garantias).default("nenhuma"),
  valorGarantia: dinheiro.default(0),
  vencimentoGarantia: dataOpcional,
  observacoes: opcional(2000).default(""),
});

type CamposContrato = z.output<typeof camposContrato>;
const regrasContrato = (c: CamposContrato, ctx: z.RefinementCtx) => {
  if (c.fim < c.inicio) ctx.addIssue({ code: "custom", path: ["fim"], message: "O fim deve ser depois do início." });
  if (c.indice !== "nenhum" && !c.dataBaseReajuste) ctx.addIssue({ code: "custom", path: ["dataBaseReajuste"], message: "Informe a data-base do reajuste." });
  if (c.garantia !== "nenhuma" && !c.vencimentoGarantia) ctx.addIssue({ code: "custom", path: ["vencimentoGarantia"], message: "Informe o vencimento da garantia." });
};

export const contrato = camposContrato.superRefine(regrasContrato);
export const contratoEditado = camposContrato.extend(versao.shape).superRefine(regrasContrato);
export const devolucao = versao.extend({ motivo: texto(500) });
export const encerramento = versao.extend({ tipo: z.enum(["encerrado", "rescindido"]), data, motivo: texto(500) });
export const aditivo = versao.extend({
  descricao: texto(1000),
  assinadoEm: data,
  novoFim: dataOpcional,
  novoValor: dinheiro.nullable().default(null),
});
export const reajuste = versao.extend({ percentual: z.number().min(-50).max(100), observacao: opcional(300).default("") });
export const anexo = z.object({ tipo: z.enum(tiposAnexo).default("outro"), descricao: opcional(200).default("") });

export type EntradaUsuario = z.input<typeof usuario>;
export type EntradaCliente = z.input<typeof cliente>;
export type EntradaContrato = z.input<typeof contrato>;
