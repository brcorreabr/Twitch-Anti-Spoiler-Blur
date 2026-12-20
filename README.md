<p align="center">
  <img src="icons/icon128.png" width="96" alt="">
</p>

<h1 align="center">Anti-Spoiler Blur para Twitch</h1>

<p align="center">Extensão para Google Chrome que desfoca o vídeo de lives da Twitch para evitar spoilers — o áudio e o chat continuam funcionando.</p>

---

## Funcionalidades

- **Blur automático por canal** — escolha canais que sempre abrem com o vídeo desfocado.
- **Blur automático por categoria de jogo** — ex.: tudo que for *Counter-Strike* fica desfocado, em qualquer canal. Se o streamer trocar de jogo no meio da live, o blur acompanha.
- **Autocomplete** — categorias buscadas direto na Twitch (com capa do jogo) e canais a partir da sua lista de seguidos.
- **4 níveis de intensidade** — Mínimo, Médio, Forte (blur + escurecido) e Tela preta.
- **Liga/desliga rápido** — pelo popup da extensão ou pelo atalho <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>B</kbd>.
- Funciona no site principal (`twitch.tv/canal`), no player *popout* e em players da Twitch embutidos em outros sites.

## Instalação

A extensão não está na Chrome Web Store; a instalação é manual (leva 1 minuto).

1. Baixe o arquivo `.zip` da versão mais recente na página de [**Releases**](../../releases) e extraia numa pasta que você não vá apagar.
   *Alternativa:* `git clone` este repositório.
2. Abra `chrome://extensions` no Chrome.
3. Ative o **Modo do desenvolvedor** (canto superior direito).
4. Clique em **Carregar sem compactação** e selecione a pasta extraída (a que contém o `manifest.json`).
5. *(Recomendado)* Clique no ícone de quebra-cabeça da barra do Chrome e fixe a extensão.

Funciona também em outros navegadores baseados em Chromium (Edge, Brave, Opera, Vivaldi).

### Atualizando

Baixe o novo `.zip`, substitua os arquivos da pasta e clique no botão de recarregar (↻) no cartão da extensão em `chrome://extensions`. Suas configurações são mantidas.

## Como usar

Clique no ícone da extensão para abrir o popup:

- **Cartão grande** — liga/desliga o blur na aba atual.
- **Canal / Categoria** — mostra o que está na aba e permite adicionar à lista com um clique.
- **Intensidade do blur** — escolha o nível.
- **Canais com blur / Categorias com blur** — digite para buscar e adicionar; <kbd>Enter</kbd> adiciona o texto digitado mesmo sem sugestão; <kbd>Backspace</kbd> com o campo vazio remove o último item.

O ícone ↗ no topo do popup abre as mesmas configurações numa aba.

### Lista de canais seguidos

A Twitch só fornece a lista de canais seguidos para quem está logado, então a extensão a lê do próprio site: abra **[Seguindo → Canais](https://www.twitch.tv/directory/following/channels)** logado e role a página até o fim uma vez. O contador no popup sobe enquanto você rola.

### Atalho de teclado

O padrão é <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>B</kbd>. Se aparecer "não definido" no rodapé do popup (outro programa já usa a combinação), clique em **Alterar atalho** ou acesse `chrome://extensions/shortcuts`.

## Limitações conhecidas

- **Blur por categoria pode deixar o vídeo visível por menos de 1 segundo** ao abrir a live, porque a categoria carrega depois do vídeo. Blur por canal é imediato.
- **No player popout**, a categoria só é reconhecida se você já abriu a página daquele canal antes (o popout não mostra a categoria; a extensão usa a última vista).
- A busca de categorias usa o endpoint interno do site da Twitch (não oficial); se a Twitch mudar algo, a busca pode parar — o <kbd>Enter</kbd> continua adicionando o texto digitado.
- A coleta de canais seguidos pela barra lateral só reconhece a Twitch em português ou inglês (a página *Seguindo → Canais* funciona em qualquer idioma).

## Privacidade

- Nenhum dado é coletado ou enviado para terceiros.
- Listas e preferências ficam no armazenamento do próprio Chrome (`chrome.storage`; sincronizadas entre seus computadores se a sincronização do Chrome estiver ligada).
- A única comunicação externa é o texto digitado na busca de categorias, enviado para `gql.twitch.tv` sem cookies nem login.

### Permissões

| Permissão | Por quê |
|---|---|
| `storage` | Guardar canais, categorias e intensidade. |
| `https://gql.twitch.tv/*` | Buscar categorias para o autocomplete. |
| Acesso a `*.twitch.tv` | Aplicar o blur no vídeo e ler canal/categoria da página. |

## Estrutura do projeto

```text
manifest.json    Configuração da extensão (Manifest V3)
background.js    Atalho de teclado
content.js       Roda na Twitch: detecta canal/categoria e aplica o blur
popup.html/js    Janela do ícone da extensão
options.html/js  Configurações (campos com autocomplete; reaproveitados no popup)
estilo.css       Estilos compartilhados
icons/           Ícones
```

Para desenvolver: carregue a pasta com **Carregar sem compactação** e, após editar, clique em recarregar (↻) no cartão da extensão.

### Gerando o .zip de um release

```powershell
New-Item -ItemType Directory -Force dist | Out-Null
tar.exe -a -c -f dist\anti-spoiler-blur.zip manifest.json background.js content.js popup.html popup.js options.html options.js estilo.css icons
```

---

Projeto independente, sem afiliação com a Twitch.
