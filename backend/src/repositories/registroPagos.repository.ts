// Registro de pagos de sedes para el super_admin (solo lectura).
import { prisma } from "../lib/prisma.js";
import { AppError } from "../errors/AppError.js";
import type { EstadoPago } from "../types/pagos.types.js";

export interface FiltrosRegistroPagos {
  gymSlug?: string;
  estado?: EstadoPago;
  // Días (AAAA-MM-DD) en hora de Bogotá, inclusivos, sobre la fecha de creación.
  desde?: string;
  hasta?: string;
}

export interface FilaRegistroPago {
  referencia: string;
  creadoEn: Date;
  actualizadoEn: Date;
  gymSlug: string;
  estado: EstadoPago;
  ambiente: string;
  proveedor: string;
  montoEnCentavos: number;
  moneda: string;
  precioUsdCentavos: number | null;
  transaccionRegistrada: boolean;
  pagador: { nombres: string; apellidos: string; correo: string; tipoUsuario: string };
  periodo: { tipo: string; desde: Date; hasta: Date } | null;
}

// Inicio de un día de Bogotá (UTC−5, sin horario de verano) en UTC.
const inicioDiaBogota = (dia: string) => new Date(`${dia}T00:00:00-05:00`);

function where(filtros: FiltrosRegistroPagos) {
  const creadoEn: { gte?: Date; lt?: Date } = {};
  if (filtros.desde) creadoEn.gte = inicioDiaBogota(filtros.desde);
  if (filtros.hasta) creadoEn.lt = new Date(inicioDiaBogota(filtros.hasta).getTime() + 24 * 60 * 60 * 1000);
  return {
    plan: "suscripcion_sede",
    gymSlug: filtros.gymSlug ? filtros.gymSlug : { not: null },
    ...(filtros.estado ? { estado: filtros.estado } : {}),
    ...(filtros.desde || filtros.hasta ? { creadoEn } : {}),
  };
}

export async function consultarRegistroPagos(
  filtros: FiltrosRegistroPagos,
  { limite, desplazamiento = 0 }: { limite: number; desplazamiento?: number }
): Promise<{ total: number; filas: FilaRegistroPago[] }> {
  try {
    const condicion = where(filtros);
    const [total, intentos] = await Promise.all([
      prisma.pagoIntento.count({ where: condicion }),
      prisma.pagoIntento.findMany({
        where: condicion,
        orderBy: [{ creadoEn: "desc" }, { referencia: "asc" }],
        skip: desplazamiento,
        take: limite,
        select: {
          referencia: true, creadoEn: true, actualizadoEn: true, gymSlug: true, estado: true, ambiente: true,
          proveedor: true, montoEnCentavos: true, moneda: true, precioUsdCentavos: true, wompiTransaccionId: true,
          usuario: { select: { nombres: true, apellidos: true, correo: true, tipoUsuario: true } },
          periodosSede: { select: { tipo: true, desde: true, hasta: true }, take: 1 },
        },
      }),
    ]);
    return {
      total,
      filas: intentos.map((p) => ({
        referencia: p.referencia,
        creadoEn: p.creadoEn,
        actualizadoEn: p.actualizadoEn,
        gymSlug: p.gymSlug as string,
        estado: p.estado as EstadoPago,
        ambiente: p.ambiente,
        proveedor: p.proveedor,
        montoEnCentavos: p.montoEnCentavos,
        moneda: p.moneda,
        precioUsdCentavos: p.precioUsdCentavos,
        transaccionRegistrada: p.wompiTransaccionId !== null,
        pagador: { nombres: p.usuario.nombres, apellidos: p.usuario.apellidos, correo: p.usuario.correo, tipoUsuario: p.usuario.tipoUsuario },
        periodo: p.periodosSede[0] ?? null,
      })),
    };
  } catch (error) {
    console.error("Error al consultar el registro de pagos:", error);
    throw new AppError(500, "Error al consultar la base de datos.");
  }
}
