// Visor de diagramas: abre cada figura en una ventana a pantalla completa,
// con zoom (rueda, botones, teclado, pellizco) y desplazamiento arrastrando.
(function () {
  const figuras = window.FIGURAS || [];
  const visor = document.getElementById('visor');
  const lienzo = document.getElementById('visor-lienzo');
  const img = document.getElementById('visor-img');
  const titulo = document.getElementById('visor-titulo');
  const pie = document.getElementById('visor-pie');
  const zoomTxt = document.getElementById('visor-zoom');
  const abrir = document.getElementById('visor-abrir');
  const bajar = document.getElementById('visor-bajar');
  if (!visor || !figuras.length) return;

  const MIN = 0.05, MAX = 8;
  let actual = 0, escala = 1, x = 0, y = 0;
  const punteros = new Map();
  let inicioPellizco = null;

  function aplicar() {
    img.style.transform = `translate(${x}px, ${y}px) scale(${escala})`;
    zoomTxt.textContent = Math.round(escala * 100) + ' %';
  }

  function ajustar() {
    const f = figuras[actual];
    const r = lienzo.getBoundingClientRect();
    const margen = 24;
    escala = Math.min((r.width - margen) / f.w, (r.height - margen) / f.h, 1.5);
    x = (r.width - f.w * escala) / 2;
    y = (r.height - f.h * escala) / 2;
    aplicar();
  }

  function zoomEn(nueva, cx, cy) {
    nueva = Math.min(MAX, Math.max(MIN, nueva));
    const r = lienzo.getBoundingClientRect();
    if (cx === undefined) { cx = r.width / 2; cy = r.height / 2; }
    x = cx - (cx - x) * (nueva / escala);
    y = cy - (cy - y) * (nueva / escala);
    escala = nueva;
    aplicar();
  }

  function mostrar(i) {
    actual = (i + figuras.length) % figuras.length;
    const f = figuras[actual];
    titulo.textContent = `Figura ${f.n}. ${f.corto}  (${actual + 1} de ${figuras.length})`;
    pie.innerHTML = f.pie;
    abrir.href = f.src;
    bajar.href = f.src;
    bajar.setAttribute('download', f.src.split('/').pop());
    img.alt = `Figura ${f.n}. ${f.corto}`;
    img.width = f.w;
    img.height = f.h;
    img.src = f.src;
    ajustar();
    history.replaceState(null, '', '#fig-' + f.n);
  }

  function abrirFigura(n) {
    const i = figuras.findIndex(f => f.n === n);
    if (i < 0) return;
    if (!visor.open) visor.showModal();
    mostrar(i);
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-fig]');
    if (b) abrirFigura(Number(b.dataset.fig));
  });

  visor.addEventListener('click', e => {
    const b = e.target.closest('[data-accion]');
    if (!b) return;
    const acc = b.dataset.accion;
    if (acc === 'cerrar') visor.close();
    else if (acc === 'anterior') mostrar(actual - 1);
    else if (acc === 'siguiente') mostrar(actual + 1);
    else if (acc === 'acercar') zoomEn(escala * 1.25);
    else if (acc === 'alejar') zoomEn(escala / 1.25);
    else if (acc === 'ajustar') ajustar();
    else if (acc === 'real') zoomEn(1);
  });

  visor.addEventListener('close', () => {
    history.replaceState(null, '', location.pathname + location.search);
    img.removeAttribute('src');
  });

  visor.addEventListener('keydown', e => {
    if (e.target.closest('a, button') && (e.key === 'Enter' || e.key === ' ')) return;
    const paso = 60;
    switch (e.key) {
      case 'ArrowRight': if (e.shiftKey) { x -= paso; aplicar(); } else mostrar(actual + 1); break;
      case 'ArrowLeft': if (e.shiftKey) { x += paso; aplicar(); } else mostrar(actual - 1); break;
      case 'ArrowUp': y += paso; aplicar(); break;
      case 'ArrowDown': y -= paso; aplicar(); break;
      case '+': case '=': zoomEn(escala * 1.25); break;
      case '-': case '_': zoomEn(escala / 1.25); break;
      case '0': ajustar(); break;
      case '1': zoomEn(1); break;
      default: return;
    }
    e.preventDefault();
  });

  lienzo.addEventListener('wheel', e => {
    e.preventDefault();
    const r = lienzo.getBoundingClientRect();
    const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015));
    zoomEn(escala * factor, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  lienzo.addEventListener('dblclick', e => {
    const r = lienzo.getBoundingClientRect();
    zoomEn(escala < 1 ? 1 : escala * 2, e.clientX - r.left, e.clientY - r.top);
  });

  lienzo.addEventListener('pointerdown', e => {
    lienzo.setPointerCapture(e.pointerId);
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    lienzo.classList.add('arrastrando');
    if (punteros.size === 2) {
      const [a, b] = [...punteros.values()];
      inicioPellizco = { d: Math.hypot(a.x - b.x, a.y - b.y), escala };
    }
  });

  lienzo.addEventListener('pointermove', e => {
    const previo = punteros.get(e.pointerId);
    if (!previo) return;
    const ahora = { x: e.clientX, y: e.clientY };
    punteros.set(e.pointerId, ahora);
    if (punteros.size === 2 && inicioPellizco) {
      const [a, b] = [...punteros.values()];
      const r = lienzo.getBoundingClientRect();
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      zoomEn(inicioPellizco.escala * d / inicioPellizco.d, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
    } else if (punteros.size === 1) {
      x += ahora.x - previo.x;
      y += ahora.y - previo.y;
      aplicar();
    }
  });

  function soltar(e) {
    punteros.delete(e.pointerId);
    if (punteros.size < 2) inicioPellizco = null;
    if (!punteros.size) lienzo.classList.remove('arrastrando');
  }
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', soltar);

  window.addEventListener('resize', () => { if (visor.open) ajustar(); });

  // Enlace directo a una figura: .../#fig-5 abre el visor
  const m = location.hash.match(/^#fig-(\d+)$/);
  if (m) abrirFigura(Number(m[1]));
})();
