import { dibujarTarjetaDeCampania } from "@/lib/tarjeta-campania";
import { POLIOPLUS } from "@/lib/campanias";
import { campaniaDe } from "@/lib/campanias-base";

/*
 * Tarjeta que muestran WhatsApp, Facebook e Instagram cuando alguien pega
 * el link de una rifa cargada desde el panel.
 *
 * Sin este archivo heredaria la tarjeta de la raiz, que es la del
 * PolioPlus: el link de la rifa de un club saldria con el logo de End
 * Polio y un cartel de "La venta cerró". Y WhatsApp guarda la vista
 * previa por URL en el telefono del que la manda, asi que una tarjeta
 * equivocada que empieza a circular no se corrige mas.
 *
 * La dibuja la misma funcion que las otras dos campañas: le entra un
 * `Campania` y no le importa de donde vino.
 */

export const alt = "Bono solidario del Distrito Rotary 4921";
export const size = { width: 1200, height: 1200 };
export const contentType = "image/png";

// Lo que dice depende de si la venta sigue abierta: se dibuja en cada
// pedido y no una vez al desplegar.
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Image({ params }: { params: Promise<{ campania: string }> }) {
  const { campania: slug } = await params;
  /*
   * Si el slug no existe se dibuja la del PolioPlus y no un error: esto
   * lo pide un robot de WhatsApp, y una imagen que falla deja el link sin
   * vista previa, que se ve igual que un link roto.
   */
  const campania = (await campaniaDe(slug)) ?? POLIOPLUS;
  return dibujarTarjetaDeCampania(campania, {
    ancho: size.width,
    alto: size.height,
  });
}
