// Configuração padrão (editável na página de Opções da extensão)
const PADRAO = { canais: [], categorias: [], intensidade: "minimo" };

// Níveis de intensidade (escolhidos no popup/Opções). "minimo" é o blur original.
const INTENSIDADES = {
  minimo: "filter: blur(55px) !important;",
  medio: "filter: blur(100px) !important;",
  forte: "filter: blur(160px) brightness(0.6) !important;",
  preto: "filter: none !important; opacity: 0 !important;",
};

const ID_ESTILO = "twitch-anti-spoiler-style";
const SELETOR_CATEGORIA = 'a[data-a-target="stream-game-link"]';

let config = { ...PADRAO };
let cacheCategorias = {}; // canal -> { slug, nome } (usado no player popout)

let blurAtivo = false;
let ultimaUrl = "";
let ultimaDecisao = null;
let urlMudouEm = 0;

// "Counter-Strike 2" / "counter-strike-2" / "Só Na Conversa" -> forma comparável
function normalizar(texto) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Descobre o canal da página atual:
//   www.twitch.tv/<canal>                 (site principal)
//   www.twitch.tv/popout/<canal>/...      (popout pelo site)
//   player.twitch.tv/?channel=<canal>     (player popout / embed)
function canalDaUrl() {
  const { hostname, pathname, searchParams } = new URL(window.location.href);

  if (hostname === "player.twitch.tv") {
    return (searchParams.get("channel") || "").toLowerCase();
  }

  const partes = pathname.split("/").filter(Boolean);
  if (partes[0] === "popout") return (partes[1] || "").toLowerCase();
  return (partes[0] || "").toLowerCase();
}

// Lê a categoria do link "stream-game-link" da página do canal.
// O nome vem traduzido ("Só Na Conversa"), o slug da URL não ("just-chatting").
function categoriaDaPagina() {
  const link = document.querySelector(SELETOR_CATEGORIA);
  if (!link) return null;
  const href = link.getAttribute("href") || "";
  const slug = decodeURIComponent(href.split("/directory/category/")[1] || "").split(/[/?#]/)[0];
  return { slug, nome: link.textContent.trim() };
}

// Guarda a categoria do canal para o player popout, que não mostra a categoria.
function atualizarCache(canal, categoria) {
  // Logo após trocar de canal o link antigo ainda pode estar na tela.
  if (Date.now() - urlMudouEm < 2000) return;
  const atual = cacheCategorias[canal];
  if (atual && atual.slug === categoria.slug && atual.nome === categoria.nome) return;
  cacheCategorias = { ...cacheCategorias, [canal]: categoria };
  chrome.storage.local.set({ cacheCategorias });
}

function categoriaAtual(canal) {
  const categoriaNaPagina = categoriaDaPagina();
  if (categoriaNaPagina) atualizarCache(canal, categoriaNaPagina);
  return categoriaNaPagina || cacheCategorias[canal] || null;
}

function categoriaNaLista(categoria) {
  if (!categoria) return false;
  const alvos = config.categorias.map(normalizar);
  return alvos.includes(normalizar(categoria.slug)) || alvos.includes(normalizar(categoria.nome));
}

// Por que o blur automático está ligado: "canal", "categoria" ou null
function motivoBlur() {
  const canal = canalDaUrl();
  if (!canal) return null;
  if (config.canais.includes(canal)) return "canal";
  return categoriaNaLista(categoriaAtual(canal)) ? "categoria" : null;
}

function deveBlur() {
  return motivoBlur() !== null;
}

function verificar() {
  const url = window.location.href;
  if (url !== ultimaUrl) {
    ultimaUrl = url;
    urlMudouEm = Date.now();
    ultimaDecisao = null;
  }

  // Só mexe no blur quando a decisão automática muda (troca de canal,
  // troca de categoria na live, config alterada). Assim o clique manual
  // no ícone continua valendo até a próxima mudança.
  const decisao = deveBlur();
  if (decisao !== ultimaDecisao) {
    ultimaDecisao = decisao;
    blurAtivo = decisao;
    aplicarEstilo(blurAtivo);
  }
}

function aplicarEstilo(ativo) {
  let styleTag = document.getElementById(ID_ESTILO);
  if (!styleTag) {
    styleTag = document.createElement("style");
    styleTag.id = ID_ESTILO;
    (document.head || document.documentElement).appendChild(styleTag);
  }

  const regra = INTENSIDADES[config.intensidade] || INTENSIDADES.minimo;
  styleTag.textContent = ativo
    ? `video { ${regra} transition: filter 0.2s ease, opacity 0.2s ease; }`
    : `video { filter: none !important; transition: filter 0.2s ease, opacity 0.2s ease; }`;
}

// Mensagens do popup e do atalho de teclado
chrome.runtime.onMessage.addListener((msg, _remetente, responder) => {
  if (msg.acao === "alternar_blur") {
    blurAtivo = !blurAtivo;
    aplicarEstilo(blurAtivo);
  }
  if (msg.acao === "definir_blur") {
    blurAtivo = !!msg.ativo;
    aplicarEstilo(blurAtivo);
  }
  if (msg.acao === "estado" && window === window.top) {
    const canal = canalDaUrl();
    responder({
      canal,
      categoria: canal ? categoriaAtual(canal) : null,
      blurAtivo,
      motivo: motivoBlur(),
    });
  }
});

// Config salva nas Opções: reavalia na hora
chrome.storage.onChanged.addListener((mudancas, area) => {
  if (area === "sync" && (mudancas.canais || mudancas.categorias)) {
    if (mudancas.canais) config.canais = mudancas.canais.newValue || [];
    if (mudancas.categorias) config.categorias = mudancas.categorias.newValue || [];
    ultimaDecisao = null;
    verificar();
  }
  if (area === "sync" && mudancas.intensidade) {
    // Só troca o nível; não mexe no liga/desliga manual
    config.intensidade = mudancas.intensidade.newValue || PADRAO.intensidade;
    aplicarEstilo(blurAtivo);
  }
  if (area === "local" && mudancas.cacheCategorias) {
    cacheCategorias = mudancas.cacheCategorias.newValue || {};
  }
  if (area === "local" && mudancas.canaisSeguidos) {
    canaisSeguidos = new Set(mudancas.canaisSeguidos.newValue || []);
  }
});

// ---------------------------------------------------------------------------
// Coleta dos canais seguidos (para o autocomplete das Opções).
// Fontes: a página www.twitch.tv/directory/following/channels (lista completa,
// carregada conforme você rola) e a seção "Canais seguidos" da barra lateral.
// ---------------------------------------------------------------------------
const ROTAS_RESERVADAS = new Set([
  "directory", "videos", "settings", "subscriptions", "inventory", "wallet",
  "drops", "friends", "search", "p", "jobs", "turbo", "prime", "downloads",
  "store", "u", "moderator", "popout", "following", "messages", "payments",
]);
let canaisSeguidos = new Set();

function loginDoLink(link) {
  const href = link.getAttribute("href") || "";
  const m = href.match(/^\/([a-zA-Z0-9_]{2,25})\/?$/);
  if (!m) return null;
  const login = m[1].toLowerCase();
  return ROTAS_RESERVADAS.has(login) ? null : login;
}

function coletarCanaisSeguidos() {
  if (window !== window.top || !/(^|\.)twitch\.tv$/.test(location.hostname)) return;
  if (location.hostname === "player.twitch.tv") return;

  const links = [];
  if (location.pathname.startsWith("/directory/following/channels")) {
    links.push(...document.querySelectorAll("main a[href]"));
  }
  for (const secao of document.querySelectorAll("[aria-label]")) {
    const rotulo = secao.getAttribute("aria-label").toLowerCase();
    if (rotulo.includes("canais seguidos") || rotulo.includes("followed channels")) {
      links.push(...secao.querySelectorAll("a[href]"));
    }
  }

  let novos = 0;
  for (const link of links) {
    const login = loginDoLink(link);
    if (login && !canaisSeguidos.has(login)) {
      canaisSeguidos.add(login);
      novos++;
    }
  }
  if (novos) chrome.storage.local.set({ canaisSeguidos: [...canaisSeguidos].sort() });
}

async function iniciar() {
  const [sync, local] = await Promise.all([
    chrome.storage.sync.get(PADRAO),
    chrome.storage.local.get({ cacheCategorias: {}, canaisSeguidos: [] }),
  ]);
  config = { canais: sync.canais, categorias: sync.categorias, intensidade: sync.intensidade };
  cacheCategorias = local.cacheCategorias;
  canaisSeguidos = new Set(local.canaisSeguidos);

  coletarCanaisSeguidos();
  setInterval(coletarCanaisSeguidos, 3000);

  // A Twitch é SPA e a categoria carrega depois do vídeo: verifica com frequência.
  verificar();
  setInterval(verificar, 500);
}

iniciar();
