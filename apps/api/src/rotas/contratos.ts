import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { auditar, type Escrita, type Registro } from "@codenity/db";
import {
  aditivo, anexo, contrato, contratoEditado, datasDeAlerta, devolucao, diasEntre, encerramento, hojeEm, limiteAnexo, naturezas, papelAceito,
  prazos, reajustar, reajuste, situacoes, somarMeses, valorMensal, variacao, versao,
  type Aditivo, type Anexo, type Cliente, type Compromisso, type Contrato, type ContratoDetalhe, type ContratoResumo, type Natureza,
  type Painel, type Reajuste, type TipoAlerta,
} from "@codenity/shared";
import { z } from "zod";
import { chaveAditivo, chaveCliente, chaveContrato, chaveNumero, prefixoAditivo, prefixoAnexo, prefixoCliente, prefixoContrato, prefixoReajuste } from "../chaves";
import type { Contexto } from "../contexto";
import { corpo, exigir, Falha, json, rota } from "../http";
import { verificarAgora } from "../tarefas/contratos";

const camposGestao = ["responsavel", "avisar", "centroCusto", "observacoes", "categoria"] as const;
const uuid = (v: string | undefined) => Boolean(v && z.uuid().safeParse(v).success);
const normalizar = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const dataBr = (d: string) => d.split("-").reverse().join("/");

async function buscar(ctx: Contexto, id: string | undefined) {
  const r = uuid(id) ? await ctx.db.obter<Contrato>(chaveContrato(id!)) : undefined;
  exigir(r, 404, "Contrato não encontrado.");
  return r;
}

const conferirVersao = (r: Registro<Contrato>, v: string) =>
  exigir(r.tx === v, 409, "Outra pessoa alterou este contrato. Atualize a tela e tente de novo.");

const nomesDasPartes = async (ctx: Contexto) => new Map((await ctx.db.listar<Cliente>(prefixoCliente)).map(r => [r.valor.id, r.valor.nome]));

const resumo = (r: Registro<Contrato>, partes: Map<string, string>, hoje: string): ContratoResumo =>
  ({ ...r.valor, versao: r.tx, parteNome: partes.get(r.valor.parte) ?? "—", prazos: prazos(r.valor, hoje) });

async function responder(ctx: Contexto, chave: string, status = 200) {
  const r = (await ctx.db.obter<Contrato>(chave))!;
  return json(resumo(r, await nomesDasPartes(ctx), hojeEm()), status);
}

async function validarParte(ctx: Contexto, parte: string, natureza: Natureza) {
  const r = await ctx.db.obter<Cliente>(chaveCliente(parte));
  exigir(r && !r.valor.arquivado, 400, "Escolha um cliente ou fornecedor ativo.");
  exigir(papelAceito(natureza, r.valor.papel), 400, natureza === "receita"
    ? "Contrato de receita precisa de um cadastro com papel de cliente."
    : "Contrato de despesa precisa de um cadastro com papel de fornecedor.");
}

async function validarResponsavel(ctx: Contexto, email: string) {
  const u = await ctx.contas.porEmail(email);
  exigir(u?.valor.ativo, 400, "O responsável precisa ser uma pessoa com conta ativa no sistema.");
}

const anexosAtivos = async (ctx: Contexto, id: string) =>
  (await ctx.db.listar<Anexo>(prefixoAnexo(id))).filter(a => !a.valor.arquivado);

async function exigirContratoAssinado(ctx: Contexto, id: string) {
  const assinados = (await anexosAtivos(ctx, id)).filter(a => a.valor.tipo === "contrato");
  exigir(assinados.length, 409, "Anexe o PDF do contrato assinado antes de seguir.");
}

const filtros = z.object({
  arquivados: z.enum(["true", "false"]).default("false"),
  natureza: z.enum(naturezas).optional(),
  situacao: z.enum(situacoes).optional(),
  parte: z.uuid().optional(),
  responsavel: z.string().max(254).optional(),
  vence: z.coerce.number().int().min(0).max(3650).optional(),
  q: z.string().max(100).optional(),
});

function lerFiltros(url: URL) {
  const r = filtros.safeParse(Object.fromEntries([...url.searchParams].filter(([, v]) => v !== "")));
  exigir(r.success, 400, "Filtro inválido.");
  return r.data;
}

async function transicao(ctx: Contexto, r: Registro<Contrato>, por: string, acao: string, mudancas: Partial<Contrato>, ...extras: Escrita[]) {
  const valor: Contrato = { ...r.valor, ...mudancas, alteradoEm: new Date().toISOString(), alteradoPor: por };
  await ctx.db.gravar({ chave: r.chave, valor, tx: r.tx }, ...extras, auditar(por, acao, valor.id, r.valor, valor));
  return responder(ctx, r.chave);
}

export const rotasContratos = [
  rota("GET", "/api/contratos/painel", { permissao: "contratos.ver" }, async ({ ctx }) => {
    const hoje = hojeEm();
    const partes = await nomesDasPartes(ctx);
    const ativos = (await ctx.db.listar<Contrato>(prefixoContrato)).filter(r => !r.valor.arquivado).map(r => r.valor);
    const vigentes = ativos.filter(c => c.etapa === "vigente");
    const compromissos: Compromisso[] = vigentes.flatMap(c => Object.entries(datasDeAlerta(c)).flatMap(([tipo, data]) => {
      const dias = diasEntre(hoje, data);
      const vale = dias <= 90 && (dias >= 0 || tipo !== "aviso");
      return vale ? [{ contrato: c.id, numero: c.numero, parteNome: partes.get(c.parte) ?? "—", natureza: c.natureza, tipo: tipo as TipoAlerta, data, dias, renovacaoAutomatica: c.renovacaoAutomatica }] : [];
    })).sort((a, b) => a.dias - b.dias);
    const fim = vigentes.map(c => prazos(c, hoje));
    const soma = (n: Natureza) => Math.round(vigentes.filter(c => c.natureza === n).reduce((t, c) => t + valorMensal(c.valor, c.periodicidade), 0) * 100) / 100;
    const vencemEm = (dias: number) => fim.filter(p => p.diasParaFim >= 0 && p.diasParaFim <= dias).length;
    return json({
      vigentes: vigentes.length,
      emAprovacao: ativos.filter(c => c.etapa === "em-aprovacao").length,
      vencidos: fim.filter(p => p.situacao === "vencido").length,
      reajustesPendentes: fim.filter(p => p.reajustePendente).length,
      receitaMensal: soma("receita"),
      despesaMensal: soma("despesa"),
      vencem: { 30: vencemEm(30), 60: vencemEm(60), 90: vencemEm(90) },
      avisos30: fim.filter(p => p.diasParaAviso !== null && p.diasParaAviso >= 0 && p.diasParaAviso <= 30).length,
      compromissos,
    } satisfies Painel);
  }),

  rota("POST", "/api/contratos/alertas", { permissao: "contratos.alertas" }, async () => json(await verificarAgora())),

  rota("GET", "/api/contratos", { permissao: "contratos.ver" }, async ({ url, ctx }) => {
    const f = lerFiltros(url);
    const hoje = hojeEm();
    const partes = await nomesDasPartes(ctx);
    const termo = f.q ? normalizar(f.q.trim()) : "";
    const lista = (await ctx.db.listar<Contrato>(prefixoContrato))
      .filter(r => r.valor.arquivado === (f.arquivados === "true"))
      .map(r => resumo(r, partes, hoje))
      .filter(c => (!f.natureza || c.natureza === f.natureza)
        && (!f.situacao || c.prazos.situacao === f.situacao)
        && (!f.parte || c.parte === f.parte)
        && (!f.responsavel || c.responsavel === f.responsavel.toLowerCase())
        && (f.vence === undefined || (c.etapa === "vigente" && c.prazos.diasParaFim >= 0 && c.prazos.diasParaFim <= f.vence))
        && (!termo || normalizar([c.numero, c.objeto, c.parteNome, c.centroCusto, c.responsavel].join(" ")).includes(termo)));
    const encerrado = (c: ContratoResumo) => c.etapa === "encerrado" || c.etapa === "rescindido" ? 1 : 0;
    return json(lista.sort((a, b) => encerrado(a) - encerrado(b) || a.fim.localeCompare(b.fim) || a.numero.localeCompare(b.numero)));
  }),

  rota("POST", "/api/contratos", { permissao: "contratos.editar" }, async ({ req, ctx, eu }) => {
    const d = await corpo(req, contrato);
    await validarParte(ctx, d.parte, d.natureza);
    await validarResponsavel(ctx, d.responsavel);
    exigir(!await ctx.db.obter(chaveNumero(d.numero)), 409, "Já existe um contrato com o número " + d.numero + ".");
    const agora = new Date().toISOString();
    const valor: Contrato = {
      id: crypto.randomUUID(), ...d, valorInicial: d.valor, etapa: "rascunho", arquivado: false,
      criadoEm: agora, criadoPor: eu.email, alteradoEm: agora, alteradoPor: eu.email,
    };
    await ctx.db.gravar({ chave: chaveContrato(valor.id), valor, tx: null }, { chave: chaveNumero(valor.numero), valor: { id: valor.id }, tx: null },
      auditar(eu.email, "criar contrato", valor.id, undefined, valor));
    return responder(ctx, chaveContrato(valor.id), 201);
  }),

  rota("GET", "/api/contratos/:id", { permissao: "contratos.ver" }, async ({ params, ctx }) => {
    const r = await buscar(ctx, params.id);
    const id = r.valor.id;
    const [aditivos, reajustes, anexos] = await Promise.all([
      ctx.db.listar<Aditivo>(prefixoAditivo(id)), ctx.db.listar<Reajuste>(prefixoReajuste(id)), anexosAtivos(ctx, id),
    ]);
    const lista = aditivos.map(a => a.valor);
    return json({
      ...resumo(r, await nomesDasPartes(ctx), hojeEm()),
      aditivos: lista,
      reajustes: reajustes.map(x => x.valor),
      anexos: anexos.map(a => a.valor).sort((a, b) => b.enviadoEm.localeCompare(a.enviadoEm)),
      acrescimoAcumulado: Math.round(lista.reduce((t, a) => t + Math.max(a.percentual, 0), 0) * 100) / 100,
    } satisfies ContratoDetalhe);
  }),

  rota("PUT", "/api/contratos/:id", { permissao: "contratos.editar" }, async ({ req, params, ctx, eu }) => {
    const d = await corpo(req, contratoEditado);
    const r = await buscar(ctx, params.id);
    conferirVersao(r, d.versao);
    exigir(!r.valor.arquivado, 409, "Restaure o contrato antes de editar.");
    const { versao: _, ...campos } = d;
    const extras: Escrita[] = [];
    let mudancas: Partial<Contrato>;
    if (r.valor.etapa === "rascunho") {
      await validarParte(ctx, campos.parte, campos.natureza);
      await validarResponsavel(ctx, campos.responsavel);
      if (chaveNumero(campos.numero) !== chaveNumero(r.valor.numero)) {
        exigir(!await ctx.db.obter(chaveNumero(campos.numero)), 409, "Já existe um contrato com o número " + campos.numero + ".");
        extras.push({ chave: chaveNumero(r.valor.numero), valor: null, remover: true }, { chave: chaveNumero(campos.numero), valor: { id: r.valor.id }, tx: null });
      }
      mudancas = { ...campos, valorInicial: campos.valor };
    } else {
      exigir(r.valor.etapa === "vigente", 409, r.valor.etapa === "em-aprovacao"
        ? "O contrato está em aprovação. Peça para devolver ao rascunho antes de mudar."
        : "Contrato encerrado não pode ser alterado.");
      const travados = (Object.keys(campos) as (keyof typeof campos)[])
        .filter(k => !(camposGestao as readonly string[]).includes(k) && JSON.stringify(campos[k]) !== JSON.stringify(r.valor[k]));
      exigir(!travados.length, 409, "Contrato vigente: prazo, valor e cláusulas só mudam por termo aditivo ou reajuste (" + travados.join(", ") + ").");
      if (campos.responsavel !== r.valor.responsavel) await validarResponsavel(ctx, campos.responsavel);
      mudancas = Object.fromEntries(camposGestao.map(k => [k, campos[k]]));
    }
    return transicao(ctx, r, eu.email, "alterar contrato", mudancas, ...extras);
  }),

  rota("POST", "/api/contratos/:id/enviar", { permissao: "contratos.editar" }, async ({ req, params, ctx, eu }) => {
    const d = await corpo(req, versao);
    const r = await buscar(ctx, params.id);
    conferirVersao(r, d.versao);
    exigir(r.valor.etapa === "rascunho" && !r.valor.arquivado, 409, "Só um rascunho pode ser enviado para aprovação.");
    await exigirContratoAssinado(ctx, r.valor.id);
    return transicao(ctx, r, eu.email, "enviar contrato para aprovação", { etapa: "em-aprovacao", enviadoPor: eu.email, motivo: "" });
  }),

  rota("POST", "/api/contratos/:id/aprovar", { permissao: "contratos.aprovar" }, async ({ req, params, ctx, eu }) => {
    const d = await corpo(req, versao);
    const r = await buscar(ctx, params.id);
    conferirVersao(r, d.versao);
    exigir(r.valor.etapa === "em-aprovacao", 409, "O contrato não está em aprovação.");
    exigir(r.valor.enviadoPor !== eu.email, 403, "Quem enviou o contrato para aprovação não pode aprová-lo. Peça a outra pessoa.");
    await exigirContratoAssinado(ctx, r.valor.id);
    return transicao(ctx, r, eu.email, "aprovar contrato", { etapa: "vigente", aprovadoPor: eu.email, aprovadoEm: new Date().toISOString() });
  }),

  rota("POST", "/api/contratos/:id/devolver", { permissao: "contratos.aprovar" }, async ({ req, params, ctx, eu }) => {
    const d = await corpo(req, devolucao);
    const r = await buscar(ctx, params.id);
    conferirVersao(r, d.versao);
    exigir(r.valor.etapa === "em-aprovacao", 409, "O contrato não está em aprovação.");
    return transicao(ctx, r, eu.email, "devolver contrato", { etapa: "rascunho", motivo: d.motivo });
  }),

  rota("POST", "/api/contratos/:id/encerrar", { permissao: "contratos.encerrar" }, async ({ req, params, ctx, eu }) => {
    const d = await corpo(req, encerramento);
    const r = await buscar(ctx, params.id);
    conferirVersao(r, d.versao);
    exigir(r.valor.etapa === "vigente" && !r.valor.arquivado, 409, "Só um contrato vigente pode ser encerrado ou rescindido.");
    exigir(d.data >= r.valor.inicio, 400, "A data de encerramento não pode ser antes do início (" + dataBr(r.valor.inicio) + ").");
    return transicao(ctx, r, eu.email, d.tipo === "rescindido" ? "rescindir contrato" : "encerrar contrato",
      { etapa: d.tipo, encerradoEm: d.data, motivo: d.motivo });
  }),

  rota("POST", "/api/contratos/:id/arquivar", { permissao: "contratos.encerrar" }, async ({ req, params, ctx, eu }) => {
    const d = await corpo(req, versao);
    const r = await buscar(ctx, params.id);
    conferirVersao(r, d.versao);
    exigir(!r.valor.arquivado, 409, "O contrato já está arquivado.");
    exigir(r.valor.etapa !== "vigente" && r.valor.etapa !== "em-aprovacao", 409, "Encerre o contrato (ou devolva ao rascunho) antes de arquivar.");
    return transicao(ctx, r, eu.email, "arquivar contrato", { arquivado: true });
  }),

  rota("POST", "/api/contratos/:id/restaurar", { permissao: "contratos.encerrar" }, async ({ req, params, ctx, eu }) => {
    const d = await corpo(req, versao);
    const r = await buscar(ctx, params.id);
    conferirVersao(r, d.versao);
    exigir(r.valor.arquivado, 409, "O contrato não está arquivado.");
    return transicao(ctx, r, eu.email, "restaurar contrato", { arquivado: false });
  }),

  rota("POST", "/api/contratos/:id/aditivos", { permissao: "contratos.editar" }, async ({ req, params, ctx, eu }) => {
    const d = await corpo(req, aditivo);
    const r = await buscar(ctx, params.id);
    conferirVersao(r, d.versao);
    exigir(r.valor.etapa === "vigente" && !r.valor.arquivado, 409, "Só contratos vigentes recebem termo aditivo.");
    exigir(!d.novoFim || d.novoFim > r.valor.inicio, 400, "O novo fim deve ser depois do início (" + dataBr(r.valor.inicio) + ").");
    const id = r.valor.id;
    const numero = (await ctx.db.listar<Aditivo>(prefixoAditivo(id))).length + 1;
    const novo: Aditivo = {
      id: crypto.randomUUID(), contrato: id, numero, descricao: d.descricao, assinadoEm: d.assinadoEm,
      fimAnterior: r.valor.fim, novoFim: d.novoFim, valorAnterior: r.valor.valor, novoValor: d.novoValor,
      percentual: d.novoValor === null ? 0 : variacao(r.valor.valor, d.novoValor), automatico: false,
      criadoEm: new Date().toISOString(), criadoPor: eu.email,
    };
    return transicao(ctx, r, eu.email, "registrar aditivo " + numero,
      { ...(d.novoFim && { fim: d.novoFim }), ...(d.novoValor !== null && { valor: d.novoValor }) },
      { chave: chaveAditivo(id, numero), valor: novo, tx: null });
  }),

  rota("POST", "/api/contratos/:id/reajustes", { permissao: "contratos.editar" }, async ({ req, params, ctx, eu }) => {
    const d = await corpo(req, reajuste);
    const r = await buscar(ctx, params.id);
    conferirVersao(r, d.versao);
    const c = r.valor;
    exigir(c.etapa === "vigente" && !c.arquivado, 409, "Só contratos vigentes podem ser reajustados.");
    exigir(c.indice !== "nenhum" && c.dataBaseReajuste, 409, "Este contrato não prevê reajuste por índice.");
    exigir(c.dataBaseReajuste <= hojeEm(), 409, "A data-base do reajuste (" + dataBr(c.dataBaseReajuste) + ") ainda não chegou.");
    const novo: Reajuste = {
      id: crypto.randomUUID(), contrato: c.id, indice: c.indice, dataBase: c.dataBaseReajuste, percentual: d.percentual,
      valorAnterior: c.valor, valorNovo: reajustar(c.valor, d.percentual), observacao: d.observacao,
      aplicadoEm: new Date().toISOString(), aplicadoPor: eu.email,
    };
    return transicao(ctx, r, eu.email, "aplicar reajuste " + c.indice,
      { valor: novo.valorNovo, dataBaseReajuste: somarMeses(c.dataBaseReajuste, 12) },
      { chave: prefixoReajuste(c.id) + novo.dataBase, valor: novo, tx: null });
  }),

  rota("GET", "/api/contratos/:id/historico", { permissao: "contratos.ver" }, async ({ params, ctx }) => {
    const r = await buscar(ctx, params.id);
    return json(await ctx.db.historico<Contrato>(r.chave));
  }),

  rota("POST", "/api/contratos/:id/anexos", { permissao: "contratos.editar" }, async ({ req, params, ctx, eu }) => {
    exigir(req.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data"), 415, "Envie o arquivo como formulário.");
    exigir(Number(req.headers.get("content-length") ?? 0) <= limiteAnexo + 100_000, 413, "Escolha um PDF de até 10 MB.");
    const r = await buscar(ctx, params.id);
    exigir(!r.valor.arquivado, 409, "Restaure o contrato antes de anexar.");
    let form: FormData;
    try { form = await req.formData(); } catch { throw new Falha(400, "Formulário inválido."); }
    const arquivo = form.get("arquivo");
    exigir(arquivo instanceof File && arquivo.size > 0, 400, "Escolha um arquivo PDF.");
    exigir(arquivo.size <= limiteAnexo, 413, "Escolha um PDF de até 10 MB.");
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    exigir(arquivo.name.toLowerCase().endsWith(".pdf") && new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-", 400,
      "O arquivo não é um PDF. O conteúdo é conferido, não só o nome.");
    const meta = anexo.safeParse({ tipo: form.get("tipo") || undefined, descricao: form.get("descricao") ?? undefined });
    exigir(meta.success, 400, "Revise o tipo e a descrição do anexo.");
    const novo: Anexo = {
      id: crypto.randomUUID(), contrato: r.valor.id, nome: arquivo.name.replace(/[^\p{L}\p{N} ._()-]/gu, "_").slice(-120),
      ...meta.data, tamanho: arquivo.size, sha256: createHash("sha256").update(bytes).digest("hex"),
      arquivado: false, enviadoEm: new Date().toISOString(), enviadoPor: eu.email,
    };
    const pasta = join(ctx.arquivos, "contratos", r.valor.id);
    await mkdir(pasta, { recursive: true });
    await Bun.write(join(pasta, novo.id + ".pdf"), bytes);
    await ctx.db.gravar({ chave: prefixoAnexo(r.valor.id) + novo.id, valor: novo, tx: null },
      auditar(eu.email, "anexar documento", r.valor.id, undefined, { anexo: novo.nome, tipo: novo.tipo, sha256: novo.sha256 }));
    return json(novo, 201);
  }),

  rota("GET", "/api/contratos/:id/anexos/:anexo", { permissao: "contratos.ver" }, async ({ params, ctx }) => {
    const r = await buscar(ctx, params.id);
    const a = uuid(params.anexo) ? await ctx.db.obter<Anexo>(prefixoAnexo(r.valor.id) + params.anexo) : undefined;
    const arquivo = a && Bun.file(join(ctx.arquivos, "contratos", r.valor.id, a.valor.id + ".pdf"));
    exigir(a && arquivo && await arquivo.exists(), 404, "Anexo não encontrado.");
    return new Response(arquivo, { headers: {
      "content-type": "application/pdf", "content-disposition": "attachment; filename*=UTF-8''" + encodeURIComponent(a.valor.nome),
      "cache-control": "no-store", "x-content-type-options": "nosniff",
    } });
  }),

  rota("POST", "/api/contratos/:id/anexos/:anexo/arquivar", { permissao: "contratos.editar" }, async ({ params, ctx, eu }) => {
    const r = await buscar(ctx, params.id);
    const a = uuid(params.anexo) ? await ctx.db.obter<Anexo>(prefixoAnexo(r.valor.id) + params.anexo) : undefined;
    exigir(a && !a.valor.arquivado, 404, "Anexo não encontrado.");
    if (a.valor.tipo === "contrato" && (r.valor.etapa === "vigente" || r.valor.etapa === "em-aprovacao")) {
      const assinados = (await anexosAtivos(ctx, r.valor.id)).filter(x => x.valor.tipo === "contrato");
      exigir(assinados.length > 1, 409, "Este é o único contrato assinado anexado. Envie a versão correta antes de retirar esta.");
    }
    const valor: Anexo = { ...a.valor, arquivado: true };
    await ctx.db.gravar({ chave: a.chave, valor, tx: a.tx }, auditar(eu.email, "retirar anexo", r.valor.id, { anexo: a.valor.nome }, { anexo: "retirado" }));
    return json(valor);
  }),
];
