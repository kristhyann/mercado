// Aplica o tema antes da primeira pintura. Arquivo separado para dispensar script inline na CSP.
(function () {
  var theme = 'auto';
  try {
    theme = localStorage.getItem('ht-theme') || 'auto';
  } catch {
    // Armazenamento bloqueado: segue o tema do sistema.
  }
  var dark = theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
