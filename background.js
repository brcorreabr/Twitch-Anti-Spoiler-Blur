// Atalho de teclado (Alt+Shift+B por padrão): alterna o blur na aba atual.
// O clique no ícone abre o popup (popup.html).
chrome.commands.onCommand.addListener(async (comando) => {
  if (comando !== "alternar-blur") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  // Em abas sem o content script (fora da Twitch) não há quem receba a mensagem.
  chrome.tabs.sendMessage(tab.id, { acao: "alternar_blur" }).catch(() => {});
});
