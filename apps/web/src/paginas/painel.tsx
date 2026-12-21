import type { ReactNode } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, BellRing, Building2, CalendarClock, CalendarDays, CircleAlert, FileCheck2, FileText, Hourglass, KeyRound, TrendingUp, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { nomesAlertas, type Compromisso, type Painel as DadosPainel } from "@codenity/shared";
import { Button } from "@/components/ui/button";
import { dataCurta, Erro, Esqueleto, Etiqueta, maiuscula, moeda, quando, type Tom } from "@/components/comum";
import { Natureza } from "@/components/contratos";
import { Tabela } from "@/components/tabela";
import { useAcao, useConsulta } from "@/lib/api";
import { Pode, usePessoa, usePode } from "@/lib/sessao";
import { cn } from "@/lib/utils";

type Resultado = { hoje: string; renovados: string[]; alertas: number; emails: number };
type Destino = { situacao?: string; vence?: string };

const saudacao = () => { const h = new Date().getHours(); return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"; };

function Destaque({ titulo, texto, acoes, lado }: { titulo: string; texto: string; acoes: ReactNode; lado?: ReactNode }) {
  return <section className="destaque-escuro entrar-sobe grid gap-8 rounded-3xl p-6 shadow-elevado sm:p-8 lg:grid-cols-[1fr_auto] lg:items-end">
    <div className="grid gap-3">
      <span className="flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-white/70 backdrop-blur">
        <CalendarDays className="size-3.5 text-marca" />{maiuscula(new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}
      </span>
      <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{titulo}</h1>
      <p className="max-w-xl text-[0.95rem] leading-relaxed text-white/65">{texto}</p>
      <div className="mt-2 flex flex-wrap gap-2">{acoes}</div>
    </div>
    {lado}
  </section>;
}

const botaoClaro = "border-white/15 bg-white/5 text-white shadow-none hover:border-white/25 hover:bg-white/10 hover:text-white";

function Financeiro({ receita, despesa }: { receita: number; despesa: number }) {
  const total = receita + despesa;
  const parte = total ? Math.round(receita / total * 100) : 50;
  const saldo = receita - despesa;
  return <div className="grid w-full gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur lg:w-[400px]">
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-xs font-semibold tracking-wider text-white/50 uppercase">Resultado por mês</span>
      <span className={cn("text-2xl font-extrabold tabular-nums", saldo < 0 ? "text-rose-300" : "text-marca")}>{moeda(saldo)}</span>
    </div>
    <div className="flex h-2 overflow-hidden rounded-full bg-white/10">
      {total > 0 && <><div className="bg-marca" style={{ width: parte + "%" }} /><div className="bg-rose-400/80" style={{ width: 100 - parte + "%" }} /></>}
    </div>
    <div className="grid grid-cols-2 gap-4 text-sm">
      <div className="grid gap-0.5"><span className="flex items-center gap-1.5 text-xs text-white/50"><i className="size-2 rounded-full bg-marca" />Receita</span><b className="tabular-nums">{moeda(receita)}</b></div>
      <div className="grid gap-0.5"><span className="flex items-center gap-1.5 text-xs text-white/50"><i className="size-2 rounded-full bg-rose-400" />Despesa</span><b className="tabular-nums">{moeda(despesa)}</b></div>
    </div>
  </div>;
}

const coresIcone: Record<"neutro" | "atencao" | "perigo", string> = {
  neutro: "bg-accent text-marca-escura",
  atencao: "bg-amber-100 text-amber-700",
  perigo: "bg-red-100 text-red-700",
};

function Indicador({ titulo, valor, detalhe, icone: Icone, estado = "neutro", para, extra }: {
  titulo: string; valor: ReactNode; detalhe?: string; icone: LucideIcon; estado?: "neutro" | "atencao" | "perigo"; para?: Destino; extra?: ReactNode;
}) {
  const conteudo = <div className={cn("group relative flex h-full flex-col gap-4 overflow-hidden rounded-2xl border bg-card p-5 shadow-cartao transition",
    para && "hover:-translate-y-0.5 hover:border-marca/40 hover:shadow-elevado",
    estado === "atencao" && "border-amber-200 bg-gradient-to-br from-amber-50/80 to-card", estado === "perigo" && "border-red-200 bg-gradient-to-br from-red-50/80 to-card")}>
    <div className="flex items-start justify-between gap-3">
      <span className={cn("grid size-10 place-items-center rounded-xl", coresIcone[estado])}><Icone className="size-5" /></span>
      {para && <ArrowUpRight className="size-4 text-muted-foreground/60 transition group-hover:text-marca-escura" />}
    </div>
    <div className="grid gap-1">
      <span className="text-sm font-medium text-muted-foreground">{titulo}</span>
      <span className="text-3xl font-extrabold tracking-tight tabular-nums">{valor}</span>
      {detalhe && <span className="text-xs text-muted-foreground">{detalhe}</span>}
    </div>
    {extra}
  </div>;
  return para ? <Link to="/contratos" search={para} className="rounded-2xl focus-visible:ring-4 focus-visible:ring-ring/30 focus-visible:outline-none">{conteudo}</Link> : conteudo;
}

const tomPrazo = (dias: number): Tom => dias < 0 ? "vermelho" : dias <= 7 ? "ambar" : dias <= 30 ? "azul" : "cinza";

const colunas: ColumnDef<Compromisso>[] = [
  { accessorKey: "data", header: "Data", cell: ({ row }) => <div className="grid"><span className="font-semibold tabular-nums">{dataCurta(row.original.data)}</span></div> },
  { accessorKey: "dias", header: "Quando", cell: ({ row }) => <Etiqueta tom={tomPrazo(row.original.dias)}>{quando(row.original.dias)}</Etiqueta> },
  { accessorKey: "tipo", header: "O quê", cell: ({ row }) => {
    const c = row.original;
    const texto = c.tipo === "vencimento" ? (c.dias < 0 ? "Vencido sem renovação" : c.renovacaoAutomatica ? "Renovação automática" : nomesAlertas.vencimento)
      : c.tipo === "reajuste" && c.dias < 0 ? "Reajuste pendente" : c.tipo === "garantia" && c.dias < 0 ? "Garantia vencida" : nomesAlertas[c.tipo];
    return <span className="font-medium">{texto}</span>;
  } },
  { accessorKey: "numero", header: "Contrato", cell: ({ row }) => <Link to="/contratos/$id" params={{ id: row.original.contrato }} className="font-semibold text-marca-escura underline-offset-4 hover:underline">{row.original.numero}</Link> },
  { accessorKey: "parteNome", header: "Cliente ou fornecedor", cell: ({ row }) => <span className="text-muted-foreground">{row.original.parteNome}</span> },
  { accessorKey: "natureza", header: "Natureza", cell: ({ row }) => <Natureza natureza={row.original.natureza} /> },
];

function Agenda({ compromissos }: { compromissos: Compromisso[] }) {
  const verificar = useAcao<Resultado>("contratos/alertas");
  const navegar = useNavigate();
  return <section className="grid gap-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="grid gap-1"><h2 className="flex items-center gap-2 text-lg font-bold tracking-tight"><CalendarClock className="size-5 text-marca-escura" />Próximos 90 dias</h2>
        <p className="text-sm text-muted-foreground">Fim de vigência, prazo de aviso prévio, data-base de reajuste e vencimento de garantia.</p></div>
      <Pode permissao="contratos.alertas"><Button variant="outline" disabled={verificar.isPending} onClick={() => verificar.mutate(undefined, {
        onSuccess: r => toast.success(r.alertas + " alerta(s) novo(s), " + r.emails + " e-mail(s) na fila" + (r.renovados.length ? ", renovados: " + r.renovados.join(", ") : "") + "."),
      })}><BellRing />{verificar.isPending ? "Enviando…" : "Enviar alertas agora"}</Button></Pode>
    </div>
    <Erro erro={verificar.error} />
    <Tabela dados={compromissos} colunas={colunas} iconeVazio={CalendarClock} vazio="Nada vence nos próximos 90 dias" textoVazio="Quando algum prazo se aproximar, ele aparece aqui."
      aoClicar={c => void navegar({ to: "/contratos/$id", params: { id: c.contrato } })} />
  </section>;
}

function EsqueletoPainel() {
  return <div className="grid gap-6" aria-busy="true" aria-label="Carregando">
    <Esqueleto className="h-60 rounded-3xl" />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Esqueleto key={i} className="h-40 rounded-2xl" />)}</div>
  </div>;
}

function Painel({ nome }: { nome: string }) {
  const painel = useConsulta<DadosPainel>("contratos/painel");
  if (painel.isPending) return <EsqueletoPainel />;
  if (!painel.data) return <Erro erro={painel.error} />;
  const p = painel.data;
  const atencao = p.vencem[30] + p.avisos30 + p.reajustesPendentes + p.vencidos;
  return <div className="grid gap-8">
    <Destaque titulo={saudacao() + ", " + nome + "!"}
      texto={atencao ? "Há " + atencao + " ponto(s) pedindo atenção nos seus contratos. Os destaques abaixo mostram onde agir primeiro." : "Tudo em dia por aqui. Nenhum prazo crítico nos próximos 30 dias."}
      acoes={<>
        <Button render={<Link to="/contratos" />}><FileText />Ver contratos</Button>
        <Button variant="outline" className={botaoClaro} render={<Link to="/clientes" />}><Building2 />Clientes e fornecedores</Button>
      </>}
      lado={<Financeiro receita={p.receitaMensal} despesa={p.despesaMensal} />} />

    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <Indicador titulo="Contratos vigentes" valor={p.vigentes} icone={FileCheck2} para={{}} detalhe="Inclui os a vencer e os vencidos" />
      <Indicador titulo="Em aprovação" valor={p.emAprovacao} icone={Hourglass} para={{ situacao: "em-aprovacao" }} detalhe="Aguardando uma segunda pessoa aprovar" />
      <Indicador titulo="Vencem em até 90 dias" valor={p.vencem[90]} icone={CalendarClock} estado={p.vencem[30] > 0 ? "atencao" : "neutro"} para={{ vence: "90" }}
        extra={<div className="mt-auto grid grid-cols-3 gap-2 text-center text-xs">
          {([30, 60, 90] as const).map(d => <div key={d} className="rounded-lg bg-muted/70 px-2 py-1.5"><b className="block text-sm tabular-nums">{p.vencem[d]}</b><span className="text-muted-foreground">{d} dias</span></div>)}
        </div>} />
      <Indicador titulo="Avisos prévios em 30 dias" valor={p.avisos30} icone={BellRing} estado={p.avisos30 > 0 ? "atencao" : "neutro"} detalhe="Última data para avisar a outra parte" />
      <Indicador titulo="Reajustes pendentes" valor={p.reajustesPendentes} icone={TrendingUp} estado={p.reajustesPendentes > 0 ? "atencao" : "neutro"} detalhe="A data-base já chegou" />
      <Indicador titulo="Vencidos sem renovação" valor={p.vencidos} icone={CircleAlert} estado={p.vencidos > 0 ? "perigo" : "neutro"} para={{ situacao: "vencido" }} detalhe="Precisam de aditivo ou encerramento" />
    </section>

    <Agenda compromissos={p.compromissos} />
  </div>;
}

export function Inicio() {
  const eu = usePessoa();
  const contratos = usePode("contratos.ver");
  const nome = eu.nome.split(" ")[0]!;
  if (contratos) return <Painel nome={nome} />;
  return <Destaque titulo={saudacao() + ", " + nome + "!"} texto="Bem-vindo ao Alicerce. Use o menu para chegar ao que precisa."
    acoes={<Button render={<Link to="/conta" />}><KeyRound />Minha conta<ArrowRight /></Button>} />;
}
