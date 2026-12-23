// node tests/logica.test.cjs
const assert = require("assert")
const A = require("../public/logica.js")

let ok = 0
function t(nombre, fn) {
  try { fn(); ok++ } catch (e) { console.error("FALLA:", nombre, "\n", e.message); process.exitCode = 1 }
}

// Datos reales de Holded (18/12/2026)
const enekuri = {
  docNumber: "AA26-52656", contactName: "FLEXICAR INTERNACIONAL SL.",
  shippingData: "FLEXICAR ENEKURI - 944.583.035.\nPOL. IND. FÁTIMA - CARRETERA BILBAO ASUA S/N, 48950 ERANDIO (VIZCAYA).",
  products: [{ name: "VOLTA SG800D", desc: "Batería VOLTA AGM START-STOP 12V 80Ah 800A EN +Dcha. (315x175x190 mm). (MATRÍCULA: 0919MGY) - FLEXICAR ENEKURI.", units: 1 }],
}
const sabadell = {
  docNumber: "AA26-52657", contactName: "FLEXICAR INTERNACIONAL SL.",
  shippingData: "FLEXICAR SABADELL 3 - 651.535.459. OVIDIU.\nCALLE DEL BRUC Nº 2, 08203 SABADELL (BARCELONA).",
  products: [{ name: "VOLTA SG600D", desc: "Batería VOLTA AGM", units: 1 }],
}
const burgos = {
  docNumber: "AA26-52658", contactName: "FLEXICAR INTERNACIONAL SL.",
  shippingData: "FLEXICAR BURGOS - 622.582.487.\nCALLE VITORIA Nº 289, 09007 BURGOS (BURGOS).",
  products: [{ name: "VOLTA SS650DN", desc: "Batería VOLTA GOLD EFB", units: 1 }],
}
const amazon = {
  docNumber: "AA26-52670", contactName: "TIENDA AMAZON SELLER",
  shippingData: "Laura Sanchez Hernandz\nAvenida Serra d'Espada 117b\nOnda, Castellon 12200\nEspaña\nContactar con el comprador:\tLaura\nTeléfono:\t+34655934549",
  products: [{ name: "VOLTA L700D", desc: "Batería", units: 1 }],
}

t("número", () => {
  const f = new Date(2026, 11, 21)
  assert.equal(A.normalizarAlbaran("52656", f), "AA26-52656")
  assert.equal(A.normalizarAlbaran("aa26-52656", f), "AA26-52656")
  assert.equal(A.normalizarAlbaran("AA26-AA26-52656", f), "AA26-52656")
  assert.deepEqual(A.separarNumeros("AA26-52656\n52657, 52658", f), ["AA26-52656", "AA26-52657", "AA26-52658"])
})

t("Flexicar Enekuri", () => {
  const e = A.envioDeAlbaran(enekuri)
  assert.equal(e.destinatario, "FLEXICAR ENEKURI")
  assert.equal(e.telefono, "944583035")
  assert.equal(e.direccion, "POL. IND. FÁTIMA - CARRETERA BILBAO ASUA S/N")
  assert.equal(e.cp, "48950")
  assert.equal(e.poblacion, "ERANDIO")
  assert.equal(e.bultos, 1)
  assert.equal(A.referencia(e), "FLEXI ENEKURI 52656")
})

t("Flexicar Sabadell con contacto", () => {
  const e = A.envioDeAlbaran(sabadell)
  assert.equal(e.destinatario, "FLEXICAR SABADELL 3")
  assert.equal(e.telefono, "651535459")
  assert.equal(e.direccion, "CALLE DEL BRUC Nº 2")
  assert.equal(e.cp, "08203")
  assert.equal(e.poblacion, "SABADELL")
})

t("Amazon", () => {
  const e = A.envioDeAlbaran(amazon)
  assert.equal(e.destinatario, "LAURA SANCHEZ HERNANDZ")
  assert.equal(e.telefono, "655934549")
  assert.equal(e.direccion, "AVENIDA SERRA D'ESPADA 117B")
  assert.equal(e.cp, "12200")
  assert.equal(e.poblacion, "ONDA")
})

t("agrupar: nº de albaranes sin AA26-, ordenados", () => {
  const otro = { ...enekuri, docNumber: "AA26-52600" }
  const g = A.agrupar([enekuri, otro, burgos].map(A.envioDeAlbaran))
  assert.equal(g.length, 2)
  assert.equal(g[0].bultos, 2)
  assert.equal(A.referencia(g[0]), "FLEXI ENEKURI 52600-52656")
  assert.equal(A.destinatarioConNumero(g[0]), "FLEXICAR ENEKURI 52600-52656")
})

t("fila y CSV", () => {
  const e = A.envioDeAlbaran(burgos)
  const f = A.filaOntaria(e, A.FIJOS, "16/12/2026")
  assert.equal(f.length, A.COLUMNAS.length)
  assert.deepEqual(f, ["FLEXI BURGOS 52658", "FLEXICAR BURGOS", "CALLE VITORIA Nº 289", "09007", "BURGOS", "1", "1",
    "IMPORTANTE NO VOLCAR - URGENTE SI AUSENTE LLAMAR POR TELEFONO.", "622582487", "0", "04", "00324", "0068", "16/12/2026", "", "", "", "0"])
  const c = A.csv([f])
  assert.ok(c.startsWith("REFERENCIA;DESTINATARIO;DIRECCION;C.P;POBLACION;BULTOS;PESO;"))
})

t("bultos sin portes", () => {
  assert.equal(A.bultosDe([{ name: "VOLTA X", units: 2 }, { name: "PORTES", units: 1 }]), 2)
})

// Búsqueda simulada: días con rangos de números
;(async () => {
  const hoy = new Date(2026, 11, 21)
  const porDia = {} // idx día → números
  // 18/12 (idx 351): 52437-52668 ; 21/12 (idx 354): 52669-52891 + 52621-52623 (fecha cambiada)
  const d18 = 351, d21 = 354
  porDia[d18] = []; for (let n = 52437; n <= 52668; n++) if (n < 52621 || n > 52623) porDia[d18].push(n)
  porDia[d21] = [52621, 52622, 52623]; for (let n = 52669; n <= 52891; n++) porDia[d21].push(n)
  for (let i = 300; i < 351; i++) porDia[i] = [51000 + (i - 300) * 28, 51000 + (i - 300) * 28 + 27].flatMap((a, j, arr) => j ? [] : Array.from({ length: 28 }, (_, k) => arr[0] + k))
  const llamadas = []
  const buscarDia = async (desde, hasta, pend) => {
    const d = new Date(desde * 1000)
    const idx = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(2026, 0, 1)) / 86400000)
    llamadas.push(idx)
    const nums = (porDia[idx] || []).map(n => "AA26-" + n)
    return { numeros: nums, albaranes: nums.filter(x => pend.includes(x)).map(x => ({ docNumber: x })) }
  }
  const r = await A.localizarAlbaranes(["AA26-52656", "AA26-52657", "AA26-52622", "AA26-51500", "AA26-99999"], buscarDia, null, hoy)
  try {
    assert.ok(r.encontrados["AA26-52656"] && r.encontrados["AA26-52657"] && r.encontrados["AA26-52622"] && r.encontrados["AA26-51500"])
    assert.ok(r.errores["AA26-99999"])
    ok++
  } catch (e) { console.error("FALLA búsqueda", e.message, r); process.exitCode = 1 }
  console.log(ok + " pruebas OK · consultas búsqueda: " + r.consultas + " (" + llamadas.join(",") + ")")
})()
;(async () => {
  try {
    await A.localizarAlbaranes(["AA26-52625"], async () => { throw new Error("Clave de acceso incorrecta") }, null, new Date(2026, 11, 21))
    console.error("FALLA: el error de clave debía salir"); process.exitCode = 1
  } catch (e) { assert.equal(e.message, "Clave de acceso incorrecta"); console.log("error general OK") }
})()
t("Autos Madrid: dirección en varias líneas y persona de contacto", () => {
  const e = A.envioDeAlbaran({ docNumber: "AA26-52625", contactName: "AM CARS TRADING 2022 SL. (AUTOS MADRID)",
    shippingData: "JUAN - 661.674.925.\nCALLE EUCLÍDES Nº 11, 28806\nALCALÁ DE HENARES\n(MADRID).", products: [{ name: "VOLTA SS750DN", units: 1 }] })
  assert.equal(e.destinatario, "AUTOS MADRID")
  assert.equal(e.persona, "JUAN")
  assert.equal(e.direccion, "CALLE EUCLÍDES Nº 11")
  assert.equal(e.cp, "28806")
  assert.equal(e.poblacion, "ALCALÁ DE HENARES")
  assert.equal(e.provincia, "MADRID")
  assert.equal(e.telefono, "661674925")
  assert.equal(A.referencia(e), "AUTOS MADRID 52625")
  assert.equal(A.nombreCliente("FLEXICAR INTERNACIONAL SL."), "FLEXICAR INTERNACIONAL")
})
t("PF Gavá, Tarragona (3 bultos), Cádiz", () => {
  const pf = A.envioDeAlbaran({ docNumber: "AA26-52630", contactName: "PETIT FORESTIER ESPAÑA SL", tags: ["pfgava"],
    shippingData: "PF GAVÁ - 935.561.805.\nPASSEIG DEL FERROCARRIL Nº 370, 08850 GAVÁ (BARCELONA).", products: [{ name: "VOLTA L1100D", units: 1 }] })
  assert.equal(pf.destinatario, "PF GAVÁ"); assert.equal(pf.cp, "08850"); assert.equal(pf.poblacion, "GAVÁ"); assert.equal(pf.telefono, "935561805")
  const ta = A.envioDeAlbaran({ docNumber: "AA26-52640", contactName: "FLEXICAR INTERNACIONAL SL.",
    shippingData: "FLEXICAR TARRAGONA 1 - 877.080.625.\nCARRETERA VALENCIA Nº 192, 43006 TARRAGONA\n(TARRAGONA).",
    products: [{ name: "VOLTA SG700D", units: 1 }, { name: "VOLTA SG600D", units: 1 }, { name: "VOLTA SS550DN", units: 1 }] })
  assert.equal(ta.destinatario, "FLEXICAR TARRAGONA 1"); assert.equal(ta.direccion, "CARRETERA VALENCIA Nº 192"); assert.equal(ta.cp, "43006")
  assert.equal(ta.poblacion, "TARRAGONA"); assert.equal(ta.bultos, 3); assert.equal(A.referencia(ta), "FLEXI TARRAGONA 1 52640")
  const ca = A.envioDeAlbaran({ docNumber: "AA26-52650", contactName: "FLEXICAR INTERNACIONAL SL.",
    shippingData: "FLEXICAR CÁDIZ - 722.708.358.\nCALLE GIBRALTAR Nº 13, 11011 CÁDIZ (CÁDIZ).", products: [{ name: "VOLTA SG800D", units: 1 }] })
  assert.equal(ca.poblacion, "CÁDIZ"); assert.equal(ca.cp, "11011")
})
t("rangos de correlativos", () => {
  const f = new Date(2026, 11, 21)
  const r = ["AA26-52650", "AA26-52651", "AA26-52652", "AA26-52653"]
  assert.deepEqual(A.separarNumeros("52650-52653", f), r)
  assert.deepEqual(A.separarNumeros("AA26-52650-52653", f), r)
  assert.deepEqual(A.separarNumeros("AA26-52650 - AA26-52653", f), r)
  assert.deepEqual(A.separarNumeros("52650 a 52653", f), r)
  assert.deepEqual(A.separarNumeros("52650-53", f), r)
  assert.deepEqual(A.separarNumeros("52625\n52650-52651, 52656", f), ["AA26-52625", "AA26-52650", "AA26-52651", "AA26-52656"])
  assert.deepEqual(A.separarNumeros("AA26-52656", f), ["AA26-52656"])
  assert.deepEqual(A.rango("52653", "52650", f), r)
  assert.throws(() => A.rango("52000", "52400", f))
})
t("23/12: albaranes sin dirección, sin teléfono, Portugal y dos nombres", () => {
  const javi = A.envioDeAlbaran({ docNumber: "AA26-53149", contactName: "JAVIER SANTIAGO (TALLER ELECTROMECÁNICO JAVI)", shippingData: null,
    products: [{ name: "VOLTA SG800D", units: 1 }, { name: "Porte", desc: "Transporte ANTARIA hasta destino 23 kg.", units: 1 }],
    ficha: { name: "JAVIER SANTIAGO", tradeName: "TALLER ELECTROMECÁNICO JAVI", phone: "625.976.119.", mobile: null,
      billAddress: { address: "CALLE CERCAS DE VEGA Nº 12", city: "FUENTE DE NAVA", postalCode: "34337", province: "PALENCIA" },
      shippingAddresses: [{ address: "CALLE CERCAS DE VEGA Nº 12", city: "FUENTE DE NAVA", postalCode: "34337", province: "PALENCIA" }] } })
  assert.equal(javi.destinatario, "TALLER ELECTROMECÁNICO JAVI"); assert.equal(javi.direccion, "CALLE CERCAS DE VEGA Nº 12")
  assert.equal(javi.cp, "34337"); assert.equal(javi.poblacion, "FUENTE DE NAVA"); assert.equal(javi.telefono, "625976119"); assert.equal(javi.bultos, 1)
  assert.deepEqual(javi.deFicha, ["dirección", "teléfono"])

  const cast = A.envioDeAlbaran({ docNumber: "AA26-53155", contactName: "LOXAM ALQUILER DE MAQUINARIA SL.", tags: ["loxamhunecastellbisbal"],
    shippingData: "LOXAM-HUNE CASTELLBISBAL.\nCALLE ZINC Nº 10 - PI AQUIBERIA, 08755 CASTELLBISBAL (BARCELONA).", products: [{ name: "VOLTA HN1100D", units: 1 }],
    ficha: { phone: "93 123 45 67" } })
  assert.equal(cast.destinatario, "LOXAM-HUNE CASTELLBISBAL"); assert.equal(cast.direccion, "CALLE ZINC Nº 10 - PI AQUIBERIA"); assert.equal(cast.cp, "08755")
  assert.equal(cast.telefono, "931234567"); assert.deepEqual(cast.deFicha, ["teléfono"])

  const porto = A.envioDeAlbaran({ docNumber: "AA26-53157", contactName: "LOXAM PORTUGAL SA (LOXAM-HUNE)", tags: ["loxamhuneporto"],
    shippingData: "LOXAM-HUNE PORTO.\nRÚA DE CALVES Nº 622/A, 4495-258 MONTE REDONDO - PÓVOA DE VARZIM (PORTO).", products: [{ name: "VOLTA HN950D", units: 2 }] })
  assert.equal(porto.direccion, "RÚA DE CALVES Nº 622/A"); assert.equal(porto.cp, "4495"); assert.equal(porto.portugal, true); assert.equal(porto.poblacion, "MONTE REDONDO - PÓVOA DE VARZIM"); assert.equal(porto.bultos, 2)

  const loule = A.envioDeAlbaran({ docNumber: "AA26-53159", contactName: "LOXAM PORTUGAL SA (LOXAM-HUNE)",
    shippingData: "LOXAM-HUNE LOULÉ.\nZONA INDUSTRIAL DE LOULÉ ÁREA B LOTE 17, 8100-272 LOULÉ - FARO (PORTUGAL).", products: [{ name: "VOLTA HN750D", units: 1 }] })
  assert.equal(loule.cp, "8100"); assert.equal(loule.poblacion, "LOULÉ - FARO"); assert.equal(loule.direccion, "ZONA INDUSTRIAL DE LOULÉ ÁREA B LOTE 17")

  const csv = A.envioDeAlbaran({ docNumber: "AA26-53168", contactName: "CSV MOTOR SL", shippingData: null, products: [{ name: "VOLTA SG600D", units: 1 }, { name: "Porte", units: 1 }],
    ficha: { phone: "954000000", billAddress: { address: "CALLE X Nº 1", city: "SEVILLA", postalCode: "41001", province: "SEVILLA" }, shippingAddresses: [] } })
  assert.equal(csv.destinatario, "CSV MOTOR"); assert.equal(csv.cp, "41001"); assert.equal(csv.poblacion, "SEVILLA")

  const adrian = A.envioDeAlbaran({ docNumber: "AA26-53171", contactName: "TIENDA ALMACÉN ALCALÁ",
    shippingData: "ADRIÁN MAZO - 689.812.146.\nFLEXICAR LOGROÑO - 927.880.161.\nAVENIDA MENDAVIA Nº 18 - POLÍGONO CANTABRIA, 26009 LOGROÑO (LA RIOJA).", products: [{ name: "VOLTA L750D", units: 1 }] })
  assert.equal(adrian.destinatario, "FLEXICAR LOGROÑO"); assert.equal(adrian.persona, "ADRIÁN MAZO"); assert.equal(adrian.telefono, "689812146")
  assert.equal(adrian.direccion, "AVENIDA MENDAVIA Nº 18 - POLÍGONO CANTABRIA"); assert.equal(adrian.cp, "26009"); assert.equal(adrian.poblacion, "LOGROÑO")
  assert.equal(A.referencia(adrian), "FLEXI LOGROÑO 53171")
})
t("teléfonos", () => {
  assert.equal(A.telefono("+351 289 415 900"), "289415900")
  assert.equal(A.telefono("Teléfono: +34655934549"), "655934549")
  assert.equal(A.telefono("CALLE X Nº 10, 08755 CASTELLBISBAL"), "")
})
t("teléfono portugués sin +", () => {
  assert.equal(A.telefono("351.263.098.582."), "263098582")
  assert.equal(A.telefono("FLEXICAR ENEKURI - 944.583.035."), "944583035")
  assert.equal(A.telefono("0034 655 934 549"), "655934549")
  const loule = A.envioDeAlbaran({ docNumber: "AA26-53159", contactName: "LOXAM PORTUGAL SA (LOXAM-HUNE)",
    shippingData: "LOXAM-HUNE LOULÉ.\nZONA INDUSTRIAL DE LOULÉ ÁREA B LOTE 17, 8100-272 LOULÉ - FARO (PORTUGAL).", products: [{ name: "VOLTA HN750D", units: 1 }],
    ficha: { phone: "351.263.098.582.", mobile: null } })
  assert.equal(loule.telefono, "263098582"); assert.equal(loule.cp, "8100")
})
t("C.P. portugués desde la ficha", () => {
  const e = A.envioDeAlbaran({ docNumber: "AA26-1", contactName: "LOXAM PORTUGAL SA", shippingData: null, products: [{ name: "X", units: 1 }],
    ficha: { phone: "351.263.098.582.", billAddress: { address: "PARQUE IND. VALE TRIPEIRO LOTE 6B-6C", postalCode: "2130-111", city: "BENAVENTE" } } })
  assert.equal(e.cp, "2130"); assert.equal(e.portugal, true)
  assert.equal(A.envioDeAlbaran({ docNumber: "AA26-2", contactName: "X", shippingData: "FLEXICAR BURGOS - 622.582.487.\nCALLE VITORIA Nº 289, 09007 BURGOS (BURGOS).", products: [] }).portugal, false)
})
