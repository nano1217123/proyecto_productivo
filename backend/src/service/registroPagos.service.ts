// Registro de pagos y vigencias por sede para el super_admin (solo lectura).
// El super_admin no inicia ni concilia pagos: solo los consulta y exporta.
import { AppError } from "../errors/AppError.js";
import { SEDES } from "../lib/sedes.js";
import { estadoSuscripcionSede } from "../lib/suscripcionSede.js";
import { escaparTexto, prefijoComentario } from "../lib/resenasCsv.js";
import { comentarioParaPdf, generarPdfAcotado } from "../lib/resenasPdf.js";
import { pagosRepository } from "../repositories/pagos.repository.js";
import {
  consultarRegistroPagos,
  type FiltrosRegistroPagos,
  type FilaRegistroPago,
} from "../repositories/registroPagos.repository.js";
import type { TipoUsuario } from "../types/usuario.types.js";

export const PAGOS_POR_PAGINA = 20;
const DIA_MS = 24 * 60 * 60 * 1000;
const MiB = 1024 * 1024;
// Activa, pero vence en 7 días o menos.
export const DIAS_POR_VENCER = 7;

const nombreSede = (slug: string) => SEDES.find((s) => s.slug === slug)?.nombre ?? slug;
const bogota = new Intl.DateTimeFormat("es-CO", { dateStyle: "short", timeStyle: "short", timeZone: "America/Bogota" });
const cop = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

function exigirSuperAdmin(rol: TipoUsuario | undefined) {
  if (rol !== "super_admin") throw new AppError(403, "Solo un super administrador puede consultar el registro de pagos.");
}

// «Prueba» para Wompi Sandbox, «Simulado» para pagos simulados (solo en
// bases de ensayo) y «Real» para producción (deshabilitada en este paso).
export function tipoPago(fila: Pick<FilaRegistroPago, "ambiente" | "proveedor">): "Prueba" | "Simulado" | "Real" {
  if (fila.proveedor !== "wompi") return "Simulado";
  return fila.ambiente === "test" ? "Prueba" : "Real";
}

function aSalida(fila: FilaRegistroPago) {
  return {
    referencia: fila.referencia,
    creado_en: fila.creadoEn,
    actualizado_en: fila.actualizadoEn,
    gym_slug: fila.gymSlug,
    sede: nombreSede(fila.gymSlug),
    estado: fila.estado,
    tipo: tipoPago(fila),
    prueba: tipoPago(fila) !== "Real",
    monto_en_centavos: fila.montoEnCentavos,
    moneda: fila.moneda,
    precio_usd_centavos: fila.precioUsdCentavos,
    transaccion_registrada: fila.transaccionRegistrada,
    pagador: {
      nombre: `${fila.pagador.nombres} ${fila.pagador.apellidos}`.trim(),
      correo: fila.pagador.correo,
      rol: fila.pagador.tipoUsuario,
    },
    periodo: fila.periodo ? { tipo: fila.periodo.tipo, desde: fila.periodo.desde, hasta: fila.periodo.hasta } : null,
  };
}

export async function listarRegistroPagos(rol: TipoUsuario | undefined, filtros: FiltrosRegistroPagos, pagina: number) {
  exigirSuperAdmin(rol);
  const { total, filas } = await consultarRegistroPagos(filtros, { limite: PAGOS_POR_PAGINA, desplazamiento: (pagina - 1) * PAGOS_POR_PAGINA });
  return { pagos: filas.map(aSalida), total, pagina, paginas: Math.max(1, Math.ceil(total / PAGOS_POR_PAGINA)) };
}

// Vigencia de cada sede del catálogo: estado, vencimiento, días restantes y
// último pago (con quién lo hizo).
export async function listarVigenciasSedes(rol: TipoUsuario | undefined, ahora: Date = new Date()) {
  exigirSuperAdmin(rol);
  const slugs = SEDES.map((s) => s.slug);
  const vigencias = await pagosRepository.findSuscripcionesSede(slugs);
  const ultimos = await Promise.all(slugs.map((gymSlug) => consultarRegistroPagos({ gymSlug }, { limite: 1 })));
  return {
    sedes: SEDES.map((s, i) => {
      const vigenteHasta = vigencias.get(s.slug) ?? null;
      const estado = estadoSuscripcionSede(vigenteHasta, ahora);
      const diasRestantes = vigenteHasta ? Math.ceil((vigenteHasta.getTime() - ahora.getTime()) / DIA_MS) : null;
      const ultimo = ultimos[i].filas[0];
      return {
        gym_slug: s.slug,
        sede: s.nombre,
        estado,
        por_vencer: estado === "activa" && diasRestantes !== null && diasRestantes <= DIAS_POR_VENCER,
        vigente_hasta: vigenteHasta,
        dias_restantes: diasRestantes,
        ultimo_pago: ultimo ? aSalida(ultimo) : null,
      };
    }),
  };
}

let pdfActivos = 0;

export async function exportarRegistroPagos(rol: TipoUsuario | undefined, formato: "csv" | "pdf", filtros: FiltrosRegistroPagos) {
  exigirSuperAdmin(rol);
  const pdf = formato === "pdf";
  if (pdf && pdfActivos >= 2) throw new AppError(429, "Hay demasiados PDF en preparación.");
  if (pdf) pdfActivos++;
  try {
    const limite = pdf ? 500 : 5000;
    const { total, filas } = await consultarRegistroPagos(filtros, { limite: limite + 1 });
    const exceso = new AppError(422, "El reporte excede los límites. Reduce el rango de fechas o filtra por sede.");
    if (filas.length > limite) throw exceso;
    const titulo = filtros.gymSlug ? nombreSede(filtros.gymSlug) : "Todas las sedes";
    if (pdf) {
      const archivo = await generarPdfAcotado((doc) => {
        doc.fillColor("#321D47").fontSize(20).text("J&JGym | Registro de pagos de sedes");
        doc.fillColor("#181818").fontSize(13).text(titulo);
        doc.moveDown(0.5).fontSize(10)
          .text(`Fecha del pago (Bogotá): ${filtros.desde ?? "sin fecha inicial"} a ${filtros.hasta ?? "sin fecha final"}`)
          .text(`Estado: ${filtros.estado ?? "todos"} · Pagos en el resultado: ${total}`)
          .text("«Prueba» = Wompi Sandbox, sin cobro real.");
        if (!filas.length) doc.moveDown().text("Sin pagos para el filtro.");
        for (const f of filas) {
          if (doc.y + 48 > doc.page.maxY()) doc.addPage();
          const salida = aSalida(f);
          doc.moveDown(0.5).fillColor("#321D47").fontSize(11)
            .text(`${bogota.format(f.creadoEn)} · ${salida.sede} · ${f.estado} · ${salida.tipo}`);
          doc.fillColor("#181818").fontSize(9)
            .text(`${cop.format(f.montoEnCentavos / 100)} ${f.moneda} · ${comentarioParaPdf(salida.pagador.nombre)} (${comentarioParaPdf(salida.pagador.correo)}, ${salida.pagador.rol})`)
            .text(`Referencia ${f.referencia}${f.periodo ? ` · vigencia concedida hasta ${bogota.format(f.periodo.hasta)}` : ""}`);
        }
      }, 4 * MiB);
      if (!archivo) throw exceso;
      return archivo;
    }
    const celdas = (valores: string[]) => valores.map((v) => escaparTexto(prefijoComentario(v) + v)).join(",") + "\r\n";
    const partes = ["﻿fecha_utc,sede,pagador,correo_pagador,rol_pagador,valor_cop,moneda,estado,tipo,referencia,vigencia_concedida_hasta_utc\r\n"];
    let bytes = Buffer.byteLength(partes[0]);
    for (const f of filas) {
      const s = aSalida(f);
      const linea = celdas([f.creadoEn.toISOString(), f.gymSlug, s.pagador.nombre, s.pagador.correo, s.pagador.rol,
        String(f.montoEnCentavos / 100), f.moneda, f.estado, s.tipo, f.referencia, f.periodo ? f.periodo.hasta.toISOString() : ""]);
      bytes += Buffer.byteLength(linea);
      if (bytes > 8 * MiB) throw exceso;
      partes.push(linea);
    }
    return partes.join("");
  } finally {
    if (pdf) pdfActivos--;
  }
}
