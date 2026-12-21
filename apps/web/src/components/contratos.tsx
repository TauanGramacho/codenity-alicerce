import { useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Banknote, CalendarRange, FileText, ShieldCheck, UserCog, type LucideIcon } from "lucide-react";
import {
  categorias, garantias, indices, naturezas, nomesCategorias, nomesGarantias, nomesIndices, nomesNaturezas, nomesPeriodicidades, nomesSituacoes,
  papelAceito, periodicidades, type Cliente, type ContratoResumo, type Natureza, type Pessoa, type Situacao,
} from "@codenity/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Campo, Erro, Etiqueta, type Tom } from "@/components/comum";
import { lerFormulario, useAcao, useConsulta } from "@/lib/api";
import { cn } from "@/lib/utils";

const tonsSituacao: Record<Situacao, Tom> = {
  rascunho: "cinza",
  "em-aprovacao": "azul",
  vigente: "verde",
  "a-vencer": "ambar",
  vencido: "vermelho",
  encerrado: "cinza",
  rescindido: "roxo",
};

export function SituacaoContrato({ situacao }: { situacao: Situacao }) {
  return <Etiqueta tom={tonsSituacao[situacao]}>{nomesSituacoes[situacao]}</Etiqueta>;
}

export function Natureza({ natureza }: { natureza: Natureza }) {
  return natureza === "receita"
    ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><ArrowUpRight className="size-3.5" />Receita</span>
    : <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700"><ArrowDownRight className="size-3.5" />Despesa</span>;
}

export function Selecao({ opcoes, nomes, className, ...props }: { opcoes: readonly string[]; nomes?: Record<string, string> } & Omit<ComponentProps<"select">, "size">) {
  return <NativeSelect className={cn("w-full", className)} {...props}>
    {opcoes.map(o => <NativeSelectOption key={o} value={o}>{nomes?.[o] ?? o}</NativeSelectOption>)}
  </NativeSelect>;
}

export function Janela({ titulo, descricao, fechar, largo, children }: { titulo: string; descricao?: string; fechar: () => void; largo?: boolean; children: ReactNode }) {
  return <Dialog open onOpenChange={aberto => { if (!aberto) fechar(); }}>
    <DialogContent className={cn("max-h-[92svh] overflow-y-auto", largo ? "sm:max-w-3xl" : "sm:max-w-lg")}>
      <DialogHeader><DialogTitle>{titulo}</DialogTitle>{descricao && <DialogDescription>{descricao}</DialogDescription>}</DialogHeader>
      {children}
    </DialogContent>
  </Dialog>;
}

export function Rodape({ fechar, ocupado, rotulo = "Salvar", erro }: { fechar: () => void; ocupado: boolean; rotulo?: string; erro: unknown }) {
  return <>
    <Erro erro={erro} />
    <DialogFooter><Button type="button" variant="outline" onClick={fechar}>Cancelar</Button><Button type="submit" disabled={ocupado}>{rotulo}</Button></DialogFooter>
  </>;
}

function Grupo({ titulo, icone: Icone, children }: { titulo: string; icone: LucideIcon; children: ReactNode }) {
  return <fieldset className="grid gap-4 rounded-2xl border bg-muted/25 p-4 sm:p-5">
    <legend className="flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-[0.8rem] font-bold shadow-xs"><Icone className="size-3.5 text-marca-escura" />{titulo}</legend>
    {children}
  </fieldset>;
}

const numero = (v: unknown, padrao = 0) => v === "" || v === undefined ? padrao : Number(v);

function lerContrato(form: HTMLFormElement) {
  const d = lerFormulario(form);
  return {
    ...d,
    valor: numero(d.valor), valorGarantia: numero(d.valorGarantia), prazoRenovacao: numero(d.prazoRenovacao, 12), avisoPrevio: numero(d.avisoPrevio),
    avisar: String(d.avisar ?? "").split(/[\s,;]+/).filter(Boolean),
  };
}

export function FormContrato({ contrato, fechar, aoSalvar }: { contrato?: ContratoResumo; fechar: () => void; aoSalvar?: (c: ContratoResumo) => void }) {
  const salvar = useAcao<ContratoResumo, Record<string, unknown>>(contrato ? "contratos/" + contrato.id : "contratos", contrato ? "PUT" : "POST");
  const partes = useConsulta<(Cliente & { papel: NonNullable<Cliente["papel"]> })[]>("clientes");
  const pessoas = useConsulta<Pessoa[]>("usuarios");
  const [natureza, setNatureza] = useState<Natureza>(contrato?.natureza ?? "receita");
  const [indice, setIndice] = useState(contrato?.indice ?? "nenhum");
  const [garantia, setGarantia] = useState(contrato?.garantia ?? "nenhuma");
  const travado = contrato?.etapa === "vigente";
  const opcoesPartes = (partes.data ?? []).filter(p => papelAceito(natureza, p.papel) || p.id === contrato?.parte);
  const ativos = (pessoas.data ?? []).filter(p => p.ativo || p.email === contrato?.responsavel);

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    salvar.mutate({ ...lerContrato(e.currentTarget), ...(contrato && { versao: contrato.versao }) }, { onSuccess: c => { aoSalvar?.(c); fechar(); } });
  }

  return <Janela largo titulo={contrato ? "Editar contrato " + contrato.numero : "Novo contrato"} fechar={fechar}
    descricao={travado ? "Contrato vigente: só os dados de gestão mudam aqui. Prazo e valor mudam por termo aditivo ou reajuste, para ficar registrado." : "O contrato nasce como rascunho. Depois de anexar o PDF assinado, envie para aprovação."}>
    <form className="grid gap-4" onSubmit={enviar}>
      <Grupo titulo="Identificação" icone={FileText}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo rotulo="Número" id="numero"><Input id="numero" name="numero" defaultValue={contrato?.numero} required maxLength={40} autoFocus disabled={travado} placeholder="012/2026" /></Campo>
          <Campo rotulo="Natureza" id="natureza"><Selecao id="natureza" name="natureza" opcoes={naturezas} nomes={nomesNaturezas} value={natureza} disabled={travado}
            onChange={e => setNatureza(e.target.value as Natureza)} /></Campo>
          <Campo rotulo="Categoria" id="categoria"><Selecao id="categoria" name="categoria" opcoes={categorias} nomes={nomesCategorias} defaultValue={contrato?.categoria ?? "servico"} /></Campo>
        </div>
        <Campo rotulo={natureza === "receita" ? "Cliente" : "Fornecedor"} id="parte" dica={opcoesPartes.length ? undefined : "Cadastre a parte em Clientes e fornecedores, com o papel certo."}>
          <NativeSelect id="parte" name="parte" className="w-full" defaultValue={contrato?.parte} key={natureza + opcoesPartes.length} required disabled={travado}>
            <NativeSelectOption value="">Escolha…</NativeSelectOption>
            {opcoesPartes.map(p => <NativeSelectOption key={p.id} value={p.id}>{p.nome}{p.documento ? " · " + p.documento : ""}</NativeSelectOption>)}
          </NativeSelect>
        </Campo>
        <Campo rotulo="Objeto" id="objeto"><Textarea id="objeto" name="objeto" defaultValue={contrato?.objeto} required maxLength={300} disabled={travado} placeholder="O que é contratado, em uma frase." /></Campo>
      </Grupo>

      <Grupo titulo="Vigência e renovação" icone={CalendarRange}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Início" id="inicio"><Input id="inicio" name="inicio" type="date" defaultValue={contrato?.inicio} required disabled={travado} /></Campo>
          <Campo rotulo="Fim" id="fim"><Input id="fim" name="fim" type="date" defaultValue={contrato?.fim} required disabled={travado} /></Campo>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo rotulo="Aviso prévio (dias)" id="avisoPrevio" dica="Antecedência para avisar que não vai renovar ou que vai rescindir.">
            <Input id="avisoPrevio" name="avisoPrevio" type="number" min={0} max={365} defaultValue={contrato?.avisoPrevio ?? 30} disabled={travado} /></Campo>
          <Campo rotulo="Renova por (meses)" id="prazoRenovacao"><Input id="prazoRenovacao" name="prazoRenovacao" type="number" min={1} max={120} defaultValue={contrato?.prazoRenovacao ?? 12} disabled={travado} /></Campo>
          <label className="flex cursor-pointer items-center gap-2.5 self-end rounded-lg border bg-card px-3 py-2.5 text-sm font-medium shadow-xs"><input type="checkbox" name="renovacaoAutomatica" defaultChecked={contrato?.renovacaoAutomatica} disabled={travado} className="size-4 accent-marca" /> Renovação automática</label>
        </div>
      </Grupo>

      <Grupo titulo="Valor e reajuste" icone={Banknote}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Valor (R$)" id="valor"><Input id="valor" name="valor" type="number" min={0} step="0.01" defaultValue={contrato?.valor} required disabled={travado} /></Campo>
          <Campo rotulo="Periodicidade" id="periodicidade"><Selecao id="periodicidade" name="periodicidade" opcoes={periodicidades} nomes={nomesPeriodicidades} defaultValue={contrato?.periodicidade ?? "mensal"} disabled={travado} /></Campo>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Índice de reajuste" id="indice"><Selecao id="indice" name="indice" opcoes={indices} nomes={nomesIndices} value={indice} disabled={travado}
            onChange={e => setIndice(e.target.value as typeof indice)} /></Campo>
          <Campo rotulo="Data-base do reajuste" id="dataBaseReajuste" dica="Normalmente 12 meses depois do início ou da proposta.">
            <Input id="dataBaseReajuste" name="dataBaseReajuste" type="date" defaultValue={contrato?.dataBaseReajuste} required={indice !== "nenhum"} disabled={travado || indice === "nenhum"} /></Campo>
        </div>
        <Campo rotulo="Multa por rescisão" id="multa"><Input id="multa" name="multa" defaultValue={contrato?.multa} maxLength={300} disabled={travado} placeholder="Ex.: 3 mensalidades, ou 20% do saldo" /></Campo>
      </Grupo>

      <Grupo titulo="Garantia" icone={ShieldCheck}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo rotulo="Tipo" id="garantia"><Selecao id="garantia" name="garantia" opcoes={garantias} nomes={nomesGarantias} value={garantia} disabled={travado}
            onChange={e => setGarantia(e.target.value as typeof garantia)} /></Campo>
          <Campo rotulo="Valor (R$)" id="valorGarantia"><Input id="valorGarantia" name="valorGarantia" type="number" min={0} step="0.01" defaultValue={contrato?.valorGarantia || ""} disabled={travado || garantia === "nenhuma"} /></Campo>
          <Campo rotulo="Vence em" id="vencimentoGarantia"><Input id="vencimentoGarantia" name="vencimentoGarantia" type="date" defaultValue={contrato?.vencimentoGarantia} required={garantia !== "nenhuma"} disabled={travado || garantia === "nenhuma"} /></Campo>
        </div>
      </Grupo>

      <Grupo titulo="Gestão" icone={UserCog}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Responsável" id="responsavel" dica="Recebe os alertas por e-mail.">
            <NativeSelect id="responsavel" name="responsavel" className="w-full" defaultValue={contrato?.responsavel} key={ativos.length} required>
              <NativeSelectOption value="">Escolha…</NativeSelectOption>
              {ativos.map(p => <NativeSelectOption key={p.email} value={p.email}>{p.nome} · {p.email}</NativeSelectOption>)}
            </NativeSelect>
          </Campo>
          <Campo rotulo="Centro de custo" id="centroCusto"><Input id="centroCusto" name="centroCusto" defaultValue={contrato?.centroCusto} maxLength={40} /></Campo>
        </div>
        <Campo rotulo="Avisar também (e-mails)" id="avisar" dica="Até 5, separados por vírgula. Ex.: financeiro e jurídico.">
          <Input id="avisar" name="avisar" defaultValue={contrato?.avisar.join(", ")} placeholder="financeiro@empresa.com.br" /></Campo>
        <Campo rotulo="Observações" id="observacoes"><Textarea id="observacoes" name="observacoes" defaultValue={contrato?.observacoes} maxLength={2000} /></Campo>
      </Grupo>
      <Erro erro={partes.error ?? pessoas.error} />
      <Rodape fechar={fechar} ocupado={salvar.isPending} erro={salvar.error} />
    </form>
  </Janela>;
}
