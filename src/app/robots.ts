import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/config";

/*
 * Lo que se le pide a los buscadores. Los comprobantes no estan aca: a
 * esos se les pone `noindex` en la pagina, que es lo que de verdad los
 * saca de Google. Una URL prohibida aca igual puede aparecer listada.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] },
    sitemap: `${siteOrigin()}/sitemap.xml`,
  };
}
