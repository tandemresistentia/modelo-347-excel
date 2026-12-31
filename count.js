// Adds one to a public counter for each page view and each trial-file download. No cookies, no outside script,
// and nothing from the sheet or the form is sent.
(() => {
  if (location.hostname !== 'tandemresistentia.github.io') return;
  if (location.search.includes('nocontar')) localStorage.setItem('nocontar', '1');
  if (localStorage.getItem('nocontar')) return;
  const count = key => {
    const i = new Image();
    i.referrerPolicy = 'no-referrer';
    i.src = 'https://abacus.jasoncameron.dev/hit/tandemresistentia-modelo-347-excel/' + key + '?t=' + Date.now();
  };
  count('visitas');
  document.addEventListener('click', e => { if (e.target.closest('a[download^="PRUEBA"]')) count('descargas-prueba'); });
})();
