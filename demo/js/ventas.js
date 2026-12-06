// Listado de ventas (filtros, detalle, ticket, anulación con reposición de stock)
// y listado de cotizaciones (vigentes/vencidas, documento, pasar a venta).
(function () {
  'use strict';
  const D = window.Demo;
  const { $, moneda, esc } = D;

  // ---- Ventas ------------------------------------------------------------------
  const filtroV = { desde: '', hasta: '', pago: '', estado: '', texto: '' };

  function ventasFiltradas() {
    const t = D.sinAcentos(filtroV.texto.trim());
    return D.estado.ventas.filter(v => {
      const dia = D.diaClave(v.fecha);
      if (filtroV.desde && dia < filtroV.desde) return false;
      if (filtroV.hasta && dia > filtroV.hasta) return false;
      if (filtroV.pago && v.tipoPago !== filtroV.pago) return false;
      if (filtroV.estado && v.estado !== filtroV.estado) return false;
      if (t && !D.sinAcentos(v.codigo + ' ' + v.lineas.map(l => l.nombre).join(' ')).includes(t)) return false;
      return true;
    }).sort((a, b) => b.fecha.localeCompare(a.fecha));
  }

  function mostrarVentas() {
    const vista = $('vista-ventas');
    if (!vista.dataset.armada) {
      vista.innerHTML = D.encabezado('fa-receipt', 'Ventas', 'Notas de venta registradas en el punto de venta, con su turno y forma de pago.',
          '<button type="button" class="button is-small is-light" id="v-csv"><i class="fas fa-file-csv mr-1"></i> Exportar CSV</button>') +
        '<div class="box filtros-demo">' +
          '<div class="field"><label class="label is-small" for="v-desde">Desde</label><input class="input is-small" type="date" id="v-desde"></div>' +
          '<div class="field"><label class="label is-small" for="v-hasta">Hasta</label><input class="input is-small" type="date" id="v-hasta"></div>' +
          '<div class="field"><label class="label is-small" for="v-pago">Pago</label><div class="select is-small"><select id="v-pago"><option value="">Todos</option><option>Efectivo</option><option>QR</option><option>Mixto</option></select></div></div>' +
          '<div class="field"><label class="label is-small" for="v-estado">Estado</label><div class="select is-small"><select id="v-estado"><option value="">Todos</option><option value="VALIDA">Válidas</option><option value="ANULADA">Anuladas</option></select></div></div>' +
          '<div class="field is-expanded"><label class="label is-small" for="v-texto">Buscar</label><input class="input is-small" type="search" id="v-texto" placeholder="Código de nota o producto"></div>' +
        '</div>' +
        '<div class="columns is-multiline" id="v-tiles"></div>' +
        '<div class="box p-0" id="v-tabla"></div>';
      vista.dataset.armada = '1';
      [['v-desde', 'desde'], ['v-hasta', 'hasta'], ['v-pago', 'pago'], ['v-estado', 'estado'], ['v-texto', 'texto']].forEach(([id, k]) => {
        $(id).addEventListener('input', () => { filtroV[k] = $(id).value; pintarVentas(); });
      });
      $('v-tabla').addEventListener('click', e => {
        const b = e.target.closest('[data-venta]');
        if (!b) return;
        const v = D.estado.ventas.find(x => x.codigo === b.dataset.venta);
        if (b.dataset.accion === 'ticket') D.ticketVenta(v);
        else if (b.dataset.accion === 'anular') anular(v);
        else detalle(v);
      });
      $('v-csv').addEventListener('click', exportarCsv);
    }
    pintarVentas();
  }

  function pintarVentas() {
    const lista = ventasFiltradas();
    const validas = lista.filter(v => v.estado === 'VALIDA');
    const total = validas.reduce((s, v) => s + v.total, 0);
    const ef = validas.reduce((s, v) => s + v.efectivo, 0);
    const qr = validas.reduce((s, v) => s + v.qr, 0);
    $('v-tiles').innerHTML =
      D.tile('Ventas válidas', validas.length, (lista.length - validas.length) + ' anulada(s)') +
      D.tile('Total vendido', moneda(total), validas.length ? 'Ticket promedio ' + moneda(total / validas.length) : '') +
      D.tile('Efectivo', moneda(ef), '') + D.tile('QR', moneda(qr), '');
    const filas = lista.map(v =>
      '<tr class="' + (v.estado === 'ANULADA' ? 'fila-anulada' : '') + '">' +
      '<td><b>' + esc(v.codigo) + '</b></td><td>' + D.fechaHora(v.fecha) + '</td><td>' + esc(v.turnoId) + '</td>' +
      '<td class="has-text-centered">' + v.lineas.reduce((s, l) => s + l.cant, 0) + '</td>' +
      '<td><span class="tag is-light">' + esc(v.tipoPago) + '</span></td>' +
      '<td class="has-text-right"><b>' + moneda(v.total) + '</b></td>' +
      '<td>' + (v.estado === 'VALIDA' ? '<span class="tag is-success is-light"><i class="fas fa-check mr-1"></i>Válida</span>'
        : '<span class="tag is-danger is-light" title="' + esc(v.anulacion.motivo) + '"><i class="fas fa-ban mr-1"></i>Anulada</span>') + '</td>' +
      '<td class="has-text-right"><div class="buttons are-small is-justify-content-flex-end mb-0">' +
        '<button type="button" class="button is-light" data-venta="' + v.codigo + '" data-accion="detalle" title="Ver detalle"><i class="fas fa-eye"></i></button>' +
        '<button type="button" class="button is-info is-light" data-venta="' + v.codigo + '" data-accion="ticket" title="Ver ticket"><i class="fas fa-receipt"></i></button>' +
        (v.estado === 'VALIDA' ? '<button type="button" class="button is-danger is-light" data-venta="' + v.codigo + '" data-accion="anular" title="Anular venta"><i class="fas fa-ban"></i></button>' : '') +
      '</div></td></tr>');
    $('v-tabla').innerHTML = D.tabla([
      { t: 'Nota' }, { t: 'Fecha' }, { t: 'Turno' }, { t: 'Unid.', c: 'has-text-centered' }, { t: 'Pago' },
      { t: 'Total', c: 'has-text-right' }, { t: 'Estado' }, { t: '' },
    ], filas, 'No hay ventas con estos filtros');
  }

  function detalle(v) {
    const ganancia = v.lineas.reduce((s, l) => s + l.cant * (l.precio - l.costo), 0);
    Swal.fire({
      title: 'Venta ' + esc(v.codigo), width: 680, confirmButtonText: 'Cerrar', confirmButtonColor: '#3e8ed0',
      html: '<div class="has-text-left is-size-7">' +
        '<p class="mb-2">' + D.fechaHora(v.fecha) + ' · ' + esc(v.usuario) + ' · Turno ' + esc(v.turnoId) + ' · Pago ' + esc(v.tipoPago) +
        (v.tipoPago === 'Mixto' ? ' (QR ' + moneda(v.qr) + ' + efectivo ' + moneda(v.efectivo) + ')' : '') + '</p>' +
        (v.estado === 'ANULADA' ? '<p class="notification is-danger is-light py-2 px-3 mb-2"><b>Anulada</b> el ' + D.fechaHora(v.anulacion.fecha) + ': ' + esc(v.anulacion.motivo) + '</p>' : '') +
        D.tabla([{ t: 'Producto' }, { t: 'Cant.', c: 'has-text-centered' }, { t: 'P. Unit', c: 'has-text-right' }, { t: 'Subtotal', c: 'has-text-right' }],
          v.lineas.map(l => '<tr><td>' + esc(l.nombre) + '</td><td class="has-text-centered">' + l.cant + '</td><td class="has-text-right">' + moneda(l.precio) +
            '</td><td class="has-text-right">' + moneda(l.cant * l.precio) + '</td></tr>'), '',
          '<tr><th colspan="3" class="has-text-right">Total</th><th class="has-text-right">' + moneda(v.total) + '</th></tr>' +
          '<tr><td colspan="3" class="has-text-right has-text-grey">Ganancia bruta (precio − costo)</td><td class="has-text-right has-text-grey">' + moneda(ganancia) + '</td></tr>') +
        '</div>',
    });
  }

  function anular(v) {
    const turno = D.turnoAbierto();
    if (!turno || turno.id !== v.turnoId) {
      D.alerta('info', 'No se puede anular aquí', 'Solo se anulan ventas del turno abierto. Una venta de un turno ya cerrado se corrige con una devolución, porque su arqueo ya se cuadró.');
      return;
    }
    Swal.fire({
      icon: 'warning', title: 'Anular ' + esc(v.codigo),
      html: '<p class="is-size-7">Total ' + moneda(v.total) + '. El stock de sus ' + v.lineas.length + ' producto(s) vuelve al inventario (queda en el kardex) y el monto sale de lo esperado en el arqueo.</p>',
      input: 'text', inputPlaceholder: 'Motivo de la anulación', inputAttributes: { maxlength: '120', 'aria-label': 'Motivo de la anulación' },
      showCancelButton: true, confirmButtonText: 'Anular venta', cancelButtonText: 'Cancelar', confirmButtonColor: '#f14668',
      inputValidator: x => (x && x.trim().length >= 5 ? null : 'Escribe el motivo (mínimo 5 caracteres)'),
    }).then(r => {
      if (!r.isConfirmed) return;
      const fecha = D.ahora();
      v.estado = 'ANULADA';
      v.anulacion = { fecha, motivo: r.value.trim(), usuario: 'Cajero demo' };
      v.lineas.forEach(l => D.movimiento(l.codigo, 'ANULACIÓN', v.codigo, l.cant, 0, fecha));
      D.guardar();
      D.toast('success', 'Venta ' + v.codigo + ' anulada; stock repuesto');
      pintarVentas();
    });
  }

  function exportarCsv() {
    const filas = [['Nota', 'Fecha', 'Turno', 'Pago', 'Efectivo', 'QR', 'Total', 'Estado']]
      .concat(ventasFiltradas().map(v => [v.codigo, D.fechaHora(v.fecha), v.turnoId, v.tipoPago, v.efectivo.toFixed(2), v.qr.toFixed(2), v.total.toFixed(2), v.estado]));
    D.descargarCsv('ventas-demo.csv', filas);
  }

  D.descargarCsv = (nombre, filas) => {
    const csv = '﻿' + filas.map(f => f.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  };

  D.registrarVista('ventas', { titulo: 'Ventas', mostrar: mostrarVentas });

  // ---- Cotizaciones ------------------------------------------------------------
  const venceEl = c => new Date(new Date(c.fecha).getTime() + c.validez * 86400000);

  function mostrarCotizaciones() {
    const vista = $('vista-cotizaciones');
    const lista = D.estado.cotizaciones.slice().sort((a, b) => b.fecha.localeCompare(a.fecha));
    const vigentes = lista.filter(c => venceEl(c) >= new Date());
    vista.innerHTML = D.encabezado('fa-file-invoice', 'Cotizaciones', 'Proformas para farmacias clientes. No descuentan stock; se pueden pasar a venta cuando el cliente confirma.',
        '<a class="button is-small is-link is-light" href="#/venta" id="c-nueva"><i class="fas fa-plus mr-1"></i> Nueva cotización</a>') +
      '<div class="columns">' + D.tile('Cotizaciones', lista.length, '') + D.tile('Vigentes', vigentes.length, (lista.length - vigentes.length) + ' vencida(s)') +
        D.tile('Monto vigente', moneda(vigentes.reduce((s, c) => s + c.total, 0)), '') + '</div>' +
      '<div class="box p-0" id="c-tabla">' + D.tabla([
        { t: 'Código' }, { t: 'Fecha' }, { t: 'Farmacia' }, { t: 'Productos', c: 'has-text-centered' }, { t: 'Total', c: 'has-text-right' },
        { t: 'Válida hasta' }, { t: 'Estado' }, { t: '' },
      ], lista.map(c => {
        const vigente = venceEl(c) >= new Date();
        return '<tr><td><b>' + esc(c.codigo) + '</b>' + (c.observados ? ' <span class="tag is-warning is-light" title="Tiene precios distintos del establecido">≠ ' + c.observados + '</span>' : '') + '</td>' +
          '<td>' + D.fechaHora(c.fecha) + '</td><td>' + esc(c.farmacia.nombre) + '</td><td class="has-text-centered">' + c.lineas.length + '</td>' +
          '<td class="has-text-right"><b>' + moneda(c.total) + '</b></td><td>' + D.fecha(venceEl(c).toISOString()) + '</td>' +
          '<td>' + (vigente ? '<span class="tag is-success is-light"><i class="fas fa-check mr-1"></i>Vigente</span>' : '<span class="tag is-light"><i class="fas fa-clock mr-1"></i>Vencida</span>') + '</td>' +
          '<td class="has-text-right"><div class="buttons are-small is-justify-content-flex-end mb-0">' +
            '<button type="button" class="button is-light" data-cot="' + c.codigo + '" data-accion="pdf" title="Ver PDF"><i class="fas fa-file-pdf"></i></button>' +
            '<button type="button" class="button is-light" data-cot="' + c.codigo + '" data-accion="ticket" title="Ver ticket"><i class="fas fa-receipt"></i></button>' +
            '<button type="button" class="button is-link is-light" data-cot="' + c.codigo + '" data-accion="copiar" title="Usar como base de una nueva cotización"><i class="fas fa-copy"></i></button>' +
            (vigente ? '<button type="button" class="button is-success is-light" data-cot="' + c.codigo + '" data-accion="venta" title="Pasar a venta"><i class="fas fa-cash-register"></i></button>' : '') +
          '</div></td></tr>';
      }), 'Aún no hay cotizaciones') + '</div>';
    $('c-nueva').addEventListener('click', () => setTimeout(() => document.querySelector('.modo-btn[data-modo="cotizacion"]').click(), 0));
    $('c-tabla').addEventListener('click', e => {
      const b = e.target.closest('[data-cot]');
      if (!b) return;
      const c = D.estado.cotizaciones.find(x => x.codigo === b.dataset.cot);
      if (b.dataset.accion === 'pdf') D.documentoCotizacion(c, 'carta');
      else if (b.dataset.accion === 'ticket') D.documentoCotizacion(c, 'ticket');
      else if (b.dataset.accion === 'copiar') D.cargarCotizacion(c, 'cotizacion');
      else D.cargarCotizacion(c, 'venta');
    });
  }

  D.registrarVista('cotizaciones', { titulo: 'Cotizaciones', mostrar: mostrarCotizaciones });
})();
