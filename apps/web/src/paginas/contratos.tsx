import { useDeferredValue, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { BellRing, FileText, Plus, RefreshCw, Search, TrendingUp, X } from "lucide-react";
import { naturezas, nomesPeriodicidades, nomesSituacoes, situacoes, type Cliente, type ContratoResumo } from "@codenity/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Alternador, Cabecalho, Carregando, dataCurta, Erro, moeda, quando } from "@/components/comum";
import { FormContrato, Natureza, SituacaoContrato } from "@/components/contratos";
import { Tabela } from "@/components/tabela";
import { useConsulta } from "@/lib/api";
import { Pode } from "@/lib/sessao";

const colunas: ColumnDef<ContratoResumo>[] = [
  { accessorKey: "numero", header: "Contrato", cell: ({ row }) => <div className="flex min-w-0 items-center gap-3">
    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-marca-escura"><FileText className="size-4" /></span>
    <div className="grid min-w-0 max-w-80">
      <Link to="/contratos/$id" params={{ id: row.original.id }} className="font-bold text-foreground underline-offset-4 hover:underline">{row.original.numero}</Link>
      <span className="truncate text-xs text-muted-foreground" title={row.original.objeto}>{row.original.objeto}</span>
    </div>
  </div> },
  { accessorKey: "parteNome", header: "Parte", cell: ({ row }) => <div className="grid gap-0.5"><span className="font-medium">{row.original.parteNome}</span><Natureza natureza={row.original.natureza} /></div> },
  { accessorKey: "fim", header: "Fim", cell: ({ row }) => <div className="grid gap-0.5">
    <span className="font-medium tabular-nums">{dataCurta(row.original.fim)}</span>
    {row.original.etapa === "vigente" && <span className="text-xs text-muted-foreground">{quando(row.original.prazos.diasParaFim)}</span>}
  </div> },
  { accessorKey: "valor", header: "Valor", cell: ({ row }) => <div className="grid gap-0.5 whitespace-nowrap">
    <span className="font-bold tabular-nums">{moeda(row.original.valor)}</span><span className="text-xs text-muted-foreground">{nomesPeriodicidades[row.original.periodicidade]}</span>
  </div> },
  { id: "situacao", accessorFn: c => nomesSituacoes[c.prazos.situacao], header: "Situação", cell: ({ row }) => <SituacaoContrato situacao={row.original.prazos.situacao} /> },
  { id: "sinais", header: "", enableSorting: false, cell: ({ row }) => {
    const p = row.original.prazos;
    return <div className="flex justify-end gap-1.5">
      {row.original.renovacaoAutomatica && <span title="Renovação automática" className="grid size-7 place-items-center rounded-lg bg-muted text-muted-foreground"><RefreshCw className="size-3.5" /></span>}
      {p.diasParaAviso !== null && p.diasParaAviso >= 0 && p.diasParaAviso <= 30 && <span title={"Prazo do aviso prévio " + quando(p.diasParaAviso)} className="grid size-7 place-items-center rounded-lg bg-amber-100 text-amber-700"><BellRing className="size-3.5" /></span>}
      {p.reajustePendente && <span title="Reajuste pendente" className="grid size-7 place-items-center rounded-lg bg-amber-100 text-amber-700"><TrendingUp className="size-3.5" /></span>}
    </div>;
  } },
];

export function Contratos() {
  const [arquivados, setArquivados] = useState(false);
  const [busca, setBusca] = useState("");
  const [natureza, setNatureza] = useState("");
  const inicial = useSearch({ from: "/contratos" });
  const [situacao, setSituacao] = useState(inicial.situacao ?? "");
  const [vence, setVence] = useState(inicial.vence ?? "");
  const [parte, setParte] = useState("");
  const [novo, setNovo] = useState(false);
  const navegar = useNavigate();
  const q = useDeferredValue(busca.trim());
  const filtros = new URLSearchParams(Object.entries({ arquivados: arquivados ? "true" : "", q, natureza, situacao, vence, parte }).filter(([, v]) => v)).toString();
  const lista = useConsulta<ContratoResumo[]>("contratos" + (filtros ? "?" + filtros : ""), true, true);
  const partes = useConsulta<Cliente[]>("clientes");
  const filtrando = Boolean(busca || natureza || situacao || vence || parte);
  const limpar = () => { setBusca(""); setNatureza(""); setSituacao(""); setVence(""); setParte(""); };

  const ferramentas = <>
    <label className="relative w-full lg:w-auto lg:min-w-56 lg:flex-1">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input className="pl-9" placeholder="Buscar contratos" title="Busca por número, objeto, parte ou centro de custo" aria-label="Buscar contratos" value={busca} onChange={e => setBusca(e.target.value)} />
    </label>
    <NativeSelect aria-label="Natureza" value={natureza} onChange={e => setNatureza(e.target.value)}>
      <NativeSelectOption value="">Receita e despesa</NativeSelectOption>
      {naturezas.map(n => <NativeSelectOption key={n} value={n}>{n === "receita" ? "Receita" : "Despesa"}</NativeSelectOption>)}
    </NativeSelect>
    <NativeSelect aria-label="Situação" value={situacao} onChange={e => setSituacao(e.target.value)}>
      <NativeSelectOption value="">Todas as situações</NativeSelectOption>
      {situacoes.map(s => <NativeSelectOption key={s} value={s}>{nomesSituacoes[s]}</NativeSelectOption>)}
    </NativeSelect>
    <NativeSelect aria-label="Vence em" value={vence} onChange={e => setVence(e.target.value)}>
      <NativeSelectOption value="">Qualquer fim</NativeSelectOption>
      {["30", "60", "90"].map(d => <NativeSelectOption key={d} value={d}>Vence em até {d} dias</NativeSelectOption>)}
    </NativeSelect>
    <NativeSelect aria-label="Cliente ou fornecedor" className="w-52" value={parte} onChange={e => setParte(e.target.value)}>
      <NativeSelectOption value="">Todas as partes</NativeSelectOption>
      {partes.data?.map(p => <NativeSelectOption key={p.id} value={p.id}>{p.nome}</NativeSelectOption>)}
    </NativeSelect>
    {filtrando && <Button variant="ghost" onClick={limpar}><X />Limpar</Button>}
  </>;

  return <>
    <Cabecalho icone={FileText} titulo="Contratos" descricao="Contratos com clientes (receita) e com fornecedores (despesa). Nada é apagado: arquivar só esconde."
      acoes={<>
        <Alternador rotulo="Mostrar" valor={arquivados ? "arquivados" : "ativos"} mudar={v => setArquivados(v === "arquivados")}
          opcoes={[{ valor: "ativos", rotulo: "Ativos" }, { valor: "arquivados", rotulo: "Arquivados" }]} />
        <Pode permissao="contratos.editar"><Button onClick={() => setNovo(true)}><Plus />Novo contrato</Button></Pode>
      </>} />
    <Erro erro={lista.error} />
    {lista.isPending ? <Carregando />
      : <Tabela dados={lista.data ?? []} colunas={colunas} ferramentas={ferramentas} iconeVazio={FileText}
        aoClicar={c => void navegar({ to: "/contratos/$id", params: { id: c.id } })}
        vazio={arquivados ? "Nenhum contrato arquivado" : filtrando ? "Nenhum contrato encontrado" : "Nenhum contrato ainda"}
        textoVazio={arquivados ? undefined : filtrando ? "Ajuste ou limpe os filtros para ver mais." : "Cadastre o primeiro contrato para acompanhar prazos, valores e reajustes."} />}
    {novo && <FormContrato fechar={() => setNovo(false)} aoSalvar={c => void navegar({ to: "/contratos/$id", params: { id: c.id } })} />}
  </>;
}
