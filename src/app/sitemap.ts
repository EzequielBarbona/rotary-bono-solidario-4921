import type { MetadataRoute } from "next";
import { campanias } from "@/lib/campanias-base";
import { eventosPublicados } from "@/lib/calendario";
import { siteOrigin } from "@/lib/config";
import { seccionesQueVeo } from "@/lib/secciones";
import { productosPublicados } from "@/lib/tienda-publica";

// Sale de lo que esta publicado y de las secciones abiertas en el momento
// en que el buscador pregunta.
export const dynamic = "force-dynamic";

/*
 * El mapa para los buscadores. El que lo pide no tiene cuenta, asi que
 * `seccionesQueVeo()` deja afuera sola a cualquier seccion reservada.
 *
 * Las secciones que todavia no tienen contenido no van: mandar a alguien
 * desde Google a un "en preparacion" es la peor primera impresion.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const veo = await seccionesQueVeo();
  const rutas = ["/", "/instalar", "/terminos", "/privacidad"];

  if (veo.has("rotary")) rutas.push("/rotary", "/rotary/comite");
  if (veo.has("informativo")) rutas.push("/informativo");
  if (veo.has("rifas")) {
    rutas.push("/bonos");
    for (const c of await campanias()) if (c.publicada) rutas.push(c.ruta);
  }
  if (veo.has("tienda") || veo.has("subastas")) rutas.push("/rotashop");
  if (veo.has("tienda")) {
    for (const p of await productosPublicados()) rutas.push(`/tienda/${p.slug}`);
  }
  if (veo.has("calendario")) {
    rutas.push("/calendario");
    for (const e of await eventosPublicados()) rutas.push(`/calendario/${e.slug}`);
  }

  return rutas.map((ruta) => ({ url: `${siteOrigin()}${ruta === "/" ? "" : ruta}` }));
}
