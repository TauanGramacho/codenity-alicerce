import { describe, expect, test } from "bun:test";
import {
  alertasDevidos, contrato, dataValida, diasEntre, frase, hojeEm, limiteDoAviso, papelAceito, prazos, reajustar, renovarAte, situacao,
  somarDias, somarMeses, valorMensal, variacao, type TermosContrato,
} from "../src";

const base: TermosContrato = {
  etapa: "vigente", fim: "2027-03-31", avisoPrevio: 60, renovacaoAutomatica: true,
  indice: "IPCA", dataBaseReajuste: "2027-01-01", garantia: "nenhuma", vencimentoGarantia: "",
};

describe("datas", () => {
  test("RN-01 confere datas no formato AAAA-MM-DD e recusa datas que não existem", () => {
    expect(dataValida("2026-02-28")).toBe(true);
    expect(dataValida("2026-02-30")).toBe(false);
    expect(dataValida("28/02/2026")).toBe(false);
  });

  test("soma dias e meses respeitando o fim do mês e anos bissextos", () => {
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(diasEntre("2026-01-01", "2026-12-31")).toBe(364);
    expect(somarMeses("2026-01-31", 1)).toBe("2026-02-28");
    expect(somarMeses("2027-02-28", 12)).toBe("2028-02-28");
    expect(somarMeses("2028-02-29", 12)).toBe("2029-02-28");
    expect(somarMeses("2026-12-31", 12)).toBe("2027-12-31");
  });

  test("hoje é calculado no fuso de Brasília", () => {
    expect(hojeEm(new Date("2026-12-10T02:00:00Z"))).toBe("2026-12-09");
    expect(hojeEm(new Date("2026-12-10T04:00:00Z"))).toBe("2026-12-10");
  });
});

describe("situação e prazos", () => {
  test("RN-02 situação derivada: vigente, a vencer em até 90 dias e vencido", () => {
    expect(situacao(base, "2026-12-01")).toBe("vigente");
    expect(situacao(base, "2027-01-01")).toBe("a-vencer");
    expect(situacao(base, "2027-03-31")).toBe("a-vencer");
    expect(situacao(base, "2027-04-01")).toBe("vencido");
    expect(situacao({ ...base, etapa: "rascunho" }, "2027-04-01")).toBe("rascunho");
  });

  test("RN-03 o limite do aviso prévio é o fim menos os dias de aviso", () => {
    expect(limiteDoAviso(base)).toBe("2027-01-30");
    expect(limiteDoAviso({ ...base, avisoPrevio: 0 })).toBe("");
    const p = prazos(base, "2027-01-01");
    expect(p).toMatchObject({ limiteAviso: "2027-01-30", diasParaAviso: 29, diasParaFim: 89, reajustePendente: true, diasParaReajuste: 0 });
  });

  test("RN-04 reajuste pendente só quando há índice e a data-base chegou", () => {
    expect(prazos(base, "2026-12-31").reajustePendente).toBe(false);
    expect(prazos({ ...base, indice: "nenhum" }, "2027-02-01").reajustePendente).toBe(false);
  });
});

describe("alertas", () => {
  test("RN-05 cada prazo avisa no menor marco alcançado, uma única vez por marco", () => {
    const a = alertasDevidos(base, "2027-01-02");
    expect(a.find(x => x.tipo === "vencimento")).toEqual({ tipo: "vencimento", data: "2027-03-31", dias: 88, marco: 90 });
    expect(a.find(x => x.tipo === "aviso")).toEqual({ tipo: "aviso", data: "2027-01-30", dias: 28, marco: 30 });
    expect(a.find(x => x.tipo === "reajuste")).toBeUndefined();
    expect(alertasDevidos(base, "2026-10-01")).toEqual([]);
    expect(alertasDevidos(base, "2027-01-30").find(x => x.tipo === "aviso")?.marco).toBe(0);
    expect(alertasDevidos(base, "2027-01-31").find(x => x.tipo === "aviso")).toBeUndefined();
  });

  test("contratos fora da vigência não geram alertas", () => {
    expect(alertasDevidos({ ...base, etapa: "encerrado" }, "2027-03-30")).toEqual([]);
  });

  test("garantia com vencimento gera alerta", () => {
    const g = alertasDevidos({ ...base, garantia: "seguro", vencimentoGarantia: "2027-01-10" }, "2027-01-03");
    expect(g.find(x => x.tipo === "garantia")).toMatchObject({ dias: 7, marco: 7 });
  });

  test("a frase do alerta diz se a renovação é automática", () => {
    expect(frase({ tipo: "vencimento", data: "2027-03-31", dias: 30, marco: 30 }, true)).toBe("Renova automaticamente em 30 dias (31/03/2027).");
    expect(frase({ tipo: "vencimento", data: "2027-03-31", dias: 1, marco: 1 }, false)).toBe("A vigência termina amanhã (31/03/2027).");
  });
});

describe("valores", () => {
  test("RN-06 reajuste arredonda para centavos e aceita índice negativo", () => {
    expect(reajustar(1000, 4.5)).toBe(1045);
    expect(reajustar(1234.56, 3.71)).toBe(1280.36);
    expect(reajustar(1000, -1.2)).toBe(988);
  });

  test("RN-07 variação de aditivo e valor mensal equivalente", () => {
    expect(variacao(1000, 1250)).toBe(25);
    expect(variacao(0, 100)).toBe(0);
    expect(valorMensal(1200, "anual")).toBe(100);
    expect(valorMensal(5000, "unico")).toBe(0);
  });

  test("RN-08 renovação automática estende de período em período até passar de hoje", () => {
    expect(renovarAte("2026-12-31", 12, "2027-01-05")).toBe("2027-12-31");
    expect(renovarAte("2025-06-30", 6, "2026-12-09")).toBe("2026-12-30");
  });
});

describe("validação", () => {
  const valido = {
    numero: "001/2026", objeto: "Suporte", natureza: "receita", parte: crypto.randomUUID(), responsavel: "a@b.com",
    inicio: "2026-01-01", fim: "2026-12-31", valor: 1000,
  };

  test("RN-09 fim antes do início, índice sem data-base e garantia sem vencimento são recusados", () => {
    expect(contrato.safeParse(valido).success).toBe(true);
    expect(contrato.safeParse({ ...valido, fim: "2025-12-31" }).error?.issues[0]?.path).toEqual(["fim"]);
    expect(contrato.safeParse({ ...valido, indice: "IGP-M" }).error?.issues[0]?.path).toEqual(["dataBaseReajuste"]);
    expect(contrato.safeParse({ ...valido, garantia: "caucao" }).error?.issues[0]?.path).toEqual(["vencimentoGarantia"]);
    expect(contrato.safeParse({ ...valido, valor: -1 }).success).toBe(false);
  });

  test("RN-10 natureza combina com o papel do cadastro", () => {
    expect(papelAceito("receita", "cliente")).toBe(true);
    expect(papelAceito("receita", undefined)).toBe(true);
    expect(papelAceito("despesa", "cliente")).toBe(false);
    expect(papelAceito("despesa", "ambos")).toBe(true);
  });
});
