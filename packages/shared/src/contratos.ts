export const papeis = ["cliente", "fornecedor", "ambos"] as const;
export type Papel = (typeof papeis)[number];
export const nomesPapeis: Record<Papel, string> = { cliente: "Cliente", fornecedor: "Fornecedor", ambos: "Cliente e fornecedor" };

export const naturezas = ["receita", "despesa"] as const;
export type Natureza = (typeof naturezas)[number];
export const nomesNaturezas: Record<Natureza, string> = { receita: "Receita (com cliente)", despesa: "Despesa (com fornecedor)" };
export const papelAceito = (natureza: Natureza, papel: Papel | undefined) =>
  (papel ?? "cliente") === "ambos" || (papel ?? "cliente") === (natureza === "receita" ? "cliente" : "fornecedor");

export const categorias = ["servico", "fornecimento", "locacao", "software", "consultoria", "outro"] as const;
export type Categoria = (typeof categorias)[number];
export const nomesCategorias: Record<Categoria, string> = {
  servico: "Prestação de serviço", fornecimento: "Fornecimento", locacao: "Locação", software: "Licença de software", consultoria: "Consultoria", outro: "Outro",
};

export const periodicidades = ["mensal", "anual", "unico"] as const;
export type Periodicidade = (typeof periodicidades)[number];
export const nomesPeriodicidades: Record<Periodicidade, string> = { mensal: "por mês", anual: "por ano", unico: "valor único" };

export const indices = ["nenhum", "IPCA", "IGP-M", "INPC", "outro"] as const;
export type Indice = (typeof indices)[number];
export const nomesIndices: Record<Indice, string> = { nenhum: "Sem reajuste", IPCA: "IPCA", "IGP-M": "IGP-M", INPC: "INPC", outro: "Outro índice" };

export const garantias = ["nenhuma", "caucao", "seguro", "fianca"] as const;
export type Garantia = (typeof garantias)[number];
export const nomesGarantias: Record<Garantia, string> = { nenhuma: "Sem garantia", caucao: "Caução em dinheiro", seguro: "Seguro-garantia", fianca: "Fiança bancária" };

export const etapas = ["rascunho", "em-aprovacao", "vigente", "encerrado", "rescindido"] as const;
export type Etapa = (typeof etapas)[number];
export const situacoes = ["rascunho", "em-aprovacao", "vigente", "a-vencer", "vencido", "encerrado", "rescindido"] as const;
export type Situacao = (typeof situacoes)[number];
export const nomesSituacoes: Record<Situacao, string> = {
  rascunho: "Rascunho", "em-aprovacao": "Em aprovação", vigente: "Vigente", "a-vencer": "A vencer", vencido: "Vencido", encerrado: "Encerrado", rescindido: "Rescindido",
};

export const tiposAnexo = ["contrato", "aditivo", "garantia", "outro"] as const;
export type TipoAnexo = (typeof tiposAnexo)[number];
export const nomesTiposAnexo: Record<TipoAnexo, string> = { contrato: "Contrato assinado", aditivo: "Termo aditivo", garantia: "Garantia", outro: "Outro documento" };

export const tiposAlerta = ["vencimento", "aviso", "reajuste", "garantia"] as const;
export type TipoAlerta = (typeof tiposAlerta)[number];
export const nomesAlertas: Record<TipoAlerta, string> = {
  vencimento: "Fim da vigência", aviso: "Prazo do aviso prévio", reajuste: "Data-base do reajuste", garantia: "Vencimento da garantia",
};
export const marcos: Record<TipoAlerta, readonly number[]> = {
  vencimento: [0, 1, 7, 15, 30, 60, 90],
  aviso: [0, 1, 3, 7, 15, 30],
  reajuste: [0, 7, 30],
  garantia: [0, 7, 30],
};
export const janelaAVencer = 90;
export const limiteAcrescimo = 25;
export const limiteAnexo = 10 * 1024 * 1024;

const umDia = 86_400_000;
const emMs = (data: string) => Date.parse(data + "T00:00:00Z");
const paraData = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const dataValida = (data: string) => /^\d{4}-\d{2}-\d{2}$/.test(data) && !Number.isNaN(emMs(data)) && paraData(emMs(data)) === data;
export const diasEntre = (de: string, ate: string) => Math.round((emMs(ate) - emMs(de)) / umDia);
export const somarDias = (data: string, dias: number) => paraData(emMs(data) + dias * umDia);

export function somarMeses(data: string, meses: number) {
  const [ano = 0, mes = 1, dia = 1] = data.split("-").map(Number);
  const ultimoDia = new Date(Date.UTC(ano, mes - 1 + meses + 1, 0)).getUTCDate();
  return paraData(Date.UTC(ano, mes - 1 + meses, Math.min(dia, ultimoDia)));
}

export const hojeEm = (agora = new Date(), fuso = "America/Sao_Paulo") => agora.toLocaleDateString("en-CA", { timeZone: fuso });

export const reajustar = (valor: number, percentual: number) => Math.round(valor * (100 + percentual)) / 100;
export const variacao = (antes: number, depois: number) => antes > 0 ? Math.round((depois - antes) / antes * 10_000) / 100 : 0;
export const valorMensal = (valor: number, periodicidade: Periodicidade) =>
  periodicidade === "mensal" ? valor : periodicidade === "anual" ? Math.round(valor / 12 * 100) / 100 : 0;

export type TermosContrato = {
  etapa: Etapa; fim: string; avisoPrevio: number; renovacaoAutomatica: boolean;
  indice: Indice; dataBaseReajuste: string; garantia: Garantia; vencimentoGarantia: string;
};

export type Prazos = {
  situacao: Situacao;
  diasParaFim: number;
  limiteAviso: string;
  diasParaAviso: number | null;
  diasParaReajuste: number | null;
  reajustePendente: boolean;
  diasParaGarantia: number | null;
};

export function situacao(c: Pick<TermosContrato, "etapa" | "fim">, hoje: string): Situacao {
  if (c.etapa !== "vigente") return c.etapa;
  const dias = diasEntre(hoje, c.fim);
  return dias < 0 ? "vencido" : dias <= janelaAVencer ? "a-vencer" : "vigente";
}

export const limiteDoAviso = (c: Pick<TermosContrato, "fim" | "avisoPrevio">) => c.avisoPrevio > 0 ? somarDias(c.fim, -c.avisoPrevio) : "";
const temReajuste = (c: Pick<TermosContrato, "indice" | "dataBaseReajuste">) => c.indice !== "nenhum" && Boolean(c.dataBaseReajuste);
const temGarantia = (c: Pick<TermosContrato, "garantia" | "vencimentoGarantia">) => c.garantia !== "nenhuma" && Boolean(c.vencimentoGarantia);

export function prazos(c: TermosContrato, hoje: string): Prazos {
  const limiteAviso = limiteDoAviso(c);
  const diasParaReajuste = temReajuste(c) ? diasEntre(hoje, c.dataBaseReajuste) : null;
  return {
    situacao: situacao(c, hoje),
    diasParaFim: diasEntre(hoje, c.fim),
    limiteAviso,
    diasParaAviso: limiteAviso ? diasEntre(hoje, limiteAviso) : null,
    diasParaReajuste,
    reajustePendente: c.etapa === "vigente" && diasParaReajuste !== null && diasParaReajuste <= 0,
    diasParaGarantia: temGarantia(c) ? diasEntre(hoje, c.vencimentoGarantia) : null,
  };
}

export type Alerta = { tipo: TipoAlerta; data: string; dias: number; marco: number };

export function datasDeAlerta(c: TermosContrato): Partial<Record<TipoAlerta, string>> {
  if (c.etapa !== "vigente") return {};
  return {
    vencimento: c.fim,
    ...(limiteDoAviso(c) && { aviso: limiteDoAviso(c) }),
    ...(temReajuste(c) && { reajuste: c.dataBaseReajuste }),
    ...(temGarantia(c) && { garantia: c.vencimentoGarantia }),
  };
}

export function alertasDevidos(c: TermosContrato, hoje: string): Alerta[] {
  return Object.entries(datasDeAlerta(c)).flatMap(([tipo, data]) => {
    const dias = diasEntre(hoje, data);
    const marco = marcos[tipo as TipoAlerta].find(m => dias <= m);
    return dias < 0 || marco === undefined ? [] : [{ tipo: tipo as TipoAlerta, data, dias, marco }];
  });
}

export function renovarAte(fim: string, meses: number, hoje: string) {
  let novo = fim;
  while (novo < hoje) novo = somarMeses(novo, meses);
  return novo;
}

export function frase(a: Alerta, renovacaoAutomatica: boolean) {
  const quando = a.dias === 0 ? "hoje" : a.dias === 1 ? "amanhã" : "em " + a.dias + " dias";
  const data = a.data.split("-").reverse().join("/");
  switch (a.tipo) {
    case "vencimento": return renovacaoAutomatica ? "Renova automaticamente " + quando + " (" + data + ")." : "A vigência termina " + quando + " (" + data + ").";
    case "aviso": return "O prazo para avisar a outra parte (rescindir ou não renovar) termina " + quando + " (" + data + ").";
    case "reajuste": return a.dias === 0 ? "Chegou a data-base do reajuste (" + data + ")." : "A data-base do reajuste chega " + quando + " (" + data + ").";
    case "garantia": return "A garantia vence " + quando + " (" + data + ").";
  }
}
