// Base común de la demo: utilidades, estado guardado en el navegador,
// navegación entre módulos, documentos (ticket/PDF) y movimientos de kardex.
// No hay base de datos: todo vive en localStorage.
(function () {
  'use strict';

  const D = window.Demo = {};
  const CLAVE = 'demo-farmacia-v2';

  // ---- Utilidades ------------------------------------------------------------
  D.$ = id => document.getElementById(id);
  D.moneda = n => 'Bs ' + (n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  D.num = v => { const x = parseFloat(String(v).replace(',', '.')); return isFinite(x) ? x : 0; };
  D.r2 = n => Math.round(n * 100) / 100;
  D.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  D.sinAcentos = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  D.fecha = iso => new Date(iso).toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric' });
  D.hora = iso => new Date(iso).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' });
  D.fechaHora = iso => D.fecha(iso) + ' ' + D.hora(iso);
  D.diaClave = iso => { const d = new Date(iso); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  D.ahora = () => new Date().toISOString();

  D.alerta = (icon, title, text) =>
    Swal.fire({ icon, title, text, confirmButtonText: 'Aceptar', confirmButtonColor: '#3e8ed0' });
  D.toast = (icon, title) =>
    Swal.fire({ toast: true, position: 'top-end', icon, title, showConfirmButton: false, timer: 1800, timerProgressBar: true });
  D.confirmar = (title, html, boton, color) =>
    Swal.fire({ icon: 'question', title, html, showCancelButton: true, confirmButtonText: boton || 'Confirmar',
      cancelButtonText: 'Cancelar', confirmButtonColor: color || '#3e8ed0' }).then(r => r.isConfirmed);

  // Vencimiento "MM-AAAA": meses que faltan (negativo si ya venció)
  D.mesesParaVencer = venc => {
    const [m, a] = venc.split('-').map(Number);
    const hoy = new Date();
    return (a - hoy.getFullYear()) * 12 + (m - 1 - hoy.getMonth());
  };
  D.estadoVencimiento = venc => {
    const m = D.mesesParaVencer(venc);
    if (m < 0) return 'vencido';
    if (m <= 3) return 'por-vencer';
    return 'ok';
  };

  // ---- Estado guardado ----------------------------------------------------------
  D.estado = null;
  D.guardar = () => {
    try { localStorage.setItem(CLAVE, JSON.stringify(D.estado)); }
    catch (e) { /* sin almacenamiento: la demo sigue funcionando en memoria */ }
  };
  D.cargar = () => {
    try {
      const s = JSON.parse(localStorage.getItem(CLAVE) || 'null');
      if (s && s.version === D.VERSION_DATOS) { D.estado = s; return true; }
    } catch (e) { /* datos dañados: se vuelven a generar */ }
    return false;
  };
  D.reiniciar = () => {
    try { localStorage.removeItem(CLAVE); } catch (e) { /* nada */ }
    location.hash = '#/venta';
    location.reload();
  };
  D.siguiente = (contador, prefijo, digitos) => {
    D.estado.contadores[contador] = (D.estado.contadores[contador] || 0) + 1;
    return prefijo + String(D.estado.contadores[contador]).padStart(digitos || 6, '0');
  };
  D.producto = codigo => D.estado.productos.find(p => p.codigo === codigo);

  // Kardex: único punto que cambia el stock. Cada cambio deja su movimiento.
  D.movimiento = (codigo, tipo, documento, entrada, salida, fecha) => {
    const p = D.producto(codigo);
    const anterior = p.stock;
    p.stock = anterior + (entrada || 0) - (salida || 0);
    D.estado.kardex.push({
      id: D.estado.kardex.length + 1, fecha: fecha || D.ahora(), codigo, tipo, documento,
      entrada: entrada || 0, salida: salida || 0, costo: p.costo, saldoAnterior: anterior, saldo: p.stock,
    });
  };

  // ---- Turno de caja ---------------------------------------------------------------
  D.HORAS_MAX_TURNO = 16;
  D.turnoAbierto = () => D.estado.turnos.find(t => t.estado === 'abierto') || null;
  D.turnoVencido = t => t && (Date.now() - new Date(t.apertura).getTime()) > D.HORAS_MAX_TURNO * 3600000;
  D.resumenTurno = t => {
    const ventas = D.estado.ventas.filter(v => v.turnoId === t.id);
    const validas = ventas.filter(v => v.estado === 'VALIDA');
    const anuladas = ventas.filter(v => v.estado === 'ANULADA');
    const efectivo = D.r2(validas.reduce((s, v) => s + v.efectivo, 0));
    const qr = D.r2(validas.reduce((s, v) => s + v.qr, 0));
    return {
      ventas: validas.length, anuladas: anuladas.length, totalAnulado: D.r2(anuladas.reduce((s, v) => s + v.total, 0)),
      total: D.r2(efectivo + qr), efectivoEsperado: efectivo, qrEsperado: qr,
    };
  };
  D.pintarBarraTurno = () => {
    const t = D.turnoAbierto();
    const b = D.$('barra-turno');
    if (t && D.turnoVencido(t)) {
      b.className = 'tag is-danger';
      b.innerHTML = '<i class="fas fa-exclamation-triangle mr-1"></i> Turno vencido · ciérralo';
    } else if (t) {
      b.className = 'tag is-success';
      b.innerHTML = '<i class="fas fa-cash-register mr-1"></i> Turno abierto · ' + D.esc(t.caja);
    } else {
      b.className = 'tag is-warning';
      b.innerHTML = '<i class="fas fa-door-closed mr-1"></i> Sin turno abierto';
    }
  };

  D.abrirTurno = () => Swal.fire({
    title: 'Abrir turno',
    html: '<p class="is-size-7 mb-2">Caja 1 · Cajero demo</p><p class="is-size-7 has-text-grey">Monto con el que inicias la caja (fondo de cambio).</p>',
    input: 'number', inputValue: '100.00',
    inputAttributes: { min: '0', step: '0.10', 'aria-label': 'Monto de apertura' },
    showCancelButton: true, confirmButtonText: '<i class="fas fa-door-open"></i> Abrir turno', cancelButtonText: 'Cancelar',
    confirmButtonColor: '#3e8ed0',
    inputValidator: v => (v !== '' && D.num(v) >= 0 ? null : 'Ingresa un monto válido (0 o más)'),
  }).then(r => {
    if (!r.isConfirmed) return false;
    if (D.turnoAbierto()) { D.alerta('info', 'Ya hay un turno abierto', 'Ciérralo antes de abrir otro.'); return false; }
    const t = {
      id: D.siguiente('turno', 'T-', 4), caja: 'Caja 1', usuario: 'Cajero demo', apertura: D.ahora(),
      montoApertura: D.r2(D.num(r.value)), cierre: null, estado: 'abierto', arqueo: null,
    };
    D.estado.turnos.push(t);
    D.guardar();
    D.pintarBarraTurno();
    D.toast('success', 'Turno ' + t.id + ' abierto');
    D.refrescar();
    return true;
  });

  // ---- Documentos (ticket de 58 mm o carta) -----------------------------------------
  D.abrirDocumento = (titulo, html, carta) => {
    const modal = D.$('modal-ticket');
    D.$('modal-ticket-titulo').innerHTML = titulo;
    const t = D.$('ticket');
    t.className = 'ticket' + (carta ? ' carta' : '');
    t.innerHTML = html;
    modal.querySelector('.modal-card').classList.toggle('es-carta', !!carta);
    modal.classList.add('is-active');
    D.$('btn-imprimir').focus();
  };
  D.cerrarDocumento = () => D.$('modal-ticket').classList.remove('is-active');
  D.documentoAbierto = () => D.$('modal-ticket').classList.contains('is-active');

  D.ticketVenta = v => {
    D.abrirDocumento('<i class="fas fa-receipt mr-1"></i> Ticket de venta ' + D.esc(v.codigo),
      '<h4>FARMACIA DEMO</h4><p class="centro">Sistema de Ventas · Demostración<br>Sin valor fiscal</p><hr>' +
      (v.estado === 'ANULADA' ? '<p class="centro"><b>*** VENTA ANULADA ***</b></p><hr>' : '') +
      '<p>Nota: ' + D.esc(v.codigo) + '<br>Fecha: ' + D.fechaHora(v.fecha) + '<br>Cliente: Público en general<br>Cajero: ' + D.esc(v.usuario) + '<br>Turno: ' + D.esc(v.turnoId) + '</p><hr>' +
      '<table>' + v.lineas.map(l =>
        '<tr><td colspan="2">' + D.esc(l.nombre) + '</td></tr><tr><td>&nbsp; ' + l.cant + ' x ' + l.precio.toFixed(2) + '</td><td class="num">' + D.r2(l.cant * l.precio).toFixed(2) + '</td></tr>').join('') +
      '</table><hr><table>' +
      '<tr class="total"><td>TOTAL Bs</td><td class="num">' + v.total.toFixed(2) + '</td></tr>' +
      '<tr><td>Pago</td><td class="num">' + D.esc(v.tipoPago) + '</td></tr>' +
      (v.tipoPago === 'Efectivo' ? '<tr><td>Pagado</td><td class="num">' + v.pagado.toFixed(2) + '</td></tr><tr><td>Cambio</td><td class="num">' + v.cambio.toFixed(2) + '</td></tr>' : '') +
      (v.tipoPago === 'Mixto' ? '<tr><td>QR</td><td class="num">' + v.qr.toFixed(2) + '</td></tr><tr><td>Efectivo</td><td class="num">' + v.efectivo.toFixed(2) + '</td></tr>' : '') +
      '</table><hr><p class="centro">¡Gracias por su compra!</p>');
  };

  D.documentoCotizacion = (c, formato) => {
    const vence = new Date(new Date(c.fecha).getTime() + c.validez * 86400000).toISOString();
    if (formato === 'ticket') {
      D.abrirDocumento('<i class="fas fa-receipt mr-1"></i> Ticket de cotización',
        '<h4>FARMACIA DEMO</h4><p class="centro">COTIZACIÓN<br>No es una venta · Sin valor fiscal</p><hr>' +
        '<p>Código: ' + D.esc(c.codigo) + '<br>Fecha: ' + D.fechaHora(c.fecha) + '<br>Farmacia: ' + D.esc(c.farmacia.nombre) + '<br>Válida hasta: ' + D.fecha(vence) + '</p><hr>' +
        '<table>' + c.lineas.map(l =>
          '<tr><td colspan="2">' + D.esc(l.nombre) + (l.sinStock ? ' *' : '') + '</td></tr><tr><td>&nbsp; ' + l.cant + ' x ' + l.precio.toFixed(2) + '</td><td class="num">' + l.total.toFixed(2) + '</td></tr>').join('') +
        '</table><hr><table><tr class="total"><td>TOTAL Bs</td><td class="num">' + c.total.toFixed(2) + '</td></tr></table>' +
        (c.lineas.some(l => l.sinStock) ? '<p>* Sin stock suficiente al cotizar.</p>' : '') +
        (c.comentario ? '<hr><p>' + D.esc(c.comentario) + '</p>' : '') +
        '<hr><p class="centro">Precios sujetos a disponibilidad.</p>');
      return;
    }
    D.abrirDocumento('<i class="fas fa-file-pdf mr-1"></i> Cotización ' + D.esc(c.codigo),
      '<h4>FARMACIA DEMO · COTIZACIÓN ' + D.esc(c.codigo) + '</h4>' +
      '<p class="centro" style="color:#666">Documento de demostración · No descuenta stock · Sin valor fiscal</p><hr>' +
      '<div class="doc-meta">' +
        '<div><b>Farmacia:</b> ' + D.esc(c.farmacia.nombre) + '</div><div><b>Fecha:</b> ' + D.fechaHora(c.fecha) + '</div>' +
        '<div><b>Zona:</b> ' + D.esc(c.farmacia.zona) + '</div><div><b>Válida hasta:</b> ' + D.fecha(vence) + ' (' + c.validez + ' días)</div>' +
        '<div><b>Atendido por:</b> Cajero demo</div><div><b>Sucursal:</b> Farmacia Demo</div>' +
      '</div>' +
      '<table class="doc-lineas"><thead><tr><th>#</th><th>Producto</th><th class="num">Cant.</th><th class="num">P. Unit</th><th class="num">Subtotal</th></tr></thead><tbody>' +
      c.lineas.map((l, i) => '<tr><td>' + (i + 1) + '</td><td>' + D.esc(l.nombre) + (l.sinStock ? ' <small style="color:#c0392b">(sin stock suficiente)</small>' : '') + '</td>' +
        '<td class="num">' + l.cant + '</td><td class="num">' + l.precio.toFixed(2) + '</td><td class="num">' + l.total.toFixed(2) + '</td></tr>').join('') +
      '</tbody><tfoot><tr class="total"><td colspan="4" class="num"><b>TOTAL Bs</b></td><td class="num"><b>' + c.total.toFixed(2) + '</b></td></tr></tfoot></table>' +
      (c.comentario ? '<p style="margin-top:10px"><b>Comentario:</b> ' + D.esc(c.comentario) + '</p>' : '') +
      '<p style="margin-top:10px;color:#666">Precios sujetos a disponibilidad de stock al momento del pedido.</p>', true);
  };

  // ---- Navegación entre módulos -------------------------------------------------------
  D.vistas = {};          // nombre -> { titulo, mostrar() }
  D.vistaActual = null;
  D.registrarVista = (nombre, def) => { D.vistas[nombre] = def; };
  D.ir = nombre => {
    if (!D.vistas[nombre]) nombre = 'venta';
    D.vistaActual = nombre;
    document.querySelectorAll('.vista').forEach(s => { s.hidden = s.id !== 'vista-' + nombre; });
    document.querySelectorAll('#menu-lateral a[data-vista]').forEach(a => {
      const activo = a.dataset.vista === nombre;
      a.classList.toggle('is-active', activo);
      if (activo) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = D.vistas[nombre].titulo + ' · Demo · Sistema de Ventas';
    D.cerrarMenu();
    D.vistas[nombre].mostrar();
    window.scrollTo(0, 0);
  };
  D.refrescar = () => { if (D.vistaActual) D.vistas[D.vistaActual].mostrar(); };
  D.desdeHash = () => (location.hash.match(/^#\/([\w-]+)/) || [])[1] || 'venta';

  // Menú en pantallas chicas
  D.cerrarMenu = () => {
    document.body.classList.remove('menu-abierto');
    const b = D.$('btn-menu');
    if (b) b.setAttribute('aria-expanded', 'false');
  };

  // Tabla genérica: columnas [{t: título, c: clase}], filas como HTML
  D.tabla = (columnas, filas, vacio, pie) =>
    '<div class="tabla-scroll"><table class="table is-fullwidth is-hoverable is-narrow is-size-7 tabla-demo">' +
    '<thead><tr>' + columnas.map(c => '<th' + (c.c ? ' class="' + c.c + '"' : '') + '>' + c.t + '</th>').join('') + '</tr></thead>' +
    '<tbody>' + (filas.length ? filas.join('') : '<tr><td colspan="' + columnas.length + '" class="has-text-centered has-text-grey py-5">' + (vacio || 'Sin registros') + '</td></tr>') + '</tbody>' +
    (pie ? '<tfoot>' + pie + '</tfoot>' : '') + '</table></div>';

  D.encabezado = (icono, titulo, subtitulo, acciones) =>
    '<div class="vista-encabezado"><div><h1 class="title is-5 mb-1"><i class="fas ' + icono + ' mr-2"></i>' + titulo + '</h1>' +
    (subtitulo ? '<p class="subtitle is-7 has-text-grey mb-0">' + subtitulo + '</p>' : '') + '</div>' +
    (acciones ? '<div class="buttons mb-0">' + acciones + '</div>' : '') + '</div>';

  D.tile = (titulo, valor, detalle, clase) =>
    '<div class="column"><div class="box tile-demo ' + (clase || '') + '"><p class="tile-titulo">' + titulo + '</p>' +
    '<p class="tile-valor">' + valor + '</p>' + (detalle ? '<p class="tile-detalle">' + detalle + '</p>' : '') + '</div></div>';
})();
