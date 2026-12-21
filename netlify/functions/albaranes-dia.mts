// Devuelve los albaranes de Holded de UN día (Holded no permite buscar por número, solo por fechas).
//
// Petición:  POST /api/albaranes-dia   { "desde": <unix>, "hasta": <unix>, "albaranes": ["AA26-52656", ...] }
// Cabecera:  x-clave: <ACCESS_KEY>
// Respuesta: { numeros: ["AA26-52650", ...], albaranes: [ {..datos de los pedidos..} ] }
//
// Variables de entorno (Netlify → Project configuration → Environment variables):
//   ACCESS_KEY        clave que escribe el trabajador en la web la primera vez
//   MAKE_WEBHOOK_URL  webhook del escenario de Make "ALBARANES ONTARIA – Web: albaranes Holded de un día"
//   MAKE_CLAVE        clave compartida que comprueba ese escenario
//   HOLDED_API_KEY    (opcional) si se pone, se consulta Holded directamente, más rápido
import type { Config } from "@netlify/functions"

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  })

async function albaranesDelDia(desde: number, hasta: number): Promise<any[]> {
  const holdedKey = Netlify.env.get("HOLDED_API_KEY")
  if (holdedKey) {
    const url = `https://api.holded.com/api/invoicing/v1/documents/waybill?starttmp=${desde}&endtmp=${hasta}`
    const r = await fetch(url, { headers: { key: holdedKey, accept: "application/json" } })
    if (!r.ok) throw new Error(`Holded respondió ${r.status}`)
    return await r.json()
  }
  const hook = Netlify.env.get("MAKE_WEBHOOK_URL")
  if (!hook) throw new Error("Falta configurar MAKE_WEBHOOK_URL en Netlify")
  const r = await fetch(hook, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ clave: Netlify.env.get("MAKE_CLAVE"), accion: "albaranes", desde, hasta }),
  })
  const txt = await r.text()
  if (!r.ok) throw new Error(`Make respondió ${r.status}: ${txt.slice(0, 200)}`)
  let data: any
  try {
    data = JSON.parse(txt)
  } catch {
    // Make responde "Accepted" si el filtro de la clave no deja pasar la petición
    throw new Error(`Make no devolvió los albaranes (¿MAKE_CLAVE correcta?): ${txt.slice(0, 120)}`)
  }
  return Array.isArray(data) ? data : []
}

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405)
  const clave = Netlify.env.get("ACCESS_KEY")
  if (!clave || req.headers.get("x-clave") !== clave) return json({ error: "Clave de acceso incorrecta" }, 401)

  let body: any
  try {
    body = await req.json()
  } catch {
    return json({ error: "Petición no válida" }, 400)
  }
  const desde = Number(body.desde)
  const hasta = Number(body.hasta)
  const buscados = new Set<string>(
    (Array.isArray(body.albaranes) ? body.albaranes : []).map((x: unknown) => String(x).trim().toUpperCase()),
  )
  if (!Number.isFinite(desde) || !Number.isFinite(hasta) || hasta < desde || hasta - desde > 3 * 86400) {
    return json({ error: "Rango de fechas no válido" }, 400)
  }

  try {
    const docs = await albaranesDelDia(desde, hasta)
    const numeros = docs.map((d) => String(d.docNumber || "")).filter(Boolean)
    const albaranes = docs
      .filter((d) => buscados.has(String(d.docNumber || "").toUpperCase()))
      .map((d) => ({
        docNumber: d.docNumber,
        date: d.date,
        contactName: d.contactName,
        tags: d.tags || [],
        notes: d.notes || "",
        shippingData: d.shippingData || "",
        products: (d.products || []).map((p: any) => ({
          name: p.name,
          desc: p.desc,
          sku: p.sku,
          units: p.units,
          weight: p.weight,
        })),
      }))
    return json({ numeros, albaranes })
  } catch (e: any) {
    return json({ error: e?.message || "Error consultando Holded" }, 502)
  }
}

export const config: Config = { path: "/api/albaranes-dia", method: "POST" }
