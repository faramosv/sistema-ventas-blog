// Demo del punto de venta, sin base de datos.
// Todo vive en memoria: productos de ejemplo, carrito y ventas de la sesión.
(function () {
  'use strict';

  // ---- Catálogo de ejemplo (productos y laboratorios ficticios) ----------
  // venc = meses desde hoy hasta el vencimiento
  const CATALOGO = [
    ['7700010', 'Paracetamol 500 mg x 10 comp.', 'Paracetamol', 'Laboratorio Alfa', 48, 18, 5.00, 'A-1'],
    ['7700011', 'Paracetamol jarabe 120 mg/5 ml 60 ml', 'Paracetamol', 'Laboratorio Alfa', 15, 2, 14.50, 'A-1'],
    ['7700012', 'Ibuprofeno 400 mg x 10 comp.', 'Ibuprofeno', 'Laboratorio Beta', 60, 24, 8.00, 'A-2'],
    ['7700013', 'Ibuprofeno suspensión 100 mg/5 ml 90 ml', 'Ibuprofeno', 'Laboratorio Beta', 9, 14, 22.00, 'A-2'],
    ['7700014', 'Amoxicilina 500 mg x 10 cáps.', 'Amoxicilina', 'Laboratorio Gamma', 35, 20, 18.00, 'B-1'],
    ['7700015', 'Amoxicilina suspensión 250 mg/5 ml 60 ml', 'Amoxicilina', 'Laboratorio Gamma', 6, 1, 26.00, 'B-1'],
    ['7700016', 'Loratadina 10 mg x 10 comp.', 'Loratadina', 'Laboratorio Delta', 40, 30, 9.50, 'B-3'],
    ['7700017', 'Omeprazol 20 mg x 14 cáps.', 'Omeprazol', 'Laboratorio Alfa', 28, 16, 15.00, 'C-1'],
    ['7700018', 'Diclofenaco gel 1 % 50 g', 'Diclofenaco', 'Laboratorio Beta', 12, 22, 24.00, 'C-2'],
    ['7700019', 'Sales de rehidratación oral sobre', 'Electrolitos', 'Laboratorio Delta', 80, 26, 3.50, 'D-1'],
    ['7700020', 'Vitamina C 1 g efervescente x 10', 'Ácido ascórbico', 'Laboratorio Gamma', 22, 12, 19.00, 'D-2'],
    ['7700021', 'Jarabe para la tos adultos 120 ml', 'Dextrometorfano', 'Laboratorio Delta', 0, 15, 28.00, 'D-3'],
    ['7700022', 'Jarabe expectorante infantil 100 ml', 'Ambroxol', 'Laboratorio Alfa', 11, 3, 21.00, 'D-3'],
    ['7700023', 'Alcohol en gel 250 ml', 'Alcohol etílico', 'Laboratorio Beta', 30, 36, 12.00, 'E-1'],
    ['7700024', 'Algodón hidrófilo 100 g', 'Insumo', 'Laboratorio Gamma', 25, 48, 7.50, 'E-2'],
    ['7700025', 'Gasas estériles 10 x 10 cm x 10', 'Insumo', 'Laboratorio Gamma', 50, 40, 6.00, 'E-2'],
    ['7700026', 'Termómetro digital', 'Insumo', 'Laboratorio Delta', 4, 60, 45.00, 'F-1'],
    ['7700027', 'Suero fisiológico 0,9 % 500 ml', 'Cloruro de sodio', 'Laboratorio Beta', 18, 2, 16.00, 'F-2'],
    ['7700028', 'Clorfenamina 4 mg x 20 comp.', 'Clorfenamina', 'Laboratorio Alfa', 33, 19, 6.50, 'B-3'],
    ['7700029', 'Metformina 850 mg x 30 comp.', 'Metformina', 'Laboratorio Delta', 20, 21, 25.00, 'C-3'],
    ['7700030', 'Losartán 50 mg x 30 comp.', 'Losartán', 'Laboratorio Gamma', 14, 17, 32.00, 'C-3'],
    ['7700031', 'Crema humectante 200 g', 'Cosmético', 'Laboratorio Beta', 0, 28, 38.00, 'G-1'],
  ];

  const hoy = new Date();
  function mesesDesdeHoy(n) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() + n, 1);
    return String(d.getMonth() + 1).padStart(2, '0') + '-' + d.getFullYear();
  }
  const productos = CATALOGO.map(([codigo, nombre, generico, lab, stock, venc, precio, ubicacion]) => ({
    codigo, nombre, generico, lab, stock, precio, ubicacion,
    vencimiento: mesesDesdeHoy(venc),
    vencePronto: venc <= 3,
  }));
  const porCodigo = new Map(productos.map(p => [p.codigo, p]));

  // ---- Estado --------------------------------------------------------------
  const carrito = new Map();   // codigo -> cantidad (en orden de ingreso)
  let ultimoAgregado = null;
  let resultados = [];
  let indiceSel = -1;
  let numeroVenta = 0;
  let ultimoTicket = null;

  const $ = id => document.getElementById(id);
  const el = {
    tbody: $('carrito-tbody'), count: $('carrito-count'), subtotal: $('carrito-subtotal'), total: $('carrito-total'),
    buscar: $('input_codigo'), barcode: $('sale-barcode-input'), resultados: $('search-results'), hint: $('search-hint'),
    tipoPago: $('venta_tipo_pago'), abono: $('venta_abono'), cambio: $('venta_cambio'), colPagado: $('col-pagado'),
    rowCambio: $('row-cambio'), mixto: $('pago-mixto-box'), pagoQr: $('venta_pago_qr'), pagoEf: $('venta_pago_efectivo'),
    btnGuardar: $('btn-registrar-venta'), btnMonto: $('btn-venta-monto'), modal: $('modal-ticket'), ticket: $('ticket'),
    avisoTicket: $('aviso-ticket'), avisoCodigo: $('aviso-ticket-codigo'),
  };

  // ---- Utilidades ------------------------------------------------------------
  const moneda = n => 'Bs ' + n.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = v => { const x = parseFloat(String(v).replace(',', '.')); return isFinite(x) ? x : 0; };
  const r2 = n => Math.round(n * 100) / 100;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sinAcentos = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  function alerta(icon, title, text) {
    return Swal.fire({ icon, title, text, confirmButtonText: 'Aceptar', confirmButtonColor: '#3e8ed0' });
  }
  function toast(icon, title) {
    Swal.fire({ toast: true, position: 'top-end', icon, title, showConfirmButton: false, timer: 1600, timerProgressBar: true });
  }

  function totalCarrito() {
    let t = 0;
    carrito.forEach((cant, codigo) => { t += cant * porCodigo.get(codigo).precio; });
    return r2(t);
  }

  // ---- Carrito ---------------------------------------------------------------
  function agregar(codigo, cantidad = 1) {
    const p = porCodigo.get(codigo);
    if (!p) { alerta('error', 'Producto no encontrado', 'No existe un producto con el código ' + codigo + '.'); return false; }
    const actual = carrito.get(codigo) || 0;
    if (p.stock <= 0) { alerta('warning', 'Sin stock', p.nombre + ' no tiene stock en esta sucursal.'); return false; }
    if (actual + cantidad > p.stock) {
      alerta('warning', 'Stock insuficiente', 'Solo hay ' + p.stock + ' unidades de ' + p.nombre + '.');
      return false;
    }
    carrito.delete(codigo);               // lo mueve al final, como el último ingresado
    carrito.set(codigo, actual + cantidad);
    ultimoAgregado = codigo;
    pintarCarrito();
    toast('success', 'Agregado: ' + p.nombre);
    return true;
  }

  function actualizarCantidad(codigo, valor) {
    const p = porCodigo.get(codigo);
    const cant = Math.floor(num(valor));
    if (cant < 1) { alerta('warning', 'Cantidad no válida', 'La cantidad debe ser 1 o más.'); pintarCarrito(); return; }
    if (cant > p.stock) { alerta('warning', 'Stock insuficiente', 'Solo hay ' + p.stock + ' unidades de ' + p.nombre + '.'); pintarCarrito(); return; }
    carrito.set(codigo, cant);
    pintarCarrito();
  }

  function quitar(codigo) {
    carrito.delete(codigo);
    if (ultimoAgregado === codigo) ultimoAgregado = [...carrito.keys()].pop() || null;
    pintarCarrito();
  }

  function vaciar(preguntar = true) {
    if (!carrito.size) return;
    const hacer = () => { carrito.clear(); ultimoAgregado = null; pintarCarrito(); };
    if (!preguntar) { hacer(); return; }
    Swal.fire({
      icon: 'question', title: '¿Vaciar el carrito?', text: 'Se quitarán todos los productos.',
      showCancelButton: true, confirmButtonText: 'Sí, vaciar', cancelButtonText: 'Cancelar', confirmButtonColor: '#f14668',
    }).then(r => { if (r.isConfirmed) hacer(); });
  }

  function pintarCarrito() {
    if (!carrito.size) {
      el.tbody.innerHTML = '<tr class="carrito-vacio"><td colspan="8" class="has-text-centered has-text-grey py-4">' +
        '<i class="fas fa-shopping-basket fa-lg mb-1"></i><br>El carrito está vacío</td></tr>';
    } else {
      let i = 0, html = '';
      carrito.forEach((cant, codigo) => {
        const p = porCodigo.get(codigo);
        i++;
        html +=
          '<tr class="carrito-fila' + (codigo === ultimoAgregado ? ' is-ultima' : '') + '" data-codigo="' + codigo + '">' +
          '<td data-label="#" class="cf-num">' + i + '</td>' +
          '<td data-label="Producto" class="cf-nombre">' + esc(p.nombre) +
            ' <span class="tag is-warning is-light has-text-weight-bold" title="Ubicación en la sucursal"><i class="fas fa-map-marker-alt mr-1"></i>' + esc(p.ubicacion) + '</span></td>' +
          '<td data-label="Stock" class="has-text-centered cf-mini">' + p.stock + '</td>' +
          '<td data-label="Venc." class="has-text-centered cf-mini' + (p.vencePronto ? ' has-text-danger has-text-weight-bold' : '') + '">' + p.vencimiento + '</td>' +
          '<td data-label="Cant." class="cf-cant"><input class="input is-small qty-input" type="number" min="1" max="' + p.stock + '" value="' + cant + '" aria-label="Cantidad de ' + esc(p.nombre) + '"></td>' +
          '<td data-label="P. Unit" class="cf-precio has-text-weight-bold">' + moneda(p.precio) + '</td>' +
          '<td data-label="Subtotal" class="cf-subtotal">' + moneda(r2(cant * p.precio)) + '</td>' +
          '<td data-label="" class="cf-acciones"><div class="buttons are-small" style="flex-wrap:nowrap; gap:2px;">' +
            '<button type="button" class="button is-info is-light" data-accion="actualizar" title="Actualizar cantidad"><i class="fas fa-redo-alt"></i></button>' +
            '<button type="button" class="button is-warning is-light" disabled title="Cambiar el precio requiere permiso de administrador (no disponible en la demo)"><i class="fas fa-tag"></i></button>' +
            '<button type="button" class="button is-danger is-light" data-accion="quitar" title="Quitar del carrito"><i class="fas fa-trash"></i></button>' +
          '</div></td></tr>';
      });
      el.tbody.innerHTML = html;
    }
    const total = totalCarrito();
    el.count.hidden = carrito.size === 0;
    el.count.textContent = carrito.size;
    el.subtotal.textContent = moneda(total);
    el.total.textContent = moneda(total);
    el.btnMonto.textContent = 'Bs ' + Math.round(total).toLocaleString('es-BO');
    el.btnGuardar.disabled = total <= 0;
    recalcularPago();
  }

  el.tbody.addEventListener('click', e => {
    const b = e.target.closest('[data-accion]');
    if (!b) return;
    const fila = b.closest('tr');
    const codigo = fila.dataset.codigo;
    if (b.dataset.accion === 'quitar') quitar(codigo);
    else actualizarCantidad(codigo, fila.querySelector('.qty-input').value);
  });
  el.tbody.addEventListener('change', e => {
    if (e.target.classList.contains('qty-input')) actualizarCantidad(e.target.closest('tr').dataset.codigo, e.target.value);
  });
  el.tbody.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.classList.contains('qty-input')) { e.preventDefault(); e.target.blur(); }
  });

  // ---- Búsqueda --------------------------------------------------------------
  function buscar() {
    const q = sinAcentos(el.buscar.value.trim());
    indiceSel = -1;
    if (q.length < 2) {
      resultados = [];
      el.resultados.innerHTML = '<div class="has-text-centered has-text-grey py-5"><i class="fas fa-pills fa-2x mb-2"></i>' +
        '<p class="is-size-7">Escribe un nombre o escanea un código</p></div>';
      el.hint.textContent = 'Escribe al menos 2 caracteres para buscar.';
      return;
    }
    const palabras = q.split(/\s+/);
    resultados = productos.filter(p => {
      const texto = sinAcentos(p.nombre + ' ' + p.generico + ' ' + p.lab + ' ' + p.codigo);
      return palabras.every(w => texto.includes(w));
    });
    el.hint.textContent = resultados.length + (resultados.length === 1 ? ' resultado' : ' resultados') + ' · usa ↑ ↓ y Enter para agregar';
    if (!resultados.length) {
      el.resultados.innerHTML = '<div class="has-text-centered has-text-grey py-5 is-size-7">Sin resultados</div>';
      return;
    }
    el.resultados.innerHTML = resultados.map((p, i) => {
      const sinStock = p.stock <= 0;
      return '<div class="search-result-item' + (sinStock ? ' sin-stock' : '') + '" role="option" data-i="' + i + '" data-codigo="' + p.codigo + '">' +
        '<span class="producto-icono" aria-hidden="true"><i class="fas fa-pills"></i></span>' +
        '<div class="resultado-info">' +
          '<div class="resultado-nombre">' + esc(p.nombre) + (sinStock ? ' <span class="tag is-danger is-light" style="font-size:.65rem;">Sin stock</span>' : '') + '</div>' +
          '<div class="resultado-lab"><i class="fas fa-flask mr-1"></i>' + esc(p.lab) + ' · ' + esc(p.generico) + ' · Cód. ' + p.codigo + '</div>' +
          '<div class="resultado-tags">' +
            (sinStock ? '' : '<span class="tag is-link is-light"><i class="fas fa-boxes mr-1"></i>Stock: ' + p.stock + '</span>') +
            '<span class="tag ' + (p.vencePronto ? 'is-danger' : 'is-light') + '" title="' + (p.vencePronto ? 'Vence en 3 meses o menos' : 'Vencimiento') + '"><i class="fas fa-calendar-alt mr-1"></i>' + p.vencimiento + '</span>' +
            '<span class="tag is-warning is-light" title="Ubicación en la sucursal"><i class="fas fa-map-marker-alt mr-1"></i>' + esc(p.ubicacion) + '</span>' +
          '</div>' +
        '</div>' +
        '<span class="tag is-info is-light precio-tag"><i class="fas fa-tag mr-1"></i>' + moneda(p.precio) + '</span>' +
        '<button type="button" class="button is-success is-small is-rounded" title="Agregar al carrito"' + (sinStock ? ' disabled' : '') + '><i class="fas fa-plus"></i></button>' +
      '</div>';
    }).join('');
  }

  function marcar(i) {
    const items = el.resultados.querySelectorAll('.search-result-item');
    if (!items.length) return;
    indiceSel = (i + items.length) % items.length;
    items.forEach((it, k) => it.classList.toggle('is-selected', k === indiceSel));
    items[indiceSel].scrollIntoView({ block: 'nearest' });
  }

  el.buscar.addEventListener('input', buscar);
  el.buscar.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); marcar(indiceSel + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); marcar(indiceSel - 1); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const i = indiceSel >= 0 ? indiceSel : (resultados.length === 1 ? 0 : -1);
      if (i >= 0) agregar(resultados[i].codigo);
    } else if (e.key === 'Escape') { el.buscar.value = ''; buscar(); }
  });
  el.resultados.addEventListener('click', e => {
    const item = e.target.closest('.search-result-item');
    if (item) agregar(item.dataset.codigo);
  });
  $('btn-limpiar-busqueda').addEventListener('click', () => { el.buscar.value = ''; buscar(); el.buscar.focus(); });

  function agregarPorCodigo() {
    const c = el.barcode.value.trim();
    if (!c) return;
    if (agregar(c)) el.barcode.value = '';
    el.barcode.focus();
  }
  el.barcode.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); agregarPorCodigo(); } });
  $('btn-agregar-codigo').addEventListener('click', agregarPorCodigo);

  // ---- Cobro -------------------------------------------------------------------
  function recalcularPago() {
    const total = totalCarrito();
    const tipo = el.tipoPago.value;
    el.colPagado.hidden = tipo !== 'Efectivo';
    el.rowCambio.hidden = tipo !== 'Efectivo';
    el.mixto.hidden = tipo !== 'Mixto';
    if (tipo === 'Efectivo') {
      const cambio = r2(num(el.abono.value) - total);
      el.cambio.value = cambio >= 0 ? cambio.toFixed(2) : '0.00';
    }
  }
  el.tipoPago.addEventListener('change', () => {
    if (el.tipoPago.value === 'Mixto') { el.pagoQr.value = '0.00'; el.pagoEf.value = totalCarrito().toFixed(2); }
    recalcularPago();
  });
  el.abono.addEventListener('input', recalcularPago);
  el.abono.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); guardarVenta(); } });
  el.pagoQr.addEventListener('input', () => { el.pagoEf.value = Math.max(0, r2(totalCarrito() - num(el.pagoQr.value))).toFixed(2); });
  el.pagoEf.addEventListener('input', () => { el.pagoQr.value = Math.max(0, r2(totalCarrito() - num(el.pagoEf.value))).toFixed(2); });

  function elegirPago(tipo) {
    el.tipoPago.value = tipo;
    el.tipoPago.dispatchEvent(new Event('change'));
    if (tipo === 'Efectivo') { el.abono.focus(); el.abono.select(); }
  }

  function guardarVenta() {
    const total = totalCarrito();
    if (total <= 0) { alerta('info', 'Carrito vacío', 'Agrega al menos un producto antes de guardar la venta.'); return; }
    const tipo = el.tipoPago.value;
    let pagado = total, cambio = 0, qr = 0, efectivo = 0;
    if (tipo === 'Efectivo') {
      pagado = num(el.abono.value);
      if (pagado < total) { alerta('warning', 'Monto insuficiente', 'El monto pagado (' + moneda(pagado) + ') es menor que el total (' + moneda(total) + ').'); el.abono.focus(); return; }
      cambio = r2(pagado - total);
      efectivo = total;
    } else if (tipo === 'QR') {
      qr = total;
    } else {
      qr = r2(num(el.pagoQr.value));
      efectivo = r2(num(el.pagoEf.value));
      if (Math.abs(qr + efectivo - total) > 0.005) { alerta('warning', 'Pago mixto incompleto', 'QR + efectivo debe sumar ' + moneda(total) + '.'); return; }
    }
    // Validación final de stock (en el sistema se hace dentro de una transacción con bloqueo)
    for (const [codigo, cant] of carrito) {
      const p = porCodigo.get(codigo);
      if (cant > p.stock) { alerta('error', 'Stock insuficiente', p.nombre + ': hay ' + p.stock + ' unidades.'); return; }
    }
    numeroVenta++;
    const codigoVenta = 'DEMO-' + String(numeroVenta).padStart(6, '0');
    const lineas = [];
    carrito.forEach((cant, codigo) => {
      const p = porCodigo.get(codigo);
      p.stock -= cant;                      // descuenta stock
      lineas.push({ nombre: p.nombre, cant, precio: p.precio, total: r2(cant * p.precio) });
    });
    ultimoTicket = { codigo: codigoVenta, fecha: new Date(), lineas, total, tipo, pagado, cambio, qr, efectivo };

    vaciar(false);
    el.abono.value = '0.00';
    el.cambio.value = '0.00';
    elegirPago('Efectivo');
    buscar();
    el.avisoCodigo.textContent = codigoVenta;
    el.avisoTicket.hidden = false;
    Swal.fire({
      icon: 'success', title: 'Venta registrada', html: 'Código <b>' + codigoVenta + '</b> · Total ' + moneda(total) +
        (cambio > 0 ? '<br>Cambio: <b>' + moneda(cambio) + '</b>' : '') + '<br><small>El stock de los productos vendidos ya bajó.</small>',
      showCancelButton: true, confirmButtonText: '<i class="fas fa-receipt"></i> Ver ticket', cancelButtonText: 'Nueva venta',
      confirmButtonColor: '#3e8ed0',
    }).then(r => { if (r.isConfirmed) verTicket(); else el.buscar.focus(); });
  }
  el.btnGuardar.addEventListener('click', guardarVenta);

  // ---- Ticket ------------------------------------------------------------------
  function verTicket() {
    const t = ultimoTicket;
    if (!t) return;
    const f = t.fecha;
    const fecha = f.toLocaleDateString('es-BO') + ' ' + f.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' });
    el.ticket.innerHTML =
      '<h4>FARMACIA DEMO</h4><p class="centro">Sistema de Ventas · Demostración<br>Sin valor fiscal</p><hr>' +
      '<p>Nota: ' + t.codigo + '<br>Fecha: ' + fecha + '<br>Cliente: Público en general<br>Cajero: Cajero demo</p><hr>' +
      '<table>' + t.lineas.map(l =>
        '<tr><td colspan="2">' + esc(l.nombre) + '</td></tr><tr><td>&nbsp; ' + l.cant + ' x ' + l.precio.toFixed(2) + '</td><td class="num">' + l.total.toFixed(2) + '</td></tr>').join('') +
      '</table><hr><table>' +
      '<tr class="total"><td>TOTAL Bs</td><td class="num">' + t.total.toFixed(2) + '</td></tr>' +
      '<tr><td>Pago</td><td class="num">' + t.tipo + '</td></tr>' +
      (t.tipo === 'Efectivo' ? '<tr><td>Pagado</td><td class="num">' + t.pagado.toFixed(2) + '</td></tr><tr><td>Cambio</td><td class="num">' + t.cambio.toFixed(2) + '</td></tr>' : '') +
      (t.tipo === 'Mixto' ? '<tr><td>QR</td><td class="num">' + t.qr.toFixed(2) + '</td></tr><tr><td>Efectivo</td><td class="num">' + t.efectivo.toFixed(2) + '</td></tr>' : '') +
      '</table><hr><p class="centro">¡Gracias por su compra!</p>';
    el.modal.classList.add('is-active');
    $('btn-imprimir').focus();
  }
  function cerrarTicket() { el.modal.classList.remove('is-active'); el.buscar.focus(); }
  el.modal.addEventListener('click', e => { if (e.target.closest('[data-cerrar]')) cerrarTicket(); });
  $('btn-imprimir').addEventListener('click', () => window.print());
  $('btn-ticket-reciente').addEventListener('click', verTicket);

  // ---- Atajos de teclado (los mismos del sistema) ---------------------------------
  document.addEventListener('keydown', e => {
    if (el.modal.classList.contains('is-active')) { if (e.key === 'Escape') cerrarTicket(); return; }
    if (Swal.isVisible()) return;
    const acciones = {
      F1: () => { el.buscar.focus(); el.buscar.select(); },
      F2: () => elegirPago('Efectivo'),
      F3: () => elegirPago('QR'),
      F4: guardarVenta,
      F6: () => { el.barcode.focus(); el.barcode.select(); },
      F9: () => vaciar(true),
      F12: verTicket,
    };
    if (acciones[e.key]) { e.preventDefault(); acciones[e.key](); }
  });

  // ---- Inicio ----------------------------------------------------------------------
  $('venta_fecha').value = new Date(hoy.getTime() - hoy.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  pintarCarrito();
  buscar();
})();
