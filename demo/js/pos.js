// Punto de venta: modos "venta" (exige turno abierto, descuenta stock por kardex y cobra)
// y "cotizacion" (no descuenta stock ni cobra; exige farmacia).
(function () {
  'use strict';
  const D = window.Demo;
  const { $, moneda, num, r2, esc, sinAcentos, alerta, toast } = D;

  let modo = 'venta';
  const carrito = new Map();     // codigo -> { cant, precio } (en orden de ingreso)
  let ultimoAgregado = null;
  let resultados = [];
  let indiceSel = -1;
  let farmacia = null;
  let ultimaVenta = null;
  let ultimaCotizacion = null;

  const el = {
    tbody: $('carrito-tbody'), count: $('carrito-count'), subtotal: $('carrito-subtotal'), total: $('carrito-total'),
    titulo: $('carrito-titulo'), totalSufijo: $('total-sufijo'),
    buscar: $('input_codigo'), barcode: $('sale-barcode-input'), resultados: $('search-results'), hint: $('search-hint'),
    tipoPago: $('venta_tipo_pago'), abono: $('venta_abono'), cambio: $('venta_cambio'), colPagado: $('col-pagado'),
    rowCambio: $('row-cambio'), mixto: $('pago-mixto-box'), pagoQr: $('venta_pago_qr'), pagoEf: $('venta_pago_efectivo'),
    btnGuardar: $('btn-registrar-venta'), btnMonto: $('btn-venta-monto'),
    cajaCobro: $('caja-cobro'), cajaCot: $('caja-cotizacion'), btnCot: $('btn-registrar-cotizacion'),
    farmaciaInput: $('cotizacion_farmacia'), farmaciaDetalle: $('cotizacion_farmacia_detalle'),
    validez: $('cotizacion_validez'), comentario: $('cotizacion_comentario'),
    avisoTicket: $('aviso-ticket'), avisoCodigo: $('aviso-ticket-codigo'),
    avisoCot: $('aviso-cotizacion'), avisoCotCodigo: $('aviso-cotizacion-codigo'), atajoF4: $('atajo-f4'),
    avisoTurno: $('aviso-sin-turno'), avisoTurnoTexto: $('aviso-sin-turno-texto'),
  };

  const esCot = () => modo === 'cotizacion';
  const prod = c => D.producto(c);
  const totalCarrito = () => { let t = 0; carrito.forEach(l => { t += l.cant * l.precio; }); return r2(t); };

  // Estado del turno para vender
  function problemaTurno() {
    const t = D.turnoAbierto();
    if (!t) return 'sin';
    if (D.turnoVencido(t)) return 'vencido';
    return null;
  }
  function pintarAvisoTurno() {
    const p = problemaTurno();
    el.avisoTurno.hidden = !p || esCot();
    if (p === 'vencido') el.avisoTurnoTexto.textContent = 'Tu turno lleva más de ' + D.HORAS_MAX_TURNO + ' horas abierto. Ciérralo con el arqueo y abre uno nuevo para seguir vendiendo.';
    else el.avisoTurnoTexto.textContent = 'Para registrar ventas primero abre un turno con el fondo de caja. Las cotizaciones sí se pueden hacer sin turno.';
    $('btn-abrir-turno-pos').innerHTML = p === 'vencido'
      ? '<i class="fas fa-calculator mr-1"></i> Ir al arqueo' : '<i class="fas fa-door-open mr-1"></i> Abrir turno';
  }
  $('btn-abrir-turno-pos').addEventListener('click', () => {
    if (problemaTurno() === 'vencido') location.hash = '#/caja';
    else D.abrirTurno().then(() => pintarAvisoTurno());
  });

  // ---- Carrito ---------------------------------------------------------------
  function agregar(codigo, cantidad = 1) {
    const p = prod(codigo);
    if (!p) { alerta('error', 'Producto no encontrado', 'No existe un producto con el código ' + codigo + '.'); return false; }
    const linea = carrito.get(codigo) || { cant: 0, precio: p.precio };
    const nueva = linea.cant + cantidad;
    if (!esCot()) {
      if (D.estadoVencimiento(p.vencimiento) === 'vencido') { alerta('error', 'Producto vencido', p.nombre + ' venció en ' + p.vencimiento + '. No se puede vender: retíralo del estante.'); return false; }
      if (p.stock <= 0) { alerta('warning', 'Sin stock', p.nombre + ' no tiene stock en esta sucursal.'); return false; }
      if (nueva > p.stock) { alerta('warning', 'Stock insuficiente', 'Solo hay ' + p.stock + ' unidades de ' + p.nombre + '.'); return false; }
    }
    carrito.delete(codigo);
    carrito.set(codigo, { cant: nueva, precio: linea.precio });
    ultimoAgregado = codigo;
    pintarCarrito();
    if (esCot() && nueva > p.stock) toast('warning', p.nombre + ': no tiene stock suficiente en tu sucursal');
    else toast('success', 'Agregado a la ' + (esCot() ? 'cotización' : 'venta') + ': ' + p.nombre);
    return true;
  }

  function actualizarCantidad(codigo, valor) {
    const p = prod(codigo);
    const linea = carrito.get(codigo);
    const cant = Math.floor(num(valor));
    if (cant < 1) { alerta('warning', 'Cantidad no válida', 'La cantidad debe ser 1 o más.'); pintarCarrito(); return; }
    if (!esCot() && cant > p.stock) { alerta('warning', 'Stock insuficiente', 'Solo hay ' + p.stock + ' unidades de ' + p.nombre + '.'); pintarCarrito(); return; }
    linea.cant = cant;
    pintarCarrito();
    if (esCot() && cant > p.stock) toast('warning', p.nombre + ': no tiene stock suficiente en tu sucursal');
  }

  function cambiarPrecio(codigo) {
    const p = prod(codigo);
    const linea = carrito.get(codigo);
    Swal.fire({
      title: 'Cambiar precio',
      html: '<p class="mb-2"><b>' + esc(p.nombre) + '</b></p>' +
        '<p class="is-size-7 has-text-grey mb-2">Establecido: ' + p.precio.toFixed(2) + ' &nbsp;·&nbsp; Costo: ' + p.costo.toFixed(2) + '</p>' +
        '<p class="is-size-7 mb-0">Puedes cambiar el precio; el cambio queda registrado para Casa Matriz (Cambios de precio en preventa).</p>',
      input: 'number', inputValue: linea.precio.toFixed(2),
      inputAttributes: { min: '0.01', step: '0.01', 'aria-label': 'Nuevo precio unitario' },
      showCancelButton: true, showDenyButton: true, denyButtonText: 'Usar establecido',
      confirmButtonText: 'Guardar precio', cancelButtonText: 'Cancelar', confirmButtonColor: '#3e8ed0', denyButtonColor: '#7a7a7a',
      inputValidator: v => (num(v) > 0 ? null : 'Ingresa un precio mayor a 0'),
    }).then(r => {
      if (r.isConfirmed) linea.precio = r2(num(r.value));
      else if (r.isDenied) linea.precio = p.precio;
      else return;
      pintarCarrito();
    });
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
    D.confirmar('¿Vaciar el carrito?', 'Se quitarán todos los productos.', 'Sí, vaciar', '#f14668').then(ok => { if (ok) hacer(); });
  }

  function pintarCarrito() {
    if (!carrito.size) {
      el.tbody.innerHTML = '<tr class="carrito-vacio"><td colspan="8" class="has-text-centered has-text-grey py-4">' +
        '<i class="fas fa-shopping-basket fa-lg mb-1"></i><br>' + (esCot() ? 'La cotización está vacía' : 'El carrito está vacío') + '</td></tr>';
    } else {
      let i = 0, html = '';
      carrito.forEach((l, codigo) => {
        const p = prod(codigo);
        const faltaStock = l.cant > p.stock;
        const precioDistinto = Math.abs(l.precio - p.precio) > 0.005;
        const vencePronto = D.estadoVencimiento(p.vencimiento) !== 'ok';
        i++;
        html +=
          '<tr class="carrito-fila' + (codigo === ultimoAgregado ? ' is-ultima' : '') + '" data-codigo="' + codigo + '">' +
          '<td data-label="#" class="cf-num">' + i + '</td>' +
          '<td data-label="Producto" class="cf-nombre">' + esc(p.nombre) +
            ' <span class="tag is-warning is-light has-text-weight-bold" title="Ubicación en la sucursal"><i class="fas fa-map-marker-alt mr-1"></i>' + esc(p.ubicacion) + '</span>' +
            (faltaStock ? ' <span class="tag is-danger is-light has-text-weight-bold" title="La cantidad supera el stock de la sucursal">Sin stock suficiente</span>' : '') + '</td>' +
          '<td data-label="Stock" class="has-text-centered cf-mini' + (faltaStock ? ' has-text-danger has-text-weight-bold' : '') + '">' + p.stock + '</td>' +
          '<td data-label="Venc." class="has-text-centered cf-mini' + (vencePronto ? ' has-text-danger has-text-weight-bold' : '') + '">' + p.vencimiento + '</td>' +
          '<td data-label="Cant." class="cf-cant"><input class="input is-small qty-input" type="number" min="1"' + (esCot() ? '' : ' max="' + p.stock + '"') + ' value="' + l.cant + '" aria-label="Cantidad de ' + esc(p.nombre) + '"></td>' +
          '<td data-label="P. Unit" class="cf-precio has-text-weight-bold">' + moneda(l.precio) + '</td>' +
          '<td data-label="Subtotal" class="cf-subtotal">' + moneda(r2(l.cant * l.precio)) + '</td>' +
          '<td data-label="" class="cf-acciones"><div class="buttons are-small" style="flex-wrap:nowrap; gap:2px;">' +
            '<button type="button" class="button is-info is-light" data-accion="actualizar" title="Actualizar cantidad"><i class="fas fa-redo-alt"></i></button>' +
            (esCot()
              ? '<button type="button" class="button is-warning is-light" data-accion="precio" title="Cambiar el precio de esta línea"><i class="fas fa-tag"></i>' +
                (precioDistinto ? '<span class="tag is-warning is-light tag-precio-obs" title="Precio distinto del establecido: irá a Documentos observados">≠</span>' : '') + '</button>'
              : '<button type="button" class="button is-warning is-light" disabled title="En venta, cambiar el precio requiere permiso de administrador (no disponible en la demo)"><i class="fas fa-tag"></i></button>') +
            '<button type="button" class="button is-danger is-light" data-accion="quitar" title="Quitar"><i class="fas fa-trash"></i></button>' +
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
    el.btnCot.disabled = carrito.size === 0;
    recalcularPago();
  }

  el.tbody.addEventListener('click', e => {
    const b = e.target.closest('[data-accion]');
    if (!b) return;
    const fila = b.closest('tr');
    const codigo = fila.dataset.codigo;
    if (b.dataset.accion === 'quitar') quitar(codigo);
    else if (b.dataset.accion === 'precio') cambiarPrecio(codigo);
    else actualizarCantidad(codigo, fila.querySelector('.qty-input').value);
  });
  el.tbody.addEventListener('change', e => {
    if (e.target.classList.contains('qty-input')) actualizarCantidad(e.target.closest('tr').dataset.codigo, e.target.value);
  });
  el.tbody.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.classList.contains('qty-input')) { e.preventDefault(); e.target.blur(); }
  });

  // ---- Búsqueda --------------------------------------------------------------
  const textoAyuda = () => (esCot()
    ? 'Modo cotización: se muestran todos los productos, tengan o no stock.'
    : 'Escribe al menos 2 caracteres para buscar. Prueba con «para», «amox» o «jarabe».');

  function buscar() {
    const q = sinAcentos(el.buscar.value.trim());
    indiceSel = -1;
    if (q.length < 2) {
      resultados = [];
      el.resultados.innerHTML = '<div class="has-text-centered has-text-grey py-5"><i class="fas fa-pills fa-2x mb-2"></i>' +
        '<p class="is-size-7">Escribe un nombre o escanea un código</p></div>';
      el.hint.textContent = textoAyuda();
      return;
    }
    const palabras = q.split(/\s+/);
    resultados = D.estado.productos.filter(p => {
      if (!esCot() && p.stock <= 0) return false;
      const texto = sinAcentos(p.nombre + ' ' + p.generico + ' ' + p.lab + ' ' + p.codigo);
      return palabras.every(w => texto.includes(w));
    });
    el.hint.textContent = resultados.length + (resultados.length === 1 ? ' resultado' : ' resultados') +
      (esCot() ? ' (incluye productos sin stock)' : '') + ' · usa ↑ ↓ y Enter para agregar';
    if (!resultados.length) {
      el.resultados.innerHTML = '<div class="has-text-centered has-text-grey py-5 is-size-7">' +
        (esCot() ? 'Sin resultados' : 'Sin resultados con stock. En modo cotización se muestran también los productos sin stock.') + '</div>';
      return;
    }
    el.resultados.innerHTML = resultados.map((p, i) => {
      const sinStock = p.stock <= 0;
      const ev = D.estadoVencimiento(p.vencimiento);
      return '<div class="search-result-item' + (sinStock ? ' sin-stock' : '') + '" role="option" data-i="' + i + '" data-codigo="' + p.codigo + '">' +
        '<span class="producto-icono" aria-hidden="true"><i class="fas fa-pills"></i></span>' +
        '<div class="resultado-info">' +
          '<div class="resultado-nombre">' + esc(p.nombre) + (sinStock ? ' <span class="tag is-danger is-light" style="font-size:.65rem;">Sin stock</span>' : '') +
            (ev === 'vencido' ? ' <span class="tag is-danger" style="font-size:.65rem;">Vencido</span>' : '') + '</div>' +
          '<div class="resultado-lab"><i class="fas fa-flask mr-1"></i>' + esc(p.lab) + ' · ' + esc(p.generico) + ' · Cód. ' + p.codigo + '</div>' +
          '<div class="resultado-tags">' +
            (sinStock ? '' : '<span class="tag is-link is-light"><i class="fas fa-boxes mr-1"></i>Stock: ' + p.stock + '</span>') +
            '<span class="tag ' + (ev !== 'ok' ? 'is-danger' : 'is-light') + '" title="' + (ev === 'vencido' ? 'Vencido' : ev === 'por-vencer' ? 'Vence en 3 meses o menos' : 'Vencimiento') + '"><i class="fas fa-calendar-alt mr-1"></i>' + p.vencimiento + '</span>' +
            '<span class="tag is-warning is-light" title="Ubicación en la sucursal"><i class="fas fa-map-marker-alt mr-1"></i>' + esc(p.ubicacion) + '</span>' +
          '</div>' +
        '</div>' +
        '<span class="tag is-info is-light precio-tag"><i class="fas fa-tag mr-1"></i>' + moneda(p.precio) + '</span>' +
        '<button type="button" class="button is-success is-small is-rounded" title="Agregar"><i class="fas fa-plus"></i></button>' +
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

  // ---- Cambio de modo ------------------------------------------------------------
  function cambiarModo(nuevo) {
    if (nuevo === modo) return;
    modo = nuevo;
    document.body.classList.toggle('modo-cotizacion', esCot());
    document.querySelectorAll('#venta-modo-switch .modo-btn').forEach(b => {
      const activo = b.dataset.modo === modo;
      b.classList.toggle('is-active-venta', activo && modo === 'venta');
      b.classList.toggle('is-active-cotizacion', activo && modo === 'cotizacion');
      b.setAttribute('aria-pressed', String(activo));
    });
    el.titulo.textContent = esCot() ? 'Cotización' : 'Carrito';
    el.totalSufijo.textContent = esCot() ? '' : ' a pagar';
    el.cajaCobro.hidden = esCot();
    el.cajaCot.hidden = !esCot();
    el.atajoF4.textContent = esCot() ? 'Guardar cotización' : 'Guardar venta';
    pintarAvisoTurno();
    pintarCarrito();
    buscar();
    if (!esCot()) {
      const exceden = [...carrito].filter(([c, l]) => l.cant > prod(c).stock);
      if (exceden.length) toast('warning', exceden.length + ' producto(s) superan el stock: ajústalos antes de cobrar');
    }
    el.buscar.focus();
  }
  document.querySelectorAll('#venta-modo-switch .modo-btn').forEach(b =>
    b.addEventListener('click', () => cambiarModo(b.dataset.modo)));

  // ---- Cobro ---------------------------------------------------------------------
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
    const pt = problemaTurno();
    if (pt) {
      Swal.fire({
        icon: 'warning', title: pt === 'vencido' ? 'Turno vencido' : 'No hay turno abierto',
        text: pt === 'vencido' ? 'Cierra el turno con el arqueo y abre uno nuevo para seguir vendiendo.' : 'Abre un turno de caja para poder registrar la venta. El carrito se mantiene.',
        showCancelButton: true, confirmButtonText: pt === 'vencido' ? 'Ir al arqueo' : 'Abrir turno', cancelButtonText: 'Cerrar', confirmButtonColor: '#3e8ed0',
      }).then(r => {
        if (!r.isConfirmed) return;
        if (pt === 'vencido') location.hash = '#/caja';
        else D.abrirTurno().then(ok => { pintarAvisoTurno(); if (ok) toast('success', 'Turno abierto: ya puedes guardar la venta'); });
      });
      return;
    }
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
    for (const [codigo, l] of carrito) {
      const p = prod(codigo);
      if (l.cant > p.stock) { alerta('error', 'Stock insuficiente', p.nombre + ': hay ' + p.stock + ' unidades y el carrito tiene ' + l.cant + '.'); return; }
    }
    const turno = D.turnoAbierto();
    const codigoVenta = D.siguiente('venta', 'NV-');
    const fecha = D.ahora();
    const lineas = [];
    carrito.forEach((l, codigo) => {
      const p = prod(codigo);
      lineas.push({ codigo, nombre: p.nombre, cant: l.cant, precio: l.precio, costo: p.costo });
      D.movimiento(codigo, 'VENTA', codigoVenta, 0, l.cant, fecha);
    });
    ultimaVenta = {
      codigo: codigoVenta, fecha, turnoId: turno.id, usuario: 'Cajero demo', lineas, total, tipoPago: tipo,
      efectivo, qr, pagado, cambio, estado: 'VALIDA', anulacion: null,
    };
    D.estado.ventas.push(ultimaVenta);
    D.guardar();

    vaciar(false);
    el.abono.value = '0.00';
    el.cambio.value = '0.00';
    elegirPago('Efectivo');
    buscar();
    el.avisoCodigo.textContent = codigoVenta;
    el.avisoTicket.hidden = false;
    Swal.fire({
      icon: 'success', title: 'Venta registrada', html: 'Código <b>' + codigoVenta + '</b> · Total ' + moneda(total) +
        (cambio > 0 ? '<br>Cambio: <b>' + moneda(cambio) + '</b>' : '') + '<br><small>El stock bajó y el movimiento quedó en el kardex.</small>',
      showCancelButton: true, confirmButtonText: '<i class="fas fa-receipt"></i> Ver ticket', cancelButtonText: 'Nueva venta',
      confirmButtonColor: '#3e8ed0',
    }).then(r => { if (r.isConfirmed) D.ticketVenta(ultimaVenta); else el.buscar.focus(); });
  }
  el.btnGuardar.addEventListener('click', guardarVenta);

  // ---- Cotización ----------------------------------------------------------------
  function pintarFarmacia() {
    el.farmaciaInput.value = farmacia ? farmacia.nombre : 'Sin farmacia asociada';
    el.farmaciaInput.style.fontStyle = farmacia ? 'normal' : 'italic';
    el.farmaciaDetalle.textContent = farmacia ? farmacia.zona + ' · ' + farmacia.responsable : '';
  }

  function elegirFarmacia() {
    const opciones = {};
    D.FARMACIAS.forEach(f => { opciones[f.id] = f.nombre + ' (' + f.zona + ')'; });
    return Swal.fire({
      title: 'Farmacia', text: 'Elige la farmacia cliente de la cotización (farmacias de ejemplo).',
      input: 'select', inputOptions: opciones, inputValue: farmacia ? String(farmacia.id) : '', inputPlaceholder: '-- Selecciona --',
      showCancelButton: true, confirmButtonText: 'Asociar', cancelButtonText: 'Cancelar', confirmButtonColor: '#485fc7',
      inputValidator: v => (v ? null : 'Selecciona una farmacia'),
    }).then(r => {
      if (r.isConfirmed) { farmacia = D.FARMACIAS.find(f => String(f.id) === r.value); pintarFarmacia(); }
      return r.isConfirmed;
    });
  }
  $('btn-elegir-farmacia').addEventListener('click', elegirFarmacia);

  function guardarCotizacion() {
    if (!carrito.size) { alerta('error', 'Ocurrió un error inesperado', 'No ha agregado productos a esta cotización'); return; }
    if (!farmacia) {
      Swal.fire({
        icon: 'error', title: 'Falta la farmacia', text: 'Debes asociar una farmacia a la cotización antes de guardarla.',
        showCancelButton: true, confirmButtonText: 'Elegir farmacia', cancelButtonText: 'Cerrar', confirmButtonColor: '#485fc7',
      }).then(r => { if (r.isConfirmed) elegirFarmacia().then(ok => { if (ok) guardarCotizacion(); }); });
      return;
    }
    let validez = Math.floor(num(el.validez.value));
    if (validez <= 0) validez = 7;
    const codigo = D.siguiente('cotizacion', 'COT-');
    const lineas = [];
    let observados = 0;
    carrito.forEach((l, c) => {
      const p = prod(c);
      if (Math.abs(l.precio - p.precio) > 0.005) observados++;
      lineas.push({ codigo: c, nombre: p.nombre, cant: l.cant, precio: l.precio, total: r2(l.cant * l.precio), sinStock: l.cant > p.stock });
    });
    ultimaCotizacion = {
      codigo, fecha: D.ahora(), farmacia, validez, comentario: el.comentario.value.trim(), lineas, total: totalCarrito(), observados,
    };
    D.estado.cotizaciones.push(ultimaCotizacion);
    D.guardar();

    vaciar(false);
    farmacia = null;
    pintarFarmacia();
    el.validez.value = '7';
    el.comentario.value = '';
    cambiarModo('venta');
    el.avisoCotCodigo.textContent = codigo;
    el.avisoCot.hidden = false;
    Swal.fire({
      icon: 'success', title: '¡Cotización guardada!',
      html: 'La cotización <strong>' + codigo + '</strong> se registró con éxito. No afecta el stock del sistema.' +
        (observados ? '<br><small>' + observados + ' línea(s) con precio distinto del establecido irían a <b>Documentos observados</b>.</small>' : ''),
      showCancelButton: true, confirmButtonText: '<i class="fas fa-file-pdf"></i> Ver cotización', cancelButtonText: 'Cerrar',
      confirmButtonColor: '#485fc7',
    }).then(r => { if (r.isConfirmed) D.documentoCotizacion(ultimaCotizacion, 'carta'); });
  }
  el.btnCot.addEventListener('click', guardarCotizacion);

  $('btn-cot-ticket').addEventListener('click', () => { if (ultimaCotizacion) D.documentoCotizacion(ultimaCotizacion, 'ticket'); });
  $('btn-cot-pdf').addEventListener('click', () => { if (ultimaCotizacion) D.documentoCotizacion(ultimaCotizacion, 'carta'); });
  $('btn-ticket-reciente').addEventListener('click', () => { if (ultimaVenta) D.ticketVenta(ultimaVenta); });
  $('btn-vaciar').addEventListener('click', () => vaciar(true));

  // Atajos de teclado (solo en la pantalla del punto de venta)
  D.atajosPos = e => {
    const acciones = {
      F1: () => { el.buscar.focus(); el.buscar.select(); },
      F2: () => { if (!esCot()) elegirPago('Efectivo'); },
      F3: () => { if (!esCot()) elegirPago('QR'); },
      F4: () => (esCot() ? guardarCotizacion() : guardarVenta()),
      F6: () => { el.barcode.focus(); el.barcode.select(); },
      F9: () => vaciar(true),
      F12: () => { if (ultimaVenta) D.ticketVenta(ultimaVenta); },
    };
    if (acciones[e.key]) { e.preventDefault(); acciones[e.key](); }
  };

  D.registrarVista('venta', {
    titulo: 'Punto de venta',
    mostrar() {
      pintarAvisoTurno();
      pintarCarrito();
      buscar();
      setTimeout(() => el.buscar.focus(), 0);
    },
  });

  // Carga una cotización guardada en el carrito: como venta (con los precios
  // establecidos) o como nueva cotización (con sus mismos precios y farmacia)
  D.cargarCotizacion = (c, destino) => {
    carrito.clear();
    c.lineas.forEach(l => {
      const p = prod(l.codigo);
      carrito.set(l.codigo, { cant: l.cant, precio: destino === 'venta' ? p.precio : l.precio });
    });
    ultimoAgregado = null;
    if (destino !== 'venta') { farmacia = c.farmacia; pintarFarmacia(); }
    if (modo !== destino) cambiarModo(destino); else pintarCarrito();
    location.hash = '#/venta';
  };

  const hoy = new Date();
  $('venta_fecha').value = new Date(hoy.getTime() - hoy.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  pintarFarmacia();
})();
