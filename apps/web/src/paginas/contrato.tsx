import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Ban, Banknote, BellRing, CalendarRange, CheckCircle2, Download, FilePlus2, FileSignature, FileText, History, Paperclip, Pencil, Archive, ArchiveRestore, ScrollText, Send, TrendingUp, Undo2, UserCog, X, CircleAlert, Info, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import {
  hojeEm, limiteAcrescimo, nomesCategorias, nomesGarantias, nomesIndices, nomesNaturezas, nomesPeriodicidades, nomesSituacoes, nomesTiposAnexo,
  reajustar, tiposAnexo, type Anexo, type Contrato, type ContratoDetalhe, type ContratoResumo, type Versao,
} from "@codenity/shared";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Campo, Dado, Dados, dataCurta, dataHora, Erro, Esqueleto, Etiqueta, LinhaDoTempo, moeda, quando, Vazio } from "@/components/comum";
import { FormContrato, Janela, Natureza, Rodape, Selecao, SituacaoContrato } from "@/components/contratos";
import { lerFormulario, useAcao, useConsulta } from "@/lib/api";
import { usePessoa, usePode } from "@/lib/sessao";
import { cn } from "@/lib/utils";

type Janelas = "editar" | "anexo" | "aditivo" | "reajuste" | "encerrar" | "devolver" | "historico";
type ComVersao = { versao: string };

const prazo = (dias: number | null) => dias === null ? "" : " (" + quando(dias) + ")";
const tamanho = (bytes: number) => bytes < 1024 * 1024 ? Math.ceil(bytes / 1024) + " KB" : (bytes / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";

function Metrica({ rotulo, icone: Icone, valor, detalhe, alerta }: { rotulo: string; icone: LucideIcon; valor: ReactNode; detalhe?: ReactNode; alerta?: boolean }) {
  return <div className="grid gap-1.5 bg-card p-5">
    <span className="flex items-center gap-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase"><Icone className="size-3.5 text-marca-escura" />{rotulo}</span>
    <span className="text-lg font-extrabold tracking-tight tabular-nums">{valor}</span>
    {detalhe && <span className={cn("text-xs", alerta ? "font-semibold text-amber-700" : "text-muted-foreground")}>{detalhe}</span>}
  </div>;
}

function Bloco({ titulo, icone: Icone, acao, children, className }: { titulo: string; icone: LucideIcon; acao?: ReactNode; children: ReactNode; className?: string }) {
  return <Card className={className}>
    <CardHeader className="border-b"><CardTitle className="flex items-center gap-2.5"><span className="grid size-8 place-items-center rounded-lg bg-accent text-marca-escura"><Icone className="size-4" /></span>{titulo}</CardTitle>
      {acao && <CardAction>{acao}</CardAction>}</CardHeader>
    <CardContent>{children}</CardContent>
  </Card>;
}

export function ContratoPagina() {
  const { id } = useParams({ from: "/contratos/$id" });
  const consulta = useConsulta<ContratoDetalhe>("contratos/" + id);
  const [janela, setJanela] = useState<Janelas | null>(null);
  const eu = usePessoa();
  const podeEditar = usePode("contratos.editar");
  const podeAprovar = usePode("contratos.aprovar");
  const podeEncerrar = usePode("contratos.encerrar");
  const acao = useAcao<ContratoResumo, ComVersao & { rota: string }>(d => "contratos/" + id + "/" + d.rota);
  const retirar = useAcao<Anexo, Anexo>(a => "contratos/" + id + "/anexos/" + a.id + "/arquivar");

  if (consulta.isPending) return <div className="grid gap-6" aria-busy="true" aria-label="Carregando"><Esqueleto className="h-5 w-24" /><Esqueleto className="h-56 rounded-3xl" />
    <div className="grid gap-4 lg:grid-cols-3"><Esqueleto className="h-64 rounded-2xl" /><Esqueleto className="h-64 rounded-2xl" /><Esqueleto className="h-64 rounded-2xl" /></div></div>;
  if (!consulta.data) return <Erro erro={consulta.error} />;
  const c = consulta.data;
  const p = c.prazos;
  const fazer = (rota: string, sucesso: string) => acao.mutate({ rota, versao: c.versao }, { onSuccess: () => toast.success(sucesso) });
  const vigente = c.etapa === "vigente" && !c.arquivado;
  const fechar = () => setJanela(null);
  const emVigor = c.etapa === "vigente";

  return <div className="grid gap-6">
    <Link to="/contratos" className="group flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4 transition group-hover:-translate-x-0.5" />Voltar para contratos</Link>

    <section className="entrar-sobe overflow-hidden rounded-3xl border bg-card shadow-cartao">
      <div className="flex flex-wrap items-start justify-between gap-5 p-6">
        <div className="flex min-w-0 items-start gap-4">
          <span className="hidden size-14 shrink-0 place-items-center rounded-2xl gradiente-marca text-white shadow-botao sm:grid"><FileText className="size-6" /></span>
          <div className="grid min-w-0 gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-extrabold tracking-tight md:text-[1.75rem]">Contrato {c.numero}</h1>
              <SituacaoContrato situacao={p.situacao} />
              {c.arquivado && <Etiqueta>Arquivado</Etiqueta>}
            </div>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">{c.parteNome}</span><span aria-hidden="true">·</span><Natureza natureza={c.natureza} /><span aria-hidden="true">·</span><span>{nomesCategorias[c.categoria]}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setJanela("historico")}><History />Histórico</Button>
          {podeEditar && !c.arquivado && (c.etapa === "rascunho" || c.etapa === "vigente") && <Button variant="outline" onClick={() => setJanela("editar")}><Pencil />Editar</Button>}
          {podeEditar && c.etapa === "rascunho" && !c.arquivado && <Button disabled={acao.isPending} onClick={() => fazer("enviar", "Enviado para aprovação.")}><Send />Enviar para aprovação</Button>}
          {podeAprovar && c.etapa === "em-aprovacao" && <>
            <Button variant="outline" onClick={() => setJanela("devolver")}><Undo2 />Devolver</Button>
            <Button disabled={acao.isPending || c.enviadoPor === eu.email} title={c.enviadoPor === eu.email ? "Quem enviou não pode aprovar" : undefined}
              onClick={() => fazer("aprovar", "Contrato aprovado e vigente.")}><CheckCircle2 />Aprovar</Button>
          </>}
          {podeEditar && vigente && <Button variant="outline" onClick={() => setJanela("aditivo")}><FileSignature />Termo aditivo</Button>}
          {podeEditar && vigente && p.reajustePendente && <Button onClick={() => setJanela("reajuste")}><TrendingUp />Aplicar reajuste</Button>}
          {podeEncerrar && vigente && <Button variant="outline" onClick={() => setJanela("encerrar")}><Ban />Encerrar</Button>}
          {podeEncerrar && !c.arquivado && ["rascunho", "encerrado", "rescindido"].includes(c.etapa) && <Button variant="ghost" disabled={acao.isPending} onClick={() => fazer("arquivar", "Contrato arquivado.")}><Archive />Arquivar</Button>}
          {podeEncerrar && c.arquivado && <Button variant="outline" disabled={acao.isPending} onClick={() => fazer("restaurar", "Contrato restaurado.")}><ArchiveRestore />Restaurar</Button>}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-px border-t bg-border lg:grid-cols-4">
        <Metrica rotulo="Valor atual" icone={Banknote} valor={moeda(c.valor)} detalhe={nomesPeriodicidades[c.periodicidade]} />
        <Metrica rotulo="Fim da vigência" icone={CalendarRange} valor={dataCurta(c.fim)} detalhe={emVigor ? quando(p.diasParaFim) : "Início " + dataCurta(c.inicio)} alerta={emVigor && p.diasParaFim <= 30} />
        <Metrica rotulo="Aviso prévio" icone={BellRing} valor={c.avisoPrevio ? dataCurta(p.limiteAviso) : "Não exige"}
          detalhe={c.avisoPrevio ? c.avisoPrevio + " dias" + (emVigor && p.diasParaAviso !== null ? " · " + quando(p.diasParaAviso) : "") : undefined} alerta={emVigor && p.diasParaAviso !== null && p.diasParaAviso >= 0 && p.diasParaAviso <= 30} />
        <Metrica rotulo="Reajuste" icone={TrendingUp} valor={c.indice === "nenhum" ? "Sem reajuste" : dataCurta(c.dataBaseReajuste)}
          detalhe={c.indice === "nenhum" ? undefined : nomesIndices[c.indice] + (p.reajustePendente ? " · pendente" : "")} alerta={p.reajustePendente} />
      </div>
    </section>

    <Erro erro={acao.error ?? retirar.error} />
    {c.etapa === "rascunho" && c.motivo && <Alert variant="aviso"><Undo2 /><AlertTitle>Devolvido na aprovação</AlertTitle><AlertDescription>{c.motivo}</AlertDescription></Alert>}
    {c.etapa === "rascunho" && !c.anexos.some(a => a.tipo === "contrato") && <Alert><Info /><AlertTitle>Falta o contrato assinado</AlertTitle><AlertDescription>Anexe o PDF do contrato assinado. Sem ele, o contrato não pode ir para aprovação.</AlertDescription></Alert>}
    {c.etapa === "em-aprovacao" && <Alert><Info /><AlertTitle>Aguardando aprovação</AlertTitle><AlertDescription>Enviado por {c.enviadoPor}. Quem enviou não pode aprovar o mesmo contrato.</AlertDescription></Alert>}
    {p.situacao === "vencido" && <Alert variant="destructive"><CircleAlert /><AlertTitle>Vigência terminada</AlertTitle><AlertDescription>O contrato terminou em {dataCurta(c.fim)} sem renovação automática. Registre um termo aditivo de prorrogação ou encerre o contrato.</AlertDescription></Alert>}
    {p.reajustePendente && <Alert variant="aviso"><TrendingUp /><AlertTitle>Reajuste pendente</AlertTitle><AlertDescription>A data-base do reajuste por {nomesIndices[c.indice]} chegou em {dataCurta(c.dataBaseReajuste)}.</AlertDescription></Alert>}
    {c.acrescimoAcumulado > limiteAcrescimo && <Alert variant="aviso"><CircleAlert /><AlertTitle>Aditivos acima de {limiteAcrescimo}%</AlertTitle><AlertDescription>Os aditivos já somam +{c.acrescimoAcumulado.toLocaleString("pt-BR")}% sobre o valor. Em contratos públicos (Lei 14.133, art. 125) o limite de acréscimo é {limiteAcrescimo}%.</AlertDescription></Alert>}

    <div className="grid gap-4 lg:grid-cols-3">
      <Bloco titulo="Prazos" icone={CalendarRange}><Dados>
        <Dado rotulo="Vigência">{dataCurta(c.inicio)} a {dataCurta(c.fim)}{emVigor && prazo(p.diasParaFim)}</Dado>
        <Dado rotulo="Renovação">{c.renovacaoAutomatica ? "Automática, a cada " + c.prazoRenovacao + " meses" : "Não renova sozinho"}</Dado>
        <Dado rotulo="Aviso prévio">{c.avisoPrevio ? c.avisoPrevio + " dias · até " + dataCurta(p.limiteAviso) + (emVigor ? prazo(p.diasParaAviso) : "") : "Não exige"}</Dado>
        <Dado rotulo="Reajuste">{c.indice === "nenhum" ? "Sem reajuste" : nomesIndices[c.indice] + " · data-base " + dataCurta(c.dataBaseReajuste) + (emVigor ? prazo(p.diasParaReajuste) : "")}</Dado>
        <Dado rotulo="Garantia">{c.garantia === "nenhuma" ? "Sem garantia" : nomesGarantias[c.garantia] + " · " + moeda(c.valorGarantia) + " · vence " + dataCurta(c.vencimentoGarantia) + prazo(p.diasParaGarantia)}</Dado>
      </Dados></Bloco>
      <Bloco titulo="Valores" icone={Banknote}><Dados>
        <Dado rotulo="Valor atual"><span className="font-extrabold">{moeda(c.valor)}</span> <span className="font-normal text-muted-foreground">{nomesPeriodicidades[c.periodicidade]}</span></Dado>
        <Dado rotulo="Valor inicial">{moeda(c.valorInicial)}</Dado>
        <Dado rotulo="Aditivos de valor">{c.acrescimoAcumulado ? "+" + c.acrescimoAcumulado.toLocaleString("pt-BR") + "%" : "Nenhum acréscimo"}</Dado>
        <Dado rotulo="Reajustes">{c.reajustes.length || "Nenhum"}</Dado>
        <Dado rotulo="Multa">{c.multa || "—"}</Dado>
      </Dados></Bloco>
      <Bloco titulo="Gestão" icone={UserCog}><Dados>
        <Dado rotulo="Responsável">{c.responsavel}</Dado>
        <Dado rotulo="Avisar também">{c.avisar.join(", ") || "—"}</Dado>
        <Dado rotulo="Centro de custo">{c.centroCusto || "—"}</Dado>
        <Dado rotulo="Aprovação">{c.aprovadoPor ? c.aprovadoPor + " em " + dataHora(c.aprovadoEm!) : "—"}</Dado>
        {c.encerradoEm && <Dado rotulo={nomesSituacoes[c.etapa]}>{dataCurta(c.encerradoEm)} · {c.motivo}</Dado>}
      </Dados></Bloco>
    </div>

    <Bloco titulo="Objeto" icone={ScrollText}><div className="grid gap-3 text-sm leading-relaxed">
      <p className="text-[0.95rem] font-medium">{c.objeto}</p>{c.observacoes && <p className="rounded-xl bg-muted/60 p-4 whitespace-pre-line text-muted-foreground">{c.observacoes}</p>}
    </div></Bloco>

    <Bloco titulo="Anexos" icone={Paperclip} acao={podeEditar && !c.arquivado ? <Button size="sm" variant="outline" onClick={() => setJanela("anexo")}><FilePlus2 />Anexar PDF</Button> : undefined}>
      {c.anexos.length ? <ul className="grid gap-2">{c.anexos.map(a => <li key={a.id} className="flex flex-wrap items-center gap-4 rounded-xl border p-3 transition hover:border-input hover:bg-muted/30">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-red-50 text-[0.65rem] font-extrabold text-red-600 ring-1 ring-red-100">PDF</span>
        <div className="grid min-w-0 flex-1 gap-0.5">
          <span className="truncate font-semibold">{a.nome}</span>
          <span className="truncate text-xs text-muted-foreground">{tamanho(a.tamanho)} · {dataHora(a.enviadoEm)} · {a.enviadoPor}{a.descricao && " · " + a.descricao}</span>
        </div>
        <Etiqueta tom="verde" ponto={false}>{nomesTiposAnexo[a.tipo]}</Etiqueta>
        <code className="hidden rounded-md bg-muted px-2 py-1 text-[0.7rem] text-muted-foreground xl:block" title={"SHA-256: " + a.sha256}>{a.sha256.slice(0, 12)}…</code>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon-sm" aria-label="Baixar" title="Baixar" render={<a href={"/api/contratos/" + c.id + "/anexos/" + a.id} download={a.nome} />}><Download /></Button>
          {podeEditar && <Button variant="ghost" size="icon-sm" aria-label="Retirar" title="Retirar (fica no histórico)" disabled={retirar.isPending} onClick={() => retirar.mutate(a)}><X /></Button>}
        </div>
      </li>)}</ul> : <Vazio compacto icone={Paperclip} titulo="Nenhum anexo ainda" texto="Anexe o PDF do contrato assinado e dos aditivos." />}
    </Bloco>

    <div className="grid gap-4 xl:grid-cols-2">
      <Bloco titulo="Termos aditivos" icone={FileSignature}>{c.aditivos.length ? <div className="-mx-5 -mb-5 border-t"><Table>
        <TableHeader><TableRow><TableHead>Nº</TableHead><TableHead>Assinado</TableHead><TableHead>Mudança</TableHead><TableHead>Descrição</TableHead></TableRow></TableHeader>
        <TableBody>{[...c.aditivos].reverse().map(a => <TableRow key={a.id}>
          <TableCell className="font-bold">{a.numero}{a.automatico && <Etiqueta tom="azul" ponto={false} className="ml-2">automático</Etiqueta>}</TableCell>
          <TableCell className="tabular-nums">{dataCurta(a.assinadoEm)}</TableCell>
          <TableCell className="text-xs">
            {a.novoFim && <div>Fim: {dataCurta(a.fimAnterior)} → <b>{dataCurta(a.novoFim)}</b></div>}
            {a.novoValor !== null && <div>Valor: {moeda(a.valorAnterior)} → <b>{moeda(a.novoValor)}</b> ({a.percentual > 0 ? "+" : ""}{a.percentual.toLocaleString("pt-BR")}%)</div>}
            {!a.novoFim && a.novoValor === null && "Outras cláusulas"}
          </TableCell>
          <TableCell className="max-w-64 text-xs whitespace-normal text-muted-foreground">{a.descricao}<div>por {a.criadoPor}</div></TableCell>
        </TableRow>)}</TableBody>
      </Table></div> : <Vazio compacto icone={FileSignature} titulo="Nenhum aditivo" />}</Bloco>

      <Bloco titulo="Reajustes" icone={TrendingUp}>{c.reajustes.length ? <div className="-mx-5 -mb-5 border-t"><Table>
        <TableHeader><TableRow><TableHead>Data-base</TableHead><TableHead>Índice</TableHead><TableHead>Valor</TableHead><TableHead>Aplicado</TableHead></TableRow></TableHeader>
        <TableBody>{[...c.reajustes].reverse().map(r => <TableRow key={r.id}>
          <TableCell className="tabular-nums">{dataCurta(r.dataBase)}</TableCell>
          <TableCell><Etiqueta tom="verde" ponto={false}>{nomesIndices[r.indice]} {r.percentual.toLocaleString("pt-BR")}%</Etiqueta></TableCell>
          <TableCell className="text-xs">{moeda(r.valorAnterior)} → <b>{moeda(r.valorNovo)}</b></TableCell>
          <TableCell className="text-xs">{dataHora(r.aplicadoEm)}<div className="text-muted-foreground">{r.aplicadoPor}</div></TableCell>
        </TableRow>)}</TableBody>
      </Table></div> : <Vazio compacto icone={TrendingUp} titulo="Nenhum reajuste aplicado" />}</Bloco>
    </div>

    {janela === "editar" && <FormContrato contrato={c} fechar={fechar} />}
    {janela === "anexo" && <FormAnexo contrato={c} fechar={fechar} />}
    {janela === "aditivo" && <FormAditivo contrato={c} fechar={fechar} />}
    {janela === "reajuste" && <FormReajuste contrato={c} fechar={fechar} />}
    {janela === "encerrar" && <FormEncerrar contrato={c} fechar={fechar} />}
    {janela === "devolver" && <FormDevolver contrato={c} fechar={fechar} />}
    {janela === "historico" && <HistoricoContrato contrato={c} fechar={fechar} />}
  </div>;
}

function FormAnexo({ contrato, fechar }: { contrato: ContratoDetalhe; fechar: () => void }) {
  const enviar = useAcao<Anexo, FormData>("contratos/" + contrato.id + "/anexos");
  const temContrato = contrato.anexos.some(a => a.tipo === "contrato");
  return <Janela titulo="Anexar PDF" descricao="Só PDF, até 10 MB. O sistema confere o conteúdo do arquivo e guarda uma impressão digital (SHA-256) para provar que ele não mudou." fechar={fechar}>
    <form className="grid gap-4" onSubmit={e => { e.preventDefault(); enviar.mutate(new FormData(e.currentTarget), { onSuccess: () => { toast.success("Anexo salvo."); fechar(); } }); }}>
      <Campo rotulo="Arquivo" id="arquivo"><Input id="arquivo" name="arquivo" type="file" accept=".pdf,application/pdf" required /></Campo>
      <Campo rotulo="Tipo" id="tipo"><Selecao id="tipo" name="tipo" opcoes={tiposAnexo} nomes={nomesTiposAnexo} defaultValue={temContrato ? "aditivo" : "contrato"} /></Campo>
      <Campo rotulo="Descrição (opcional)" id="descricao"><Input id="descricao" name="descricao" maxLength={200} /></Campo>
      <Rodape fechar={fechar} ocupado={enviar.isPending} erro={enviar.error} rotulo="Enviar" />
    </form>
  </Janela>;
}

function FormAditivo({ contrato, fechar }: { contrato: ContratoDetalhe; fechar: () => void }) {
  const salvar = useAcao<ContratoResumo, Record<string, unknown>>("contratos/" + contrato.id + "/aditivos");
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = lerFormulario(e.currentTarget);
    salvar.mutate({ ...d, novoValor: d.novoValor === "" ? null : Number(d.novoValor), versao: contrato.versao },
      { onSuccess: () => { toast.success("Termo aditivo registrado."); fechar(); } });
  }
  return <Janela titulo={"Termo aditivo nº " + (contrato.aditivos.length + 1)} fechar={fechar}
    descricao="Use para prorrogar o prazo, mudar o valor (acréscimo ou supressão) ou registrar outra mudança de cláusula. Deixe em branco o que não muda. Anexe depois o PDF do aditivo assinado.">
    <form className="grid gap-4" onSubmit={enviar}>
      <Campo rotulo="O que muda" id="descricao"><Textarea id="descricao" name="descricao" required maxLength={1000} autoFocus placeholder="Ex.: Prorroga por 12 meses e inclui o módulo de relatórios." /></Campo>
      <Campo rotulo="Assinado em" id="assinadoEm"><Input id="assinadoEm" name="assinadoEm" type="date" defaultValue={hojeEm()} required /></Campo>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Novo fim" id="novoFim" dica={"Hoje: " + dataCurta(contrato.fim)}><Input id="novoFim" name="novoFim" type="date" /></Campo>
        <Campo rotulo="Novo valor (R$)" id="novoValor" dica={"Hoje: " + moeda(contrato.valor) + " " + nomesPeriodicidades[contrato.periodicidade]}><Input id="novoValor" name="novoValor" type="number" min={0} step="0.01" /></Campo>
      </div>
      <Rodape fechar={fechar} ocupado={salvar.isPending} erro={salvar.error} rotulo="Registrar aditivo" />
    </form>
  </Janela>;
}

function FormReajuste({ contrato, fechar }: { contrato: ContratoDetalhe; fechar: () => void }) {
  const salvar = useAcao<ContratoResumo, Record<string, unknown>>("contratos/" + contrato.id + "/reajustes");
  const [percentual, setPercentual] = useState("");
  const numero = Number(percentual.replace(",", "."));
  const valido = percentual !== "" && Number.isFinite(numero);
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    salvar.mutate({ percentual: numero, observacao: lerFormulario(e.currentTarget).observacao, versao: contrato.versao },
      { onSuccess: () => { toast.success("Reajuste aplicado."); fechar(); } });
  }
  return <Janela titulo={"Reajuste por " + nomesIndices[contrato.indice]} fechar={fechar}
    descricao={"Data-base " + dataCurta(contrato.dataBaseReajuste) + ". Informe o acumulado de 12 meses do índice até a data-base (IPCA e INPC: IBGE; IGP-M: FGV). Índice negativo reduz o valor só se o contrato permitir."}>
    <form className="grid gap-4" onSubmit={enviar}>
      <Campo rotulo="Variação acumulada (%)" id="percentual"><Input id="percentual" inputMode="decimal" value={percentual} onChange={e => setPercentual(e.target.value)} required autoFocus placeholder="4,68" /></Campo>
      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-accent/50 p-4 text-sm"><span className="text-muted-foreground">Valor atual</span><b>{moeda(contrato.valor)}</b><ArrowRight className="size-4 text-marca-escura" /><b className="text-lg text-marca-escura">{valido ? moeda(reajustar(contrato.valor, numero)) : "—"}</b><span className="text-muted-foreground">{nomesPeriodicidades[contrato.periodicidade]}</span></div>
      <Campo rotulo="Observação (opcional)" id="observacao"><Input id="observacao" name="observacao" maxLength={300} placeholder="Ex.: IPCA de jan a dez/2026, fonte IBGE" /></Campo>
      <Rodape fechar={fechar} ocupado={salvar.isPending || !valido} erro={salvar.error} rotulo="Aplicar reajuste" />
    </form>
  </Janela>;
}

function FormEncerrar({ contrato, fechar }: { contrato: ContratoDetalhe; fechar: () => void }) {
  const salvar = useAcao<ContratoResumo, Record<string, unknown>>("contratos/" + contrato.id + "/encerrar");
  const [tipo, setTipo] = useState(contrato.prazos.diasParaFim > 0 ? "rescindido" : "encerrado");
  const avisoPerdido = contrato.prazos.diasParaAviso !== null && contrato.prazos.diasParaAviso < 0;
  return <Janela titulo={"Encerrar o contrato " + contrato.numero} fechar={fechar} descricao="O contrato sai da vigência e para de gerar alertas. Tudo continua no histórico.">
    <form className="grid gap-4" onSubmit={e => { e.preventDefault(); salvar.mutate({ ...lerFormulario(e.currentTarget), versao: contrato.versao }, { onSuccess: () => { toast.success("Contrato " + (tipo === "rescindido" ? "rescindido." : "encerrado.")); fechar(); } }); }}>
      <Campo rotulo="Como termina" id="tipo"><Selecao id="tipo" name="tipo" opcoes={["encerrado", "rescindido"]} nomes={{ encerrado: "Encerrado (chegou ao fim)", rescindido: "Rescindido (antes do fim)" }} value={tipo} onChange={e => setTipo(e.target.value)} /></Campo>
      <Campo rotulo="Data" id="data"><Input id="data" name="data" type="date" defaultValue={hojeEm()} required /></Campo>
      <Campo rotulo="Motivo" id="motivo"><Textarea id="motivo" name="motivo" required maxLength={500} /></Campo>
      {tipo === "rescindido" && (contrato.multa || avisoPerdido) && <Alert variant="aviso"><CircleAlert /><AlertDescription>
        {avisoPerdido && "O prazo de aviso prévio (" + dataCurta(contrato.prazos.limiteAviso) + ") já passou. "}{contrato.multa && "Multa prevista: " + contrato.multa + "."}
      </AlertDescription></Alert>}
      <Rodape fechar={fechar} ocupado={salvar.isPending} erro={salvar.error} rotulo="Confirmar" />
    </form>
  </Janela>;
}

function FormDevolver({ contrato, fechar }: { contrato: ContratoDetalhe; fechar: () => void }) {
  const salvar = useAcao<ContratoResumo, Record<string, unknown>>("contratos/" + contrato.id + "/devolver");
  return <Janela titulo="Devolver para rascunho" descricao="Diga o que precisa mudar. A pessoa que enviou vê o motivo no contrato." fechar={fechar}>
    <form className="grid gap-4" onSubmit={e => { e.preventDefault(); salvar.mutate({ ...lerFormulario(e.currentTarget), versao: contrato.versao }, { onSuccess: fechar }); }}>
      <Campo rotulo="Motivo" id="motivo"><Textarea id="motivo" name="motivo" required maxLength={500} autoFocus /></Campo>
      <Rodape fechar={fechar} ocupado={salvar.isPending} erro={salvar.error} rotulo="Devolver" />
    </form>
  </Janela>;
}

const campos: [keyof Contrato, string, (c: Contrato) => string][] = [
  ["etapa", "Etapa", c => nomesSituacoes[c.etapa]],
  ["fim", "Vigência", c => dataCurta(c.inicio) + " a " + dataCurta(c.fim)],
  ["valor", "Valor", c => moeda(c.valor) + " " + nomesPeriodicidades[c.periodicidade]],
  ["dataBaseReajuste", "Reajuste", c => c.indice === "nenhum" ? "—" : nomesIndices[c.indice] + " · " + dataCurta(c.dataBaseReajuste)],
  ["responsavel", "Responsável", c => c.responsavel],
  ["motivo", "Motivo", c => c.motivo || "—"],
];

function HistoricoContrato({ contrato, fechar }: { contrato: ContratoDetalhe; fechar: () => void }) {
  const versoes = useConsulta<Versao<Contrato>[]>("contratos/" + contrato.id + "/historico");
  return <Janela largo titulo={"Histórico do contrato " + contrato.numero} descricao="Todas as versões gravadas, da mais nova para a mais antiga. Nada é apagado." fechar={fechar}>
    <Erro erro={versoes.error} />
    {versoes.isPending && <Esqueleto className="h-40 rounded-xl" />}
    <LinhaDoTempo versoes={versoes.data ?? []} campos={campos} />
  </Janela>;
}
