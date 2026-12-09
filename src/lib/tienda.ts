import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DISTRICT_CLUBS } from "@/lib/clubs";
import {
  TITULAR_DISTRITO,
  leerTitular,
  nombreDeTitular,
  titularDeClub,
  type CadenaTitular,
} from "@/lib/titular";

/*
 * Quien vende en la tienda.
 *
 * Un vendedor no es una cuenta ni un usuario: es el club (o el distrito)
 * que factura y que responde por lo que se vende. Son dos cosas
 * distintas a proposito. Quien carga los productos de un club puede
 * cambiar con cada periodo rotario —cambia la comision cada julio— y los
 * datos del vendedor no: el CUIT del club sigue siendo el mismo y los
 * pedidos viejos tienen que seguir diciendo a quien se le compro.
 *
 * La tabla esta atada al titular y no a un club por nombre porque el
 * distrito tambien vende: ver lib/titular.ts.
 */

export const CAMPOS = {
  id: true,
  titular: true,
  nombre: true,
  razonSocial: true,
  cuit: true,
  domicilio: true,
  localidad: true,
  provincia: true,
  codigoPostal: true,
  contactoEmail: true,
  contactoTelefono: true,
  politicaCambios: true,
  activo: true,
  creadoPor: true,
  creadoAt: true,
  editadoPor: true,
  editadoAt: true,
} satisfies Prisma.TiendaVendedorSelect;

export type Vendedor = Prisma.TiendaVendedorGetPayload<{ select: typeof CAMPOS }>;

/** Todos, para el panel. Primero los que estan vendiendo. */
export async function vendedoresDelPanel(): Promise<Vendedor[]> {
  return prisma.tiendaVendedor.findMany({
    select: CAMPOS,
    orderBy: [{ activo: "desc" }, { nombre: "asc" }],
  });
}

export async function vendedorDeTitular(titular: string): Promise<Vendedor | null> {
  return prisma.tiendaVendedor.findUnique({ where: { titular }, select: CAMPOS });
}

/**
 * Lo que falta para que este vendedor pueda publicar algo.
 *
 * La razon social, el CUIT y el domicilio son opcionales en la base y
 * obligatorios para vender: no es una contradiccion, es que se cargan en
 * dos momentos. Al dar de alta un club casi nunca se tiene el CUIT a
 * mano, y obligarlo ahi significa que quien lo esta cargando abandona la
 * pantalla y vuelve otro dia —o inventa un numero para poder seguir—. La
 * ficha se guarda incompleta, el panel lo dice, y lo que no se puede es
 * publicar un producto hasta completarla: la Ley de Defensa del
 * Consumidor exige que el comprador vea a quien le compra *antes* de
 * pagar, asi que el control esta donde empieza la venta y no donde se
 * carga el dato.
 */
export function faltaParaVender(v: Vendedor): string[] {
  const falta: string[] = [];
  if (!v.razonSocial) falta.push("la razón social");
  if (!v.cuit) falta.push("el CUIT");
  if (!v.domicilio) falta.push("el domicilio");
  return falta;
}

export const puedeVender = (v: Vendedor) => v.activo && faltaParaVender(v).length === 0;

/**
 * Los titulares que todavia no tienen ficha, para el desplegable del alta.
 *
 * Son los 121 del padron mas el distrito. No se ofrecen los que ya estan
 * cargados: dos fichas del mismo club serian dos vendedores distintos
 * para el comprador, y la base lo rechaza igual porque `titular` es
 * unico.
 */
export async function titularesLibres(): Promise<
  { titular: CadenaTitular; nombre: string }[]
> {
  const tomados = new Set(
    (await prisma.tiendaVendedor.findMany({ select: { titular: true } })).map(
      (v) => v.titular
    )
  );

  const todos = [
    { titular: TITULAR_DISTRITO, nombre: nombreDeTitular(TITULAR_DISTRITO) },
    ...DISTRICT_CLUBS.map((club) => ({
      titular: titularDeClub(club),
      nombre: club,
    })),
  ];
  return todos.filter((t) => !tomados.has(t.titular));
}

/**
 * Si ese titular puede llegar a vender en la tienda.
 *
 * Una campaña no: vende numeros de rifa, no productos. Se chequea al dar
 * de alta porque el alta es el unico lugar donde entra un titular escrito
 * a mano.
 */
export function titularDeTienda(titular: string): boolean {
  const leido = leerTitular(titular);
  return leido?.tipo === "club" || leido?.tipo === "distrito";
}
