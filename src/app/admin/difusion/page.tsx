import { redirect } from "next/navigation";

/*
 * La difusion paso a ser una solapa del panel de socios. El link viejo
 * esta en el historial y en algun favorito del que lo usa todos los
 * dias: redirige en vez de dar 404, igual que /tienda y /subastas con
 * Rotashop.
 */
export default function DifusionMudada() {
  redirect("/admin/socios/difusion");
}
