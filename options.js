const PADRAO_SYNC = { canais: [], categorias: [], rotulosCategorias: {}, intensidade: "minimo" };

// Mesmos níveis do content.js; "previa" é o filtro da miniatura (escala reduzida)
const NIVEIS = [
  { valor: "minimo", rotulo: "Mínimo", previa: "blur(2px)" },
  { valor: "medio", rotulo: "Médio", previa: "blur(4px)" },
  { valor: "forte", rotulo: "Forte", previa: "blur(6px) brightness(0.6)" },
  { valor: "preto", rotulo: "Tela preta", previa: null },
];
const PADRAO_LOCAL = { canaisSeguidos: [] };

// Endpoint GraphQL que o próprio site da Twitch usa (não oficial; não precisa de login).
const GQL_URL = "https://gql.twitch.tv/gql";
const GQL_CLIENT_ID = "kimne78kx3ncx6brgo4mv6wki5h1ko";

let sync = { ...PADRAO_SYNC };
let canaisSeguidos = [];

// --- Utilidades --------------------------------------------------------------

function el(tag, props = {}, ...filhos) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...filhos.filter((f) => f != null));
  return e;
}

let timerStatus;
function mostrarSalvo() {
  const s = document.getElementById("status");
  s.classList.add("visivel");
  clearTimeout(timerStatus);
  timerStatus = setTimeout(() => s.classList.remove("visivel"), 1200);
}

async function salvar(parcial) {
  Object.assign(sync, parcial);
  await chrome.storage.sync.set(parcial);
  mostrarSalvo();
}

// --- Busca de categorias -----------------------------------------------------

async function buscarCategorias(texto) {
  const resp = await fetch(GQL_URL, {
    method: "POST",
    credentials: "omit",
    headers: { "Client-Id": GQL_CLIENT_ID, "Content-Type": "application/json" },
    body: JSON.stringify({
      query:
        "query($q:String!){searchCategories(query:$q,first:10){edges{node{displayName slug boxArtURL(width:52,height:72)}}}}",
      variables: { q: texto },
    }),
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const json = await resp.json();
  const edges = json?.data?.searchCategories?.edges;
  if (!Array.isArray(edges)) throw new Error("Resposta inesperada");
  return edges.map(({ node }) => ({
    valor: node.slug,
    rotulo: node.displayName,
    imagem: node.boxArtURL,
  }));
}

// --- Campo de tags com autocomplete ------------------------------------------
//   itens()            -> lista atual de valores
//   salvarItens(lista) -> persiste a nova lista
//   sugerir(texto)     -> Promise<[{ valor, rotulo, imagem?, detalhe? }]>
//   rotuloDe(valor)    -> { rotulo, imagem? } para desenhar o chip
//   aoEscolher(item)   -> opcional, chamado ao escolher uma sugestão
//   textoLivre(texto)  -> converte o texto digitado num valor (Enter sem sugestão)

function criarCampoTags(container, opcoes) {
  const tags = el("div", { className: "tags" });
  const input = el("input", { type: "text", placeholder: opcoes.placeholder, autocomplete: "off", spellcheck: false });
  const lista = el("ul", { className: "sugestoes", hidden: true, role: "listbox" });
  container.append(tags, lista);

  let sugestoes = [];
  let ativa = -1;
  let sequencia = 0;
  let debounce;

  tags.append(input);

  // Recria só os chips: o input fica no lugar para não perder o foco
  function desenharChips() {
    tags.querySelectorAll(".chip").forEach((c) => c.remove());
    for (const valor of opcoes.itens()) {
      const { rotulo, imagem } = opcoes.rotuloDe(valor);
      const remover = el("button", { type: "button", title: "Remover", textContent: "×" });
      remover.addEventListener("click", (ev) => {
        ev.stopPropagation();
        opcoes.salvarItens(opcoes.itens().filter((v) => v !== valor));
        desenharChips();
      });
      input.before(
        el("span", { className: "chip", title: valor },
          imagem ? el("img", { src: imagem, alt: "" }) : null,
          el("span", { textContent: rotulo }),
          remover)
      );
    }
  }

  function fechar() {
    lista.hidden = true;
    sugestoes = [];
    ativa = -1;
  }

  function desenharSugestoes(itens, aviso) {
    const atuais = new Set(opcoes.itens());
    sugestoes = itens.filter((s) => !atuais.has(s.valor));
    ativa = sugestoes.length ? 0 : -1;
    lista.replaceChildren();

    sugestoes.forEach((s, i) => {
      const li = el("li", { role: "option" },
        s.imagem ? el("img", { src: s.imagem, alt: "" }) : null,
        el("span", { textContent: s.rotulo }),
        s.detalhe ? el("span", { className: "detalhe", textContent: s.detalhe }) : null);
      li.addEventListener("mousedown", (ev) => {
        ev.preventDefault(); // não tira o foco do input
        escolher(s);
      });
      li.addEventListener("mouseenter", () => marcar(i));
      lista.append(li);
    });

    if (aviso) lista.append(el("li", { className: "aviso", textContent: aviso }));
    lista.hidden = lista.children.length === 0;
    marcar(ativa);
  }

  function marcar(i) {
    ativa = i;
    [...lista.querySelectorAll("li[role=option]")].forEach((li, j) => {
      li.classList.toggle("ativa", j === i);
      if (j === i) li.scrollIntoView({ block: "nearest" });
    });
  }

  function adicionar(valor) {
    if (!valor || opcoes.itens().includes(valor)) return;
    opcoes.salvarItens([...opcoes.itens(), valor]);
  }

  function escolher(s) {
    opcoes.aoEscolher?.(s);
    adicionar(s.valor);
    input.value = "";
    fechar();
    desenharChips();
    input.focus();
  }

  async function atualizarSugestoes() {
    const texto = input.value.trim();
    const minha = ++sequencia;
    try {
      const itens = await opcoes.sugerir(texto);
      if (minha !== sequencia) return; // resposta antiga
      desenharSugestoes(itens, itens.length || !texto ? opcoes.avisoVazio?.(texto) : "Nada encontrado — Enter adiciona o texto digitado");
    } catch {
      if (minha !== sequencia) return;
      desenharSugestoes([], "Busca indisponível — Enter adiciona o texto digitado");
    }
  }

  input.addEventListener("input", () => {
    clearTimeout(debounce);
    debounce = setTimeout(atualizarSugestoes, opcoes.atraso ?? 0);
  });
  input.addEventListener("focus", atualizarSugestoes);
  input.addEventListener("blur", fechar);
  tags.addEventListener("click", () => input.focus());

  input.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown" && sugestoes.length) {
      ev.preventDefault();
      marcar((ativa + 1) % sugestoes.length);
    } else if (ev.key === "ArrowUp" && sugestoes.length) {
      ev.preventDefault();
      marcar((ativa - 1 + sugestoes.length) % sugestoes.length);
    } else if (ev.key === "Enter") {
      ev.preventDefault();
      if (ativa >= 0 && sugestoes[ativa] && !lista.hidden) {
        escolher(sugestoes[ativa]);
      } else if (input.value.trim()) {
        adicionar(opcoes.textoLivre(input.value.trim()));
        input.value = "";
        fechar();
        desenharChips();
      }
    } else if (ev.key === "Escape") {
      fechar();
    } else if (ev.key === "Backspace" && !input.value && opcoes.itens().length) {
      opcoes.salvarItens(opcoes.itens().slice(0, -1));
      desenharChips();
    }
  });

  desenharChips();
  return { redesenhar: desenharChips };
}

// --- Seletor de intensidade --------------------------------------------------

function criarSeletorIntensidade(container) {
  const botoes = NIVEIS.map((nivel) => {
    const imagem = el("span", { className: "imagem" });
    if (nivel.previa) imagem.style.filter = nivel.previa;
    else imagem.style.opacity = "0";
    const botao = el("button", { type: "button", className: "nivel", title: nivel.rotulo },
      el("span", { className: "previa" }, imagem),
      el("span", { textContent: nivel.rotulo }));
    botao.addEventListener("click", () => {
      salvar({ intensidade: nivel.valor });
      marcar();
    });
    botao.dataset.valor = nivel.valor;
    return botao;
  });
  container.replaceChildren(...botoes);

  function marcar() {
    for (const b of botoes) b.classList.toggle("selecionado", b.dataset.valor === sync.intensidade);
  }
  marcar();
  return { marcar };
}

// --- Montagem da página --------------------------------------------------------

function atualizarInfoSeguidos() {
  document.getElementById("info-seguidos").textContent = canaisSeguidos.length
    ? `${canaisSeguidos.length} canais seguidos coletados.`
    : "Nenhum canal seguido coletado ainda.";
}

async function iniciar() {
  sync = await chrome.storage.sync.get(PADRAO_SYNC);
  ({ canaisSeguidos } = await chrome.storage.local.get(PADRAO_LOCAL));
  atualizarInfoSeguidos();

  const seletorIntensidade = criarSeletorIntensidade(document.getElementById("intensidade"));

  const campoCanais = criarCampoTags(document.getElementById("campo-canais"), {
    placeholder: "Adicionar canal…",
    itens: () => sync.canais,
    salvarItens: (canais) => salvar({ canais }),
    rotuloDe: (valor) => ({ rotulo: valor }),
    textoLivre: (texto) => texto.replace(/^@/, "").replace(/^.*twitch\.tv\//i, "").split(/[/?#]/)[0].toLowerCase(),
    sugerir: async (texto) => {
      const t = texto.toLowerCase();
      const comeca = canaisSeguidos.filter((c) => c.startsWith(t));
      const contem = canaisSeguidos.filter((c) => !c.startsWith(t) && c.includes(t));
      return [...comeca, ...contem].slice(0, 50).map((c) => ({ valor: c, rotulo: c, detalhe: "seguindo" }));
    },
    avisoVazio: () =>
      canaisSeguidos.length ? null : "Abra a página “Seguindo” da Twitch logado para carregar seus canais",
  });

  const campoCategorias = criarCampoTags(document.getElementById("campo-categorias"), {
    placeholder: "Buscar categoria…",
    atraso: 250,
    itens: () => sync.categorias,
    salvarItens: (categorias) => {
      // Mantém só os rótulos das categorias que continuam na lista
      const rotulosCategorias = {};
      for (const c of categorias) if (sync.rotulosCategorias[c]) rotulosCategorias[c] = sync.rotulosCategorias[c];
      return salvar({ categorias, rotulosCategorias });
    },
    aoEscolher: (s) => {
      sync.rotulosCategorias = { ...sync.rotulosCategorias, [s.valor]: { rotulo: s.rotulo, imagem: s.imagem } };
    },
    rotuloDe: (valor) => sync.rotulosCategorias[valor] || { rotulo: valor },
    textoLivre: (texto) => texto,
    sugerir: (texto) => (texto ? buscarCategorias(texto) : Promise.resolve([])),
  });

  document.getElementById("limpar-seguidos").addEventListener("click", async () => {
    await chrome.storage.local.set({ canaisSeguidos: [] });
  });

  // Lista de seguidos atualiza ao vivo enquanto você rola a página "Seguindo"
  chrome.storage.onChanged.addListener((mudancas, area) => {
    if (area === "local" && mudancas.canaisSeguidos) {
      canaisSeguidos = mudancas.canaisSeguidos.newValue || [];
      atualizarInfoSeguidos();
    }
    if (area === "sync" && mudancas.canais) {
      sync.canais = mudancas.canais.newValue || [];
      campoCanais.redesenhar();
    }
    if (area === "sync" && mudancas.intensidade) {
      sync.intensidade = mudancas.intensidade.newValue || PADRAO_SYNC.intensidade;
      seletorIntensidade.marcar();
    }
    if (area === "sync" && mudancas.rotulosCategorias) {
      sync.rotulosCategorias = mudancas.rotulosCategorias.newValue || {};
    }
    if (area === "sync" && mudancas.categorias) {
      sync.categorias = mudancas.categorias.newValue || [];
      campoCategorias.redesenhar();
    }
  });
}

iniciar();
