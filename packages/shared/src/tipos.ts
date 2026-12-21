import type { Perfil } from "./perfis";
import type { Categoria, Etapa, Garantia, Indice, Natureza, Papel, Periodicidade, Prazos, TipoAnexo, TipoAlerta } from "./contratos";

export type Pessoa = {
  id: string;
  email: string;
  nome: string;
  perfil: Perfil;
  ativo: boolean;
  trocarSenha?: boolean;
  duasEtapas?: boolean;
};

export type Cliente = {
  id: string;
  nome: string;
  documento: string;
  email: string;
  telefone: string;
  observacoes: string;
  titulo?: string;
  frase?: string;
  cor?: string;
  logo?: string;
  papel?: Papel;
  arquivado: boolean;
  criadoEm: string;
  criadoPor: string;
  alteradoEm: string;
  alteradoPor: string;
};

export type Marca = { id: string; nome: string; titulo: string; frase: string; cor: string; logo: boolean };

export type Desafio = { duasEtapas: true; desafio: string; destino: string };

export type DuasEtapas = { disponivel: boolean; exigida: boolean; ativa: boolean };

export type Versao<T> = { tx: string; valor: T | null; removido: boolean };

export type Auditoria = {
  id: string;
  acao: string;
  alvo: string;
  por: string;
  em: string;
  mudancas: { campo: string; antes: string; depois: string }[];
};

export type Contrato = {
  id: string;
  numero: string;
  objeto: string;
  natureza: Natureza;
  categoria: Categoria;
  parte: string;
  responsavel: string;
  avisar: string[];
  centroCusto: string;
  inicio: string;
  fim: string;
  valor: number;
  valorInicial: number;
  periodicidade: Periodicidade;
  renovacaoAutomatica: boolean;
  prazoRenovacao: number;
  avisoPrevio: number;
  indice: Indice;
  dataBaseReajuste: string;
  multa: string;
  garantia: Garantia;
  valorGarantia: number;
  vencimentoGarantia: string;
  observacoes: string;
  etapa: Etapa;
  motivo?: string;
  enviadoPor?: string;
  aprovadoPor?: string;
  aprovadoEm?: string;
  encerradoEm?: string;
  arquivado: boolean;
  criadoEm: string;
  criadoPor: string;
  alteradoEm: string;
  alteradoPor: string;
};

export type ContratoResumo = Contrato & { versao: string; parteNome: string; prazos: Prazos };

export type Aditivo = {
  id: string;
  contrato: string;
  numero: number;
  descricao: string;
  assinadoEm: string;
  fimAnterior: string;
  novoFim: string;
  valorAnterior: number;
  novoValor: number | null;
  percentual: number;
  automatico: boolean;
  criadoEm: string;
  criadoPor: string;
};

export type Reajuste = {
  id: string;
  contrato: string;
  indice: Indice;
  dataBase: string;
  percentual: number;
  valorAnterior: number;
  valorNovo: number;
  observacao: string;
  aplicadoEm: string;
  aplicadoPor: string;
};

export type Anexo = {
  id: string;
  contrato: string;
  nome: string;
  tipo: TipoAnexo;
  descricao: string;
  tamanho: number;
  sha256: string;
  arquivado: boolean;
  enviadoEm: string;
  enviadoPor: string;
};

export type ContratoDetalhe = ContratoResumo & {
  aditivos: Aditivo[];
  reajustes: Reajuste[];
  anexos: Anexo[];
  acrescimoAcumulado: number;
};

export type Compromisso = { contrato: string; numero: string; parteNome: string; natureza: Natureza; tipo: TipoAlerta; data: string; dias: number; renovacaoAutomatica: boolean };

export type Painel = {
  vigentes: number;
  emAprovacao: number;
  vencidos: number;
  reajustesPendentes: number;
  receitaMensal: number;
  despesaMensal: number;
  vencem: { 30: number; 60: number; 90: number };
  avisos30: number;
  compromissos: Compromisso[];
};
