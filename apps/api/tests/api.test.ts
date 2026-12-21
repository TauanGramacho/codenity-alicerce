import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DBOS } from "@dbos-inc/dbos-sdk";
import { Contas, Limitador, Sessoes, Verificacao } from "@codenity/auth";
import { conectarImmudb, iniciarMigracoes, MigracaoRecusada, migrar, type Conexao } from "@codenity/db";
import { Correio } from "@codenity/email";
import { hojeEm, somarDias, somarMeses } from "@codenity/shared";
import { criarApp } from "../src/app";
import type { Contexto } from "../src/contexto";
import { instalacao, passos } from "../src/migracoes";
import { configurarContratos, verificarAgora } from "../src/tarefas/contratos";
import { configurarEmails, filaEmails } from "../src/tarefas/email";

const env = process.env;
const disponivel = Boolean((env.IMMUDB_EXE || env.IMMUDB_URL) && env.DBOS_SYSTEM_DATABASE_URL);
const origem = "http://teste.local";
const enviados: { to: string; subject: string; text: string }[] = [];
let conexao: Conexao;
let pasta = "";
let app: ReturnType<typeof criarApp>;

function bancoDeTeste(url: string) {
  const u = new URL(url);
  u.pathname = "/" + (u.pathname.slice(1) || "dbos") + "_teste";
  return u.toString();
}

function navegador(ip = "10.0.0." + Math.floor(Math.random() * 200 + 1)) {
  const cookies = new Map<string, string>();
  return async (metodo: string, rota: string, dados?: unknown, extras: Record<string, string> = {}) => {
    const headers: Record<string, string> = { origin: origem, ...extras };
    if (cookies.size) headers.cookie = [...cookies].map(([k, v]) => k + "=" + v).join("; ");
    const formulario = dados instanceof FormData;
    if (dados !== undefined && !formulario) headers["content-type"] = "application/json";
    const body = dados === undefined ? undefined : formulario ? dados : JSON.stringify(dados);
    const r = await app(new Request(origem + "/api/" + rota, { method: metodo, headers, body }), ip);
    for (const c of r.headers.getSetCookie()) {
      const [nome = "", valor = ""] = c.split(";")[0]!.split("=");
      if (valor) cookies.set(nome, valor); else cookies.delete(nome);
    }
    const tipo = r.headers.get("content-type") ?? "";
    return { status: r.status, tipo, corpo: tipo.includes("json") ? await r.json().catch(() => null) as any : await r.arrayBuffer() as any };
  };
}

async function esperarEmail(para: string, assunto: string) {
  for (let i = 0; i < 100; i++) {
    const e = enviados.find(m => m.to === para && m.subject.includes(assunto));
    if (e) return e;
    await Bun.sleep(100);
  }
  throw new Error("E-mail não chegou: " + para + " " + assunto);
}

describe.skipIf(!disponivel)("API de ponta a ponta", () => {
  beforeAll(async () => {
    pasta = await mkdtemp(join(tmpdir(), "alicerce-api-"));
    conexao = await conectarImmudb({ ...env, IMMUDB_PORTA_WEB: "8342", IMMUDB_PORTA_RPC: "3342" }, pasta);
    const { db } = conexao;
    await iniciarMigracoes(db, passos, instalacao());
    const contas = new Contas(db);
    await contas.prepararAdmin("admin@teste.local", "Senha-Admin-123!");
    const correio = new Correio({ host: "x", porta: 587, usuario: "", senha: "", remetente: "nao-responda@teste.local", nome: "Teste" },
      { sendMail: async (m: any) => { enviados.push(m); } });
    const ctx: Contexto = {
      db, contas, sessoes: new Sessoes(db, false), limitador: new Limitador(), verificacao: new Verificacao(db, false),
      arquivos: join(pasta, "arquivos"), origem, sistema: "Teste", email: true, correio,
    };
    configurarEmails(correio, ctx);
    configurarContratos(ctx);
    DBOS.setConfig({ name: "alicerce-teste", systemDatabaseUrl: bancoDeTeste(env.DBOS_SYSTEM_DATABASE_URL!), logLevel: "error" });
    await DBOS.launch();
    await DBOS.registerQueue(filaEmails, { workerConcurrency: 2 });
    app = criarApp(ctx);
  }, 60_000);

  afterAll(async () => {
    if (DBOS.isInitialized()) await DBOS.shutdown();
    await conexao?.parar();
    if (pasta) await rm(pasta, { recursive: true, force: true }).catch(() => {});
  });

  test("saúde e rotas desconhecidas", async () => {
    const n = navegador();
    expect((await n("GET", "saude")).status).toBe(200);
    expect((await n("GET", "nao-existe")).status).toBe(404);
    expect((await n("DELETE", "saude")).status).toBe(405);
  });

  test("login, sessão e logout", async () => {
    const n = navegador();
    expect((await n("GET", "sessao")).status).toBe(401);
    expect((await n("POST", "login", { email: "admin@teste.local", senha: "errada" })).status).toBe(401);
    const ok = await n("POST", "login", { email: "ADMIN@teste.local", senha: "Senha-Admin-123!" });
    expect(ok.status).toBe(200);
    expect(ok.corpo.senha).toBeUndefined();
    expect((await n("GET", "sessao")).corpo.perfil).toBe("administrador");
    await n("POST", "logout");
    expect((await n("GET", "sessao")).status).toBe(401);
  });

  test("bloqueia depois de muitas tentativas de senha", async () => {
    const n = navegador("10.9.9.9");
    for (let i = 0; i < 10; i++) await n("POST", "login", { email: "ninguem@teste.local", senha: "x" });
    expect((await n("POST", "login", { email: "ninguem@teste.local", senha: "x" })).status).toBe(429);
  });

  test("recusa escrita vinda de outro site (CSRF)", async () => {
    const n = navegador();
    expect((await n("POST", "login", { email: "admin@teste.local", senha: "Senha-Admin-123!" }, { origin: "https://malicioso.example" })).status).toBe(403);
    expect((await n("POST", "login", { email: "admin@teste.local", senha: "Senha-Admin-123!" }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
  });

  test("valida a entrada e responde qual campo está errado", async () => {
    const n = navegador();
    expect((await n("POST", "login", { email: "nao-e-email", senha: "x" })).corpo.erro).toContain("email");
  });

  test("convite por e-mail (DBOS), criação da senha e perfis", async () => {
    const admin = navegador();
    await admin("POST", "login", { email: "admin@teste.local", senha: "Senha-Admin-123!" });
    const criado = await admin("POST", "usuarios", { email: "gestor@teste.local", nome: "Gestora", perfil: "gestor" });
    expect(criado.status).toBe(201);
    expect(criado.corpo.convite).toBe(true);
    expect((await admin("POST", "usuarios", { email: "gestor@teste.local", nome: "De novo", perfil: "gestor" })).status).toBe(409);

    const email = await esperarEmail("gestor@teste.local", "Crie sua senha");
    const token = email.text.match(/redefinir#([a-f0-9]{64})/)?.[1];
    expect(token).toBeDefined();
    const g = navegador();
    expect((await g("POST", "senha/redefinir", { token, nova: "curta" })).status).toBe(400);
    expect((await g("POST", "senha/redefinir", { token, nova: "Senha-Gestor-123!" })).status).toBe(200);
    expect((await g("POST", "senha/redefinir", { token, nova: "Senha-Gestor-456!" })).status).toBe(400);
    expect((await g("POST", "login", { email: "gestor@teste.local", senha: "Senha-Gestor-123!" })).status).toBe(200);

    expect((await g("GET", "usuarios")).status).toBe(200);
    expect((await g("POST", "usuarios", { email: "x@teste.local", nome: "X", perfil: "administrador", senha: "Senha-Qualquer-123" })).status).toBe(403);
    expect((await g("GET", "auditoria")).status).toBe(403);

    expect((await admin("PUT", "usuarios/gestor@teste.local", { email: "gestor@teste.local", nome: "Gestora", perfil: "gestor", ativo: false })).status).toBe(200);
    expect((await g("GET", "sessao")).status).toBe(401);

    expect((await admin("PUT", "usuarios/admin@teste.local", { email: "admin@teste.local", nome: "Admin", perfil: "usuario" })).status).toBe(409);
  }, 30_000);

  test("senha definida pelo admin obriga a pessoa a trocar", async () => {
    const admin = navegador();
    await admin("POST", "login", { email: "admin@teste.local", senha: "Senha-Admin-123!" });
    await admin("POST", "usuarios", { email: "usuario@teste.local", nome: "Usuário", perfil: "usuario", senha: "Senha-Inicial-123" });
    const u = navegador();
    const entrou = await u("POST", "login", { email: "usuario@teste.local", senha: "Senha-Inicial-123" });
    expect(entrou.corpo.trocarSenha).toBe(true);
    expect((await u("GET", "clientes")).status).toBe(403);
    expect((await u("PUT", "senha", { atual: "Senha-Inicial-123", nova: "Senha-Minha-1234" })).status).toBe(200);
    expect((await u("GET", "clientes")).status).toBe(200);
    expect((await u("POST", "clientes", { nome: "Não pode" })).status).toBe(403);
  });

  test("clientes: versão, conflito, arquivar e histórico", async () => {
    const admin = navegador();
    await admin("POST", "login", { email: "admin@teste.local", senha: "Senha-Admin-123!" });
    const novo = await admin("POST", "clientes", { nome: "Prefeitura Modelo", email: "contato@pm.gov.br" });
    expect(novo.status).toBe(201);
    const { id, versao } = novo.corpo;

    const editado = await admin("PUT", "clientes/" + id, { nome: "Prefeitura Modelo 2", versao });
    expect(editado.status).toBe(200);
    expect((await admin("PUT", "clientes/" + id, { nome: "Sobrescrevendo", versao })).status).toBe(409);

    expect((await admin("POST", "clientes/" + id + "/arquivar", { versao: editado.corpo.versao })).status).toBe(200);
    expect((await admin("GET", "clientes")).corpo.some((c: any) => c.id === id)).toBe(false);
    expect((await admin("GET", "clientes?arquivados=true")).corpo.some((c: any) => c.id === id)).toBe(true);

    const historico = await admin("GET", "clientes/" + id + "/historico");
    expect(historico.corpo.map((v: any) => v.valor.nome)).toEqual(["Prefeitura Modelo 2", "Prefeitura Modelo 2", "Prefeitura Modelo"]);
    expect((await admin("GET", "clientes/nao-e-uuid")).status).toBe(404);

    const auditoria = await admin("GET", "auditoria");
    expect(auditoria.corpo.slice(0, 3).map((a: any) => a.acao)).toEqual(["arquivar cliente", "alterar cliente", "criar cliente"]);
  });

  test("verificação em duas etapas: política, código por e-mail e dispositivo confiável", async () => {
    const admin = navegador();
    await admin("POST", "login", { email: "admin@teste.local", senha: "Senha-Admin-123!" });
    expect((await admin("POST", "usuarios", { email: "gestora@teste.local", nome: "Gestora", perfil: "gestor", senha: "Senha-Gestora-123" })).status).toBe(201);
    expect((await admin("POST", "usuarios", { email: "comum@teste.local", nome: "Comum", perfil: "usuario", senha: "Senha-Comum-1234" })).status).toBe(201);
    expect((await admin("PUT", "seguranca", { duasEtapas: "equipe" })).status).toBe(200);

    expect((await navegador()("POST", "login", { email: "comum@teste.local", senha: "Senha-Comum-1234" })).corpo.email).toBe("comum@teste.local");

    const g = navegador();
    const desafio = await g("POST", "login", { email: "gestora@teste.local", senha: "Senha-Gestora-123" });
    expect(desafio.corpo).toMatchObject({ duasEtapas: true, destino: "ge•••@teste.local" });
    expect((await g("GET", "sessao")).status).toBe(401);
    const email = await esperarEmail("gestora@teste.local", "Código de acesso");
    const codigo = email.subject.match(/(\d{6})$/)![1]!;
    expect(email.text).toContain(codigo);
    const errado = codigo === "000000" ? "111111" : "000000";
    expect((await g("POST", "login/codigo", { desafio: desafio.corpo.desafio, codigo: errado })).corpo.erro).toContain("incorreto");
    const certo = await g("POST", "login/codigo", { desafio: desafio.corpo.desafio, codigo, confiar: true });
    expect(certo.status).toBe(200);
    expect((await g("GET", "sessao")).corpo.email).toBe("gestora@teste.local");
    expect((await g("POST", "login/codigo", { desafio: desafio.corpo.desafio, codigo })).status).toBe(400);

    await g("POST", "logout");
    expect((await g("POST", "login", { email: "gestora@teste.local", senha: "Senha-Gestora-123" })).corpo.email).toBe("gestora@teste.local");
    expect((await g("PUT", "senha", { atual: "Senha-Gestora-123", nova: "Senha-Gestora-456" })).status).toBe(200);
    await g("POST", "logout");
    expect((await g("POST", "login", { email: "gestora@teste.local", senha: "Senha-Gestora-456" })).corpo.duasEtapas).toBe(true);

    const conta = await admin("GET", "conta/duas-etapas");
    expect(conta.corpo).toEqual({ disponivel: true, exigida: true, ativa: true });

    expect((await admin("PUT", "seguranca", { duasEtapas: "desligada" })).status).toBe(200);
    const c = navegador();
    await c("POST", "login", { email: "comum@teste.local", senha: "Senha-Comum-1234" });
    expect((await c("PUT", "senha", { atual: "Senha-Comum-1234", nova: "Senha-Comum-5678" })).status).toBe(200);
    expect((await c("PUT", "conta/duas-etapas", { ativo: true })).corpo).toEqual({ disponivel: true, exigida: false, ativa: true });
    await c("POST", "logout");
    expect((await c("POST", "login", { email: "comum@teste.local", senha: "Senha-Comum-5678" })).corpo.duasEtapas).toBe(true);
    const d2 = (await c("POST", "login", { email: "comum@teste.local", senha: "Senha-Comum-5678" })).corpo.desafio;
    expect((await c("POST", "login/reenviar", { desafio: d2 })).status).toBe(200);
    expect((await c("POST", "login/reenviar", { desafio: d2 })).status).toBe(200);
    expect((await c("POST", "login/reenviar", { desafio: d2 })).status).toBe(429);

    expect((await c("GET", "seguranca")).status).toBe(401);
    const auditoria = await admin("GET", "auditoria");
    expect(auditoria.corpo.some((a: any) => a.acao === "verificação em duas etapas")).toBe(true);
    expect(auditoria.corpo.some((a: any) => a.acao === "duas etapas" && a.por === "comum@teste.local")).toBe(true);
  });

  test("marca do cliente: título, cor, logo e tela de entrada pública", async () => {
    const admin = navegador();
    await admin("POST", "login", { email: "admin@teste.local", senha: "Senha-Admin-123!" });
    const novo = await admin("POST", "clientes", { nome: "Cliente Marca", titulo: "Suporte da Marca", frase: "Tudo num lugar só.", cor: "#123456" });
    expect(novo.status).toBe(201);
    const { id } = novo.corpo;
    expect((await admin("POST", "clientes", { nome: "Cor errada", cor: "azul" })).status).toBe(400);

    const anonimo = navegador();
    expect((await anonimo("GET", "marca/" + id)).corpo).toEqual({ id, nome: "Cliente Marca", titulo: "Suporte da Marca", frase: "Tudo num lugar só.", cor: "#123456", logo: false });
    expect((await anonimo("GET", "marca/" + id + "/logo")).status).toBe(404);

    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const falso = new FormData();
    falso.set("logo", new File([new TextEncoder().encode("<svg/>")], "logo.png", { type: "image/png" }));
    expect((await admin("POST", "clientes/" + id + "/logo", falso)).status).toBe(400);
    const certo = new FormData();
    certo.set("logo", new File([png], "logo.png", { type: "image/png" }));
    expect((await admin("POST", "clientes/" + id + "/logo", certo)).corpo.logo).toBe("png");
    expect((await anonimo("GET", "marca/" + id)).corpo.logo).toBe(true);
    const imagem = await anonimo("GET", "marca/" + id + "/logo");
    expect(imagem.tipo).toBe("image/png");
    expect(new Uint8Array(imagem.corpo)).toEqual(png);

    const atual = (await admin("GET", "clientes/" + id)).corpo;
    expect((await admin("PUT", "clientes/" + id, { nome: "Cliente Marca 2", versao: atual.versao })).corpo.logo).toBe("png");
    expect((await admin("POST", "clientes/" + id + "/logo", new FormData())).corpo.logo).toBeUndefined();
    expect((await anonimo("GET", "marca/" + id)).corpo.logo).toBe(false);

    const versao = (await admin("GET", "clientes/" + id)).corpo.versao;
    await admin("POST", "clientes/" + id + "/arquivar", { versao });
    expect((await anonimo("GET", "marca/" + id)).status).toBe(404);
  });

  test("minha conta: link para trocar a senha por e-mail", async () => {
    const u = navegador();
    await u("POST", "login", { email: "admin@teste.local", senha: "Senha-Admin-123!" });
    expect((await u("POST", "senha/link")).status).toBe(200);
    const email = await esperarEmail("admin@teste.local", "Redefinir senha");
    expect(email.text).toContain(origem + "/redefinir#");
  });

  describe("contratos", () => {
    type Navegador = ReturnType<typeof navegador>;
    const hoje = hojeEm();
    const em = (dias: number) => somarDias(hoje, dias);
    let admin: Navegador, gestor: Navegador, leitor: Navegador;
    let cliente = "", fornecedor = "";

    const pdf = (conteudo = "%PDF-1.4\n%teste\n", nome = "contrato.pdf", tipo = "contrato") => {
      const f = new FormData();
      f.set("arquivo", new File([new TextEncoder().encode(conteudo)], nome, { type: "application/pdf" }));
      f.set("tipo", tipo);
      return f;
    };

    const dados = (extra: Record<string, unknown> = {}) => ({
      numero: "CT-" + crypto.randomUUID().slice(0, 8), objeto: "Suporte mensal ao sistema", natureza: "receita", parte: cliente,
      responsavel: "admin@teste.local", inicio: em(-30), fim: em(335), valor: 1000, ...extra,
    });

    async function pessoaNova(email: string, perfil: string) {
      const inicial = "Senha-Inicial-" + perfil + "-1";
      expect((await admin("POST", "usuarios", { email, nome: perfil, perfil, senha: inicial })).status).toBe(201);
      const n = navegador();
      await n("POST", "login", { email, senha: inicial });
      expect((await n("PUT", "senha", { atual: inicial, nova: inicial + "-nova" })).status).toBe(200);
      return n;
    }

    async function vigente(extra: Record<string, unknown> = {}) {
      const c = (await admin("POST", "contratos", dados(extra))).corpo;
      expect(c.etapa).toBe("rascunho");
      expect((await admin("POST", "contratos/" + c.id + "/anexos", pdf())).status).toBe(201);
      const enviado = await admin("POST", "contratos/" + c.id + "/enviar", { versao: c.versao });
      const aprovado = await gestor("POST", "contratos/" + c.id + "/aprovar", { versao: enviado.corpo.versao });
      expect(aprovado.corpo.etapa).toBe("vigente");
      return aprovado.corpo;
    }

    beforeAll(async () => {
      admin = navegador();
      await admin("POST", "login", { email: "admin@teste.local", senha: "Senha-Admin-123!" });
      gestor = await pessoaNova("gestor.contratos@teste.local", "gestor");
      leitor = await pessoaNova("leitor.contratos@teste.local", "usuario");
      cliente = (await admin("POST", "clientes", { nome: "Cliente dos Contratos", papel: "cliente" })).corpo.id;
      fornecedor = (await admin("POST", "clientes", { nome: "Fornecedor dos Contratos", papel: "fornecedor" })).corpo.id;
    }, 30_000);

    test("RF-01 cadastro: permissões, validação, papel da parte e número único", async () => {
      expect((await leitor("GET", "contratos")).status).toBe(200);
      expect((await leitor("POST", "contratos", dados())).status).toBe(403);
      expect((await admin("POST", "contratos", dados({ fim: em(-31) }))).corpo.erro).toContain("fim");
      expect((await admin("POST", "contratos", dados({ natureza: "despesa" }))).corpo.erro).toContain("fornecedor");
      expect((await admin("POST", "contratos", dados({ responsavel: "ninguem@teste.local" }))).status).toBe(400);
      const novo = await admin("POST", "contratos", dados({ numero: "001/2026" }));
      expect(novo.status).toBe(201);
      expect(novo.corpo).toMatchObject({ etapa: "rascunho", valorInicial: 1000, parteNome: "Cliente dos Contratos", prazos: { situacao: "rascunho" } });
      expect((await admin("POST", "contratos", dados({ numero: " 001/2026 " }))).status).toBe(409);
      const despesa = await admin("POST", "contratos", dados({ natureza: "despesa", parte: fornecedor }));
      expect(despesa.status).toBe(201);
      expect((await admin("PUT", "clientes/" + fornecedor, { nome: "Fornecedor dos Contratos", papel: "cliente", versao: (await admin("GET", "clientes/" + fornecedor)).corpo.versao })).status).toBe(409);
      const editado = await admin("PUT", "contratos/" + novo.corpo.id, { ...dados({ numero: "002/2026", valor: 1500 }), versao: novo.corpo.versao });
      expect(editado.corpo).toMatchObject({ numero: "002/2026", valorInicial: 1500 });
      expect((await admin("POST", "contratos", dados({ numero: "001/2026" }))).status).toBe(201);
      expect((await admin("PUT", "contratos/" + novo.corpo.id, { ...dados(), versao: novo.corpo.versao })).status).toBe(409);
    });

    test("RF-03 e RF-04 aprovação: exige PDF assinado, quem envia não aprova, devolução com motivo", async () => {
      const c = (await admin("POST", "contratos", dados())).corpo;
      expect((await admin("POST", "contratos/" + c.id + "/enviar", { versao: c.versao })).corpo.erro).toContain("Anexe");
      expect((await admin("POST", "contratos/" + c.id + "/anexos", pdf("<html>nao sou pdf</html>"))).status).toBe(400);
      expect((await admin("POST", "contratos/" + c.id + "/anexos", pdf("%PDF-1.4", "contrato.exe"))).status).toBe(400);
      expect((await leitor("POST", "contratos/" + c.id + "/anexos", pdf())).status).toBe(403);
      const anexo = await admin("POST", "contratos/" + c.id + "/anexos", pdf());
      expect(anexo.status).toBe(201);
      expect(anexo.corpo.sha256).toMatch(/^[a-f0-9]{64}$/);

      const enviado = await admin("POST", "contratos/" + c.id + "/enviar", { versao: c.versao });
      expect(enviado.corpo.etapa).toBe("em-aprovacao");
      expect((await admin("PUT", "contratos/" + c.id, { ...dados(), versao: enviado.corpo.versao })).status).toBe(409);
      expect((await admin("POST", "contratos/" + c.id + "/aprovar", { versao: enviado.corpo.versao })).status).toBe(403);
      expect((await leitor("POST", "contratos/" + c.id + "/aprovar", { versao: enviado.corpo.versao })).status).toBe(403);
      const devolvido = await gestor("POST", "contratos/" + c.id + "/devolver", { versao: enviado.corpo.versao, motivo: "Falta a garantia." });
      expect(devolvido.corpo).toMatchObject({ etapa: "rascunho", motivo: "Falta a garantia." });
      const reenviado = await admin("POST", "contratos/" + c.id + "/enviar", { versao: devolvido.corpo.versao });
      expect((await gestor("POST", "contratos/" + c.id + "/aprovar", { versao: reenviado.corpo.versao })).corpo).toMatchObject({ etapa: "vigente", aprovadoPor: "gestor.contratos@teste.local" });

      const baixado = await leitor("GET", "contratos/" + c.id + "/anexos/" + anexo.corpo.id);
      expect(baixado.tipo).toBe("application/pdf");
      expect(new TextDecoder().decode(baixado.corpo)).toBe("%PDF-1.4\n%teste\n");
      expect((await admin("POST", "contratos/" + c.id + "/anexos/" + anexo.corpo.id + "/arquivar")).status).toBe(409);
    });

    test("RF-05 a RF-07 vigente só muda por aditivo ou reajuste; encerramento, arquivo e histórico", async () => {
      const c = await vigente({ indice: "IPCA", dataBaseReajuste: hoje, valor: 1000 });
      expect((await admin("PUT", "contratos/" + c.id, { ...dados({ numero: c.numero, valor: 2000, indice: "IPCA", dataBaseReajuste: hoje }), versao: c.versao })).corpo.erro).toContain("aditivo");
      const gestao = await admin("PUT", "contratos/" + c.id, { ...dados({ numero: c.numero, inicio: c.inicio, fim: c.fim, indice: "IPCA", dataBaseReajuste: hoje }), centroCusto: "TI-01", versao: c.versao });
      expect(gestao.corpo.centroCusto).toBe("TI-01");

      const reajustado = await admin("POST", "contratos/" + c.id + "/reajustes", { versao: gestao.corpo.versao, percentual: 4.5 });
      expect(reajustado.corpo).toMatchObject({ valor: 1045, dataBaseReajuste: somarMeses(hoje, 12) });
      expect((await admin("POST", "contratos/" + c.id + "/reajustes", { versao: reajustado.corpo.versao, percentual: 4.5 })).corpo.erro).toContain("ainda não chegou");

      const aditivo = await admin("POST", "contratos/" + c.id + "/aditivos", { versao: reajustado.corpo.versao, descricao: "Inclui mais 2 módulos.", assinadoEm: hoje, novoValor: 1358.5, novoFim: em(700) });
      expect(aditivo.corpo).toMatchObject({ valor: 1358.5, fim: em(700) });
      const detalhe = (await leitor("GET", "contratos/" + c.id)).corpo;
      expect(detalhe.aditivos).toHaveLength(1);
      expect(detalhe.aditivos[0]).toMatchObject({ numero: 1, percentual: 30, fimAnterior: c.fim, valorAnterior: 1045 });
      expect(detalhe.acrescimoAcumulado).toBe(30);
      expect(detalhe.reajustes[0]).toMatchObject({ indice: "IPCA", percentual: 4.5, valorAnterior: 1000, valorNovo: 1045 });

      const versaoCliente = (await admin("GET", "clientes/" + cliente)).corpo.versao;
      expect((await admin("POST", "clientes/" + cliente + "/arquivar", { versao: versaoCliente })).corpo.erro).toContain("contratos em andamento");
      expect((await admin("POST", "contratos/" + c.id + "/arquivar", { versao: aditivo.corpo.versao })).status).toBe(409);
      expect((await leitor("POST", "contratos/" + c.id + "/encerrar", { versao: aditivo.corpo.versao, tipo: "rescindido", data: hoje, motivo: "x" })).status).toBe(403);
      const rescindido = await gestor("POST", "contratos/" + c.id + "/encerrar", { versao: aditivo.corpo.versao, tipo: "rescindido", data: hoje, motivo: "Acordo entre as partes." });
      expect(rescindido.corpo).toMatchObject({ etapa: "rescindido", encerradoEm: hoje, prazos: { situacao: "rescindido" } });
      expect((await gestor("POST", "contratos/" + c.id + "/aditivos", { versao: rescindido.corpo.versao, descricao: "x", assinadoEm: hoje })).status).toBe(409);
      expect((await gestor("POST", "contratos/" + c.id + "/arquivar", { versao: rescindido.corpo.versao })).status).toBe(200);
      expect((await leitor("GET", "contratos")).corpo.some((x: any) => x.id === c.id)).toBe(false);
      expect((await leitor("GET", "contratos?arquivados=true")).corpo.some((x: any) => x.id === c.id)).toBe(true);

      const historico = (await leitor("GET", "contratos/" + c.id + "/historico")).corpo;
      expect(historico.map((v: any) => v.valor.etapa)).toEqual(["rescindido", "rescindido", "vigente", "vigente", "vigente", "vigente", "em-aprovacao", "rascunho"]);
      const acoes = (await admin("GET", "auditoria")).corpo.filter((a: any) => a.alvo === c.id).map((a: any) => a.acao);
      expect(acoes).toEqual(expect.arrayContaining(["aplicar reajuste IPCA", "registrar aditivo 1", "rescindir contrato", "arquivar contrato", "anexar documento", "aprovar contrato"]));
    });

    test("RF-08 busca e filtros", async () => {
      const c = await vigente({ objeto: "Locação de impressoras", centroCusto: "ADM-7", fim: em(45) });
      const buscar = async (q: string) => (await leitor("GET", "contratos?" + q)).corpo.map((x: any) => x.id);
      expect(await buscar("q=impressora")).toContain(c.id);
      expect(await buscar("q=LOCACAO")).toContain(c.id);
      expect(await buscar("q=adm-7&natureza=receita")).toContain(c.id);
      expect(await buscar("q=impressora&natureza=despesa")).not.toContain(c.id);
      expect(await buscar("situacao=a-vencer&vence=60")).toContain(c.id);
      expect(await buscar("vence=30")).not.toContain(c.id);
      expect(await buscar("parte=" + cliente)).toContain(c.id);
      expect((await leitor("GET", "contratos?situacao=qualquer")).status).toBe(400);
    });

    test("RF-09 a RF-11 alertas por e-mail (DBOS), renovação automática e painel", async () => {
      const prazo = await vigente({ fim: em(30), avisoPrevio: 30, avisar: ["financeiro@teste.local"], objeto: "Contrato com aviso hoje" });
      const renovavel = await vigente({ inicio: em(-400), fim: em(-5), renovacaoAutomatica: true, prazoRenovacao: 12 });
      expect(renovavel.prazos.situacao).toBe("vencido");
      expect((await gestor("POST", "contratos/alertas")).status).toBe(403);

      const r = await verificarAgora();
      expect(r.renovados).toContain(renovavel.numero);
      expect(r.alertas).toBeGreaterThanOrEqual(2);
      const email = await esperarEmail("financeiro@teste.local", "pede atenção");
      expect(email.text).toContain(prazo.numero);
      expect(email.text).toContain("O prazo para avisar a outra parte (rescindir ou não renovar) termina hoje");
      expect(email.text).toContain("A vigência termina em 30 dias");
      expect(email.text).toContain(origem + "/contratos/" + prazo.id);

      const renovado = (await admin("GET", "contratos/" + renovavel.id)).corpo;
      expect(renovado.fim).toBe(somarMeses(em(-5), 12));
      expect(renovado.aditivos[0]).toMatchObject({ automatico: true, criadoPor: "Sistema", fimAnterior: em(-5) });

      const repetido = await admin("POST", "contratos/alertas");
      expect(repetido.status).toBe(200);
      expect(repetido.corpo).toMatchObject({ hoje, renovados: [], alertas: 0, emails: 0 });

      const painel = (await leitor("GET", "contratos/painel")).corpo;
      expect(painel.vencem[30]).toBeGreaterThanOrEqual(1);
      expect(painel.avisos30).toBeGreaterThanOrEqual(1);
      expect(painel.receitaMensal).toBeGreaterThan(0);
      expect(painel.compromissos.some((x: any) => x.contrato === prazo.id && x.tipo === "aviso" && x.dias === 0)).toBe(true);
    });

    test("migração 2: cadastros antigos viram cliente e o desfazer é recusado com contrato de despesa", async () => {
      const { db } = conexao;
      const id = crypto.randomUUID();
      await db.gravar({ chave: "app/cliente/" + id, valor: { id, nome: "Antigo", arquivado: false }, tx: null });
      expect((await migrar(db, passos, "up", "teste"))?.versao).toBe(2);
      expect((await db.obter<any>("app/cliente/" + id))?.valor.papel).toBe("cliente");
      await expect(migrar(db, passos, "undo", "teste")).rejects.toBeInstanceOf(MigracaoRecusada);
    });
  });
});
