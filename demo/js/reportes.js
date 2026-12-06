// Reporte general: indicadores del periodo, ventas por día (efectivo/QR), productos
// más vendidos, ventas por laboratorio, cuadre de caja y alertas de inventario.
// Gráficos en SVG con tooltip y su tabla equivalente.
(function () {
  'use strict';
  const D = window.Demo;
  const { $, moneda, esc, r2 } = D;

  // Paleta categórica de referencia (slots 1 y 2) para la serie Efectivo / QR
  const SERIES = [
    { clave: 'efectivo', nombre: 'Efectivo', color: 'var(--serie-1)' },
    { clave: 'qr', nombre: 'QR', color: 'var(--serie-2)' },
  ];
  let periodo = '7';

  const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const etiquetaDia = clave => { const [a, m, d] = clave.split('-').map(Number); const f = new Date(a, m - 1, d); return DIAS[f.getDay()] + ' ' + d; };
  const compacto = n => (n >= 1000 ? (Math.round(n / 100) / 10).toLocaleString('es-BO') + ' mil' : Math.round(n).toLocaleString('es-BO'));

  function rango() {
    const hoy = new Date();
    const dias = periodo === 'todo' ? 3650 : +periodo;
    const desde = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - (dias - 1));
    const claves = [];
    if (periodo !== 'todo') for (let i = 0; i < dias; i++) claves.push(D.diaClave(new Date(desde.getFullYear(), desde.getMonth(), desde.getDate() + i).toISOString()));
    return { desde: D.diaClave(desde.toISOString()), claves };
  }

  function datos() {
    const { desde, claves } = rango();
    const ventas = D.estado.ventas.filter(v => D.diaClave(v.fecha) >= desde);
    const validas = ventas.filter(v => v.estado === 'VALIDA');
    let dias = claves;
    if (periodo === 'todo') dias = [...new Set(validas.map(v => D.diaClave(v.fecha)))].sort();
    const porDia = dias.map(k => {
      const del = validas.filter(v => D.diaClave(v.fecha) === k);
      return { clave: k, etiqueta: etiquetaDia(k), n: del.length, efectivo: r2(del.reduce((s, v) => s + v.efectivo, 0)), qr: r2(del.reduce((s, v) => s + v.qr, 0)) };
    });
    const prod = new Map();
    const labs = new Map();
    let costo = 0, unidades = 0;
    validas.forEach(v => v.lineas.forEach(l => {
      const p = D.producto(l.codigo);
      const x = prod.get(l.codigo) || { nombre: l.nombre, cant: 0, monto: 0, ganancia: 0 };
      x.cant += l.cant; x.monto += l.cant * l.precio; x.ganancia += l.cant * (l.precio - l.costo);
      prod.set(l.codigo, x);
      const y = labs.get(p.lab) || { lab: p.lab, monto: 0, ganancia: 0, cant: 0 };
      y.monto += l.cant * l.precio; y.ganancia += l.cant * (l.precio - l.costo); y.cant += l.cant;
      labs.set(p.lab, y);
      costo += l.cant * l.costo; unidades += l.cant;
    }));
    const total = r2(validas.reduce((s, v) => s + v.total, 0));
    const turnos = D.estado.turnos.filter(t => t.estado === 'cerrado' && D.diaClave(t.apertura) >= desde);
    return {
      ventas, validas, porDia, total, costo: r2(costo), unidades,
      efectivo: r2(validas.reduce((s, v) => s + v.efectivo, 0)), qr: r2(validas.reduce((s, v) => s + v.qr, 0)),
      top: [...prod.values()].sort((a, b) => b.cant - a.cant || b.monto - a.monto).slice(0, 8),
      labs: [...labs.values()].sort((a, b) => b.monto - a.monto),
      turnos, anuladas: ventas.filter(v => v.estado === 'ANULADA'),
    };
  }

  // ---- Gráfico de columnas apiladas: ventas por día ------------------------------------
  function columnasPorDia(porDia) {
    const W = 680, H = 250, m = { t: 22, r: 8, b: 30, l: 46 };
    const ancho = W - m.l - m.r, alto = H - m.t - m.b;
    const max = Math.max(1, ...porDia.map(d => d.efectivo + d.qr));
    const paso = max > 1500 ? 500 : max > 600 ? 200 : max > 250 ? 100 : 50;
    const tope = Math.ceil(max / paso) * paso;
    const y = v => m.t + alto - (v / tope) * alto;
    const banda = ancho / porDia.length;
    const bw = Math.min(46, banda * 0.62);
    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="viz-svg" role="img" aria-label="Ventas por día, efectivo y QR">';
    for (let v = 0; v <= tope; v += paso) {
      svg += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="viz-grid' + (v === 0 ? ' viz-base' : '') + '"/>' +
        '<text x="' + (m.l - 6) + '" y="' + (y(v) + 4) + '" class="viz-eje" text-anchor="end">' + compacto(v) + '</text>';
    }
    const maxDia = porDia.reduce((a, d) => (d.efectivo + d.qr > a.efectivo + a.qr ? d : a), porDia[0]);
    porDia.forEach((d, i) => {
      const x = m.l + banda * i + (banda - bw) / 2;
      const total = d.efectivo + d.qr;
      let base = 0;
      SERIES.forEach((s, k) => {
        const v = d[s.clave];
        if (v <= 0) return;
        const y0 = y(base), y1 = y(base + v);
        const arriba = k === SERIES.length - 1 || SERIES.slice(k + 1).every(o => d[o.clave] <= 0);
        const hueco = base > 0 ? 2 : 0;                 // 2px de separación entre segmentos
        const top = y1, bottom = y0 - hueco;
        const rr = Math.min(4, (bottom - top) / 2);
        const path = arriba
          ? 'M' + x + ',' + bottom + 'V' + (top + rr) + 'Q' + x + ',' + top + ' ' + (x + rr) + ',' + top + 'H' + (x + bw - rr) + 'Q' + (x + bw) + ',' + top + ' ' + (x + bw) + ',' + (top + rr) + 'V' + bottom + 'Z'
          : 'M' + x + ',' + bottom + 'V' + top + 'H' + (x + bw) + 'V' + bottom + 'Z';
        if (bottom > top) svg += '<path d="' + path + '" fill="' + s.color + '"/>';
        base += v;
      });
      // Etiqueta de total solo en el día más alto (etiquetas selectivas)
      if (d === maxDia && total > 0) svg += '<text x="' + (x + bw / 2) + '" y="' + (y(total) - 6) + '" class="viz-valor" text-anchor="middle">' + compacto(total) + '</text>';
      svg += '<text x="' + (x + bw / 2) + '" y="' + (H - 10) + '" class="viz-eje" text-anchor="middle">' + d.etiqueta + '</text>';
      svg += '<rect x="' + (m.l + banda * i) + '" y="' + m.t + '" width="' + banda + '" height="' + alto + '" class="viz-hit" data-i="' + i + '"/>';
    });
    return svg + '</svg>';
  }

  // ---- Barras horizontales: productos más vendidos -----------------------------------------
  function barrasTop(top) {
    if (!top.length) return '<p class="has-text-grey is-size-7 py-4 has-text-centered">Sin ventas en el periodo</p>';
    const max = Math.max(...top.map(t => t.cant));
    return '<div class="viz-barras">' + top.map((t, i) =>
      '<div class="viz-barra-fila" data-i="' + i + '"><span class="viz-barra-nombre" title="' + esc(t.nombre) + '">' + esc(t.nombre) + '</span>' +
      '<span class="viz-barra-pista"><span class="viz-barra" style="width:' + (t.cant / max * 100).toFixed(1) + '%"></span><span class="viz-barra-valor">' + t.cant + '</span></span></div>').join('') + '</div>';
  }

  function segmentoPago(d) {
    const tot = d.efectivo + d.qr;
    if (!tot) return '<p class="has-text-grey is-size-7">Sin ventas</p>';
    return '<div class="viz-segmentos" role="img" aria-label="Efectivo ' + Math.round(d.efectivo / tot * 100) + ' %, QR ' + Math.round(d.qr / tot * 100) + ' %">' +
      SERIES.map(s => d[s.clave] > 0 ? '<span style="flex:' + d[s.clave] + ';background:' + s.color + '" data-serie="' + s.clave + '"></span>' : '').join('') + '</div>' +
      '<div class="viz-leyenda mt-2">' + SERIES.map(s => '<span><i style="background:' + s.color + '"></i>' + s.nombre + ' <b>' + moneda(d[s.clave]) + '</b> · ' + Math.round(d[s.clave] / tot * 100) + ' %</span>').join('') + '</div>';
  }

  // ---- Vista ------------------------------------------------------------------------------
  function mostrar() {
    const vista = $('vista-reportes');
    const d = datos();
    const margen = d.total ? (d.total - d.costo) / d.total * 100 : 0;
    const difEf = r2(d.turnos.reduce((s, t) => s + t.arqueo.difEfectivo, 0));
    const difQr = r2(d.turnos.reduce((s, t) => s + t.arqueo.difQr, 0));
    const ps = D.estado.productos;
    const sinStock = ps.filter(p => p.stock <= 0);
    const bajo = ps.filter(p => p.stock > 0 && p.stock < p.stockMin);
    const porVencer = ps.filter(p => p.stock > 0 && D.estadoVencimiento(p.vencimiento) === 'por-vencer');
    const vencidos = ps.filter(p => p.stock > 0 && D.estadoVencimiento(p.vencimiento) === 'vencido');
    const textoPeriodo = { 1: 'Hoy', 7: 'Últimos 7 días', 30: 'Últimos 30 días', todo: 'Todo el historial' }[periodo];

    vista.innerHTML = D.encabezado('fa-chart-bar', 'Reporte general', textoPeriodo + ' · generado el ' + D.fechaHora(D.ahora()) + ' · Farmacia Demo',
        '<div class="select is-small"><select id="r-periodo" aria-label="Periodo del reporte">' +
          [['1', 'Hoy'], ['7', 'Últimos 7 días'], ['30', 'Últimos 30 días'], ['todo', 'Todo']].map(([v, t]) => '<option value="' + v + '"' + (v === periodo ? ' selected' : '') + '>' + t + '</option>').join('') +
        '</select></div><button type="button" class="button is-small is-light" id="r-imprimir"><i class="fas fa-print mr-1"></i> Imprimir</button>') +
      '<div class="columns is-multiline">' +
        D.tile('Total vendido', moneda(d.total), d.validas.length + ' ventas · ' + d.unidades + ' unidades') +
        D.tile('Ticket promedio', moneda(d.validas.length ? d.total / d.validas.length : 0), 'Por venta') +
        D.tile('Ganancia bruta', moneda(d.total - d.costo), 'Margen ' + margen.toFixed(1) + ' % sobre la venta') +
        D.tile('Anulaciones', d.anuladas.length, d.anuladas.length ? moneda(d.anuladas.reduce((s, v) => s + v.total, 0)) + ' anulados' : 'Ninguna') +
      '</div>' +
      '<div class="columns">' +
        '<div class="column is-8"><div class="box viz-caja">' +
          '<div class="viz-titulo"><p class="has-text-weight-bold">Ventas por día</p>' +
            '<div class="viz-leyenda">' + SERIES.map(s => '<span><i style="background:' + s.color + '"></i>' + s.nombre + '</span>').join('') + '</div>' +
            '<button type="button" class="button is-small is-white viz-tabla-btn" data-tabla="r-tabla-dias" aria-expanded="false"><i class="fas fa-table mr-1"></i> Ver tabla</button></div>' +
          (d.porDia.length ? '<div class="viz-graf" id="r-dias">' + columnasPorDia(d.porDia) + '</div>' : '<p class="has-text-grey is-size-7 py-5 has-text-centered">Sin ventas en el periodo</p>') +
          '<div id="r-tabla-dias" hidden>' + D.tabla([{ t: 'Día' }, { t: 'Ventas', c: 'has-text-right' }, { t: 'Efectivo', c: 'has-text-right' }, { t: 'QR', c: 'has-text-right' }, { t: 'Total', c: 'has-text-right' }],
            d.porDia.map(x => '<tr><td>' + D.fecha(x.clave + 'T12:00:00') + '</td><td class="has-text-right">' + x.n + '</td><td class="has-text-right">' + moneda(x.efectivo) + '</td><td class="has-text-right">' + moneda(x.qr) + '</td><td class="has-text-right"><b>' + moneda(x.efectivo + x.qr) + '</b></td></tr>')) + '</div>' +
        '</div></div>' +
        '<div class="column is-4"><div class="box viz-caja"><p class="has-text-weight-bold mb-3">Forma de cobro</p>' + segmentoPago(d) +
          '<p class="is-size-7 has-text-grey mt-3">Las ventas mixtas se reparten entre su parte en efectivo y su parte QR.</p></div>' +
          '<div class="box viz-caja"><p class="has-text-weight-bold mb-2">Cuadre de caja</p>' +
            '<p class="is-size-7 mb-2">' + d.turnos.length + ' turno(s) cerrados en el periodo</p>' +
            '<table class="table is-narrow is-fullwidth is-size-7 mb-0"><tbody>' +
              '<tr><td>Diferencia en efectivo</td><td class="has-text-right">' + (difEf === 0 ? 'Cuadra' : (difEf > 0 ? 'Sobra ' : 'Falta ') + moneda(Math.abs(difEf))) + '</td></tr>' +
              '<tr><td>Diferencia en QR</td><td class="has-text-right">' + (difQr === 0 ? 'Cuadra' : (difQr > 0 ? 'Sobra ' : 'Falta ') + moneda(Math.abs(difQr))) + '</td></tr>' +
              '<tr><td>Turnos con diferencia</td><td class="has-text-right">' + d.turnos.filter(t => t.arqueo.difEfectivo || t.arqueo.difQr).length + '</td></tr>' +
            '</tbody></table><a href="#/caja" class="is-size-7">Ver arqueos →</a></div>' +
        '</div>' +
      '</div>' +
      '<div class="columns">' +
        '<div class="column is-6"><div class="box viz-caja"><div class="viz-titulo"><p class="has-text-weight-bold">Productos más vendidos <span class="has-text-grey has-text-weight-normal is-size-7">(unidades)</span></p>' +
          '<button type="button" class="button is-small is-white viz-tabla-btn" data-tabla="r-tabla-top" aria-expanded="false"><i class="fas fa-table mr-1"></i> Ver tabla</button></div>' +
          '<div id="r-top">' + barrasTop(d.top) + '</div>' +
          '<div id="r-tabla-top" hidden>' + D.tabla([{ t: 'Producto' }, { t: 'Unid.', c: 'has-text-right' }, { t: 'Vendido', c: 'has-text-right' }, { t: 'Ganancia', c: 'has-text-right' }],
            d.top.map(t => '<tr><td>' + esc(t.nombre) + '</td><td class="has-text-right">' + t.cant + '</td><td class="has-text-right">' + moneda(t.monto) + '</td><td class="has-text-right">' + moneda(t.ganancia) + '</td></tr>')) + '</div>' +
        '</div></div>' +
        '<div class="column is-6"><div class="box viz-caja"><p class="has-text-weight-bold mb-2">Ventas por laboratorio</p>' +
          D.tabla([{ t: 'Laboratorio' }, { t: 'Unid.', c: 'has-text-right' }, { t: 'Vendido', c: 'has-text-right' }, { t: 'Participación', c: 'col-part' }, { t: 'Margen', c: 'has-text-right' }],
            d.labs.map(l => '<tr><td>' + esc(l.lab) + '</td><td class="has-text-right">' + l.cant + '</td><td class="has-text-right">' + moneda(l.monto) + '</td>' +
              '<td><span class="viz-mini"><span style="width:' + (d.total ? l.monto / d.total * 100 : 0).toFixed(1) + '%"></span></span> ' + (d.total ? Math.round(l.monto / d.total * 100) : 0) + ' %</td>' +
              '<td class="has-text-right">' + (l.monto ? (l.ganancia / l.monto * 100).toFixed(1) : '0') + ' %</td></tr>'), 'Sin ventas en el periodo') +
        '</div></div>' +
      '</div>' +
      '<div class="box"><p class="has-text-weight-bold mb-3">Alertas de inventario <span class="has-text-grey has-text-weight-normal is-size-7">(estado actual, no depende del periodo)</span></p>' +
        '<div class="alertas-inv">' +
          alerta('fa-times-circle', 'is-danger', 'Sin stock', sinStock, 'sin') +
          alerta('fa-arrow-down', 'is-warning', 'Bajo el mínimo', bajo, 'bajo') +
          alerta('fa-exclamation-triangle', 'is-warning', 'Por vencer (≤ 3 meses)', porVencer, 'por-vencer') +
          alerta('fa-ban', 'is-danger', 'Vencidos con stock', vencidos, 'vencido') +
        '</div></div>';

    $('r-periodo').addEventListener('change', () => { periodo = $('r-periodo').value; mostrar(); });
    $('r-imprimir').addEventListener('click', () => window.print());
    vista.querySelectorAll('.viz-tabla-btn').forEach(b => b.addEventListener('click', () => {
      const t = $(b.dataset.tabla);
      t.hidden = !t.hidden;
      b.setAttribute('aria-expanded', String(!t.hidden));
      b.innerHTML = t.hidden ? '<i class="fas fa-table mr-1"></i> Ver tabla' : '<i class="fas fa-chart-bar mr-1"></i> Ocultar tabla';
    }));
    vista.querySelectorAll('[data-filtro]').forEach(a => a.addEventListener('click', () => { D.filtroProductos = a.dataset.filtro; }));

    // Tooltips
    if ($('r-dias')) tooltip($('r-dias'), '.viz-hit', i => {
      const x = d.porDia[i];
      return '<b>' + D.fecha(x.clave + 'T12:00:00') + '</b><br>' + SERIES.map(s => '<i style="background:' + s.color + '"></i>' + s.nombre + ' ' + moneda(x[s.clave])).join('<br>') +
        '<br>Total <b>' + moneda(x.efectivo + x.qr) + '</b> · ' + x.n + ' ventas';
    });
    tooltip($('r-top'), '.viz-barra-fila', i => {
      const t = d.top[i];
      return '<b>' + esc(t.nombre) + '</b><br>' + t.cant + ' unidades · ' + moneda(t.monto) + '<br>Ganancia ' + moneda(t.ganancia);
    });
  }

  function alerta(icono, clase, titulo, lista, filtro) {
    return '<div class="alerta-inv"><p><span class="tag ' + clase + ' is-light"><i class="fas ' + icono + ' mr-1"></i>' + lista.length + '</span> <b>' + titulo + '</b></p>' +
      '<ul>' + (lista.length ? lista.slice(0, 4).map(p => '<li>' + esc(p.nombre) + ' <span class="has-text-grey">· ' + (filtro === 'por-vencer' || filtro === 'vencido' ? p.vencimiento : 'stock ' + p.stock) + '</span></li>').join('') : '<li class="has-text-grey">Nada pendiente</li>') +
      (lista.length > 4 ? '<li class="has-text-grey">y ' + (lista.length - 4) + ' más</li>' : '') + '</ul>' +
      (lista.length ? '<a href="#/productos" data-filtro="' + filtro + '" class="is-size-7">Ver en productos →</a>' : '') + '</div>';
  }

  function tooltip(cont, selector, html) {
    let tip = $('viz-tooltip');
    if (!tip) { tip = document.createElement('div'); tip.id = 'viz-tooltip'; tip.className = 'viz-tooltip'; tip.hidden = true; document.body.appendChild(tip); }
    const marcar = el => cont.querySelectorAll(selector).forEach(x => x.classList.toggle('is-hover', x === el));
    cont.addEventListener('mousemove', e => {
      const el = e.target.closest(selector);
      if (!el) { tip.hidden = true; marcar(null); return; }
      tip.innerHTML = html(+el.dataset.i);
      tip.hidden = false;
      const w = tip.offsetWidth, h = tip.offsetHeight;
      let x = e.clientX + 14, y = e.clientY - h - 10;
      if (x + w > window.innerWidth - 8) x = e.clientX - w - 14;
      if (y < 8) y = e.clientY + 16;
      tip.style.left = x + 'px';
      tip.style.top = y + 'px';
      marcar(el);
    });
    cont.addEventListener('mouseleave', () => { tip.hidden = true; marcar(null); });
  }

  D.registrarVista('reportes', { titulo: 'Reporte general', mostrar });
})();
