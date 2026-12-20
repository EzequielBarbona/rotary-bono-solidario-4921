import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DISTRICT_CLUBS } from "@/lib/clubs";
import { ENVIO_FIJO, getNumero } from "@/lib/settings";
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
  cbu: true,
  alias: true,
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
/*
 * Pide lo que lee y no la fila entera: la pantalla publica de la tienda
 * trae del vendedor solo lo que muestra, y con `Vendedor` entero no
 * compilaria sin arrastrar el `creadoPor` y las fechas a una consulta que
 * no los necesita.
 */
export type DatosQueFaltan = Pick<Vendedor, "razonSocial" | "cuit" | "domicilio">;

export function faltaParaVender(v: DatosQueFaltan): string[] {
  const falta: string[] = [];
  if (!v.razonSocial) falta.push("la razón social");
  if (!v.cuit) falta.push("el CUIT");
  if (!v.domicilio) falta.push("el domicilio");
  return falta;
}

export const puedeVender = (v: DatosQueFaltan & { activo: boolean }) =>
  v.activo && faltaParaVender(v).length === 0;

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
 * Una campaña no: vende numeros de bono, no productos. Se chequea al dar
 * de alta porque el alta es el unico lugar donde entra un titular escrito
 * a mano.
 */
export function titularDeTienda(titular: string): boolean {
  const leido = leerTitular(titular);
  return leido?.tipo === "club" || leido?.tipo === "distrito";
}

/* ------------------------------------------------------------------ *
 *                             Los productos                           *
 * ------------------------------------------------------------------ */

/*
 * El nombre de la variante de un producto que no tiene nada que elegir.
 *
 * Las variantes existen siempre en la base, aunque el formulario no las
 * pregunte: el stock, la reserva y lo que se cobra viven en la variante,
 * asi que si un producto simple no tuviera ninguna habria dos caminos
 * para todo —uno con variante y otro sin— y el del carrito es el que no
 * puede equivocarse. Lo que decide el panel es cuanto de eso se muestra:
 * un producto simple pide un solo numero de stock y nadie se entera de
 * que debajo hay una fila llamada "Único".
 */
export const VARIANTE_UNICA = "Único";

export const CAMPOS_PRODUCTO = {
  id: true,
  slug: true,
  titular: true,
  nombre: true,
  descripcion: true,
  precioArs: true,
  estado: true,
  aceptaDescuentos: true,
  esFisico: true,
  pesoGramos: true,
  largoCm: true,
  anchoCm: true,
  altoCm: true,
  localidadOrigen: true,
  provinciaOrigen: true,
  codigoPostalOrigen: true,
  aceptaEnvio: true,
  aceptaRetiroEnEventos: true,
  aceptaRetiroAcordado: true,
  detalleRetiro: true,
  envioFijoArs: true,
  envioGratisDesdeArs: true,
  creadoPor: true,
  creadoAt: true,
  editadoPor: true,
  editadoAt: true,
  fotos: {
    select: { id: true, url: true, alt: true, orden: true },
    orderBy: { orden: "asc" },
  },
  variantes: {
    select: {
      id: true,
      nombre: true,
      codigo: true,
      stock: true,
      reservado: true,
      precioArs: true,
      pesoGramos: true,
      orden: true,
      activa: true,
    },
    orderBy: { orden: "asc" },
  },
  eventos: { select: { eventoId: true } },
} satisfies Prisma.ProductoSelect;

export type Producto = Prisma.ProductoGetPayload<{ select: typeof CAMPOS_PRODUCTO }>;
export type Variante = Producto["variantes"][number];

/** Lo que se puede vender hoy: lo reservado es de alguien que esta pagando. */
export const disponible = (v: Pick<Variante, "stock" | "reservado">) =>
  Math.max(0, v.stock - v.reservado);

export const stockDe = (p: Producto) =>
  p.variantes.filter((v) => v.activa).reduce((suma, v) => suma + disponible(v), 0);

/** Si el panel lo muestra sin la tabla de variantes. */
export const esSimple = (p: Producto) =>
  p.variantes.length === 1 && p.variantes[0].nombre === VARIANTE_UNICA;

/**
 * Los productos que esta persona puede tocar.
 *
 * `titulares` en null quiere decir todos: es quien coordina la tienda
 * desde el distrito. Un club recibe solo los suyos, y no por prolijidad
 * de la pantalla: la lista trae stock y pedidos de cada producto.
 */
export async function productosDelPanel(titulares: string[] | null): Promise<Producto[]> {
  return prisma.producto.findMany({
    where: titulares ? { titular: { in: titulares } } : undefined,
    select: CAMPOS_PRODUCTO,
    orderBy: [{ estado: "asc" }, { nombre: "asc" }],
  });
}

/**
 * Lo que le falta a un producto para poder publicarse.
 *
 * La foto no esta en la lista a proposito: un producto sin foto se vende
 * mal, pero se vende. Lo que si traba es lo que deja al comprador sin
 * saber a quien le compra o sin forma de recibir lo que pago.
 */
export function faltaParaPublicar(p: Producto, v: Vendedor | null): string[] {
  const falta: string[] = [];
  if (!v) falta.push("el club no está cargado como vendedor");
  else if (!v.activo) falta.push("el club no está vendiendo");
  else {
    const suyo = faltaParaVender(v);
    if (suyo.length > 0) falta.push(`al club le falta cargar ${suyo.join(", ")}`);
  }
  if (p.precioArs <= 0) falta.push("falta el precio");
  if (p.esFisico && !p.aceptaEnvio && !p.aceptaRetiroEnEventos && !p.aceptaRetiroAcordado) {
    falta.push("falta decir cómo se entrega");
  }
  return falta;
}

export function slugDeProducto(nombre: string): string {
  const base = nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || "producto";
}

/**
 * Un slug que no este tomado. El del producto **no se recalcula al
 * editar**, por lo mismo que el del evento: es el link que alguien
 * reparte por WhatsApp.
 */
export async function slugLibreDeProducto(base: string, exceptoId?: number): Promise<string> {
  for (let intento = 1; intento < 50; intento++) {
    const candidato = intento === 1 ? base : `${base}-${intento}`;
    const tomado = await prisma.producto.findUnique({
      where: { slug: candidato },
      select: { id: true },
    });
    if (!tomado || tomado.id === exceptoId) return candidato;
  }
  return `${base}-${Date.now()}`;
}

/**
 * La tarifa de envio del distrito, o null si nadie la configuro.
 *
 * Se guarda en `Setting` y no en el codigo porque el correo aumenta mas
 * seguido de lo que se despliega este repositorio, y el que sabe cuanto
 * cobra no es quien programa.
 */
export async function tarifaBaseDeEnvio(): Promise<number | null> {
  const n = await getNumero(ENVIO_FIJO, -1);
  return n < 0 ? null : n;
}
