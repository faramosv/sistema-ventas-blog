// Datos de ejemplo de la demo (todo ficticio) y generación del historial inicial:
// 7 días de ventas con sus turnos y arqueos, una venta anulada, un inventario físico
// aprobado y dos cotizaciones. El kardex se arma movimiento por movimiento para que
// el saldo final coincida exactamente con el stock de cada producto.
(function () {
  'use strict';
  const D = window.Demo;
  D.VERSION_DATOS = 3;

  // [código, nombre, genérico, laboratorio, stock actual, meses hasta vencer, precio, ubicación, stock mínimo]
  const CATALOGO = [
    ['7700010', 'Paracetamol 500 mg x 10 comp.', 'Paracetamol', 'Laboratorio Alfa', 48, 18, 5.00, 'A-1', 20],
    ['7700011', 'Paracetamol jarabe 120 mg/5 ml 60 ml', 'Paracetamol', 'Laboratorio Alfa', 15, 2, 14.50, 'A-1', 8],
    ['7700012', 'Ibuprofeno 400 mg x 10 comp.', 'Ibuprofeno', 'Laboratorio Beta', 60, 24, 8.00, 'A-2', 20],
    ['7700013', 'Ibuprofeno suspensión 100 mg/5 ml 90 ml', 'Ibuprofeno', 'Laboratorio Beta', 9, 14, 22.00, 'A-2', 10],
    ['7700014', 'Amoxicilina 500 mg x 10 cáps.', 'Amoxicilina', 'Laboratorio Gamma', 35, 20, 18.00, 'B-1', 10],
    ['7700015', 'Amoxicilina suspensión 250 mg/5 ml 60 ml', 'Amoxicilina', 'Laboratorio Gamma', 6, 1, 26.00, 'B-1', 8],
    ['7700016', 'Loratadina 10 mg x 10 comp.', 'Loratadina', 'Laboratorio Delta', 40, 30, 9.50, 'B-3', 10],
    ['7700017', 'Omeprazol 20 mg x 14 cáps.', 'Omeprazol', 'Laboratorio Alfa', 28, 16, 15.00, 'C-1', 10],
    ['7700018', 'Diclofenaco gel 1 % 50 g', 'Diclofenaco', 'Laboratorio Beta', 12, 22, 24.00, 'C-2', 5],
    ['7700019', 'Sales de rehidratación oral sobre', 'Electrolitos', 'Laboratorio Delta', 80, 26, 3.50, 'D-1', 30],
    ['7700020', 'Vitamina C 1 g efervescente x 10', 'Ácido ascórbico', 'Laboratorio Gamma', 22, 12, 19.00, 'D-2', 8],
    ['7700021', 'Jarabe para la tos adultos 120 ml', 'Dextrometorfano', 'Laboratorio Delta', 0, 15, 28.00, 'D-3', 5],
    ['7700022', 'Jarabe expectorante infantil 100 ml', 'Ambroxol', 'Laboratorio Alfa', 11, 3, 21.00, 'D-3', 5],
    ['7700023', 'Alcohol en gel 250 ml', 'Alcohol etílico', 'Laboratorio Beta', 30, 36, 12.00, 'E-1', 10],
    ['7700024', 'Algodón hidrófilo 100 g', 'Insumo', 'Laboratorio Gamma', 25, 48, 7.50, 'E-2', 10],
    ['7700025', 'Gasas estériles 10 x 10 cm x 10', 'Insumo', 'Laboratorio Gamma', 50, 40, 6.00, 'E-2', 15],
    ['7700026', 'Termómetro digital', 'Insumo', 'Laboratorio Delta', 4, 60, 45.00, 'F-1', 5],
    ['7700027', 'Suero fisiológico 0,9 % 500 ml', 'Cloruro de sodio', 'Laboratorio Beta', 18, 2, 16.00, 'F-2', 6],
    ['7700028', 'Clorfenamina 4 mg x 20 comp.', 'Clorfenamina', 'Laboratorio Alfa', 33, 19, 6.50, 'B-3', 10],
    ['7700029', 'Metformina 850 mg x 30 comp.', 'Metformina', 'Laboratorio Delta', 20, 21, 25.00, 'C-3', 8],
    ['7700030', 'Losartán 50 mg x 30 comp.', 'Losartán', 'Laboratorio Gamma', 14, 17, 32.00, 'C-3', 8],
    ['7700031', 'Crema humectante 200 g', 'Cosmético', 'Laboratorio Beta', 0, 28, 38.00, 'G-1', 3],
    ['7700032', 'Vendas elásticas 10 cm', 'Insumo', 'Laboratorio Gamma', 7, -1, 9.00, 'E-3', 5],
  ];

  D.FARMACIAS = [
    { id: 1, nombre: 'Farmacia Demo Norte', zona: 'Zona Norte', responsable: 'Regente demo 1' },
    { id: 2, nombre: 'Farmacia Demo Sur', zona: 'Zona Sur', responsable: 'Regente demo 2' },
    { id: 3, nombre: 'Farmacia Demo Centro', zona: 'Centro', responsable: 'Regente demo 3' },
    { id: 4, nombre: 'Farmacia Demo Oeste', zona: 'Zona Oeste', responsable: 'Regente demo 4' },
  ];
  D.BILLETES = [200, 100, 50, 20, 10];
  D.MONEDAS = [5, 2, 1, 0.5, 0.2, 0.1];

  function venc(meses) {
    const hoy = new Date();
    const d = new Date(hoy.getFullYear(), hoy.getMonth() + meses, 1);
    return String(d.getMonth() + 1).padStart(2, '0') + '-' + d.getFullYear();
  }

  // Generador pseudoaleatorio con semilla fija: el historial sale igual cada vez
  function generador(semilla) {
    let a = semilla >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function enDia(diasAtras, hora, minuto) {
    const d = new Date();
    d.setDate(d.getDate() - diasAtras);
    d.setHours(hora, minuto, 0, 0);
    return d.toISOString();
  }

  // Desglose de un monto en billetes y monedas (para mostrar el arqueo de ejemplo)
  D.desglosar = monto => {
    let resto = Math.round(monto * 100);
    const out = {};
    [...D.BILLETES, ...D.MONEDAS].forEach(v => {
      const c = Math.round(v * 100);
      out[v] = Math.floor(resto / c);
      resto -= out[v] * c;
    });
    return out;
  };

  D.generarDatos = () => {
    const rnd = generador(20261206);
    const entero = (a, b) => a + Math.floor(rnd() * (b - a + 1));

    // El margen varía por producto: el costo va del 60 % al 80 % del precio
    const FACTORES = [0.62, 0.7, 0.75, 0.66, 0.8, 0.72];
    const productos = CATALOGO.map(([codigo, nombre, generico, lab, stock, meses, precio, ubicacion, minimo], i) => ({
      codigo, nombre, generico, lab, stock, precio, ubicacion, stockMin: minimo,
      costo: D.r2(precio * FACTORES[i % FACTORES.length]), vencimiento: venc(meses),
    }));
    const vendibles = productos.filter(p => D.mesesParaVencer(p.vencimiento) >= 0);   // lo vencido no se vende
    const porCodigo = new Map(productos.map(p => [p.codigo, p]));
    const est = {
      version: D.VERSION_DATOS, productos, ventas: [], cotizaciones: [], kardex: [], turnos: [], conteos: [],
      contadores: { venta: 0, cotizacion: 0, turno: 0, conteo: 0 },
    };

    // 1) Eventos del historial (sin tocar stock todavía)
    const eventos = [];
    const DIFS_EFECTIVO = { 7: 0, 6: -2.5, 5: 0, 4: 1, 3: 0, 2: -0.5, 1: 0 };
    const DIFS_QR = { 5: -10 };
    let nVenta = 0;
    for (let dia = 7; dia >= 1; dia--) {
      est.contadores.turno++;
      const turno = {
        id: 'T-' + String(est.contadores.turno).padStart(4, '0'), caja: 'Caja 1', usuario: 'Cajero demo',
        apertura: enDia(dia, 8, 0), montoApertura: 100, cierre: enDia(dia, 20, 5), estado: 'cerrado', arqueo: null,
        _difEf: DIFS_EFECTIVO[dia] || 0, _difQr: DIFS_QR[dia] || 0,
      };
      est.turnos.push(turno);
      const cantidad = entero(8, 14);
      const minutos = Array.from({ length: cantidad }, () => entero(30, 700)).sort((a, b) => a - b);
      minutos.forEach(m => {
        const usados = new Set();
        const lineas = [];
        const nLineas = entero(1, 3);
        while (lineas.length < nLineas) {
          const p = vendibles[entero(0, vendibles.length - 1)];
          if (usados.has(p.codigo)) continue;
          usados.add(p.codigo);
          const r = rnd();
          lineas.push({ codigo: p.codigo, nombre: p.nombre, cant: r < 0.65 ? 1 : (r < 0.9 ? 2 : 3), precio: p.precio, costo: p.costo });
        }
        const total = D.r2(lineas.reduce((s, l) => s + l.cant * l.precio, 0));
        const r = rnd();
        const tipoPago = r < 0.6 ? 'Efectivo' : (r < 0.9 ? 'QR' : 'Mixto');
        let efectivo = 0, qr = 0, pagado = total, cambio = 0;
        if (tipoPago === 'Efectivo') { efectivo = total; pagado = Math.ceil(total / 10) * 10; cambio = D.r2(pagado - total); }
        else if (tipoPago === 'QR') qr = total;
        else { qr = D.r2(Math.floor(total / 2)); efectivo = D.r2(total - qr); }
        nVenta++;
        eventos.push({
          fecha: enDia(dia, 8, m), tipo: 'venta',
          venta: {
            codigo: 'NV-' + String(nVenta).padStart(6, '0'), fecha: enDia(dia, 8, m), turnoId: turno.id, usuario: 'Cajero demo',
            lineas, total, tipoPago, efectivo, qr, pagado, cambio, estado: 'VALIDA', anulacion: null,
          },
        });
      });
    }
    est.contadores.venta = nVenta;

    // Una venta anulada (día 3), con su reposición de stock
    const aAnular = eventos.find(e => e.tipo === 'venta' && e.venta.turnoId === 'T-0005' && e.venta.lineas.length === 1);
    if (aAnular) {
      const f = new Date(new Date(aAnular.fecha).getTime() + 12 * 60000).toISOString();
      eventos.push({ fecha: f, tipo: 'anulacion', venta: aAnular.venta, motivo: 'El cliente cambió de producto' });
    }

    // Un inventario físico aprobado (día 2, antes de abrir): Laboratorio Delta, faltan 2 sobres de sales
    eventos.push({ fecha: enDia(2, 7, 30), tipo: 'conteo', lab: 'Laboratorio Delta', faltantes: { '7700019': 2 } });
    eventos.sort((a, b) => a.fecha.localeCompare(b.fecha));

    // 2) Stock inicial = stock actual + lo que salió - lo que entró en el historial
    const neto = new Map(productos.map(p => [p.codigo, 0]));
    eventos.forEach(e => {
      if (e.tipo === 'venta') e.venta.lineas.forEach(l => neto.set(l.codigo, neto.get(l.codigo) + l.cant));
      if (e.tipo === 'anulacion') e.venta.lineas.forEach(l => neto.set(l.codigo, neto.get(l.codigo) - l.cant));
      if (e.tipo === 'conteo') Object.entries(e.faltantes).forEach(([c, n]) => neto.set(c, neto.get(c) + n));
    });
    productos.forEach(p => { p.stock = p.stock + neto.get(p.codigo); });

    // 3) Reproducir el historial sobre el kardex
    D.estado = est;
    const inicio = enDia(8, 7, 0);
    productos.forEach(p => {
      const cant = p.stock;
      p.stock = 0;
      D.movimiento(p.codigo, 'INICIAL', 'Carga inicial', cant, 0, inicio);
    });
    eventos.forEach(e => {
      if (e.tipo === 'venta') {
        e.venta.lineas.forEach(l => D.movimiento(l.codigo, 'VENTA', e.venta.codigo, 0, l.cant, e.fecha));
        est.ventas.push(e.venta);
      } else if (e.tipo === 'anulacion') {
        e.venta.estado = 'ANULADA';
        e.venta.anulacion = { fecha: e.fecha, motivo: e.motivo, usuario: 'Cajero demo' };
        e.venta.lineas.forEach(l => D.movimiento(l.codigo, 'ANULACIÓN', e.venta.codigo, l.cant, 0, e.fecha));
      } else if (e.tipo === 'conteo') {
        est.contadores.conteo++;
        const codigo = 'INV-' + String(est.contadores.conteo).padStart(4, '0');
        const lineas = productos.filter(p => p.lab === e.lab).map(p => ({
          codigo: p.codigo, nombre: p.nombre, stockAlContar: p.stock, contado: p.stock - (e.faltantes[p.codigo] || 0),
        }));
        const aprobado = new Date(new Date(e.fecha).getTime() + 25 * 60000).toISOString();
        lineas.forEach(l => {
          const ajuste = l.contado - l.stockAlContar;
          if (ajuste) D.movimiento(l.codigo, 'AJUSTE', codigo, Math.max(ajuste, 0), Math.max(-ajuste, 0), aprobado);
        });
        est.conteos.push({
          codigo, lab: e.lab, fecha: e.fecha, usuario: 'Auxiliar demo', estado: 'APROBADO', lineas,
          enviado: new Date(new Date(e.fecha).getTime() + 20 * 60000).toISOString(),
          revision: { fecha: aprobado, usuario: 'Administrador demo', accion: 'APROBADO', motivo: '' },
        });
      }
    });

    // 4) Arqueos de los turnos cerrados
    est.turnos.forEach(t => {
      const r = D.resumenTurno(t);
      const contado = D.r2(r.efectivoEsperado + t._difEf);
      const qrDecl = D.r2(r.qrEsperado + t._difQr);
      t.arqueo = {
        fecha: t.cierre, fondoDevuelto: t.montoApertura, billetaje: D.desglosar(contado), efectivoContado: contado,
        qrDeclarado: qrDecl, efectivoEsperado: r.efectivoEsperado, qrEsperado: r.qrEsperado,
        difEfectivo: D.r2(contado - r.efectivoEsperado), difQr: D.r2(qrDecl - r.qrEsperado),
        observacion: t._difQr ? 'Un pago QR no se acreditó' : (t._difEf ? 'Diferencia menor en monedas' : ''),
      };
      delete t._difEf; delete t._difQr;
    });

    // 5) Dos cotizaciones: una vencida y una vigente
    const cot = (diasAtras, farmacia, items, validez, comentario) => {
      est.contadores.cotizacion++;
      const lineas = items.map(([c, cant]) => {
        const p = porCodigo.get(c);
        return { codigo: c, nombre: p.nombre, cant, precio: p.precio, total: D.r2(cant * p.precio), sinStock: false };
      });
      est.cotizaciones.push({
        codigo: 'COT-' + String(est.contadores.cotizacion).padStart(6, '0'), fecha: enDia(diasAtras, 10, 15), farmacia: D.FARMACIAS[farmacia],
        validez, comentario, lineas, total: D.r2(lineas.reduce((s, l) => s + l.total, 0)), observados: 0,
      });
    };
    cot(10, 0, [['7700012', 20], ['7700010', 30], ['7700019', 50]], 7, 'Pedido mensual de analgésicos');
    cot(2, 2, [['7700014', 10], ['7700015', 6], ['7700020', 12]], 7, '');

    D.guardar();
  };
})();
