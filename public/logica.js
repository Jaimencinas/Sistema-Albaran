// Lógica pura (sin pantalla): leer albaranes de Holded y preparar la carga masiva de Ontaria.
// Se usa en la web y en las pruebas (node tests/logica.test.cjs).
(function (root) {
  "use strict";

  // Columnas de la plantilla de Ontaria (PLANTILLA GRAL), en este orden.
  var COLUMNAS = ["REFERENCIA", "DESTINATARIO", "DIRECCION", "C.P", "POBLACION", "BULTOS", "PESO", "OBSERVACIONES",
    "TF", "REEMBLSO", "RUTA", "COD CLIENTE", "T.SERVICIO", "FECHA", "ALTO", "ANCHO", "LARGO", "ACUSE"];

  // Valores fijos (se pueden cambiar en "Valores fijos" de la web).
  var FIJOS = {
    peso: "1",
    observaciones: "IMPORTANTE NO VOLCAR - URGENTE SI AUSENTE LLAMAR POR TELEFONO.",
    reembolso: "0",
    ruta: "04",
    codCliente: "00324",
    servicio: "0068",
    acuse: "0",
    alto: "", ancho: "", largo: "",
  };

  // Abreviaturas para la REFERENCIA (como se hacía a mano: "FLEXI MURCIA 51881").
  var ABREVIATURAS = [[/^FLEXICAR\s+/i, "FLEXI "], [/^ALQUIBER\s+/i, "ALQUI "]];

  function limpiar(t) {
    return String(t == null ? "" : t)
      .replace(/[\u200e\u200f\u00a0]/g, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/\t/g, " ")
      .trim();
  }
  function mayus(t) { return limpiar(t).replace(/\s+/g, " ").toUpperCase(); }
  function sinPuntoFinal(t) { return String(t || "").replace(/[\s.,;]+$/, "").trim(); }

  // ---------- Número de albarán ----------
  function prefijoAlbaran(fecha) {
    return "AA" + String((fecha || new Date()).getFullYear()).slice(-2) + "-";
  }
  // "52656", "aa26-52656", "AA26-AA26-52656", "AA2652656" → "AA26-52656"
  function normalizarAlbaran(txt, fecha) {
    var t = String(txt || "").toUpperCase().replace(/\s+/g, "");
    if (!t) return "";
    var m = t.match(/([A-Z]{2})(\d{2})-?(\d{3,})$/);
    if (m) return m[1] + m[2] + "-" + m[3];
    var solo = t.replace(/^.*-/, "");
    if (/^\d{3,}$/.test(solo)) return prefijoAlbaran(fecha) + solo;
    return t;
  }
  function parseNumero(txt) {
    var m = String(txt || "").toUpperCase().trim().match(/^([A-Z]{2})(\d{2})-(\d+)$/);
    if (!m) return null;
    return { texto: m[0], serie: m[1] + m[2], anio: 2000 + Number(m[2]), n: Number(m[3]) };
  }
  // Rango de correlativos: desde y hasta (nº de albarán o solo el número) → lista. Máximo 300.
  function rango(desde, hasta, fecha) {
    var a = parseNumero(normalizarAlbaran(desde, fecha));
    var b = /^\s*\d+\s*$/.test(String(hasta)) && String(hasta).trim().length < String(a ? a.n : "").length && a
      ? { serie: a.serie, n: Number(String(a.n).slice(0, String(a.n).length - String(hasta).trim().length) + String(hasta).trim()) } // 52650-56
      : parseNumero(normalizarAlbaran(hasta, fecha));
    if (!a || !b) throw new Error("Escribe el primer y el último número (por ejemplo 52650 y 52656)");
    if (a.serie !== b.serie) throw new Error("Los dos números tienen que ser de la misma serie (" + a.serie + ")");
    var lo = Math.min(a.n, b.n), hi = Math.max(a.n, b.n);
    if (hi - lo >= 300) throw new Error("Como mucho 300 albaranes de una vez");
    var out = [];
    for (var n = lo; n <= hi; n++) out.push(a.serie + "-" + n);
    return out;
  }
  // Separa un texto pegado (líneas, comas, espacios…) en números de albarán.
  // Acepta rangos: "52650-52656", "AA26-52650-52656", "52650 a 52656", "AA26-52650 - AA26-52656", "52650-56".
  function separarNumeros(txt, fecha) {
    var t = String(txt || "").toUpperCase()
      .replace(/(\d{3,})\s*(?:-|–|\.\.|\bA\b|\bAL\b|\bHASTA\b)\s*(?:([A-Z]{2}\d{2})-)?(\d+)/g, function (m, d, ser, n) { return d + "~" + (ser ? ser + "-" : "") + n; });
    var out = [];
    t.split(/[\s,;]+/).forEach(function (x) {
      if (!x) return;
      var i = x.indexOf("~");
      if (i > 0) { out = out.concat(rango(x.slice(0, i), x.slice(i + 1), fecha)); return; }
      var n = normalizarAlbaran(x, fecha);
      if (n) out.push(n);
    });
    return out;
  }

  // ---------- Dirección de envío ----------
  // Teléfono de 9 cifras (España o Portugal). Quita el prefijo 34 / 351 aunque venga sin "+":
  // "651.535.459." · "+34655934549" · "351.263.098.582." · "+351 289 415 900"
  var RE_TEL = /\+?\d(?:[\s.]?\d){8,12}(?![\d])/;
  function telefono(t) {
    var re = /\+?\d(?:[\s.]?\d){8,12}(?!\d)/g, m;
    var txt = String(t || "");
    while ((m = re.exec(txt))) {
      if (txt.charAt(m.index + m[0].length) === "-" || txt.charAt(m.index - 1) === "-") continue; // C.P. portugués 4495-258
      var d = m[0].replace(/\D/g, "");
      if (d.length === 11 && d.indexOf("34") === 0) d = d.slice(2);
      else if (d.length === 12 && d.indexOf("351") === 0) d = d.slice(3);
      else if (d.length === 13 && d.indexOf("0034") === 0) d = d.slice(4);
      if (d.length === 9 && /^[2-9]/.test(d)) return d;
    }
    return "";
  }

  // shippingData de Holded → { nombre, telefono, direccion, cp, poblacion, provincia, contacto }
  // Formatos vistos:
  //  Flexicar / empresas: "FLEXICAR SABADELL 3 - 651.535.459. OVIDIU.\nCALLE DEL BRUC Nº 2, 08203 SABADELL (BARCELONA)."
  //  Amazon:  "Nombre\nCalle 1\nOnda, Castellon 12200\nEspaña\nContactar con el comprador: x\nTeléfono: +34655934549"
  function direccionDeEnvio(shippingData) {
    var lineas = limpiar(shippingData).split(/\n/).map(function (s) { return s.replace(/\s+/g, " ").trim(); }).filter(Boolean);
    var tel = "";
    var utiles = [];
    lineas.forEach(function (l) {
      var mt = l.match(/^tel[ée]fono\s*:?\s*(.*)$/i);
      if (mt) { if (!tel) tel = telefono(mt[1]); return; }
      if (/^contactar con el comprador/i.test(l)) return;
      if (/^(espa[ñn]a|spain)\.?$/i.test(l)) return;
      utiles.push(l);
    });
    var r = { nombre: "", telefono: tel, direccion: "", cp: "", poblacion: "", provincia: "", contacto: "" };
    if (!utiles.length) return r;

    // 1ª línea: nombre [- teléfono] [contacto]
    var l0 = utiles[0];
    var partes = l0.split(/\s+-\s+/);
    r.nombre = sinPuntoFinal(partes[0]);
    if (partes.length > 1) {
      var resto = partes.slice(1).join(" - ");
      var tr = telefono(resto);
      if (tr) {
        if (!r.telefono) r.telefono = tr;
        var mTel = resto.match(RE_TEL);
        r.contacto = sinPuntoFinal(resto.slice(mTel.index + mTel[0].length).replace(/^[\s.,;-]+/, ""));
      } else {
        r.nombre = sinPuntoFinal(l0);
      }
    } else if (telefono(l0) && !r.telefono) {
      r.telefono = telefono(l0);
      r.nombre = sinPuntoFinal(l0.replace(RE_TEL, "").replace(/[\s.,;-]+$/, ""));
    }

    // Más líneas "NOMBRE - TELÉFONO" antes de la dirección ("ADRIÁN MAZO - 689…" + "FLEXICAR LOGROÑO - 927…"):
    // destinatario = la última (la empresa/delegación), contacto = la primera, teléfono = el móvil si lo hay.
    var nombres = [{ nombre: r.nombre, tel: r.telefono }];
    while (utiles.length > 2) {
      var mx = utiles[1].match(/^(.+?)\s+-\s+(.*)$/);
      if (!mx || !telefono(mx[2]) || /(^|[\s,])(\d{5}|\d{4}-\d{3})(?![\d-])/.test(utiles[1])) break;
      nombres.push({ nombre: sinPuntoFinal(mx[1]), tel: telefono(mx[2]) });
      utiles.splice(1, 1);
    }
    if (nombres.length > 1) {
      r.contacto = nombres[0].nombre;
      r.nombre = nombres[nombres.length - 1].nombre;
      var movil = nombres.filter(function (x) { return /^[67]/.test(x.tel); })[0];
      r.telefono = (movil || nombres[0]).tel || r.telefono;
    }

    // Línea con el código postal
    var idx = -1;
    for (var i = 1; i < utiles.length; i++) { if (/(^|[\s,])(\d{5}|\d{4}-\d{3})(?![\d-])/.test(utiles[i])) { idx = i; break; } }
    if (idx === -1) {
      r.direccion = sinPuntoFinal(utiles.slice(1).join(", "));
      if (!r.telefono) r.telefono = telefono(utiles.join(" "));
      return r;
    }
    var lcp = sinPuntoFinal(utiles[idx]);
    var m1 = lcp.match(/^(.*?),\s*(\d{5}|\d{4}-\d{3})\s+([^(]+?)\s*(?:\(([^)]*)\))?$/); // "CALLE X, 08203 SABADELL (BARCELONA)"
    var m2 = lcp.match(/^(.*?),\s*(.*?)\s+(\d{5}|\d{4}-\d{3})$/); // "Onda, Castellon 12200"
    var m3 = lcp.match(/^(\d{5}|\d{4}-\d{3})\s+([^(]+?)\s*(?:\(([^)]*)\))?$/); // "08203 SABADELL (BARCELONA)"
    var m0 = lcp.match(/^(.*?),?\s*(\d{5}|\d{4}-\d{3})$/); // "CALLE EUCLÍDES Nº 11, 28806" + población y (provincia) en las líneas siguientes
    var sig = utiles.slice(idx + 1).map(sinPuntoFinal);
    if (m0 && m0[1] && sig.length && !/^\(/.test(sig[0])) {
      r.direccion = utiles.slice(1, idx).concat([m0[1]]).join(", ");
      r.cp = m0[2];
      var mp = sig[0].match(/^([^(]+?)\s*(?:\(([^)]*)\))?$/);
      r.poblacion = mp ? mp[1] : sig[0];
      r.provincia = (mp && mp[2]) || (sig[1] ? sig[1].replace(/[()]/g, "") : "");
    } else if (m1) {
      r.direccion = m1[1]; r.cp = m1[2]; r.poblacion = m1[3]; r.provincia = m1[4] || "";
      if (idx > 1) r.direccion = utiles.slice(1, idx).concat([m1[1]]).join(", ");
    } else if (m2) {
      r.poblacion = m2[1]; r.provincia = m2[2]; r.cp = m2[3];
      r.direccion = utiles.slice(1, idx).join(", ");
    } else if (m3) {
      r.cp = m3[1]; r.poblacion = m3[2]; r.provincia = m3[3] || "";
      r.direccion = utiles.slice(1, idx).join(", ");
    } else {
      var mc = lcp.match(/(\d{5}|\d{4}-\d{3})/);
      r.cp = mc[1];
      r.direccion = utiles.slice(1, idx + 1).join(", ");
    }
    if (!r.telefono) r.telefono = telefono(utiles.slice(1).join(" "));
    r.direccion = sinPuntoFinal(r.direccion);
    return r;
  }

  // ---------- Bultos ----------
  var NO_BULTO = /PORTE|ENV[IÍ]O|TRANSPORTE|DESCUENTO|RECARGO|MANO DE OBRA|INSTALACI/i;
  function bultosDe(products) {
    var n = 0;
    (products || []).forEach(function (p) {
      var txt = (p.name || "") + " " + (p.sku || "");
      if (NO_BULTO.test(txt) && !/BATER/i.test(p.desc || "")) return;
      var u = Number(p.units) || 0;
      if (u > 0) n += u;
    });
    return Math.max(1, Math.round(n));
  }

  // ---------- Albarán → envío ----------
  function fechaTexto(d) {
    function p(x) { return (x < 10 ? "0" : "") + x; }
    return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear();
  }
  var MARKETPLACE = /AMAZON|LEROY|MANO\s*A?\s*MANO|WORTEN|TEMU|ALIEXPRESS|TIENDA\s*WEB|WEB\s*VOLTA|GRUPO\s*ANDR/i;
  // "AM CARS TRADING 2022 SL. (AUTOS MADRID)" → "AUTOS MADRID"; "FLEXICAR INTERNACIONAL SL." → "FLEXICAR INTERNACIONAL"
  function nombreCliente(contactName) {
    var t = limpiar(contactName);
    var par = t.match(/\(([^)]+)\)\s*\.?$/);
    if (par) return par[1].trim();
    return sinPuntoFinal(t.replace(/,?\s*\b(S\.?L\.?U?|S\.?A\.?U?|S\.?C\.?)\.?\s*$/i, ""));
  }
  function palabras(t) { return mayus(t).split(/[^A-ZÁÉÍÓÚÑÜ0-9]+/).filter(function (w) { return w.length >= 4; }); }
  // Dirección de la ficha del cliente en Holded (cuando el albarán no trae dirección de envío)
  function direccionDeFicha(f) {
    if (!f) return null;
    var cand = (f.shippingAddresses || []).filter(function (x) { return x && x.postalCode && x.address; });
    var d = cand.length === 1 ? cand[0] : (f.billAddress && f.billAddress.postalCode ? f.billAddress : cand[0]);
    if (!d) return null;
    return { direccion: sinPuntoFinal(limpiar(d.address)), cp: limpiar(d.postalCode), poblacion: sinPuntoFinal(limpiar(d.city)), provincia: limpiar(d.province) };
  }
  function telefonoDeFicha(f) { return f ? (telefono(f.mobile) || telefono(f.phone)) : ""; }

  function envioDeAlbaran(a) {
    var dir = direccionDeEnvio(a.shippingData);
    var origen = [];
    if (!dir.cp || !dir.direccion) {
      var fd = direccionDeFicha(a.ficha);
      if (fd) { dir.direccion = fd.direccion; dir.cp = fd.cp; dir.poblacion = fd.poblacion; dir.provincia = fd.provincia; origen.push("dirección"); }
    }
    if (!dir.telefono && telefonoDeFicha(a.ficha)) { dir.telefono = telefonoDeFicha(a.ficha); origen.push("teléfono"); }
    if (!dir.nombre) dir.nombre = nombreCliente(a.contactName) || limpiar(a.contactName);
    // Cliente empresa (no marketplace) cuya 1ª línea de envío no lleva el nombre de la empresa
    // ("JUAN - 661..." en AUTOS MADRID): destinatario = empresa, y la persona pasa a contacto.
    if (a.contactName && !MARKETPLACE.test(a.contactName)) {
      var comunes = palabras(dir.nombre).filter(function (w) { return palabras(a.contactName).indexOf(w) >= 0; });
      var plano = function (t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, ""); };
      var esEtiqueta = (a.tags || []).some(function (tg) { var p = plano(dir.nombre); return p && plano(tg).indexOf(p) >= 0 && p.length > 3 && plano(tg) === p; });
      var soloPersona = mayus(dir.nombre).split(" ").length === 1; // "JUAN"; "PF GAVÁ" o "FLEXICAR CÁDIZ" son delegaciones
      if (!comunes.length && !esEtiqueta && soloPersona) { dir.contacto = dir.contacto || dir.nombre; dir.nombre = nombreCliente(a.contactName); }
    }
    // Portugal: C.P. "4495-258" → solo los 4 primeros dígitos ("4495"), como lo pide Ontaria
    var portugal = /^\d{4}-\d{3}$/.test(dir.cp || "");
    if (portugal) dir.cp = dir.cp.slice(0, 4);
    return {
      albaranes: [a.docNumber],
      portugal: portugal,
      contacto: limpiar(a.contactName),
      destinatario: mayus(dir.nombre),
      persona: mayus(dir.contacto),
      telefono: dir.telefono,
      direccion: mayus(dir.direccion),
      cp: dir.cp,
      poblacion: mayus(dir.poblacion),
      provincia: mayus(dir.provincia),
      bultos: bultosDe(a.products),
      productos: (a.products || []).map(function (p) { return { name: p.name, units: p.units }; }),
      avisos: avisosDe(dir),
      deFicha: origen, // datos sacados de la ficha del cliente y no del albarán
    };
  }
  function avisosDe(e) {
    var av = [];
    if (!e.cp) av.push("Sin código postal");
    if (!e.telefono) av.push("Sin teléfono");
    if (!e.direccion) av.push("Sin dirección");
    return av;
  }

  // Junta los albaranes que van al mismo sitio (misma dirección y C.P.) en un solo envío.
  function agrupar(envios) {
    var out = [];
    var porClave = {};
    envios.forEach(function (e) {
      var k = (e.destinatario + "|" + e.direccion + "|" + e.cp).replace(/\s+/g, " ");
      if (porClave[k]) {
        var g = porClave[k];
        g.albaranes = g.albaranes.concat(e.albaranes);
        g.bultos += e.bultos;
        g.productos = g.productos.concat(e.productos);
        if (!g.telefono) g.telefono = e.telefono;
      } else {
        var c = JSON.parse(JSON.stringify(e));
        porClave[k] = c;
        out.push(c);
      }
    });
    return out;
  }

  function abreviar(nombre) {
    var t = String(nombre || "");
    for (var i = 0; i < ABREVIATURAS.length; i++) {
      if (ABREVIATURAS[i][0].test(t)) return t.replace(ABREVIATURAS[i][0], ABREVIATURAS[i][1]);
    }
    return t;
  }
  // Nº que va detrás del nombre: los nº de albarán sin "AA26-", de menor a mayor (52656-52659).
  function numeroEnvio(e) {
    return e.albaranes.map(function (x) { var p = parseNumero(x); return p ? p.n : x; })
      .sort(function (a, b) { return a - b; }).join("-");
  }

  // Como en Ontaria: REFERENCIA "FLEXI BENIDORM 51872-51873", DESTINATARIO "FLEXICAR BENIDORM 51872-51873".
  function referencia(e) { return mayus(abreviar(e.destinatario) + " " + numeroEnvio(e)); }
  function destinatarioConNumero(e) { return mayus(e.destinatario + " " + numeroEnvio(e)); }

  // Una fila de la plantilla de Ontaria por envío.
  function filaOntaria(e, fijos, fecha) {
    fijos = fijos || FIJOS;
    return [
      e.referencia != null && e.referencia !== "" ? e.referencia : referencia(e),
      e.destinatario,
      e.direccion,
      e.cp,
      e.poblacion,
      String(e.bultos),
      e.peso != null && e.peso !== "" ? String(e.peso) : fijos.peso,
      e.observaciones != null ? e.observaciones : fijos.observaciones,
      e.telefono,
      fijos.reembolso,
      fijos.ruta,
      fijos.codCliente,
      fijos.servicio,
      fecha || fechaTexto(new Date()),
      fijos.alto, fijos.ancho, fijos.largo,
      fijos.acuse,
    ].map(function (v) { return v == null ? "" : String(v); });
  }

  function csv(filas, sep) {
    sep = sep || ";";
    function c(v) {
      v = String(v == null ? "" : v).replace(/\r?\n/g, " ");
      return /["\n;,]/.test(v) || v.indexOf(sep) >= 0 ? '"' + v.replace(/"/g, '""') + '"' : v;
    }
    return [COLUMNAS].concat(filas).map(function (f) { return f.map(c).join(sep); }).join("\r\n") + "\r\n";
  }

  // ---------- Búsqueda en Holded (solo filtra por fechas) ----------
  // buscarDia(desdeUnix, hastaUnix, pendientes[]) → Promise<{ numeros: [...], albaranes: [...] }>
  function inicioDia(d) { return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 1000); }

  async function localizarAlbaranes(lista, buscarDia, avisar, hoy) {
    hoy = hoy || new Date();
    var objetivos = [];
    var vistosNum = {};
    lista.forEach(function (t) {
      var o = parseNumero(t);
      if (!o) throw new Error("«" + t + "» no es un nº de albarán válido (ejemplo: AA26-52656)");
      if (!vistosNum[o.texto]) { vistosNum[o.texto] = 1; objetivos.push(o); }
    });
    var encontrados = {};
    var errores = {};
    var dias = {}; // "y-idx" → {min,max} | "vacio"
    var consultas = 0;
    var pendientes = function () { return objetivos.filter(function (o) { return !encontrados[o.texto] && !errores[o.texto]; }).map(function (o) { return o.texto; }); };

    async function sondear(y, i) {
      var key = y + ":" + i;
      if (dias[key] !== undefined) return dias[key];
      consultas++;
      var d = new Date(y, 0, 1 + i);
      if (avisar) avisar(d, consultas, objetivos.length - pendientes().length, objetivos.length);
      var desde = inicioDia(d);
      var r;
      try { r = await buscarDia(desde, desde + 86399, pendientes()); }
      catch (e) { var f = new Error(e.message || String(e)); f.general = true; throw f; } // clave, Make, conexión…
      (r.albaranes || []).forEach(function (a) { encontrados[String(a.docNumber).toUpperCase()] = a; });
      var info = { serie: {} };
      (r.numeros || []).forEach(function (x) {
        var p = parseNumero(x);
        if (!p) return;
        var s = info.serie[p.serie] || (info.serie[p.serie] = { min: Infinity, max: -Infinity });
        s.min = Math.min(s.min, p.n); s.max = Math.max(s.max, p.n);
      });
      dias[key] = info;
      return info;
    }

    // De mayor a menor: los más nuevos suelen salir en los primeros días consultados.
    objetivos.sort(function (a, b) { return b.anio - a.anio || b.n - a.n; });
    for (var oi = 0; oi < objetivos.length; oi++) {
      var obj = objetivos[oi];
      if (encontrados[obj.texto]) continue;
      try { await localizarUno(obj); } catch (e) { if (e.general) throw e; errores[obj.texto] = e.message; }
      if (consultas > 80) {
        pendientes().forEach(function (t) { errores[t] = "Búsqueda demasiado larga: revisa el número"; });
        break;
      }
    }

    async function localizarUno(obj) {
      var y = obj.anio;
      var DIA0 = new Date(y, 0, 1);
      var ultimo = y === hoy.getFullYear() ? Math.floor((new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()) - DIA0) / 86400000)
        : Math.floor((new Date(y, 11, 31) - DIA0) / 86400000);
      if (ultimo < 0) throw new Error("Es de un año futuro");
      function rango(i) { var x = dias[y + ":" + i]; return x && x.serie[obj.serie]; }
      async function mira(i) { await sondear(y, i); return encontrados[obj.texto] ? "ok" : rango(i); }

      var lo = { i: -1, n: 0 };
      var hi = null;
      for (var k = ultimo; k >= Math.max(0, ultimo - 10) && !hi; k--) {
        var r0 = await mira(k);
        if (r0 === "ok") return;
        if (r0) {
          if (r0.max < obj.n) throw new Error("Todavía no existe en Holded (el último es el nº " + r0.max + ")");
          hi = { i: k, n: r0.min, dentro: r0.min <= obj.n };
        }
      }
      if (!hi) throw new Error("No hay albaranes recientes de la serie " + obj.serie);
      // Si el número cae dentro de un día ya mirado, puede ser un albarán con fecha cambiada: se repasan vecinos.
      if (!hi.dentro) {
        var vueltas = 0;
        while (vueltas++ < 30 && hi.i - lo.i > 1) {
          var est = lo.i + Math.round(((obj.n - lo.n) / (hi.n - lo.n)) * (hi.i - lo.i));
          est = Math.min(hi.i - 1, Math.max(lo.i + 1, est));
          var g = null;
          for (var off = 0; off <= hi.i - lo.i; off++) {
            if (est + off < hi.i && dias[y + ":" + (est + off)] === undefined) { g = est + off; break; }
            if (est - off > lo.i && dias[y + ":" + (est - off)] === undefined) { g = est - off; break; }
          }
          if (g === null) break;
          var r = await mira(g);
          if (r === "ok") return;
          if (!r) continue;
          if (r.max < obj.n) lo = { i: g, n: r.max };
          else if (r.min > obj.n) hi = { i: g, n: r.min };
          else { hi = { i: g, n: r.min, dentro: true }; break; }
        }
      }
      var centro = hi.dentro ? hi.i : lo.i + 1;
      for (var dd = 0; dd <= 4; dd++) {
        var cand = [centro + dd, centro - dd, centro + dd + 1, centro - dd - 1];
        for (var c = 0; c < cand.length; c++) {
          var ci = cand[c];
          if (ci < 0 || ci > ultimo) continue;
          if ((await mira(ci)) === "ok") return;
        }
      }
      throw new Error("No está en Holded. Revisa el número");
    }

    return { encontrados: encontrados, errores: errores, consultas: consultas };
  }

  var API = {
    COLUMNAS: COLUMNAS, FIJOS: FIJOS,
    prefijoAlbaran: prefijoAlbaran, normalizarAlbaran: normalizarAlbaran, parseNumero: parseNumero, separarNumeros: separarNumeros, rango: rango,
    telefono: telefono, direccionDeEnvio: direccionDeEnvio, nombreCliente: nombreCliente, direccionDeFicha: direccionDeFicha, bultosDe: bultosDe,
    envioDeAlbaran: envioDeAlbaran, avisosDe: avisosDe, agrupar: agrupar, abreviar: abreviar,
    numeroEnvio: numeroEnvio, referencia: referencia, destinatarioConNumero: destinatarioConNumero,
    filaOntaria: filaOntaria, csv: csv, fechaTexto: fechaTexto,
    localizarAlbaranes: localizarAlbaranes,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.ALB = API;
})(typeof window !== "undefined" ? window : this);
