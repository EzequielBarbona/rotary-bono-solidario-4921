import { cookies } from "next/headers";
import { SLUGS } from "@/lib/campanias";
import type { Actor } from "@/lib/auditoria";
import {
  alcanceDe,
  TODOS_LOS_PERMISOS,
  type Permiso,
  type TipoAlcance,
} from "@/lib/permisos";
import { leerTitular } from "@/lib/titular";
import {
  COOKIE_SESION,
  igualesEnTiempoConstante,
  sesionDelToken,
} from "@/lib/sesion-usuario";

/*
 * Quien entro al panel y que puede hacer.
 *
 * Hasta noviembre de 2026 la clave *era* la identidad: una clave maestra
 * y una por campaña, en variables de entorno. Con cinco voluntarios y una
 * rifa eso alcanzaba y evitaba mantener usuarios. Dejo de alcanzar cuando
 * el sitio empezo a ser el del distrito y no el de un sorteo: con una
 * clave compartida no se puede saber quien confirmo un pago, se la tiene
 * que cambiar todo el mundo cuando se va uno, y rotarla pide un deploy.
 *
 * Ahora hay dos maneras de estar adentro, y las dos salen de aca:
 *
 * 1. **Una cuenta**, con usuario y clave, y una lista de permisos. Es lo
 *    normal.
 * 2. **La llave de emergencia** (`ADMIN_SECRET`), que no es una persona
 *    sino una variable de entorno. Existe porque tiene que haber una
 *    forma de entrar cuando todavia no se dio de alta a nadie, y otra el
 *    dia que la tabla de usuarios quede mal. Tiene todos los permisos y
 *    **su uso se anota en la auditoria** como lo que es: "llave de
 *    emergencia", sin nombre de persona. Cuando todos tengan cuenta se
 *    puede borrar la variable y deja de funcionar.
 *
 * Las claves por campaña (`ADMIN_SECRET_<SLUG>`) siguen abriendo mientras
 * dure la transicion, con los permisos de ventas de su campaña y nada
 * mas. No se borraron de golpe a proposito: la camiseta se sortea el 19
 * de diciembre y quedarse afuera del panel en medio de un sorteo es peor
 * que convivir unas semanas con dos sistemas.
 *
 * El alcance se escribe "tipo:valor" —"campania:camiseta-solidaria"— o
 * "*" para todo el distrito. Ver src/lib/permisos.ts.
 */

/** La cookie vieja, la que guardaba la clave en texto plano. */
export const ADMIN_COOKIE_NAME = "admin_session";

/** El alcance sin acotar. */
export const TODO = "*";

export const armarAlcance = (tipo: TipoAlcance, valor: string) => `${tipo}:${valor}`;

export type Concesion = { permiso: Permiso; alcance: string };

export type SesionAdmin = {
  /**
   * La campaña que puede ver, o null si no esta acotada a una sola.
   *
   * Sigue existiendo porque lo usan las pantallas para saber que compras
   * mostrar y `filtroDeCampania()` para filtrar toda consulta. Lo que
   * cambio es de donde sale: antes era "con que clave entro", ahora se
   * deduce de los permisos.
   */
  campania: string | null;
  /** Quien es, para el registro de acciones. */
  actor: Actor;
  /** De donde salio esta sesion. */
  origen: "cuenta" | "llave-maestra" | "llave-campania";
  /** Los permisos con su alcance, ya resueltos. */
  permisos: Concesion[];
  /** La sesion en la base, cuando entro con una cuenta. */
  sesionId?: number;
  usuarioId?: number;
  /** Si tiene que cambiar la clave antes de poder hacer cualquier cosa. */
  debeCambiarClave: boolean;
};

/**
 * La variable de entorno con la clave de una campaña:
 * "camiseta-solidaria" -> ADMIN_SECRET_CAMISETA_SOLIDARIA.
 */
const variableDe = (slug: string) =>
  `ADMIN_SECRET_${slug.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;

/** Los permisos que da una clave de campaña: su campaña, y solo ventas. */
const permisosDeCampania = (slug: string): Concesion[] =>
  (
    [
      "ventas.ver",
      "ventas.comprobante",
      "ventas.confirmar",
      "ventas.cancelar",
      "ventas.avisar",
      "ventas.exportar",
    ] as Permiso[]
  ).map((permiso) => ({ permiso, alcance: armarAlcance("campania", slug) }));

/** Todos los permisos sin acotar: lo que tiene la llave de emergencia. */
const permisosDeTodo = (): Concesion[] =>
  TODOS_LOS_PERMISOS.map((permiso) => ({ permiso, alcance: TODO }));

/**
 * Que sesion abre una de las claves viejas, o null.
 *
 * La comparacion es de tiempo constante: con `===` se podria ir sacando
 * la clave de a un caracter midiendo cuanto tarda en contestar. Es una
 * diferencia de microsegundos, pero el panel esta publicado en internet y
 * el arreglo no cuesta nada.
 */
export function sesionDeClave(clave: string | null | undefined): SesionAdmin | null {
  if (!clave) return null;

  const maestra = process.env.ADMIN_SECRET;
  if (maestra && igualesEnTiempoConstante(clave, maestra)) {
    return {
      campania: null,
      // Sin nombre de persona: el registro no tiene que atribuirle a
      // nadie lo que hizo una variable de entorno.
      actor: { usuarioId: null, nombre: "llave de emergencia" },
      origen: "llave-maestra",
      permisos: permisosDeTodo(),
      debeCambiarClave: false,
    };
  }

  for (const slug of SLUGS) {
    const esperada = process.env[variableDe(slug)];
    if (esperada && igualesEnTiempoConstante(clave, esperada)) {
      return {
        campania: slug,
        actor: { usuarioId: null, nombre: `clave de ${slug}` },
        origen: "llave-campania",
        permisos: permisosDeCampania(slug),
        debeCambiarClave: false,
      };
    }
  }

  return null;
}

/**
 * A que campaña queda acotada una lista de permisos.
 *
 * Devuelve null cuando no esta acotada a una sola: puede ser porque tiene
 * permisos sin acotar o porque los tiene sobre dos campañas distintas. En
 * los dos casos la respuesta correcta es "mas de una", que es lo que
 * null significa aca.
 */
function campaniaDeLosPermisos(permisos: Concesion[]): string | null {
  const vistas = new Set<string>();
  for (const concesion of permisos) {
    if (alcanceDe(concesion.permiso) !== "campania") continue;
    if (concesion.alcance === TODO) return null;
    const [tipo, valor] = concesion.alcance.split(":");
    if (tipo === "campania" && valor) vistas.add(valor);
  }
  return vistas.size === 1 ? [...vistas][0] : null;
}

/** La sesion de una cuenta, a partir del token de la cookie. */
async function sesionDeToken(token: string | undefined): Promise<SesionAdmin | null> {
  const dato = await sesionDelToken(token);
  if (!dato) return null;

  return {
    campania: campaniaDeLosPermisos(dato.permisos),
    actor: { usuarioId: dato.usuarioId, nombre: dato.nombre },
    origen: "cuenta",
    permisos: dato.permisos,
    sesionId: dato.sesionId,
    usuarioId: dato.usuarioId,
    debeCambiarClave: dato.debeCambiarClave,
  };
}

/**
 * La sesion abierta en el navegador, si hay alguna.
 *
 * Primero la cuenta y despues la llave vieja: mientras convivan los dos
 * sistemas, el que tiene cuenta entra como el mismo.
 */
export async function sesionActiva(): Promise<SesionAdmin | null> {
  const galletas = await cookies();
  const porCuenta = await sesionDeToken(galletas.get(COOKIE_SESION)?.value);
  if (porCuenta) return porCuenta;
  return sesionDeClave(galletas.get(ADMIN_COOKIE_NAME)?.value);
}

/**
 * La sesion **de una persona con cuenta**, si hay alguna.
 *
 * No es lo mismo que `sesionActiva()`, y la diferencia costo caro: las
 * llaves viejas abren el panel pero **no son la cuenta de nadie**. Su
 * sesion viene con `usuarioId` en null, sin correo, sin perfil y sin la
 * cookie de apariencia.
 *
 * Preguntar `sesionActiva()` donde hace falta una persona deja la puerta
 * girando sobre si misma. Pasaba de verdad, y es lo que vivio el que tenia
 * la cookie de la clave del panel de antes de que existieran las cuentas:
 *
 *   - el boton flotante sale de la cookie de apariencia, que esa llave no
 *     escribe nunca, asi que decia "Entrar";
 *   - /entrar preguntaba `sesionActiva()`, encontraba la llave y lo
 *     mandaba de vuelta a la pantalla de la que venia;
 *   - y /mi-cuenta, que pide `usuarioId`, lo mandaba a /entrar.
 *
 * O sea: apretar "Entrar" lo devolvia al mismo lugar —"aprieto el boton
 * entrar y no me lleva a ningun lado"— y entrar a /mi-cuenta era un rebote
 * infinito entre las dos pantallas. Nunca llegaba a ver un formulario, asi
 * que **en el servidor no quedaba ni el intento**: la auditoria no tenia
 * una sola linea suya y por eso no se encontraba mirando los registros.
 *
 * Las pantallas que preguntan "¿ya entraste?" para no mostrar la puerta
 * usan esta. Las de /admin siguen con `sesionActiva()`: ahi la llave tiene
 * que seguir abriendo, que es para lo que esta.
 */
export async function sesionDeCuenta(): Promise<SesionAdmin | null> {
  const sesion = await sesionActiva();
  return sesion?.usuarioId ? sesion : null;
}

/**
 * La sesion de un pedido a la API, **sin mirar si la clave es provisoria**.
 *
 * La cabecera `x-admin-secret` sigue andando para los scripts del
 * subcomite, que corren desde una terminal y no tienen navegador donde
 * guardar una cookie.
 *
 * Casi ninguna ruta quiere esta: quiere `sesionUsableDePedido`. Esta es
 * solo para las dos cosas que si se pueden hacer con una clave provisoria
 * —cambiarla y salir del panel—, porque si pasaran por la otra no habria
 * forma de cumplir el cambio obligatorio.
 */
export async function sesionDePedido(request: Request): Promise<SesionAdmin | null> {
  const porCabecera = sesionDeClave(request.headers.get("x-admin-secret"));
  if (porCabecera) return porCabecera;
  return sesionActiva();
}

/**
 * La sesion de un pedido, ya descartada si la clave sigue siendo
 * provisoria.
 *
 * Es la que va en cualquier ruta que haga algo. Existe aparte porque la
 * primera version de esto chequeaba la clave provisoria solo adentro de
 * `sesionConPermiso`, y las rutas que resuelven el permiso por su cuenta
 * —confirmar un pago, cancelar, ver un comprobante— llamaban a
 * `sesionDePedido` y se saltaban el control: con la clave que te dictaron
 * por telefono se podia confirmar un pago. Lo encontro la prueba del
 * panel, no una lectura del codigo.
 */
export async function sesionUsableDePedido(
  request: Request
): Promise<SesionAdmin | null> {
  const sesion = await sesionDePedido(request);
  if (!sesion || sesion.debeCambiarClave) return null;
  return sesion;
}

/**
 * Si esa sesion tiene ese permiso, opcionalmente sobre algo concreto.
 *
 * `sobre` es el valor del alcance —el slug de la campaña, el nombre del
 * club—, no el alcance armado: quien chequea no tiene que saber como se
 * escribe por dentro. Sin `sobre`, la pregunta es "¿lo tiene en algun
 * lado?", que es lo que necesita una pantalla para decidir si dibuja una
 * seccion.
 *
 * Un permiso que no admite alcance (importar el padron, administrar
 * usuarios) solo se cumple con una concesion sin acotar: si alguien tiene
 * guardado "socios.importar" con alcance de un club, eso no quiere decir
 * nada y no habilita nada.
 */
export function puede(sesion: SesionAdmin, permiso: Permiso, sobre?: string): boolean {
  const tipo = alcanceDe(permiso);

  for (const concesion of sesion.permisos) {
    if (concesion.permiso !== permiso) continue;
    if (concesion.alcance === TODO) return true;
    if (!tipo) continue;
    if (sobre === undefined) return true;
    if (concesion.alcance === armarAlcance(tipo, sobre)) return true;
  }
  return false;
}

/**
 * Si tiene ese permiso **sin acotar a nada**.
 *
 * Es la pregunta que corresponde cuando la pantalla o la ruta devuelve el
 * distrito entero: el padron completo, el reporte de todos los clubes. La
 * diferencia con `puede()` sin `sobre` es justo la que importa: ese
 * contesta "¿en algun lado?" y le alcanza una concesion sobre un solo
 * club, y con eso no se puede entregar la lista de los 119.
 */
export const puedeSinAcotar = (sesion: SesionAdmin, permiso: Permiso) =>
  sesion.permisos.some((c) => c.permiso === permiso && c.alcance === TODO);

/**
 * Si puede hacer eso sobre lo que vende un titular de la tienda.
 *
 * Los permisos de la tienda estan acotados a un club, porque el que vende
 * casi siempre es un club. Pero el distrito tambien puede vender, y
 * "distrito" no es un club: no hay valor de alcance que lo nombre. En vez
 * de inventar un tercer tipo de alcance —que habria que agregar al editor
 * de permisos y a las concesiones ya guardadas— lo que vende el distrito
 * lo toca solo quien tiene el permiso **sin acotar**. Es la regla que ya
 * se cumple en la practica: quien coordina la tienda del distrito tiene el
 * permiso sobre todos los clubes de todas formas.
 *
 * Una campaña no vende en la tienda (vende numeros de rifa), asi que un
 * titular de campaña nunca da true: si aparece uno aca es un error de
 * programacion, y negarlo es mas seguro que adivinar.
 */
export function puedeSobreTitular(
  sesion: SesionAdmin,
  permiso: Permiso,
  titular: string
): boolean {
  const leido = leerTitular(titular);
  if (!leido) return false;
  if (leido.tipo === "club") return puede(sesion, permiso, leido.valor);
  if (leido.tipo === "distrito") return puedeSinAcotar(sesion, permiso);
  return false;
}

/** Los valores sobre los que tiene ese permiso, o "todo" si no esta acotado. */
export function alcancesDe(
  sesion: SesionAdmin,
  permiso: Permiso
): { todo: boolean; valores: string[] } {
  const tipo = alcanceDe(permiso);
  const valores: string[] = [];

  for (const concesion of sesion.permisos) {
    if (concesion.permiso !== permiso) continue;
    if (concesion.alcance === TODO) return { todo: true, valores: [] };
    if (!tipo) continue;
    const [suTipo, valor] = concesion.alcance.split(":");
    if (suTipo === tipo && valor) valores.push(valor);
  }
  return { todo: false, valores };
}

/**
 * La sesion de un pedido, solo si tiene ese permiso.
 *
 * Es la forma corta que usan las rutas de la API: una linea que trae la
 * sesion y corta si no corresponde, en vez de tres. Devuelve null en los
 * dos casos —sin sesion y sin permiso— porque la ruta contesta lo mismo:
 * no hay nada que distinguir para el que esta afuera.
 */
export async function sesionConPermiso(
  request: Request,
  permiso: Permiso,
  sobre?: string
): Promise<SesionAdmin | null> {
  // La clave provisoria la descarta sesionUsableDePedido: la regla vive en
  // un solo lugar para que no vuelva a quedar una ruta por fuera.
  const sesion = await sesionUsableDePedido(request);
  if (!sesion) return null;
  return puede(sesion, permiso, sobre) ? sesion : null;
}

/**
 * La sesion de un pedido, solo si tiene ese permiso sin acotar.
 *
 * Para las rutas que contestan sobre todo el distrito y no sobre una
 * cosa: el padron completo, el reporte de los 119 clubes, el ranking.
 */
export async function sesionConPermisoSinAcotar(
  request: Request,
  permiso: Permiso
): Promise<SesionAdmin | null> {
  const sesion = await sesionUsableDePedido(request);
  if (!sesion) return null;
  return puedeSinAcotar(sesion, permiso) ? sesion : null;
}

/**
 * Si puede ver las compras de esa campaña.
 *
 * Se mantiene el nombre porque lo usan las rutas de ordenes, pero ahora
 * pregunta por el permiso y no por con que clave entro.
 */
export const puedeVer = (sesion: SesionAdmin, slug: string) =>
  puede(sesion, "ventas.ver", slug);

/**
 * Si no esta acotada a una sola campaña.
 *
 * **No sirve para decidir acceso.** Lo que habilita cada seccion es su
 * permiso: `puede(sesion, "socios.ver")` para el padron,
 * `puede(sesion, "difusion.ver")` para la difusion. Esto contesta otra
 * cosa: si el panel le ofrece elegir entre campañas o le muestra una
 * sola. Antes era lo mismo porque la clave maestra era la unica que veia
 * todo; con permisos finos son dos preguntas distintas y confundirlas
 * seria darle el padron del distrito a quien solo tiene el Informativo.
 */
export const esMaestra = (sesion: SesionAdmin) => sesion.campania === null;

/**
 * El filtro de campaña de una sesion, para pegar en cualquier `where`.
 *
 * Que salga de una sola funcion es lo que evita la consulta olvidada que
 * deja ver las compras de la otra campaña.
 */
export const filtroDeCampania = (sesion: SesionAdmin) =>
  sesion.campania ? { campania: sesion.campania } : {};

/**
 * La sesion de un pedido, solo si puede administrar usuarios.
 *
 * Reemplaza a `sesionMaestraDePedido`, que preguntaba "entro con la clave
 * maestra" y se usaba para cosas muy distintas entre si: el padron, la
 * difusion, el ranking. Cada una de esas ahora pide su propio permiso con
 * `sesionConPermiso`.
 */
export const sesionAdministradoraDePedido = (request: Request) =>
  sesionConPermiso(request, "usuarios.administrar");
