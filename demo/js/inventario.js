// Inventario: productos y stock (alertas, ingreso de mercadería), inventario físico
// (conteo ciego -> revisión -> aprobación con ajustes en kardex) y kardex por producto.
(function () {
  'use strict';
  const D = window.Demo;
  const { $, moneda, esc, num } = D;

  const etiquetaVenc = p => {
    const e = D.estadoVencimiento(p.vencimiento);
    if (e === 'vencido') return '<span class="tag is-danger"><i class="fas fa-times-circle mr-1"></i>' + p.vencimiento + ' · vencido</span>';
    if (e === 'por-vencer') return '<span class="tag is-warning is-light"><i class="fas fa-exclamation-triangle mr-1"></i>' + p.vencimiento + '</span>';
    return '<span class="tag is-white">' + p.vencimiento + '</span>';
  };
  const etiquetaStock = p => {
    if (p.stock <= 0) return '<span class="tag is-danger is-light"><i class="fas fa-times mr-1"></i>Sin stock</span>';
    if (p.stock < p.stockMin) return '<span class="tag is-warning is-light"><i class="fas fa-arrow-down mr-1"></i>Bajo mínimo</span>';
    return '<span class="tag is-success is-light"><i class="fas fa-check mr-1"></i>Normal</span>';
  };
  const laboratorios = () => [...new Set(D.estado.productos.map(p => p.lab))].sort();

  // ---- Productos y stock ----------------------------------------------------------
  const filtroP = { texto: '', lab: '', alerta: '' };

  function mostrarProductos() {
    const vista = $('vista-productos');
    if (!vista.dataset.armada) {
      vista.innerHTML = D.encabezado('fa-pills', 'Productos y stock', 'Existencias de la sucursal con alertas de stock mínimo y vencimiento. El ingreso de mercadería queda en el kardex.',
          '<button type="button" class="button is-small is-light" id="p-csv"><i class="fas fa-file-csv mr-1"></i> Exportar CSV</button>') +
        '<div class="columns" id="p-tiles"></div>' +
        '<div class="box filtros-demo">' +
          '<div class="field is-expanded"><label class="label is-small" for="p-texto">Buscar</label><input class="input is-small" type="search" id="p-texto" placeholder="Nombre, genérico o código"></div>' +
          '<div class="field"><label class="label is-small" for="p-lab">Laboratorio</label><div class="select is-small"><select id="p-lab"><option value="">Todos</option>' +
            laboratorios().map(l => '<option>' + esc(l) + '</option>').join('') + '</select></div></div>' +
          '<div class="field"><label class="label is-small" for="p-alerta">Alerta</label><div class="select is-small"><select id="p-alerta"><option value="">Todas</option>' +
            '<option value="sin">Sin stock</option><option value="bajo">Bajo mínimo</option><option value="por-vencer">Por vencer (≤ 3 meses)</option><option value="vencido">Vencidos</option></select></div></div>' +
        '</div><div class="box p-0" id="p-tabla"></div>';
      vista.dataset.armada = '1';
      [['p-texto', 'texto'], ['p-lab', 'lab'], ['p-alerta', 'alerta']].forEach(([id, k]) => $(id).addEventListener('input', () => { filtroP[k] = $(id).value; pintarProductos(); }));
      $('p-tabla').addEventListener('click', e => {
        const b = e.target.closest('[data-prod]');
        if (!b) return;
        if (b.dataset.accion === 'ingreso') ingreso(D.producto(b.dataset.prod));
        else { kardexCodigo = b.dataset.prod; location.hash = '#/kardex'; }
      });
      $('p-csv').addEventListener('click', () => D.descargarCsv('stock-demo.csv',
        [['Código', 'Producto', 'Laboratorio', 'Ubicación', 'Stock', 'Mínimo', 'Vencimiento', 'Costo', 'Precio', 'Valor al costo']]
          .concat(D.estado.productos.map(p => [p.codigo, p.nombre, p.lab, p.ubicacion, p.stock, p.stockMin, p.vencimiento, p.costo.toFixed(2), p.precio.toFixed(2), (p.stock * p.costo).toFixed(2)]))));
    }
    if (D.filtroProductos) { filtroP.alerta = D.filtroProductos; $('p-alerta').value = D.filtroProductos; D.filtroProductos = null; }
    pintarProductos();
  }

  function pintarProductos() {
    const ps = D.estado.productos;
    const unidades = ps.reduce((s, p) => s + p.stock, 0);
    const valor = ps.reduce((s, p) => s + p.stock * p.costo, 0);
    const bajo = ps.filter(p => p.stock < p.stockMin).length;
    const venc = ps.filter(p => D.estadoVencimiento(p.vencimiento) !== 'ok' && p.stock > 0).length;
    $('p-tiles').innerHTML = D.tile('Productos', ps.length, unidades + ' unidades en stock') + D.tile('Valor del inventario', moneda(valor), 'Al costo') +
      D.tile('Bajo mínimo o sin stock', bajo, 'Reponer', bajo ? 'tile-alerta' : '') + D.tile('Vencidos o por vencer', venc, 'Con stock en estante', venc ? 'tile-alerta' : '');
    const t = D.sinAcentos(filtroP.texto.trim());
    const lista = ps.filter(p => {
      if (t && !D.sinAcentos(p.nombre + ' ' + p.generico + ' ' + p.codigo).includes(t)) return false;
      if (filtroP.lab && p.lab !== filtroP.lab) return false;
      const ev = D.estadoVencimiento(p.vencimiento);
      if (filtroP.alerta === 'sin' && p.stock > 0) return false;
      if (filtroP.alerta === 'bajo' && !(p.stock > 0 && p.stock < p.stockMin)) return false;
      if (filtroP.alerta === 'por-vencer' && ev !== 'por-vencer') return false;
      if (filtroP.alerta === 'vencido' && ev !== 'vencido') return false;
      return true;
    });
    $('p-tabla').innerHTML = D.tabla([
      { t: 'Código' }, { t: 'Producto' }, { t: 'Laboratorio' }, { t: 'Ubic.' }, { t: 'Stock', c: 'has-text-right' }, { t: 'Mín.', c: 'has-text-right' },
      { t: 'Estado' }, { t: 'Vencimiento' }, { t: 'Costo', c: 'has-text-right' }, { t: 'Precio', c: 'has-text-right' }, { t: '' },
    ], lista.map(p =>
      '<tr><td>' + p.codigo + '</td><td><b>' + esc(p.nombre) + '</b><br><span class="has-text-grey">' + esc(p.generico) + '</span></td><td>' + esc(p.lab) + '</td>' +
      '<td>' + esc(p.ubicacion) + '</td><td class="has-text-right"><b>' + p.stock + '</b></td><td class="has-text-right">' + p.stockMin + '</td>' +
      '<td>' + etiquetaStock(p) + '</td><td>' + etiquetaVenc(p) + '</td>' +
      '<td class="has-text-right">' + moneda(p.costo) + '</td><td class="has-text-right">' + moneda(p.precio) + '</td>' +
      '<td><div class="buttons are-small is-justify-content-flex-end mb-0" style="flex-wrap:nowrap">' +
        '<button type="button" class="button is-success is-light" data-prod="' + p.codigo + '" data-accion="ingreso" title="Ingreso de mercadería"><i class="fas fa-truck-loading"></i></button>' +
        '<button type="button" class="button is-light" data-prod="' + p.codigo + '" data-accion="kardex" title="Ver kardex"><i class="fas fa-exchange-alt"></i></button>' +
      '</div></td></tr>'), 'Ningún producto coincide con los filtros');
  }

  function ingreso(p) {
    Swal.fire({
      title: 'Ingreso de mercadería',
      html: '<p class="mb-3"><b>' + esc(p.nombre) + '</b><br><small class="has-text-grey">Stock actual ' + p.stock + ' · vence ' + p.vencimiento + '</small></p>' +
        '<div class="has-text-left"><label class="label is-small" for="ing-cant">Cantidad recibida</label><input class="input" type="number" id="ing-cant" min="1" step="1" value="12">' +
        '<label class="label is-small mt-3" for="ing-venc">Vencimiento del lote (MM-AAAA)</label><input class="input" type="text" id="ing-venc" value="' + p.vencimiento + '" maxlength="7">' +
        '<label class="label is-small mt-3" for="ing-doc">Documento (factura o nota del proveedor)</label><input class="input" type="text" id="ing-doc" value="FAC-DEMO-' + (100 + D.estado.kardex.length) + '" maxlength="30"></div>',
      showCancelButton: true, confirmButtonText: 'Registrar ingreso', cancelButtonText: 'Cancelar', confirmButtonColor: '#48c78e',
      preConfirm: () => {
        const cant = Math.floor(num($('ing-cant').value));
        const venc = $('ing-venc').value.trim();
        if (cant < 1) { Swal.showValidationMessage('La cantidad debe ser 1 o más'); return false; }
        if (!/^(0[1-9]|1[0-2])-\d{4}$/.test(venc)) { Swal.showValidationMessage('Vencimiento en formato MM-AAAA'); return false; }
        if (D.mesesParaVencer(venc) < 0) { Swal.showValidationMessage('No se puede ingresar un lote ya vencido'); return false; }
        return { cant, venc, doc: $('ing-doc').value.trim() || 'Ingreso' };
      },
    }).then(r => {
      if (!r.isConfirmed) return;
      D.movimiento(p.codigo, 'INGRESO', r.value.doc, r.value.cant, 0);
      // Se muestra el vencimiento más próximo (el que se vende primero)
      if (D.estadoVencimiento(p.vencimiento) === 'vencido' || D.mesesParaVencer(r.value.venc) < D.mesesParaVencer(p.vencimiento)) p.vencimiento = r.value.venc;
      D.guardar();
      D.toast('success', '+' + r.value.cant + ' ' + p.nombre);
      pintarProductos();
    });
  }

  D.registrarVista('productos', { titulo: 'Productos y stock', mostrar: mostrarProductos });

  // ---- Inventario físico --------------------------------------------------------------
  const conteoActivo = () => D.estado.conteos.find(c => c.estado === 'ABIERTO' || c.estado === 'EN REVISIÓN') || null;

  function mostrarInventario() {
    const vista = $('vista-inventario');
    const c = conteoActivo();
    let html = D.encabezado('fa-clipboard-check', 'Inventario físico',
      'Conteo ciego: quien cuenta no ve el stock del sistema. Luego un responsable revisa las diferencias y, al aprobar, el stock se ajusta con un movimiento en el kardex.');
    html += '<div class="pasos-inv">' + ['Iniciar conteo', 'Contar', 'Revisión', 'Ajuste aprobado'].map((s, i) => {
      const paso = !c ? 0 : c.estado === 'ABIERTO' ? 1 : 2;
      return '<span class="paso' + (i === paso ? ' is-actual' : i < paso ? ' is-hecho' : '') + '"><b>' + (i + 1) + '</b> ' + s + '</span>';
    }).join('<i class="fas fa-chevron-right"></i>') + '</div>';

    if (!c) {
      html += '<div class="box"><p class="has-text-weight-bold mb-2"><i class="fas fa-play-circle mr-1"></i> Nuevo conteo</p>' +
        '<div class="filtros-demo mb-0"><div class="field"><label class="label is-small" for="inv-alcance">Contar por</label><div class="select is-small"><select id="inv-alcance">' +
          '<option value="lab">Laboratorio</option><option value="ubic">Estante (ubicación)</option><option value="todo">Toda la sucursal</option></select></div></div>' +
        '<div class="field" id="inv-valor-campo"><label class="label is-small" for="inv-valor">Cuál</label><div class="select is-small"><select id="inv-valor"></select></div></div>' +
        '<div class="field"><label class="label is-small">&nbsp;</label><button type="button" class="button is-info is-small" id="inv-iniciar"><i class="fas fa-play mr-1"></i> Iniciar conteo</button></div></div></div>';
    } else if (c.estado === 'ABIERTO') {
      const contados = c.lineas.filter(l => l.contado !== null).length;
      html += '<div class="box">' +
        (c.rechazo ? '<div class="notification is-warning is-light is-size-7 py-2"><b>Re-conteo:</b> la revisión anterior se rechazó. Motivo: ' + esc(c.rechazo) + '</div>' : '') +
        '<div class="is-flex is-justify-content-space-between is-align-items-center mb-2" style="gap:12px;flex-wrap:wrap">' +
          '<p><b>' + esc(c.codigo) + '</b> · ' + esc(c.alcance) + ' · ' + c.lineas.length + ' productos</p>' +
          '<p class="is-size-7">Contados <b id="inv-progreso">' + contados + ' / ' + c.lineas.length + '</b></p></div>' +
        '<progress class="progress is-info is-small" id="inv-barra" value="' + contados + '" max="' + c.lineas.length + '"></progress>' +
        D.tabla([{ t: 'Ubic.' }, { t: 'Producto' }, { t: 'Laboratorio' }, { t: 'Cantidad contada', c: 'col-contada' }, { t: '' }],
          c.lineas.map((l, i) => {
            const p = D.producto(l.codigo);
            return '<tr data-i="' + i + '"><td>' + esc(p.ubicacion) + '</td><td><b>' + esc(p.nombre) + '</b><br><span class="has-text-grey">Cód. ' + p.codigo + '</span></td><td>' + esc(p.lab) + '</td>' +
              '<td><input class="input is-small inv-input" type="number" min="0" step="1" value="' + (l.contado === null ? '' : l.contado) + '" placeholder="—" aria-label="Cantidad contada de ' + esc(p.nombre) + '"></td>' +
              '<td><button type="button" class="button is-small is-light" data-accion="cero" title="No lo encontré en el estante (cuenta 0)"><i class="fas fa-search-minus mr-1"></i> No encontrado</button></td></tr>';
          })) +
        '<div class="buttons is-right mt-3">' +
          '<button type="button" class="button is-small is-light" id="inv-ejemplo" title="Llena el conteo con el stock del sistema y una pequeña diferencia, para probar"><i class="fas fa-magic mr-1"></i> Llenar con un ejemplo</button>' +
          '<button type="button" class="button is-small is-danger is-light" id="inv-cancelar"><i class="fas fa-times mr-1"></i> Cancelar conteo</button>' +
          '<button type="button" class="button is-small is-info" id="inv-enviar"><i class="fas fa-paper-plane mr-1"></i> Enviar a revisión</button></div></div>';
    } else {
      const lineas = c.lineas.map(l => ({ ...l, p: D.producto(l.codigo), dif: l.contado - l.stockAlContar }));
      const conDif = lineas.filter(l => l.dif !== 0);
      const valorDif = lineas.reduce((s, l) => s + l.dif * l.p.costo, 0);
      html += '<div class="box"><p class="mb-2"><b>' + esc(c.codigo) + '</b> · ' + esc(c.alcance) + ' · enviado ' + D.fechaHora(c.enviado) + ' por ' + esc(c.usuario) + '</p>' +
        '<div class="columns">' + D.tile('Productos contados', lineas.length, '') + D.tile('Con diferencia', conDif.length, '', conDif.length ? 'tile-alerta' : '') +
          D.tile('Valor de la diferencia', moneda(valorDif), 'Al costo; negativo = faltante') + '</div>' +
        D.tabla([{ t: 'Producto' }, { t: 'Sistema', c: 'has-text-right' }, { t: 'Contado', c: 'has-text-right' }, { t: 'Diferencia', c: 'has-text-right' }, { t: 'Valor', c: 'has-text-right' }],
          lineas.map(l => '<tr class="' + (l.dif ? 'fila-dif' : '') + '"><td>' + esc(l.p.nombre) + '</td><td class="has-text-right">' + l.stockAlContar + '</td><td class="has-text-right"><b>' + l.contado + '</b></td>' +
            '<td class="has-text-right">' + (l.dif === 0 ? '<span class="has-text-grey">0</span>' : (l.dif > 0 ? '<span class="tag is-info is-light">+' + l.dif + ' sobrante</span>' : '<span class="tag is-danger is-light">' + l.dif + ' faltante</span>')) + '</td>' +
            '<td class="has-text-right">' + moneda(l.dif * l.p.costo) + '</td></tr>')) +
        '<div class="buttons is-right mt-3">' +
          '<button type="button" class="button is-small is-warning is-light" id="inv-rechazar"><i class="fas fa-redo mr-1"></i> Rechazar y pedir re-conteo</button>' +
          '<button type="button" class="button is-small is-success" id="inv-aprobar"><i class="fas fa-check mr-1"></i> Aprobar y ajustar stock</button></div>' +
        '<p class="help has-text-right">En el sistema real esta revisión la hace el administrador; en la demo puedes hacerla tú.</p></div>';
    }

    const historial = D.estado.conteos.filter(x => x.estado === 'APROBADO' || x.estado === 'CANCELADO').slice().reverse();
    html += '<h2 class="title is-6 mt-5 mb-2"><i class="fas fa-history mr-1"></i> Historial de inventarios</h2><div class="box p-0" id="inv-historial">' +
      D.tabla([{ t: 'Código' }, { t: 'Alcance' }, { t: 'Fecha' }, { t: 'Productos', c: 'has-text-right' }, { t: 'Con diferencia', c: 'has-text-right' }, { t: 'Ajuste (unid.)', c: 'has-text-right' }, { t: 'Estado' }],
        historial.map(x => {
          const difs = x.lineas.filter(l => l.contado !== null && l.contado !== l.stockAlContar);
          const ajuste = difs.reduce((s, l) => s + l.contado - l.stockAlContar, 0);
          return '<tr><td><b>' + esc(x.codigo) + '</b></td><td>' + esc(x.alcance || x.lab) + '</td><td>' + D.fechaHora(x.fecha) + '</td><td class="has-text-right">' + x.lineas.length + '</td>' +
            '<td class="has-text-right">' + (x.estado === 'APROBADO' ? difs.length : '—') + '</td><td class="has-text-right">' + (x.estado === 'APROBADO' ? (ajuste > 0 ? '+' : '') + ajuste : '—') + '</td>' +
            '<td>' + (x.estado === 'APROBADO' ? '<span class="tag is-success is-light"><i class="fas fa-check mr-1"></i>Aprobado</span>' : '<span class="tag is-light">Cancelado</span>') + '</td></tr>';
        }), 'Sin inventarios anteriores') + '</div>';
    vista.innerHTML = html;

    if (!c) {
      const llenar = () => {
        const tipo = $('inv-alcance').value;
        $('inv-valor-campo').hidden = tipo === 'todo';
        const valores = tipo === 'lab' ? laboratorios() : [...new Set(D.estado.productos.map(p => p.ubicacion))].sort();
        $('inv-valor').innerHTML = valores.map(v => '<option>' + esc(v) + '</option>').join('');
      };
      $('inv-alcance').addEventListener('change', llenar);
      llenar();
      $('inv-iniciar').addEventListener('click', iniciar);
    } else if (c.estado === 'ABIERTO') {
      vista.querySelector('.tabla-demo').addEventListener('input', e => {
        if (!e.target.classList.contains('inv-input')) return;
        const i = +e.target.closest('tr').dataset.i;
        c.lineas[i].contado = e.target.value === '' ? null : Math.max(0, Math.floor(num(e.target.value)));
        D.guardar();
        progreso(c);
      });
      vista.querySelector('.tabla-demo').addEventListener('click', e => {
        const b = e.target.closest('[data-accion="cero"]');
        if (!b) return;
        const fila = b.closest('tr');
        c.lineas[+fila.dataset.i].contado = 0;
        fila.querySelector('.inv-input').value = 0;
        D.guardar();
        progreso(c);
      });
      $('inv-ejemplo').addEventListener('click', () => {
        c.lineas.forEach((l, i) => { const p = D.producto(l.codigo); l.contado = Math.max(0, p.stock - (i === 1 ? 1 : 0) + (i === 3 ? 2 : 0)); });
        D.guardar();
        mostrarInventario();
      });
      $('inv-cancelar').addEventListener('click', () => D.confirmar('¿Cancelar el conteo?', 'Se descarta lo contado. No cambia el stock.', 'Cancelar conteo', '#f14668').then(ok => {
        if (!ok) return;
        c.estado = 'CANCELADO';
        D.guardar();
        mostrarInventario();
      }));
      $('inv-enviar').addEventListener('click', () => enviar(c));
    } else {
      $('inv-aprobar').addEventListener('click', () => aprobar(c));
      $('inv-rechazar').addEventListener('click', () => rechazar(c));
    }
  }

  function progreso(c) {
    const n = c.lineas.filter(l => l.contado !== null).length;
    $('inv-progreso').textContent = n + ' / ' + c.lineas.length;
    $('inv-barra').value = n;
  }

  function iniciar() {
    const tipo = $('inv-alcance').value;
    const valor = $('inv-valor').value;
    const prods = D.estado.productos.filter(p => tipo === 'todo' || (tipo === 'lab' ? p.lab === valor : p.ubicacion === valor))
      .sort((a, b) => a.ubicacion.localeCompare(b.ubicacion) || a.nombre.localeCompare(b.nombre));
    const codigo = D.siguiente('conteo', 'INV-', 4);
    D.estado.conteos.push({
      codigo, alcance: tipo === 'todo' ? 'Toda la sucursal' : (tipo === 'lab' ? '' : 'Estante ') + valor,
      fecha: D.ahora(), usuario: 'Cajero demo', estado: 'ABIERTO', enviado: null, revision: null, rechazo: '',
      lineas: prods.map(p => ({ codigo: p.codigo, nombre: p.nombre, stockAlContar: null, contado: null })),
    });
    D.guardar();
    mostrarInventario();
  }

  function enviar(c) {
    const faltan = c.lineas.filter(l => l.contado === null).length;
    if (faltan) { D.alerta('warning', 'Conteo incompleto', 'Faltan ' + faltan + ' producto(s) por contar. Si no lo encuentras en el estante, usa «No encontrado».'); return; }
    D.confirmar('¿Enviar a revisión?', 'Ya no podrás cambiar las cantidades, salvo que la revisión pida un re-conteo.', 'Enviar').then(ok => {
      if (!ok) return;
      c.lineas.forEach(l => { l.stockAlContar = D.producto(l.codigo).stock; });   // stock del sistema en el momento de cerrar el conteo
      c.estado = 'EN REVISIÓN';
      c.enviado = D.ahora();
      D.guardar();
      mostrarInventario();
    });
  }

  function aprobar(c) {
    const difs = c.lineas.filter(l => l.contado !== l.stockAlContar);
    D.confirmar('¿Aprobar el inventario?', difs.length ? 'Se ajustará el stock de ' + difs.length + ' producto(s) y cada ajuste quedará en el kardex.' : 'No hay diferencias: no se cambia ningún stock.', 'Aprobar', '#48c78e').then(ok => {
      if (!ok) return;
      const fecha = D.ahora();
      difs.forEach(l => {
        const ajuste = l.contado - l.stockAlContar;
        D.movimiento(l.codigo, 'AJUSTE', c.codigo, Math.max(ajuste, 0), Math.max(-ajuste, 0), fecha);
      });
      c.estado = 'APROBADO';
      c.revision = { fecha, usuario: 'Administrador demo', accion: 'APROBADO', motivo: '' };
      D.guardar();
      D.toast('success', 'Inventario ' + c.codigo + ' aprobado');
      mostrarInventario();
    });
  }

  function rechazar(c) {
    Swal.fire({
      title: 'Pedir re-conteo', input: 'text', inputPlaceholder: 'Motivo (ej.: revisar el estante D-1)', inputAttributes: { maxlength: '120', 'aria-label': 'Motivo del rechazo' },
      showCancelButton: true, confirmButtonText: 'Rechazar', cancelButtonText: 'Cancelar', confirmButtonColor: '#ffe08a',
      inputValidator: v => (v && v.trim().length >= 5 ? null : 'Escribe el motivo (mínimo 5 caracteres)'),
    }).then(r => {
      if (!r.isConfirmed) return;
      c.estado = 'ABIERTO';
      c.rechazo = r.value.trim();
      c.lineas.forEach(l => { if (l.contado !== l.stockAlContar) l.contado = null; l.stockAlContar = null; });  // solo se recuentan los que tenían diferencia
      D.guardar();
      mostrarInventario();
    });
  }

  D.registrarVista('inventario', { titulo: 'Inventario físico', mostrar: mostrarInventario });

  // ---- Kardex -------------------------------------------------------------------
  let kardexCodigo = '';
  const filtroK = { tipo: '' };
  const TIPOS = ['INICIAL', 'VENTA', 'ANULACIÓN', 'INGRESO', 'AJUSTE'];

  function mostrarKardex() {
    const vista = $('vista-kardex');
    vista.innerHTML = D.encabezado('fa-exchange-alt', 'Kardex', 'Cada entrada y salida de stock con su documento de origen. El saldo final de cada producto es su stock actual.') +
      '<div class="box filtros-demo">' +
        '<div class="field is-expanded"><label class="label is-small" for="k-prod">Producto</label><div class="select is-small is-fullwidth"><select id="k-prod"><option value="">Todos los productos (últimos 200 movimientos)</option>' +
          D.estado.productos.map(p => '<option value="' + p.codigo + '"' + (p.codigo === kardexCodigo ? ' selected' : '') + '>' + esc(p.nombre) + '</option>').join('') + '</select></div></div>' +
        '<div class="field"><label class="label is-small" for="k-tipo">Movimiento</label><div class="select is-small"><select id="k-tipo"><option value="">Todos</option>' +
          TIPOS.map(t => '<option' + (t === filtroK.tipo ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></div></div>' +
      '</div><div id="k-resumen"></div><div class="box p-0" id="k-tabla"></div>';
    $('k-prod').addEventListener('change', () => { kardexCodigo = $('k-prod').value; pintarKardex(); });
    $('k-tipo').addEventListener('change', () => { filtroK.tipo = $('k-tipo').value; pintarKardex(); });
    pintarKardex();
  }

  function pintarKardex() {
    const p = kardexCodigo ? D.producto(kardexCodigo) : null;
    let movs = D.estado.kardex.filter(m => (!p || m.codigo === p.codigo) && (!filtroK.tipo || m.tipo === filtroK.tipo));
    if (!p) movs = movs.slice(-200);
    movs = movs.slice().reverse();
    if (p) {
      const todos = D.estado.kardex.filter(m => m.codigo === p.codigo);
      const ent = todos.reduce((s, m) => s + m.entrada, 0);
      const sal = todos.reduce((s, m) => s + m.salida, 0);
      $('k-resumen').innerHTML = '<div class="columns">' + D.tile('Entradas', ent, 'Incluye la carga inicial') + D.tile('Salidas', sal, '') +
        D.tile('Saldo (= stock actual)', p.stock, ent - sal === p.stock ? '<i class="fas fa-check-circle mr-1"></i>Cuadra con el kardex' : 'No cuadra') +
        D.tile('Valor del saldo', moneda(p.stock * p.costo), 'Al costo ' + moneda(p.costo)) + '</div>';
    } else $('k-resumen').innerHTML = '';
    const badge = t => '<span class="tag is-light mov-' + D.sinAcentos(t) + '">' + t + '</span>';
    $('k-tabla').innerHTML = D.tabla(
      [{ t: 'Fecha' }].concat(p ? [] : [{ t: 'Producto' }]).concat([{ t: 'Movimiento' }, { t: 'Documento' }, { t: 'Entrada', c: 'has-text-right' }, { t: 'Salida', c: 'has-text-right' }, { t: 'Saldo', c: 'has-text-right' }]),
      movs.map(m => '<tr><td>' + D.fechaHora(m.fecha) + '</td>' + (p ? '' : '<td>' + esc(D.producto(m.codigo).nombre) + '</td>') +
        '<td>' + badge(m.tipo) + '</td><td>' + esc(m.documento) + '</td>' +
        '<td class="has-text-right">' + (m.entrada ? '<span class="has-text-success-dark">+' + m.entrada + '</span>' : '') + '</td>' +
        '<td class="has-text-right">' + (m.salida ? '<span class="has-text-danger-dark">−' + m.salida + '</span>' : '') + '</td>' +
        '<td class="has-text-right"><b>' + m.saldo + '</b></td></tr>'), 'Sin movimientos');
  }

  D.verKardex = codigo => { kardexCodigo = codigo; location.hash = '#/kardex'; };
  D.registrarVista('kardex', { titulo: 'Kardex', mostrar: mostrarKardex });
})();
