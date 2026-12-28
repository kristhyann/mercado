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

  // Se o app não assumir a tela a tempo, explica e oferece saída em vez de deixá-la vazia.
  setTimeout(function () {
    var retry = document.getElementById('boot-retry');
    if (!retry) return;
    document.getElementById('boot-text').textContent =
      'O app está demorando para abrir. Feche outras abas ou janelas do HT Notify e tente de novo. Seus dados continuam salvos.';
    retry.hidden = false;
    retry.addEventListener('click', function () {
      retry.disabled = true;
      var reload = function () {
        location.reload();
      };
      if (!navigator.onLine || !navigator.serviceWorker) return reload();
      // Descarta só os arquivos do app guardados no aparelho, que podem estar danificados.
      setTimeout(reload, 3000);
      navigator.serviceWorker
        .getRegistration()
        .then(function (registration) {
          return registration && registration.unregister();
        })
        .then(reload, reload);
    });
  }, 7000);
})();
