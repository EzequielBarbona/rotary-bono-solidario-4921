import { redirect } from "next/navigation";

/*
 * Las subastas tampoco tienen pantalla propia: se ven en Rotashop junto
 * con lo que venden los clubes. Separadas, el que buscaba algo para
 * comprar no entraba nunca. La ficha de cada subasta sigue en
 * /subastas/<slug>.
 */
export default function SubastasPage() {
  redirect("/rotashop");
}
