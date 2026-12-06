// Demo del punto de venta, sin base de datos.
// Todo vive en memoria: productos de ejemplo, carrito, ventas y cotizaciones de la sesión.
// Modos: "venta" (descuenta stock y cobra) y "cotizacion" (no descuenta stock ni cobra).
(function () {
  'use strict';

  // ---- Catálogo de ejemplo (productos y laboratorios ficticios) ----------
  // [código, nombre, genérico, laboratorio, stock, meses hasta vencer, precio, ubicación]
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

  // Farmacias clientes de ejemplo (ficticias), para las cotizaciones
  const FARMACIAS = [
    { id: 1, nombre: 'Farmacia Demo Norte', zona: 'Zona Norte', responsable: 'Regente demo 1' },
    { id: 2, nombre: 'Farmacia Demo Sur', zona: 'Zona Sur', responsable: 'Regente demo 2' },
    { id: 3, nombre: 'Farmacia Demo Centro', zona: 'Centro', responsable: 'Regente demo 3' },
    { id: 4, nombre: 'Farmacia Demo Oeste', zona: 'Zona Oeste', responsable: 'Regente demo 4' },
  ];

  const hoy = new Date();
  function mesesDesdeHoy(n) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() + n, 1);
    return String(d.getMonth() + 1).padStart(2, '0') + '-' + d.getFullYear();
  }
  const productos = CATALOGO.map(([codigo, nombre, generico, lab, stock, venc, precio, ubicacion]) => ({
    codigo, nombre, generico, lab, stock, precio, ubicacion,
    costo: Math.round(precio * 0.72 * 100) / 100,
    vencimiento: mesesDesdeHoy(venc),
    vencePronto: venc <= 3,
  }));
  const porCodigo = new Map(productos.map(p => [p.codigo, p]));

  // ---- Estado --------------------------------------------------------------
  let modo = 'venta';            // 'venta' | 'cotizacion'
  const carrito = new Map();     // codigo -> { cant, precio } (en orden de ingreso)
  let ultimoAgregado = null;
  let resultados = [];
  let indiceSel = -1;
  let numeroVenta = 0;
  let numeroCotizacion = 0;
  let farmacia = null;
  let ultimoTicket = null;
  let ultimaCotizacion = null;

  const $ = id => document.getElementById(id);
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
    modal: $('modal-ticket'), modalTitulo: $('modal-ticket-titulo'), ticket: $('ticket'),
    avisoTicket: $('aviso-ticket'), avisoCodigo: $('aviso-ticket-codigo'),
    avisoCot: $('aviso-cotizacion'), avisoCotCodigo: $('aviso-cotizacion-codigo'), atajoF4: $('atajo-f4'),
  };

  // ---- Utilidades ------------------------------------------------------------
  const moneda = n => 'Bs ' + n.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = v => { const x = parseFloat(String(v).replace(',', '.')); return isFinite(x) ? x : 0; };
  const r2 = n => Math.round(n * 100) / 100;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sinAcentos = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const esCot = () => modo === 'cotizacion';

  function alerta(icon, title, text) {
    return Swal.fire({ icon, title, text, confirmButtonText: 'Aceptar', confirmButtonColor: '#3e8ed0' });
  }
  function toast(icon, title) {
    Swal.fire({ toast: true, position: 'top-end', icon, title, showConfirmButton: false, timer: 1800, timerProgressBar: true });
  }

  function totalCarrito() {
    let t = 0;
    carrito.forEach(l => { t += l.cant * l.precio; });
    return r2(t);
  }

  // ---- Carrito ---------------------------------------------------------------
  function agregar(codigo, cantidad = 1) {
    const p = porCodigo.get(codigo);
    if (!p) { alerta('error', 'Producto no encontrado', 'No existe un producto con el código ' + codigo + '.'); return false; }
    const linea = carrito.get(codigo) || { cant: 0, precio: p.precio };
    const nueva = linea.cant + cantidad;
    if (!esCot()) {
      // En venta solo se vende lo que hay en stock
      if (p.stock <= 0) { alerta('warning', 'Sin stock', p.nombre + ' no tiene stock en esta sucursal.'); return false; }
      if (nueva > p.stock) { alerta('warning', 'Stock insuficiente', 'Solo hay ' + p.stock + ' unidades de ' + p.nombre + '.'); return false; }
    }
    carrito.delete(codigo);               // lo mueve al final, como el último ingresado
    carrito.set(codigo, { cant: nueva, precio: linea.precio });
    ultimoAgregado = codigo;
    pintarCarrito();
    if (esCot() && nueva > p.stock) toast('warning', p.nombre + ': no tiene stock suficiente en tu sucursal');
    else toast('success', 'Agregado a la ' + (esCot() ? 'cotización' : 'venta') + ': ' + p.nombre);
    return true;
  }

  function actualizarCantidad(codigo, valor) {
    const p = porCodigo.get(codigo);
    const linea = carrito.get(codigo);
    const cant = Math.floor(num(valor));
    if (cant < 1) { alerta('warning', 'Cantidad no válida', 'La cantidad debe ser 1 o más.'); pintarCarrito(); return; }
    if (!esCot() && cant > p.stock) { alerta('warning', 'Stock insuficiente', 'Solo hay ' + p.stock + ' unidades de ' + p.nombre + '.'); pintarCarrito(); return; }
    linea.cant = cant;
    pintarCarrito();
    if (esCot() && cant > p.stock) toast('warning', p.nombre + ': no tiene stock suficiente en tu sucursal');
  }

  function cambiarPrecio(codigo) {
    const p = porCodigo.get(codigo);
    const linea = carrito.get(codigo);
    Swal.fire({
      title: 'Cambiar precio',
      html: '<p class="mb-2"><b>' + esc(p.nombre) + '</b></p>' +
        '<p class="is-size-7 has-text-grey mb-2">Establecido: ' + p.precio.toFixed(2) + ' &nbsp;·&nbsp; Costo: ' + p.costo.toFixed(2) + '</p>' +
        '<p class="is-size-7 mb-0">Puedes cambiar el precio; el cambio queda registrado para Casa Matriz (Cambios de precio en preventa).</p>',
      input: 'number',
      inputValue: linea.precio.toFixed(2),
      inputAttributes: { min: '0.01', step: '0.01', 'aria-label': 'Nuevo precio unitario' },
      showCancelButton: true,
      showDenyButton: true,
      denyButtonText: 'Usar establecido',
      confirmButtonText: 'Guardar precio',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#3e8ed0',
      denyButtonColor: '#7a7a7a',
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
    Swal.fire({
      icon: 'question', title: '¿Vaciar el carrito?', text: 'Se quitarán todos los productos.',
      showCancelButton: true, confirmButtonText: 'Sí, vaciar', cancelButtonText: 'Cancelar', confirmButtonColor: '#f14668',
    }).then(r => { if (r.isConfirmed) hacer(); });
  }

  function pintarCarrito() {
    if (!carrito.size) {
      el.tbody.innerHTML = '<tr class="carrito-vacio"><td colspan="8" class="has-text-centered has-text-grey py-4">' +
        '<i class="fas fa-shopping-basket fa-lg mb-1"></i><br>' + (esCot() ? 'La cotización está vacía' : 'El carrito está vacío') + '</td></tr>';
    } else {
      let i = 0, html = '';
      carrito.forEach((l, codigo) => {
        const p = porCodigo.get(codigo);
        const faltaStock = l.cant > p.stock;
        const precioDistinto = Math.abs(l.precio - p.precio) > 0.005;
        i++;
        html +=
          '<tr class="carrito-fila' + (codigo === ultimoAgregado ? ' is-ultima' : '') + '" data-codigo="' + codigo + '">' +
          '<td data-label="#" class="cf-num">' + i + '</td>' +
          '<td data-label="Producto" class="cf-nombre">' + esc(p.nombre) +
            ' <span class="tag is-warning is-light has-text-weight-bold" title="Ubicación en la sucursal"><i class="fas fa-map-marker-alt mr-1"></i>' + esc(p.ubicacion) + '</span>' +
            (faltaStock ? ' <span class="tag is-danger is-light has-text-weight-bold" title="La cantidad supera el stock de la sucursal">Sin stock suficiente</span>' : '') + '</td>' +
          '<td data-label="Stock" class="has-text-centered cf-mini' + (faltaStock ? ' has-text-danger has-text-weight-bold' : '') + '">' + p.stock + '</td>' +
          '<td data-label="Venc." class="has-text-centered cf-mini' + (p.vencePronto ? ' has-text-danger has-text-weight-bold' : '') + '">' + p.vencimiento + '</td>' +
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
  function textoAyuda() {
    return esCot()
      ? 'Modo cotización: se muestran todos los productos, tengan o no stock.'
      : 'Escribe al menos 2 caracteres para buscar. Prueba con «para», «amox» o «jarabe».';
  }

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
    resultados = productos.filter(p => {
      if (!esCot() && p.stock <= 0) return false;   // en venta solo aparecen productos con stock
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

  // ---- Cambio de modo (Venta / Cotización) ------------------------------------------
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
    pintarCarrito();
    buscar();
    if (!esCot()) {
      const exceden = [...carrito].filter(([c, l]) => l.cant > porCodigo.get(c).stock);
      if (exceden.length) toast('warning', exceden.length + ' producto(s) superan el stock: ajústalos antes de cobrar');
    }
    el.buscar.focus();
  }
  document.querySelectorAll('#venta-modo-switch .modo-btn').forEach(b =>
    b.addEventListener('click', () => cambiarModo(b.dataset.modo)));

  // ---- Cobro (modo venta) ----------------------------------------------------------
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
    for (const [codigo, l] of carrito) {
      const p = porCodigo.get(codigo);
      if (l.cant > p.stock) { alerta('error', 'Stock insuficiente', p.nombre + ': hay ' + p.stock + ' unidades y el carrito tiene ' + l.cant + '.'); return; }
    }
    numeroVenta++;
    const codigoVenta = 'DEMO-' + String(numeroVenta).padStart(6, '0');
    const lineas = [];
    carrito.forEach((l, codigo) => {
      const p = porCodigo.get(codigo);
      p.stock -= l.cant;                    // descuenta stock
      lineas.push({ nombre: p.nombre, cant: l.cant, precio: l.precio, total: r2(l.cant * l.precio) });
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

  // ---- Cotización ------------------------------------------------------------------
  function pintarFarmacia() {
    el.farmaciaInput.value = farmacia ? farmacia.nombre : 'Sin farmacia asociada';
    el.farmaciaInput.style.fontStyle = farmacia ? 'normal' : 'italic';
    el.farmaciaDetalle.textContent = farmacia ? farmacia.zona + ' · ' + farmacia.responsable : '';
  }

  function elegirFarmacia() {
    const opciones = {};
    FARMACIAS.forEach(f => { opciones[f.id] = f.nombre + ' (' + f.zona + ')'; });
    return Swal.fire({
      title: 'Farmacia',
      text: 'Elige la farmacia cliente de la cotización (farmacias de ejemplo).',
      input: 'select',
      inputOptions: opciones,
      inputValue: farmacia ? String(farmacia.id) : '',
      inputPlaceholder: '-- Selecciona --',
      showCancelButton: true,
      confirmButtonText: 'Asociar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#485fc7',
      inputValidator: v => (v ? null : 'Selecciona una farmacia'),
    }).then(r => {
      if (r.isConfirmed) { farmacia = FARMACIAS.find(f => String(f.id) === r.value); pintarFarmacia(); }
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
    numeroCotizacion++;
    const codigo = 'COT-' + String(numeroCotizacion).padStart(6, '0');
    const lineas = [];
    let observados = 0;
    carrito.forEach((l, c) => {
      const p = porCodigo.get(c);
      if (Math.abs(l.precio - p.precio) > 0.005) observados++;
      lineas.push({ nombre: p.nombre, cant: l.cant, precio: l.precio, total: r2(l.cant * l.precio), sinStock: l.cant > p.stock });
    });
    ultimaCotizacion = {
      codigo, fecha: new Date(), farmacia, validez, comentario: el.comentario.value.trim(), lineas, total: totalCarrito(), observados,
    };

    // Igual que el sistema: se limpia el carrito y la pantalla vuelve al modo venta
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
    }).then(r => { if (r.isConfirmed) verCotizacion('carta'); });
  }
  el.btnCot.addEventListener('click', guardarCotizacion);

  // ---- Documentos (ticket de venta, ticket y PDF de cotización) -------------------------
  function fechaTexto(f) {
    return f.toLocaleDateString('es-BO') + ' ' + f.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' });
  }
  function abrirDocumento(titulo, html, carta) {
    el.modalTitulo.innerHTML = titulo;
    el.ticket.className = 'ticket' + (carta ? ' carta' : '');
    el.ticket.innerHTML = html;
    el.modal.querySelector('.modal-card').classList.toggle('es-carta', !!carta);
    el.modal.classList.add('is-active');
    $('btn-imprimir').focus();
  }

  function verTicket() {
    const t = ultimoTicket;
    if (!t) return;
    abrirDocumento('<i class="fas fa-receipt mr-1"></i> Ticket de venta',
      '<h4>FARMACIA DEMO</h4><p class="centro">Sistema de Ventas · Demostración<br>Sin valor fiscal</p><hr>' +
      '<p>Nota: ' + t.codigo + '<br>Fecha: ' + fechaTexto(t.fecha) + '<br>Cliente: Público en general<br>Cajero: Cajero demo</p><hr>' +
      '<table>' + t.lineas.map(l =>
        '<tr><td colspan="2">' + esc(l.nombre) + '</td></tr><tr><td>&nbsp; ' + l.cant + ' x ' + l.precio.toFixed(2) + '</td><td class="num">' + l.total.toFixed(2) + '</td></tr>').join('') +
      '</table><hr><table>' +
      '<tr class="total"><td>TOTAL Bs</td><td class="num">' + t.total.toFixed(2) + '</td></tr>' +
      '<tr><td>Pago</td><td class="num">' + t.tipo + '</td></tr>' +
      (t.tipo === 'Efectivo' ? '<tr><td>Pagado</td><td class="num">' + t.pagado.toFixed(2) + '</td></tr><tr><td>Cambio</td><td class="num">' + t.cambio.toFixed(2) + '</td></tr>' : '') +
      (t.tipo === 'Mixto' ? '<tr><td>QR</td><td class="num">' + t.qr.toFixed(2) + '</td></tr><tr><td>Efectivo</td><td class="num">' + t.efectivo.toFixed(2) + '</td></tr>' : '') +
      '</table><hr><p class="centro">¡Gracias por su compra!</p>');
  }

  function verCotizacion(formato) {
    const c = ultimaCotizacion;
    if (!c) return;
    const vence = new Date(c.fecha.getTime() + c.validez * 86400000).toLocaleDateString('es-BO');
    if (formato === 'ticket') {
      abrirDocumento('<i class="fas fa-receipt mr-1"></i> Ticket de cotización',
        '<h4>FARMACIA DEMO</h4><p class="centro">COTIZACIÓN<br>No es una venta · Sin valor fiscal</p><hr>' +
        '<p>Código: ' + c.codigo + '<br>Fecha: ' + fechaTexto(c.fecha) + '<br>Farmacia: ' + esc(c.farmacia.nombre) + '<br>Válida hasta: ' + vence + '</p><hr>' +
        '<table>' + c.lineas.map(l =>
          '<tr><td colspan="2">' + esc(l.nombre) + (l.sinStock ? ' *' : '') + '</td></tr><tr><td>&nbsp; ' + l.cant + ' x ' + l.precio.toFixed(2) + '</td><td class="num">' + l.total.toFixed(2) + '</td></tr>').join('') +
        '</table><hr><table><tr class="total"><td>TOTAL Bs</td><td class="num">' + c.total.toFixed(2) + '</td></tr></table>' +
        (c.lineas.some(l => l.sinStock) ? '<p>* Sin stock suficiente al cotizar.</p>' : '') +
        (c.comentario ? '<hr><p>' + esc(c.comentario) + '</p>' : '') +
        '<hr><p class="centro">Precios sujetos a disponibilidad.</p>');
      return;
    }
    abrirDocumento('<i class="fas fa-file-pdf mr-1"></i> Cotización ' + c.codigo,
      '<h4>FARMACIA DEMO · COTIZACIÓN ' + c.codigo + '</h4>' +
      '<p class="centro" style="color:#666">Documento de demostración · No descuenta stock · Sin valor fiscal</p><hr>' +
      '<div class="doc-meta">' +
        '<div><b>Farmacia:</b> ' + esc(c.farmacia.nombre) + '</div><div><b>Fecha:</b> ' + fechaTexto(c.fecha) + '</div>' +
        '<div><b>Zona:</b> ' + esc(c.farmacia.zona) + '</div><div><b>Válida hasta:</b> ' + vence + ' (' + c.validez + ' días)</div>' +
        '<div><b>Atendido por:</b> Cajero demo</div><div><b>Sucursal:</b> Farmacia Demo</div>' +
      '</div>' +
      '<table class="doc-lineas"><thead><tr><th>#</th><th>Producto</th><th class="num">Cant.</th><th class="num">P. Unit</th><th class="num">Subtotal</th></tr></thead><tbody>' +
      c.lineas.map((l, i) => '<tr><td>' + (i + 1) + '</td><td>' + esc(l.nombre) + (l.sinStock ? ' <small style="color:#c0392b">(sin stock suficiente)</small>' : '') + '</td>' +
        '<td class="num">' + l.cant + '</td><td class="num">' + l.precio.toFixed(2) + '</td><td class="num">' + l.total.toFixed(2) + '</td></tr>').join('') +
      '</tbody><tfoot><tr class="total"><td colspan="4" class="num"><b>TOTAL Bs</b></td><td class="num"><b>' + c.total.toFixed(2) + '</b></td></tr></tfoot></table>' +
      (c.comentario ? '<p style="margin-top:10px"><b>Comentario:</b> ' + esc(c.comentario) + '</p>' : '') +
      '<p style="margin-top:10px;color:#666">Precios sujetos a disponibilidad de stock al momento del pedido.</p>', true);
  }
  $('btn-cot-ticket').addEventListener('click', () => verCotizacion('ticket'));
  $('btn-cot-pdf').addEventListener('click', () => verCotizacion('carta'));

  function cerrarDocumento() { el.modal.classList.remove('is-active'); el.buscar.focus(); }
  el.modal.addEventListener('click', e => { if (e.target.closest('[data-cerrar]')) cerrarDocumento(); });
  $('btn-imprimir').addEventListener('click', () => window.print());
  $('btn-ticket-reciente').addEventListener('click', verTicket);
  $('btn-vaciar').addEventListener('click', () => vaciar(true));

  // ---- Atajos de teclado (los mismos del sistema) ---------------------------------
  document.addEventListener('keydown', e => {
    if (el.modal.classList.contains('is-active')) { if (e.key === 'Escape') cerrarDocumento(); return; }
    if (Swal.isVisible()) return;
    const acciones = {
      F1: () => { el.buscar.focus(); el.buscar.select(); },
      F2: () => { if (!esCot()) elegirPago('Efectivo'); },
      F3: () => { if (!esCot()) elegirPago('QR'); },
      F4: () => (esCot() ? guardarCotizacion() : guardarVenta()),
      F6: () => { el.barcode.focus(); el.barcode.select(); },
      F9: () => vaciar(true),
      F12: verTicket,
    };
    if (acciones[e.key]) { e.preventDefault(); acciones[e.key](); }
  });

  // ---- Inicio ----------------------------------------------------------------------
  $('venta_fecha').value = new Date(hoy.getTime() - hoy.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  pintarFarmacia();
  pintarCarrito();
  buscar();
})();
