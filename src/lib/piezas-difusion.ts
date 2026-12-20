/**
 * Que se le manda a un club por WhatsApp.
 *
 * Hasta ahora habia una sola cosa para mandar y estaba escrita adentro
 * del boton: el texto del Bono Solidario, con el link del club y su
 * volante. El distrito manda mas que eso —el Rotashop, un evento del
 * calendario, el Informativo del mes— y cada vez que apareciera algo
 * nuevo habria que volver a tocar el componente.
 *
 * Una pieza es eso: lo que se manda. Trae su propio texto y su link, y
 * la pantalla elige cual arriba de todo. El mensaje se arma siempre
 * igual: saludo, de que se trata, el link, el volante si tiene, y el
 * cierre.
 *
 * Sin Prisma a proposito: el boton de WhatsApp es un componente de
 * cliente, que es la trampa que ya costo un build. Las piezas las arma
 * el servidor (`lib/piezas.ts`) y bajan como datos.
 */

export type TipoDePieza = "bono" | "rotashop" | "evento" | "informativo";

export type PiezaDifusion = {
  /** Unico entre todas las piezas: "bono:camiseta-solidaria", "rotashop". */
  id: string;
  tipo: TipoDePieza;
  /** Como se llama en el selector. */
  nombre: string;
  /** Una linea abajo del nombre, para no mandar la que no es. */
  detalle: string;
  /** Como se presenta el mensaje: "por el Bono Solidario". */
  presenta: string;
  /** El parrafo que cuenta de que se trata. */
  cuerpo: string;
  /** Que es el link, dicho en una linea. */
  comoEsElLink: string;
  /** El link, relativo al sitio. Con `porClub`, el que vale es el del club. */
  enlace: string;
  /** Volante imprimible, relativo, o null si la pieza no tiene. */
  volante: string | null;
  /**
   * Si el link y el volante son propios de cada club.
   *
   * Solo los bonos: la venta se le acredita al club por el link, que es
   * justamente de lo que se trata la copa. Lo demas es del distrito y el
   * link es el mismo para los 119.
   */
  porClub: boolean;
};

export function mensajeDeDifusion({
  pieza,
  saludo,
  club,
  bonos,
  enlaceDelClub,
  volanteDelClub,
  origen,
}: {
  pieza: PiezaDifusion;
  /** El nombre de pila de la persona a la que se le escribe. */
  saludo: string;
  club: string;
  /** Bonos que lleva vendidos el club, para la pieza de bonos. */
  bonos: number;
  enlaceDelClub: string;
  volanteDelClub: string;
  origen: string;
}): string {
  const url = (ruta: string) => `${origen}${ruta}`;
  const enlace = pieza.porClub ? enlaceDelClub : pieza.enlace;
  const volante = pieza.porClub ? volanteDelClub : pieza.volante;

  /*
   * El de bonos sigue siendo el de siempre, palabra por palabra: es el
   * que se mando a los 119 clubes y el que funciona. El mensaje cambia
   * segun como venga vendiendo el club, porque felicitar a quien vende y
   * arrancar de cero con quien no es lo mismo.
   */
  const cuerpo =
    pieza.tipo === "bono"
      ? bonos > 0
        ? `El club ${club} ya lleva ${bonos} bono${bonos === 1 ? "" : "s"} vendido${bonos === 1 ? "" : "s"}. ¡Gracias! Te pasamos el material para que puedan sumar más.`
        : `Te pasamos el material para que ${club} pueda sumarse a la venta.`
      : pieza.cuerpo;

  const lineas = [
    `Hola ${saludo}, te escribimos del Distrito 4921 ${pieza.presenta}.`,
    "",
    cuerpo,
    "",
    pieza.comoEsElLink,
    url(enlace),
  ];

  if (volante) {
    lineas.push(
      "",
      pieza.porClub
        ? "Y este es un volante para imprimir y pegar donde quieran. Trae el código QR del link del club, así el que lo escanea compra y les suma:"
        : "Y este es el volante para imprimir o reenviar:",
      url(volante)
    );
  }

  lineas.push("", "Cualquier cosa que necesiten, escribinos. ¡Gracias!");
  return lineas.join("\n");
}
