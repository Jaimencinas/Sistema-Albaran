# Albaranes → Ontaria · Volta Baterías

Web interna para cargar en Ontaria de golpe los envíos que hoy se meten a mano uno a uno.

1. Se escriben (o se pegan) los nº de albarán de Holded: `AA26-52656`, o solo `52656`.
2. **Traer de Holded**: la web busca cada albarán (Holded solo deja buscar por fechas, así que va día a día como la web de garantías).
3. Sale una tabla editable, una fila por envío. Los albaranes que van a la misma dirección se juntan (bultos sumados).
4. **Descargar Excel** (con la plantilla de Ontaria, `PLANTILLA GRAL`) o **CSV** (separador `;`, UTF-8).

## De dónde sale cada columna

| Columna Ontaria | Origen |
|---|---|
| REFERENCIA | Destinatario abreviado (FLEXICAR → FLEXI, ALQUIBER → ALQUI) + nº. El nº es el que se escriba en la columna **Nº** (o con **Numerar por bulto desde**, 51872 → 51872-51873 si son 2 bultos); si se deja vacío, los nº de albarán |
| DESTINATARIO | 1ª línea de la dirección de envío del albarán, sin el teléfono ("FLEXICAR SABADELL 3") |
| DIRECCION / C.P / POBLACION | Dirección de envío ("CALLE DEL BRUC Nº 2, 08203 SABADELL (BARCELONA)"). También entiende el formato de Amazon ("Onda, Castellon 12200") |
| TF | Teléfono de la dirección de envío (9 cifras, sin +34 ni puntos) |
| BULTOS | Unidades de los productos del albarán (sin portes ni servicios); al juntar albaranes, se suman |
| FECHA | La que se elija en la web (hoy por defecto), dd/mm/aaaa |
| PESO, OBSERVACIONES, REEMBLSO, RUTA, COD CLIENTE, T.SERVICIO, ALTO, ANCHO, LARGO, ACUSE | **Valores fijos** (1 · IMPORTANTE NO VOLCAR - URGENTE SI AUSENTE LLAMAR POR TELEFONO. · 0 · 04 · 00324 · 0068 · vacío · 0). Se cambian en la web y se guardan en el navegador. El peso se puede cambiar por fila |

## Puesta en marcha (Netlify)

Netlify → Add new project → Import from GitHub → `Jaimencinas/Sistema-Albaran` (sin comando de build; publica `public`).

Variables de entorno (Project configuration → Environment variables):

| Variable | Valor |
|---|---|
| `ACCESS_KEY` | La clave que escribirán los trabajadores la primera vez |
| `MAKE_WEBHOOK_URL` | Webhook del escenario de Make **ALBARANES ONTARIA – Web: albaranes Holded de un día** (id 10384661) |
| `MAKE_CLAVE` | La clave que comprueba el filtro de ese escenario |
| `HOLDED_API_KEY` | Opcional. Si se pone, se consulta Holded directamente (más rápido) y Make no se usa |

## Archivos

- `public/index.html` – la web
- `public/logica.js` – lectura del albarán, agrupación, filas de Ontaria, CSV y búsqueda por número
- `netlify/functions/albaranes-dia.mts` – devuelve los albaranes de un día (vía Make o Holded)
- `public/plantilla-ontaria.xlsx` – plantilla original de Ontaria (referencia)
- `tests/logica.test.cjs` – pruebas con albaranes reales (`npm test`)
