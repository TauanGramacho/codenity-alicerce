import { DBOS, type ScheduledWorkflowFn } from "@dbos-inc/dbos-sdk";
import { auditar, Conflito, type Registro } from "@codenity/db";
import type { Mensagem } from "@codenity/email";
import { alertasDevidos, frase, hojeEm, nomesAlertas, renovarAte, type Aditivo, type Alerta, type Cliente, type Contrato } from "@codenity/shared";
import { chaveAditivo, chaveAlerta, prefixoAditivo, prefixoCliente, prefixoContrato } from "../chaves";
import type { Contexto } from "../contexto";
import { agendarEmail } from "./email";

export const agendaAlertas = "alertas-contratos";
export type ResultadoAlertas = { hoje: string; renovados: string[]; alertas: number; emails: number };

let ctx: Contexto | undefined;
export const configurarContratos = (c: Contexto) => { ctx = c; };

async function renovar(c: Contexto, r: Registro<Contrato>, hoje: string) {
  const { id, fim, prazoRenovacao, valor: valorAtual } = r.valor;
  const numero = (await c.db.listar<Aditivo>(prefixoAditivo(id))).length + 1;
  const novoFim = renovarAte(fim, prazoRenovacao, hoje);
  const agora = new Date().toISOString();
  const aditivo: Aditivo = {
    id: crypto.randomUUID(), contrato: id, numero, descricao: "Renovação automática prevista no contrato (" + prazoRenovacao + " meses).",
    assinadoEm: hoje, fimAnterior: fim, novoFim, valorAnterior: valorAtual, novoValor: null, percentual: 0, automatico: true, criadoEm: agora, criadoPor: "Sistema",
  };
  const valor: Contrato = { ...r.valor, fim: novoFim, alteradoEm: agora, alteradoPor: "Sistema" };
  await c.db.gravar({ chave: r.chave, valor, tx: r.tx }, { chave: chaveAditivo(id, numero), valor: aditivo, tx: null },
    auditar("Sistema", "renovação automática", id, r.valor, valor));
  return (await c.db.obter<Contrato>(r.chave))!;
}

async function alertasNovos(c: Contexto, contrato: Contrato, hoje: string) {
  const novos: Alerta[] = [];
  for (const a of alertasDevidos(contrato, hoje)) if (!await c.db.obter(chaveAlerta(contrato.id, a))) novos.push(a);
  if (!novos.length) return [];
  const em = new Date().toISOString();
  try {
    await c.db.gravar(...novos.map(a => ({ chave: chaveAlerta(contrato.id, a), valor: { ...a, em }, tx: null })));
  } catch (erro) {
    if (erro instanceof Conflito) return [];
    throw erro;
  }
  return novos;
}

export async function verificarContratos(c: Contexto, hoje: string) {
  const partes = new Map((await c.db.listar<Cliente>(prefixoCliente)).map(r => [r.valor.id, r.valor.nome]));
  const porPessoa = new Map<string, { urgencia: number; linhas: string[] }[]>();
  const renovados: string[] = [];
  let alertas = 0;
  for (const lido of await c.db.listar<Contrato>(prefixoContrato)) {
    let r = lido;
    if (r.valor.arquivado || r.valor.etapa !== "vigente") continue;
    if (r.valor.renovacaoAutomatica && r.valor.fim < hoje) {
      try {
        r = await renovar(c, r, hoje);
        renovados.push(r.valor.numero);
      } catch (erro) {
        if (erro instanceof Conflito) continue;
        throw erro;
      }
    }
    if (!c.email) continue;
    const novos = await alertasNovos(c, r.valor, hoje);
    if (!novos.length) continue;
    alertas += novos.length;
    const bloco = { urgencia: Math.min(...novos.map(a => a.dias)), linhas: [
      "Contrato " + r.valor.numero + " · " + (partes.get(r.valor.parte) ?? "—"),
      "Objeto: " + r.valor.objeto,
      ...novos.map(a => nomesAlertas[a.tipo] + ": " + frase(a, r.valor.renovacaoAutomatica)),
      ...(c.origem ? [c.origem + "/contratos/" + r.valor.id] : []),
    ] };
    for (const pessoa of new Set([r.valor.responsavel, ...r.valor.avisar])) porPessoa.set(pessoa, [...porPessoa.get(pessoa) ?? [], bloco]);
  }
  const mensagens: Mensagem[] = [...porPessoa].map(([para, blocos]) => ({
    para,
    assunto: c.sistema + " · " + (blocos.length === 1 ? "1 contrato pede atenção" : blocos.length + " contratos pedem atenção"),
    texto: ["Estes contratos têm prazos chegando, do mais urgente para o menos urgente:", "",
      ...blocos.sort((a, b) => a.urgencia - b.urgencia).flatMap(b => [...b.linhas, ""]),
      "Você recebe este aviso por ser responsável pelo contrato ou estar na lista de aviso dele."].join("\n"),
  }));
  return { renovados, alertas, mensagens };
}

async function rodarAlertas(quando: Date): Promise<ResultadoAlertas> {
  const hoje = hojeEm(new Date(quando));
  const r = await DBOS.runStep(() => verificarContratos(ctx!, hoje), { name: "verificar" });
  for (const m of r.mensagens) await agendarEmail(m);
  return { hoje, renovados: r.renovados, alertas: r.alertas, emails: r.mensagens.length };
}

const fluxoAlertas = DBOS.registerWorkflow(rodarAlertas, { name: "alertas-contratos" });
const fluxoAgendado: ScheduledWorkflowFn = DBOS.registerWorkflow(async (quando: Date, _contexto: unknown) => { await rodarAlertas(quando); },
  { name: "alertas-contratos-agenda" });

export const agendarAlertas = () => DBOS.applySchedules([{
  scheduleName: agendaAlertas, workflowFn: fluxoAgendado, schedule: "0 7 * * *", cronTimezone: "America/Sao_Paulo",
}]);

export async function verificarAgora(quando = new Date()) {
  const tarefa = await DBOS.startWorkflow(fluxoAlertas)(quando);
  return tarefa.getResult();
}
