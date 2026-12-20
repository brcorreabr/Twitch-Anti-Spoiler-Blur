// Cartão "esta aba" do popup. Os campos de canais/categorias vêm do options.js
// (carregado antes deste arquivo; PADRAO_SYNC e el() são definidos lá).

const SVG_OLHO_FECHADO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><path d="M3 3l18 18"/></svg>';
const SVG_OLHO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const SVG_TV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M8 21h8"/></svg>';

let abaId = null;
let estado = null; // { canal, categoria: { slug, nome } | null, blurAtivo, motivo }
let cfg = { ...PADRAO_SYNC };

function normalizarCategoria(texto) {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function categoriaEstaNaLista(categoria) {
  const alvos = cfg.categorias.map(normalizarCategoria);
  return alvos.includes(normalizarCategoria(categoria.slug)) || alvos.includes(normalizarCategoria(categoria.nome));
}

async function lerEstado() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  abaId = tab?.id ?? null;
  if (abaId == null) return null;
  try {
    return (await chrome.tabs.sendMessage(abaId, { acao: "estado" }, { frameId: 0 })) ?? null;
  } catch {
    return null; // aba fora da Twitch: não há content script
  }
}

function criarTile({ ligado, titulo, sub, desabilitado, icone }) {
  const tile = el("button", { type: "button", className: "tile" + (ligado ? " ligado" : "") + (desabilitado ? " desabilitado" : "") });
  const simbolo = el("span", { className: "simbolo" });
  simbolo.innerHTML = icone;
  tile.append(
    simbolo,
    el("span", { className: "textos" }, el("div", { className: "titulo", textContent: titulo }), el("div", { className: "sub", textContent: sub })),
    desabilitado ? null : el("span", { className: "chave" })
  );
  if (desabilitado) tile.disabled = true;
  return tile;
}

function linha(rotulo, valorEl, acaoEl) {
  return el("div", { className: "linha" }, el("span", { className: "rotulo", textContent: rotulo }), valorEl, acaoEl);
}

function desenharEstado() {
  const secao = document.getElementById("estado-aba");

  if (!estado) {
    secao.replaceChildren(criarTile({
      ligado: false, desabilitado: true, icone: SVG_TV,
      titulo: "Nenhuma página da Twitch",
      sub: "Abra uma live na Twitch para controlar o blur aqui.",
    }));
    return;
  }

  const { canal, categoria, blurAtivo, motivo } = estado;
  let sub;
  if (motivo && blurAtivo) sub = motivo === "canal" ? "Automático: o canal está na lista" : "Automático: a categoria está na lista";
  else if (motivo) sub = "Desligado manualmente nesta aba";
  else if (blurAtivo) sub = "Ligado manualmente nesta aba";
  else sub = "Clique para desfocar o vídeo";

  const tile = criarTile({
    ligado: blurAtivo, icone: blurAtivo ? SVG_OLHO_FECHADO : SVG_OLHO,
    titulo: blurAtivo ? "Blur ligado" : "Blur desligado", sub,
  });
  tile.addEventListener("click", async () => {
    const ativo = !estado.blurAtivo;
    await chrome.tabs.sendMessage(abaId, { acao: "definir_blur", ativo }).catch(() => {});
    estado.blurAtivo = ativo;
    desenharEstado();
  });

  // Linha do canal
  let acaoCanal = null;
  if (canal && cfg.canais.includes(canal)) {
    acaoCanal = el("span", { className: "na-lista", textContent: "✓ na lista" });
  } else if (canal) {
    acaoCanal = el("button", { type: "button", className: "botao-mini", textContent: "+ Adicionar" });
    acaoCanal.addEventListener("click", () => chrome.storage.sync.set({ canais: [...cfg.canais, canal] }));
  }
  const valorCanal = el("span", { className: "valor" },
    canal ? el("span", { textContent: canal }) : el("span", { className: "vazio", textContent: "—" }));

  // Linha da categoria
  let acaoCategoria = null;
  if (categoria && categoriaEstaNaLista(categoria)) {
    acaoCategoria = el("span", { className: "na-lista", textContent: "✓ na lista" });
  } else if (categoria) {
    acaoCategoria = el("button", { type: "button", className: "botao-mini", textContent: "+ Adicionar" });
    acaoCategoria.addEventListener("click", () =>
      chrome.storage.sync.set({
        categorias: [...cfg.categorias, categoria.slug],
        rotulosCategorias: { ...cfg.rotulosCategorias, [categoria.slug]: { rotulo: categoria.nome } },
      })
    );
  }
  const imagem = categoria && cfg.rotulosCategorias[categoria.slug]?.imagem;
  const valorCategoria = el("span", { className: "valor" },
    imagem ? el("img", { src: imagem, alt: "" }) : null,
    categoria
      ? el("span", { textContent: categoria.nome || categoria.slug })
      : el("span", { className: "vazio", textContent: canal ? "carregando…" : "—" }));

  secao.replaceChildren(
    tile,
    el("div", { className: "linhas" },
      linha("Canal", valorCanal, acaoCanal),
      linha("Categoria", valorCategoria, acaoCategoria))
  );
}

let ultimoDesenho = "";

// Redesenha só quando algo mudou: redesenhar à toa pode engolir um clique
async function atualizar() {
  estado = await lerEstado();
  const assinatura = JSON.stringify([estado, cfg.canais, cfg.categorias, cfg.rotulosCategorias]);
  if (assinatura === ultimoDesenho) return;
  ultimoDesenho = assinatura;
  desenharEstado();
}

async function iniciarPopup() {
  cfg = await chrome.storage.sync.get(PADRAO_SYNC);
  await atualizar();

  chrome.storage.onChanged.addListener((mudancas, area) => {
    if (area !== "sync") return;
    for (const [chave, { newValue }] of Object.entries(mudancas)) cfg[chave] = newValue ?? PADRAO_SYNC[chave];
    // O content script reavalia o blur ao ver a mudança; lê o estado logo depois
    setTimeout(atualizar, 150);
  });

  // A categoria pode carregar depois que o popup abriu
  setInterval(atualizar, 1000);

  document.getElementById("abrir-opcoes").addEventListener("click", () => chrome.runtime.openOptionsPage());
  document.getElementById("mudar-atalho").addEventListener("click", () =>
    chrome.tabs.create({ url: "chrome://extensions/shortcuts" }));

  const comandos = await chrome.commands.getAll();
  const atalho = comandos.find((c) => c.name === "alternar-blur")?.shortcut;
  document.getElementById("atalho").textContent = atalho || "não definido";
}

iniciarPopup();
