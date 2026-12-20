import { redirect } from "next/navigation";

/*
 * La tienda ya no tiene pantalla propia: vive adentro de Rotashop, al
 * lado de las subastas. Esta ruta queda como redireccion y no borrada
 * porque es a donde apuntan los links que ya estan escritos —el
 * comprobante de un pedido, las condiciones de compra— y porque
 * /tienda/<slug> sigue siendo la ficha de cada producto.
 */
export default function TiendaPage() {
  redirect("/rotashop");
}
