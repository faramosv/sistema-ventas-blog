// Caja: turno abierto, arqueo de cierre con billetaje (billetes y monedas de Bs),
// QR declarado, diferencias (sobrante/faltante) e historial de arqueos.
(function () {
  'use strict';
  const D = window.Demo;
  const { $, moneda, esc, num, r2 } = D;

  const etiquetaDen = v => (v >= 1 ? 'Bs ' + v : Math.round(v * 100) + ' ctvs.');
  const claseDif = d => (Math.abs(d) < 0.005 ? 'cuadra' : d > 0 ? 'sobra' : 'falta');
  const textoDif = d => (Math.abs(d) < 0.005
    ? '<span class="tag is-success is-light"><i class="fas fa-check mr-1"></i>Cuadra</span>'
    : d > 0 ? '<span class="tag is-info is-light"><i class="fas fa-plus mr-1"></i>Sobra ' + moneda(d) + '</span>'
      : '<span class="tag is-danger is-light"><i class="fas fa-minus mr-1"></i>Falta ' + moneda(-d) + '</span>');

  function filaDen(v, tipo) {
    const id = 'den-' + String(v).replace('.', '_');
    return '<tr><td><span class="tag is-' + (tipo === 'b' ? 'warning' : 'info') + ' is-light den-tag">' + etiquetaDen(v) + '</span></td>' +
      '<td><input class="input is-small den-input" type="number" min="0" step="1" value="0" id="' + id + '" data-valor="' + v + '" aria-label="Cantidad de ' + etiquetaDen(v) + '"></td>' +
      '<td class="has-text-right den-sub" id="sub-' + id + '">Bs 0,00</td></tr>';
  }

  function mostrar() {
    const vista = $('vista-caja');
    const t = D.turnoAbierto();
    let html = D.encabezado('fa-calculator', 'Turno y arqueo de caja', 'El turno se abre con un fondo de cambio y se cierra contando el dinero: el sistema compara lo contado con lo que registraron las ventas.');

    if (!t) {
      html += '<div class="box caja-abrir"><div><p class="has-text-weight-bold"><i class="fas fa-door-closed mr-1"></i> No hay un turno abierto en Caja 1</p>' +
        '<p class="is-size-7 has-text-grey">Abre un turno para poder vender. El fondo de apertura no se cuenta como venta.</p></div>' +
        '<button type="button" class="button is-info is-rounded" id="caja-abrir"><i class="fas fa-door-open mr-1"></i> Abrir turno</button></div>';
    } else {
      const r = D.resumenTurno(t);
      const vencido = D.turnoVencido(t);
      html += (vencido ? '<div class="notification is-danger is-light is-size-7"><i class="fas fa-exclamation-triangle mr-1"></i> Este turno lleva más de ' + D.HORAS_MAX_TURNO + ' horas abierto: ciérralo para poder seguir vendiendo.</div>' : '') +
        '<div class="box"><div class="columns is-vcentered is-mobile mb-0"><div class="column"><p class="is-size-7 has-text-grey">Cerrando turno de</p>' +
        '<p class="title is-6 mb-0"><i class="fas fa-cash-register mr-1"></i> ' + esc(t.caja) + ' · ' + esc(t.id) + ' · ' + esc(t.usuario) + '</p></div>' +
        '<div class="column has-text-right"><p class="is-size-7 has-text-grey">Abierto desde</p><p>' + D.fechaHora(t.apertura) + '</p></div></div></div>' +
        '<div class="columns">' +
          D.tile('Ventas del turno', r.ventas, r.anuladas ? r.anuladas + ' anulada(s) por ' + moneda(r.totalAnulado) : 'Sin anulaciones') +
          D.tile('Fondo de apertura', moneda(t.montoApertura), 'No es venta') +
          D.tile('Efectivo esperado', moneda(r.efectivoEsperado), 'Ventas en efectivo y parte efectivo de mixtas') +
          D.tile('QR esperado', moneda(r.qrEsperado), 'Ventas QR y parte QR de mixtas') +
        '</div>' +
        '<div class="columns">' +
          '<div class="column is-7"><div class="box">' +
            '<div class="field"><label class="label is-small" for="arq-fondo">Fondo de apertura que devuelves / dejas en caja</label>' +
            '<input class="input is-small" type="number" min="0" step="0.10" id="arq-fondo" value="' + t.montoApertura.toFixed(2) + '">' +
            '<p class="help">Sugerido: ' + moneda(t.montoApertura) + '. Se cuenta aparte: los billetes de abajo son solo el efectivo de ventas.</p></div>' +
            '<div class="columns is-variable is-3">' +
              '<div class="column"><p class="seccion-arqueo"><i class="fas fa-money-bill-wave mr-1"></i> Billetes</p><table class="table is-narrow is-fullwidth tabla-den"><tbody>' +
                D.BILLETES.map(v => filaDen(v, 'b')).join('') + '</tbody></table></div>' +
              '<div class="column"><p class="seccion-arqueo"><i class="fas fa-coins mr-1"></i> Monedas</p><table class="table is-narrow is-fullwidth tabla-den"><tbody>' +
                D.MONEDAS.map(v => filaDen(v, 'm')).join('') + '</tbody></table></div>' +
            '</div>' +
            '<div class="field"><label class="label is-small" for="arq-qr"><i class="fas fa-qrcode mr-1"></i> QR declarado (lo que confirmaste en tu app de cobro)</label>' +
              '<input class="input is-small" type="number" min="0" step="0.10" id="arq-qr" value="0"></div>' +
            '<div class="field"><label class="label is-small" for="arq-obs">Observación <small class="has-text-grey">(obligatoria si hay diferencia)</small></label>' +
              '<input class="input is-small" type="text" id="arq-obs" maxlength="150" placeholder="Ej.: faltó cambio en monedas"></div>' +
            '<div class="buttons"><button type="button" class="button is-small is-light" id="arq-ejemplo" title="Llena el billetaje con lo esperado, para probar rápido"><i class="fas fa-magic mr-1"></i> Llenar con lo esperado</button></div>' +
          '</div></div>' +
          '<div class="column is-5"><div class="box resumen-arqueo" id="arq-resumen"></div></div>' +
        '</div>';
    }

    const turnos = D.estado.turnos.filter(x => x.estado === 'cerrado').slice().reverse();
    html += '<h2 class="title is-6 mt-5 mb-2"><i class="fas fa-history mr-1"></i> Historial de arqueos</h2>' +
      '<div class="box p-0" id="arq-historial">' + D.tabla([
        { t: 'Turno' }, { t: 'Apertura' }, { t: 'Cierre' }, { t: 'Ventas', c: 'has-text-right' },
        { t: 'Efectivo', c: 'has-text-right' }, { t: 'Dif. efectivo' }, { t: 'QR', c: 'has-text-right' }, { t: 'Dif. QR' }, { t: '' },
      ], turnos.map(x => {
        const a = x.arqueo;
        return '<tr><td><b>' + esc(x.id) + '</b></td><td>' + D.fechaHora(x.apertura) + '</td><td>' + D.fechaHora(x.cierre) + '</td>' +
          '<td class="has-text-right">' + moneda(a.efectivoEsperado + a.qrEsperado) + '</td>' +
          '<td class="has-text-right">' + moneda(a.efectivoContado) + '</td><td>' + textoDif(a.difEfectivo) + '</td>' +
          '<td class="has-text-right">' + moneda(a.qrDeclarado) + '</td><td>' + textoDif(a.difQr) + '</td>' +
          '<td><button type="button" class="button is-small is-light" data-turno="' + x.id + '" title="Ver arqueo"><i class="fas fa-receipt"></i></button></td></tr>';
      }), 'Aún no hay arqueos') + '</div>';

    vista.innerHTML = html;

    if (!t) {
      $('caja-abrir').addEventListener('click', () => D.abrirTurno());
    } else {
      vista.querySelectorAll('.den-input, #arq-qr, #arq-fondo, #arq-obs').forEach(i => i.addEventListener('input', recalcular));
      $('arq-ejemplo').addEventListener('click', () => {
        const r = D.resumenTurno(t);
        const des = D.desglosar(r.efectivoEsperado);
        vista.querySelectorAll('.den-input').forEach(i => { i.value = des[i.dataset.valor] || 0; });
        $('arq-qr').value = r.qrEsperado.toFixed(2);
        recalcular();
      });
      recalcular();
    }
    $('arq-historial').addEventListener('click', e => {
      const b = e.target.closest('[data-turno]');
      if (b) documentoArqueo(D.estado.turnos.find(x => x.id === b.dataset.turno));
    });
  }

  function leerArqueo() {
    const t = D.turnoAbierto();
    const r = D.resumenTurno(t);
    const billetaje = {};
    let contado = 0;
    document.querySelectorAll('#vista-caja .den-input').forEach(i => {
      const n = Math.max(0, Math.floor(num(i.value)));
      const v = num(i.dataset.valor);
      billetaje[i.dataset.valor] = n;
      contado += n * v;
      $('sub-' + i.id).textContent = moneda(n * v);
    });
    contado = r2(contado);
    const qr = r2(num($('arq-qr').value));
    return {
      t, r, billetaje, efectivoContado: contado, qrDeclarado: qr, fondoDevuelto: r2(num($('arq-fondo').value)),
      difEfectivo: r2(contado - r.efectivoEsperado), difQr: r2(qr - r.qrEsperado), observacion: $('arq-obs').value.trim(),
    };
  }

  function recalcular() {
    const a = leerArqueo();
    const hayDif = Math.abs(a.difEfectivo) >= 0.005 || Math.abs(a.difQr) >= 0.005;
    $('arq-resumen').innerHTML =
      '<p class="seccion-arqueo"><i class="fas fa-balance-scale mr-1"></i> Resultado del arqueo</p>' +
      '<table class="table is-narrow is-fullwidth is-size-7 mb-3"><tbody>' +
        '<tr><td>Efectivo contado</td><td class="has-text-right"><b>' + moneda(a.efectivoContado) + '</b></td></tr>' +
        '<tr><td>Efectivo esperado</td><td class="has-text-right">' + moneda(a.r.efectivoEsperado) + '</td></tr>' +
        '<tr class="dif-' + claseDif(a.difEfectivo) + '"><td>Diferencia efectivo</td><td class="has-text-right">' + textoDif(a.difEfectivo) + '</td></tr>' +
        '<tr><td>QR declarado</td><td class="has-text-right"><b>' + moneda(a.qrDeclarado) + '</b></td></tr>' +
        '<tr><td>QR esperado</td><td class="has-text-right">' + moneda(a.r.qrEsperado) + '</td></tr>' +
        '<tr class="dif-' + claseDif(a.difQr) + '"><td>Diferencia QR</td><td class="has-text-right">' + textoDif(a.difQr) + '</td></tr>' +
        '<tr><td>Fondo devuelto</td><td class="has-text-right">' + moneda(a.fondoDevuelto) + '</td></tr>' +
        '<tr><td><b>Total a entregar en efectivo</b></td><td class="has-text-right"><b>' + moneda(a.efectivoContado + a.fondoDevuelto) + '</b></td></tr>' +
      '</tbody></table>' +
      (hayDif && !a.observacion ? '<p class="help is-danger mb-2"><i class="fas fa-exclamation-circle mr-1"></i>Hay diferencia: escribe una observación para cerrar.</p>' : '') +
      '<button type="button" class="button is-danger is-fullwidth is-rounded" id="arq-cerrar"' + (hayDif && !a.observacion ? ' disabled' : '') + '>' +
      '<i class="fas fa-lock mr-1"></i> Cerrar turno y guardar arqueo</button>';
    $('arq-cerrar').addEventListener('click', cerrar);
  }

  function cerrar() {
    const a = leerArqueo();
    D.confirmar('¿Cerrar el turno ' + esc(a.t.id) + '?',
      '<p class="is-size-7">Efectivo contado ' + moneda(a.efectivoContado) + ' · QR ' + moneda(a.qrDeclarado) + '<br>' +
      'Después del cierre ya no se pueden registrar ventas en este turno.</p>', 'Cerrar turno', '#f14668').then(ok => {
      if (!ok) return;
      const t = a.t;
      t.cierre = D.ahora();
      t.estado = 'cerrado';
      t.arqueo = {
        fecha: t.cierre, fondoDevuelto: a.fondoDevuelto, billetaje: a.billetaje, efectivoContado: a.efectivoContado, qrDeclarado: a.qrDeclarado,
        efectivoEsperado: a.r.efectivoEsperado, qrEsperado: a.r.qrEsperado, difEfectivo: a.difEfectivo, difQr: a.difQr, observacion: a.observacion,
      };
      D.guardar();
      D.pintarBarraTurno();
      mostrar();
      documentoArqueo(t);
    });
  }

  function documentoArqueo(t) {
    const a = t.arqueo;
    const r = D.resumenTurno(t);
    const den = Object.entries(a.billetaje).filter(([, n]) => n > 0)
      .sort((x, y) => num(y[0]) - num(x[0]))
      .map(([v, n]) => '<tr><td>' + n + ' x ' + etiquetaDen(num(v)) + '</td><td class="num">' + (n * num(v)).toFixed(2) + '</td></tr>').join('');
    const dif = d => (Math.abs(d) < 0.005 ? 'CUADRA' : (d > 0 ? 'SOBRA ' : 'FALTA ') + Math.abs(d).toFixed(2));
    D.abrirDocumento('<i class="fas fa-calculator mr-1"></i> Arqueo ' + esc(t.id),
      '<h4>FARMACIA DEMO</h4><p class="centro">ARQUEO DE CAJA<br>Documento de demostración</p><hr>' +
      '<p>Turno: ' + esc(t.id) + ' · ' + esc(t.caja) + '<br>Cajero: ' + esc(t.usuario) + '<br>Apertura: ' + D.fechaHora(t.apertura) + '<br>Cierre: ' + D.fechaHora(t.cierre) + '</p><hr>' +
      '<table><tr><td>Ventas válidas</td><td class="num">' + r.ventas + '</td></tr><tr><td>Anuladas</td><td class="num">' + r.anuladas + '</td></tr>' +
      '<tr><td>Fondo apertura</td><td class="num">' + t.montoApertura.toFixed(2) + '</td></tr><tr><td>Fondo devuelto</td><td class="num">' + a.fondoDevuelto.toFixed(2) + '</td></tr></table><hr>' +
      '<p><b>Billetaje (ventas)</b></p><table>' + (den || '<tr><td>Sin efectivo</td><td></td></tr>') + '</table><hr>' +
      '<table><tr><td>Efectivo contado</td><td class="num">' + a.efectivoContado.toFixed(2) + '</td></tr><tr><td>Efectivo esperado</td><td class="num">' + a.efectivoEsperado.toFixed(2) + '</td></tr>' +
      '<tr class="total"><td>Efectivo</td><td class="num">' + dif(a.difEfectivo) + '</td></tr>' +
      '<tr><td>QR declarado</td><td class="num">' + a.qrDeclarado.toFixed(2) + '</td></tr><tr><td>QR esperado</td><td class="num">' + a.qrEsperado.toFixed(2) + '</td></tr>' +
      '<tr class="total"><td>QR</td><td class="num">' + dif(a.difQr) + '</td></tr></table>' +
      (a.observacion ? '<hr><p>Obs.: ' + esc(a.observacion) + '</p>' : '') +
      '<hr><p class="centro"><br>_______________<br>Firma cajero</p>');
  }

  D.registrarVista('caja', { titulo: 'Turno y arqueo', mostrar });
})();
