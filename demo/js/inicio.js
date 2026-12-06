// Arranque: carga los datos guardados (o genera el historial de ejemplo), conecta el menú,
// la navegación por #/ruta, el modal de documentos, la impresión y los atajos de teclado.
(function () {
  'use strict';
  const D = window.Demo;
  const { $ } = D;

  if (!D.cargar()) D.generarDatos();
  D.pintarBarraTurno();

  // Menú lateral en pantallas chicas
  $('btn-menu').addEventListener('click', () => {
    const abierto = document.body.classList.toggle('menu-abierto');
    $('btn-menu').setAttribute('aria-expanded', String(abierto));
  });
  document.addEventListener('click', e => {
    if (document.body.classList.contains('menu-abierto') && !e.target.closest('#menu-lateral, #btn-menu')) D.cerrarMenu();
  });

  $('btn-reiniciar').addEventListener('click', () =>
    D.confirmar('¿Reiniciar la demo?', 'Se borran las ventas, arqueos, inventarios y cotizaciones que hiciste, y vuelven los datos de ejemplo.', 'Reiniciar', '#f14668')
      .then(ok => { if (ok) D.reiniciar(); }));

  // Documentos
  $('modal-ticket').addEventListener('click', e => { if (e.target.closest('[data-cerrar]')) D.cerrarDocumento(); });
  $('btn-imprimir').addEventListener('click', () => window.print());
  window.addEventListener('beforeprint', () => document.body.classList.toggle('imprimir-doc', D.documentoAbierto()));
  window.addEventListener('afterprint', () => document.body.classList.remove('imprimir-doc'));

  // Atajos: Escape cierra el documento; las teclas F solo actúan en el punto de venta
  document.addEventListener('keydown', e => {
    if (D.documentoAbierto()) { if (e.key === 'Escape') D.cerrarDocumento(); return; }
    if (Swal.isVisible()) return;
    if (e.key === 'Escape' && document.body.classList.contains('menu-abierto')) { D.cerrarMenu(); return; }
    if (D.vistaActual === 'venta') D.atajosPos(e);
  });

  // Otra pestaña con la demo abierta: se recargan los datos al volver
  window.addEventListener('storage', () => { if (D.cargar()) { D.pintarBarraTurno(); D.refrescar(); } });

  window.addEventListener('hashchange', () => D.ir(D.desdeHash()));
  D.ir(D.desdeHash());
})();
