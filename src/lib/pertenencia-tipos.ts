/*
 * Quien es cada persona dentro de la familia rotaria, sin tocar la base.
 *
 * Son tres datos sueltos y no una categoria unica —rama, vinculo y
 * estado— porque se mueven por separado: se puede ser aspirante de
 * Rotaract hoy y socio en marzo sin cambiar de rama, y se puede declarar
 * algo hoy y que lo confirmen la semana que viene sin cambiar lo
 * declarado. Una sola lista de "tipos de usuario" obligaria a inventar
 * "rotaractiano aspirante sin verificar" y las otras once combinaciones.
 *
 * Sin Prisma a proposito: esto lo lee el formulario de registro, que es
 * un componente de cliente, y es la trampa que ya nos costo un build.
 */

export const RAMAS = [
  {
    id: "ROTARY",
    nombre: "Rotary",
    /** Como se llama a la persona, que es lo que va en las pantallas. */
    persona: "rotario",
    detalle: "Socio de un Rotary Club del distrito.",
  },
  {
    id: "ROTARACT",
    nombre: "Rotaract",
    persona: "rotaractiano",
    detalle: "Socio de un club Rotaract (de 18 años en adelante).",
  },
  {
    id: "INTERACT",
    nombre: "Interact",
    persona: "interactiano",
    detalle: "Socio de un club Interact (de 12 a 18 años).",
  },
] as const;

export type Rama = (typeof RAMAS)[number]["id"];

export const esRama = (texto: string): texto is Rama =>
  RAMAS.some((r) => r.id === texto);

export const rama = (id: Rama) => RAMAS.find((r) => r.id === id) ?? RAMAS[0];

export const nombreDeRama = (id: Rama): string => rama(id).nombre;

export const VINCULOS = [
  {
    id: "SOCIO",
    etiqueta: "Socio",
    detalle: "Ya pertenece al club.",
  },
  {
    id: "ASPIRANTE",
    etiqueta: "Aspirante",
    /*
     * El aspirante existe porque el que esta por entrar a un club ya
     * participa de casi todo, y dejarlo como "no pertenece" lo deja
     * afuera justo de lo que tiene que ver para decidir si se suma.
     */
    detalle: "Está en camino a asociarse, todavía no es socio.",
  },
] as const;

export type Vinculo = (typeof VINCULOS)[number]["id"];

export const esVinculo = (texto: string): texto is Vinculo =>
  VINCULOS.some((v) => v.id === texto);

export type EstadoVinculo = "SIN_DECLARAR" | "DECLARADO" | "VERIFICADO" | "RECHAZADO";

/** Lo que la persona ve de su propio estado, en una linea. */
export const ESTADOS: Record<EstadoVinculo, { etiqueta: string; detalle: string }> = {
  SIN_DECLARAR: {
    etiqueta: "Sin declarar",
    detalle: "Todavía no dijiste si pertenecés a Rotary, Rotaract o Interact.",
  },
  DECLARADO: {
    etiqueta: "A confirmar",
    detalle:
      "Lo anotamos. Falta que alguien de tu club o del distrito lo confirme; mientras tanto podés usar el sitio igual.",
  },
  VERIFICADO: { etiqueta: "Confirmado", detalle: "Tu pertenencia está confirmada." },
  RECHAZADO: {
    etiqueta: "No confirmado",
    detalle:
      "No pudimos confirmar lo que declaraste. Si es un error, escribinos y lo revisamos.",
  },
};

/** Lo minimo que define a una persona para decidir que ve. */
export type Pertenencia = {
  rama: Rama | null;
  vinculo: Vinculo | null;
  club: string | null;
  estado: EstadoVinculo;
};

/**
 * Si pertenece a la institucion **y alguien lo confirmo**.
 *
 * Es la unica puerta de lo que es solo para socios. Declararse no
 * alcanza: si alcanzara, no habria nada reservado, porque cualquiera
 * elige "Rotary" en un desplegable.
 */
export const esMiembro = (p: Pertenencia): boolean =>
  p.rama !== null && p.estado === "VERIFICADO";

/**
 * Si ademas es socio y no aspirante.
 *
 * Para lo que de verdad es de socios —la revista con los numeros de
 * donaciones, el padron del club—. El aspirante entra a lo de su rama,
 * no a esto.
 */
export const esSocio = (p: Pertenencia): boolean =>
  esMiembro(p) && p.vinculo === "SOCIO";

/** "Rotaractiano aspirante del Rotaract Club de Neuquén", para una pantalla. */
export function comoSePresenta(p: Pertenencia): string {
  if (!p.rama) return "No pertenece a la institución";
  const r = rama(p.rama);
  const quien = p.vinculo === "ASPIRANTE" ? `aspirante a ${r.nombre}` : r.persona;
  const texto = p.club ? `${quien} · ${p.club}` : quien;
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/**
 * El valor que va en la cookie del tema y en `data-rama`.
 *
 * Solo las verificadas pintan: si el color saliera de lo declarado,
 * cambiar el color de la pagina seria elegir una opcion en un
 * desplegable, y el color dejaria de querer decir nada.
 */
export const temaDe = (p: Pertenencia): string =>
  esMiembro(p) ? rama(p.rama!).id.toLowerCase() : "publico";
