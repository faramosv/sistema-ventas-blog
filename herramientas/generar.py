"""Genera el sitio del proyecto a partir del informe en Word.

Uso: python -I generar.py <informe.docx> <informe.pdf> <carpeta_sitio>
"""
import html
import os
import re
import shutil
import struct
import sys
import zipfile
import xml.etree.ElementTree as ET

DOCX, PDF, SITIO = sys.argv[1], sys.argv[2], sys.argv[3]
W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
A = '{http://schemas.openxmlformats.org/drawingml/2006/main}'
R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'

z = zipfile.ZipFile(DOCX)
body = ET.fromstring(z.read('word/document.xml')).find(W + 'body')
rels = {}
for rel in ET.fromstring(z.read('word/_rels/document.xml.rels')):
    rels[rel.get('Id')] = rel.get('Target')

os.makedirs(os.path.join(SITIO, 'img'), exist_ok=True)
os.makedirs(os.path.join(SITIO, 'docs'), exist_ok=True)


def png_size(data):
    return struct.unpack('>II', data[16:24])


def esc(t):
    return html.escape(t, quote=False)


def enlazar(t):
    return re.sub(r'(https?://[^\s<]+[^\s<.,;)])', r'<a href="\1" target="_blank" rel="noopener">\1</a>', t)


def slug(t):
    t = t.lower()
    for a, b in zip('áéíóúñü', 'aeiouna'):
        t = t.replace(a, b)
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')[:60]


def estilo(p):
    s = p.find(f'{W}pPr/{W}pStyle')
    return s.get(W + 'val') if s is not None else ''


def es_codigo(p):
    rs = [r for r in runs(p) if r[0].strip()]
    return bool(rs) and all(r[3] for r in rs)


def imagenes(p):
    return [b.get(R + 'embed') for b in p.iter(A + 'blip')]


def runs(p):
    """Devuelve [(texto, negrita, cursiva)] del párrafo."""
    out = []
    for r in p.iter(W + 'r'):
        rpr = r.find(W + 'rPr')
        def on(tag):
            if rpr is None:
                return False
            e = rpr.find(W + tag)
            return e is not None and e.get(W + 'val') not in ('0', 'false')
        txt = ''
        for c in r:
            if c.tag == W + 't':
                txt += c.text or ''
            elif c.tag == W + 'tab':
                txt += '\t'
            elif c.tag == W + 'br':
                txt += '\n'
        fuente = rpr.find(W + 'rFonts') if rpr is not None else None
        mono = fuente is not None and 'Courier' in (fuente.get(W + 'ascii') or '')
        if txt:
            out.append([txt, on('b'), on('i'), mono])
    return out


def texto(p):
    return ''.join(r[0] for r in runs(p))


def html_runs(rs):
    out = ''
    for t, b, i, mono in rs:
        h = esc(t).replace('\t', ' ').replace('\n', '<br>')
        if mono and h.strip():
            h = f'<code>{h}</code>'
        if b and h.strip():
            h = f'<strong>{h}</strong>'
        if i and h.strip():
            h = f'<em>{h}</em>'
        out += h
    return enlazar(re.sub(r'</strong><strong>|</code><code>', '', out))


def quitar_prefijo(rs, patron):
    """Quita una viñeta o numeración literal del inicio de los runs."""
    full = ''.join(r[0] for r in rs)
    m = re.match(patron, full)
    if not m:
        return rs
    n = m.end()
    nuevos = []
    for t, b, i, mono in rs:
        if n >= len(t):
            n -= len(t)
            continue
        nuevos.append([t[n:], b, i, mono])
        n = 0
    return nuevos


# --- Recorrido del documento -------------------------------------------------
figuras = []          # dicts: n, archivo, ancho, alto, pie, corto, grupo
capitulos = []        # dicts: id, titulo, html, sub [(id, titulo)]
nombres_cortos = {}
portada = []
cap = None
buf = []              # html del capítulo actual
lista = None          # 'ul' | 'ol' | None
codigo = []
img_pend = None
tabla_pie = None
num_tabla = 0
saltar = False
CAP_SALTAR = ('SITIO WEB DEL PROYECTO',)


def cerrar_lista():
    global lista
    if lista:
        buf.append(f'</{lista}>')
        lista = None


def cerrar_codigo():
    global codigo
    if codigo:
        buf.append('<pre class="pseudocodigo">' + '\n'.join(esc(l) for l in codigo) + '</pre>')
        codigo = []


def emitir_figura(rid, pie_rs, pie_txt):
    destino = rels[rid]
    data = z.read('word/' + destino)
    m = re.match(r'Figura (\d+)\.', pie_txt)
    n = int(m.group(1)) if m else len(figuras) + 1
    archivo = f'img/fig-{n:02d}.png'
    open(os.path.join(SITIO, archivo), 'wb').write(data)
    ancho, alto = png_size(data)
    f = dict(n=n, archivo=archivo, ancho=ancho, alto=alto, pie=html_runs(pie_rs) if pie_rs else '',
             pie_txt=pie_txt, corto=nombres_cortos.get(n, f'Figura {n}'))
    figuras.append(f)
    buf.append(
        f'<figure class="figura" id="fig-{n}">'
        f'<button class="figura-btn" type="button" data-fig="{n}" aria-label="Ver la figura {n} en grande">'
        f'<img src="{archivo}" width="{ancho}" height="{alto}" loading="lazy" alt="Figura {n}. {esc(f["corto"])}">'
        f'<span class="figura-lupa" aria-hidden="true">Ver en grande ⤢</span></button>'
        f'<figcaption>{f["pie"]}</figcaption></figure>')


def emitir_tabla(tbl, pie):
    global num_tabla
    filas = []
    for tr in tbl.findall(W + 'tr'):
        celdas = []
        for tc in tr.findall(W + 'tc'):
            partes = [html_runs(runs(p)) for p in tc.findall(W + 'p')]
            c = '<br>'.join(x for x in partes if x.strip())
            if re.fullmatch(r'\d{2}-\d{2}', c):
                c = c.replace('-', '‑')  # guion que no se corta
            celdas.append(c)
        filas.append(celdas)
    ncol = max(len(f) for f in filas)
    cab = f'<p class="tabla-pie">{pie}</p>' if pie else ''
    # Tabla de cifras (sin pie, pares número / etiqueta)
    celdas = [c for f in filas for c in f]
    def num(c):
        return re.sub('<[^>]+>', '', c.split('<br>')[0]).strip()
    if not pie and all('<br>' in c and re.match(r'^[\d.,]+$', num(c)) for c in celdas):
        items = ''.join(f'<div class="cifra"><b>{num(c)}</b><span>{c.split("<br>", 1)[1]}</span></div>'
                        for c in celdas)
        buf.append(f'<div class="cifras">{items}</div>')
        return
    num_tabla += 1
    out = [cab, '<div class="tabla-scroll"><table>']
    if ncol == 2:  # ficha clave / valor (casos de uso)
        for f in filas:
            out.append(f'<tr><th scope="row">{f[0]}</th><td>{f[1] if len(f) > 1 else ""}</td></tr>')
    else:
        out.append('<thead><tr>' + ''.join(f'<th scope="col">{c}</th>' for c in filas[0]) + '</tr></thead><tbody>')
        for f in filas[1:]:
            out.append('<tr>' + ''.join(f'<td>{c}</td>' for c in f) + '</tr>')
        out.append('</tbody>')
    out.append('</table></div>')
    buf.append(''.join(out))


def cerrar_capitulo():
    global cap, buf
    cerrar_lista()
    cerrar_codigo()
    if cap is not None and not saltar:
        cap['html'] = '\n'.join(buf)
        capitulos.append(cap)
    buf = []


for el in body:
    if el.tag == W + 'tbl':
        if cap is None or saltar:
            continue
        cerrar_lista(); cerrar_codigo()
        emitir_tabla(el, tabla_pie)
        tabla_pie = None
        continue
    if el.tag != W + 'p':
        continue
    st, txt, rs = estilo(el), texto(el), runs(el)

    if st == 'Ttulo1':
        cerrar_capitulo()
        titulo = txt.strip()
        saltar = titulo.startswith(CAP_SALTAR)
        cid = {'CAPÍTULO I.': 'cap1', 'CAPÍTULO II.': 'cap2', 'CAPÍTULO III.': 'cap3', 'CAPÍTULO IV.': 'cap4'}
        ident = next((v for k, v in cid.items() if titulo.startswith(k + ' ')), slug(titulo))
        cap = dict(id=ident, titulo=titulo, sub=[])
        continue

    if cap is None:  # portada e índices
        if txt.startswith('Fig. 1 '):
            for m in re.finditer(r'Fig\. (\d+) ([^·]+?)(?: ·|\.$|$)', txt):
                nombres_cortos[int(m.group(1))] = m.group(2).strip()
        elif txt.strip() and st not in ('TDC1', 'TDC2', 'Ttulo3'):
            portada.append(txt.strip())
        continue
    if saltar:
        continue

    ims = imagenes(el)
    if ims:
        cerrar_lista(); cerrar_codigo()
        img_pend = ims[0]
        continue
    if img_pend:
        if txt.startswith('Figura'):
            emitir_figura(img_pend, rs, txt)
            img_pend = None
            continue
        emitir_figura(img_pend, None, '')
        img_pend = None

    if not txt.strip():
        continue
    if es_codigo(el):
        cerrar_lista()
        codigo.append(txt.replace('\t', '    ').rstrip())
        continue
    cerrar_codigo()

    if st in ('Ttulo2', 'Ttulo3'):
        cerrar_lista()
        hid = cap['id'] + '-' + slug(txt)
        nivel = 'h3' if st == 'Ttulo2' else 'h4'
        if st == 'Ttulo2':
            cap['sub'].append((hid, txt.strip()))
        buf.append(f'<{nivel} id="{hid}">{esc(txt.strip())}</{nivel}>')
        continue
    if re.match(r'Tabla \d+\.', txt):
        cerrar_lista()
        tabla_pie = html_runs(rs)
        continue

    tipo, patron = None, None
    if re.match(r'^\s*[•·▪◦]', txt):
        tipo, patron = 'ul', r'^\s*[•·▪◦]\s*'
    elif re.match(r'^\s*\d+\.\s*\S', txt) and not re.match(r'^\s*\d+\.\d', txt):
        tipo, patron = 'ol', r'^\s*\d+\.\s*'
    if tipo:
        if lista != tipo:
            cerrar_lista()
            buf.append(f'<{tipo}>')
            lista = tipo
        buf.append(f'<li>{html_runs(quitar_prefijo(rs, patron))}</li>')
        continue
    cerrar_lista()
    clase = ' class="bib"' if cap['id'] == 'bibliografia' else ''
    buf.append(f'<p{clase}>{html_runs(rs)}</p>')

cerrar_capitulo()
figuras.sort(key=lambda f: f['n'])

# Logo de la portada (primera imagen del documento)
primera = next(iter(b.get(R + 'embed') for b in body.iter(A + 'blip')))
logo_data = z.read('word/' + rels[primera])
open(os.path.join(SITIO, 'img', 'logo.png'), 'wb').write(logo_data)
logo_w, logo_h = png_size(logo_data)

shutil.copyfile(DOCX, os.path.join(SITIO, 'docs', 'informe-sistema-ventas.docx'))
shutil.copyfile(PDF, os.path.join(SITIO, 'docs', 'informe-sistema-ventas.pdf'))

# --- Datos de la portada --------------------------------------------------------
def tras(etiqueta, n=1):
    i = next(k for k, v in enumerate(portada) if v.rstrip(':').strip() == etiqueta)
    return portada[i + 1:i + 1 + n]

titulo_doc = next(v for v in portada if v.startswith('ANÁLISIS Y DISEÑO'))
asignatura = tras('Asignatura')[0]
docente = tras('Docente')[0]
i_int = next(k for k, v in enumerate(portada) if v.startswith('Integrantes'))
i_lp = next(k for k, v in enumerate(portada) if v.startswith('La Paz'))
integrantes = portada[i_int + 1:i_lp]

# --- Galería de diagramas ---------------------------------------------------------
GRUPOS = [
    ('Problema y planificación', range(1, 4)),
    ('Análisis y diseño estructurado', range(4, 10)),
    ('Análisis y diseño orientado a objetos (UML)', range(10, 22)),
    ('Arquitectura', range(22, 99)),
]
galeria = []
for nombre, rango in GRUPOS:
    items = [f for f in figuras if f['n'] in rango]
    if not items:
        continue
    tarjetas = ''.join(
        f'<li><button class="mini" type="button" data-fig="{f["n"]}">'
        f'<span class="mini-img"><img src="{f["archivo"]}" width="{f["ancho"]}" height="{f["alto"]}" loading="lazy" alt=""></span>'
        f'<span class="mini-txt"><b>Fig. {f["n"]}</b> {esc(f["corto"])}</span></button></li>'
        for f in items)
    galeria.append(f'<h3>{esc(nombre)}</h3><ul class="galeria">{tarjetas}</ul>')

datos_figs = ',\n'.join(
    '{n:%d,src:"%s",w:%d,h:%d,corto:%s,pie:%s}' % (
        f['n'], f['archivo'], f['ancho'], f['alto'],
        '"' + f['corto'].replace('"', '\\"') + '"',
        '"' + f['pie'].replace('\\', '\\\\').replace('"', '\\"') + '"')
    for f in figuras)

# --- Navegación -------------------------------------------------------------------
NAV_CORTO = {'cap1': 'I. Generalidades', 'cap2': 'II. Estructurado', 'cap3': 'III. Orientado a objetos',
             'cap4': 'IV. Validación'}
nav = [('inicio', 'Inicio'), ('diagramas', 'Diagramas')]
for c in capitulos:
    nav.append((c['id'], NAV_CORTO.get(c['id'], c['titulo'].strip().capitalize())))
nav += [('avances', 'Avances'), ('equipo', 'Equipo'), ('documento', 'Documento')]
nav_html = ''.join(f'<a href="#{i}">{esc(t)}</a>' for i, t in nav)
nav_html += '<a class="nav-demo" href="demo/">Demo del sistema</a>'

caps_html = []
for c in capitulos:
    indice = ''
    if len(c['sub']) > 2:
        indice = '<nav class="indice-cap" aria-label="Contenido del capítulo"><p>En este capítulo</p><ol>' + ''.join(
            f'<li><a href="#{i}">{esc(t)}</a></li>' for i, t in c['sub']) + '</ol></nav>'
    caps_html.append(f'<section class="capitulo" id="{c["id"]}"><h2>{esc(c["titulo"])}</h2>{indice}{c["html"]}'
                     f'<p class="volver"><a href="#top">↑ Volver arriba</a></p></section>')

integrantes_html = ''.join(f'<li>{esc(n)}</li>' for n in integrantes)
n_figs = len(figuras)
pdf_mb = os.path.getsize(PDF) / 1048576
docx_mb = os.path.getsize(DOCX) / 1048576

VERSION = '20261206b'
pagina = f'''<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Análisis y diseño del sistema de ventas e inventario multisucursal</title>
<meta name="description" content="Proyecto de Análisis y Diseño de Sistemas (UMSA): análisis estructurado y orientado a objetos de un sistema web de ventas e inventario para una distribuidora farmacéutica.">
<link rel="icon" href="img/logo.png">
<link rel="stylesheet" href="assets/estilo.css?v={VERSION}">
</head>
<body id="top">
<a class="saltar" href="#contenido">Saltar al contenido</a>
<header class="portada">
  <img class="logo" src="img/logo.png" width="{logo_w}" height="{logo_h}" alt="Logo de la Universidad Mayor de San Andrés">
  <p class="inst">Universidad Mayor de San Andrés · Facultad de Ciencias Puras y Naturales · Carrera de Informática</p>
  <h1>{esc(titulo_doc.strip().capitalize())}</h1>
  <p class="materia">{esc(asignatura)} · Docente: {esc(docente)} · La Paz, 2026</p>
</header>
<nav class="nav" aria-label="Secciones">{nav_html}</nav>
<main id="contenido">

<section id="inicio" class="intro">
  <h2>El proyecto en una pantalla</h2>
  <div class="resumen">
    <div><h3>Problema</h3><p>Una distribuidora farmacéutica con Casa Matriz, tres farmacias y preventistas en ruta modificaba el mismo stock desde muchos procesos sin control único. Hubo descuentos de stock duplicados, ajustes de inventario aplicados dos veces, costos promedio en cero y diferencias de caja mal calculadas.</p></div>
    <div><h3>Propuesta</h3><p>Analizar y diseñar el sistema web VENTAS con los dos paradigmas de la materia, el <strong>estructurado</strong> (contexto, DFD, diccionario de datos, E-R, módulos) y el <strong>orientado a objetos</strong> (UML), para que todo movimiento de mercadería y dinero quede registrado, controlado y trazable.</p></div>
  </div>
  <div class="demo-cta">
    <div><h3>Prueba el sistema</h3><p>Una versión de demostración con los módulos principales de la farmacia: punto de venta y cotizaciones, listado de ventas con anulación, turno y arqueo de caja, productos y stock, inventario físico, kardex y un reporte general con gráficos. Usa datos de ejemplo y no se conecta a ninguna base de datos.</p></div>
    <a class="boton" href="demo/">Abrir la demo</a>
  </div>
  <p class="aviso">Todos los diagramas se pueden abrir en una ventana a tamaño completo: haz clic en cualquier figura y usa el zoom, el arrastre o las flechas para recorrerlos.</p>
</section>

<section id="diagramas">
  <h2>Diagramas del análisis y diseño</h2>
  <p>Los {n_figs} diagramas del informe, con la misma numeración. Haz clic en uno para verlo completo.</p>
  {''.join(galeria)}
</section>

{''.join(caps_html)}

<section id="avances">
  <h2>Avances publicados</h2>
  <ol class="avances">
    <li><time datetime="2026-10-29">29-10-2026</time><div><h3>Avance 0. Presentación del proyecto</h3><p>Primera publicación del sitio: problema, objetivos, módulos del sistema y tecnologías.</p></div></li>
    <li><time datetime="2026-12-06">06-12-2026</time><div><h3>Avance 1. Análisis y diseño completo</h3><p>Se publican los cuatro capítulos del informe: generalidades y marco teórico, análisis y diseño estructurado, análisis y diseño orientado a objetos, y validación. Incluye los {n_figs} diagramas con visor a tamaño completo, la bibliografía, los anexos y el documento final en PDF y Word.</p></div></li>
  </ol>
  <p class="nota">Las publicaciones conservan su fecha. Los cambios posteriores se agregarán como nuevos avances.</p>
</section>

<section id="equipo">
  <h2>Equipo</h2>
  <div class="equipo">
    <div><h3>Integrantes</h3><ul>{integrantes_html}</ul></div>
    <div><h3>Asignatura</h3><p>{esc(asignatura)}<br>Docente: {esc(docente)}</p>
    <h3>Repositorio del sistema</h3><p><a href="https://github.com/faramosv/sistema-ventas">faramosv/sistema-ventas</a> (privado, con acceso para el docente).</p></div>
  </div>
</section>

<section id="documento">
  <h2>Documento final</h2>
  <div class="descargas">
    <a class="boton" href="docs/informe-sistema-ventas.pdf" target="_blank" rel="noopener">Ver el informe en PDF <small>{pdf_mb:.1f} MB</small></a>
    <a class="boton secundario" href="docs/informe-sistema-ventas.docx" download>Descargar en Word <small>{docx_mb:.1f} MB</small></a>
  </div>
</section>
</main>

<footer>Proyecto de Análisis y Diseño de Sistemas · UMSA · 2026 · Última actualización: <time datetime="2026-12-06">06-12-2026</time></footer>

<dialog id="visor" aria-label="Visor de diagramas">
  <div class="visor-barra">
    <p class="visor-titulo" id="visor-titulo"></p>
    <div class="visor-botones">
      <button type="button" data-accion="anterior" title="Figura anterior (←)" aria-label="Figura anterior">‹</button>
      <button type="button" data-accion="siguiente" title="Figura siguiente (→)" aria-label="Figura siguiente">›</button>
      <span class="sep"></span>
      <button type="button" data-accion="alejar" title="Alejar (−)" aria-label="Alejar">−</button>
      <span class="visor-zoom" id="visor-zoom">100 %</span>
      <button type="button" data-accion="acercar" title="Acercar (+)" aria-label="Acercar">+</button>
      <button type="button" data-accion="ajustar" title="Ajustar a la ventana (0)">Ajustar</button>
      <button type="button" data-accion="real" title="Tamaño real (1)">100 %</button>
      <span class="sep"></span>
      <a id="visor-abrir" href="#" target="_blank" rel="noopener" title="Abrir la imagen original en otra pestaña">Abrir original</a>
      <a id="visor-bajar" href="#" download title="Descargar la imagen">Descargar</a>
      <button type="button" data-accion="cerrar" class="cerrar" title="Cerrar (Esc)" aria-label="Cerrar">✕</button>
    </div>
  </div>
  <div class="visor-lienzo" id="visor-lienzo"><img id="visor-img" alt="" draggable="false"></div>
  <p class="visor-pie" id="visor-pie"></p>
</dialog>

<script>window.FIGURAS = [
{datos_figs}
];</script>
<script src="assets/visor.js?v={VERSION}"></script>
</body>
</html>
'''
open(os.path.join(SITIO, 'index.html'), 'w', encoding='utf-8', newline='\n').write(pagina)
print('capitulos:', [c['id'] for c in capitulos])
print('figuras:', [f['n'] for f in figuras])
print('tablas:', num_tabla)
print('integrantes:', integrantes)
