@AGENTS.md

# Bono Solidario · Distrito Rotary 4921

Sitio del Comité de La Fundación Rotaria del Distrito 4921 (Neuquén, Río
Negro, La Pampa y sur de Buenos Aires). Hace dos cosas: **vende bonos
solidarios** —elegir números, subir el comprobante de la transferencia,
que un admin confirme el pago— y **publica el Informativo** mensual del
comité.

- Producción: https://rotary-bono-solidario-4921.vercel.app
- Panel: `/admin` (entra con una clave, no con usuario)
- Repo: `EzequielBarbona/rotary-bono-solidario-4921` — **es público**

Lo usan rotarios voluntarios desde el celular, no gente técnica. Cuando
hay que elegir entre una pantalla prolija y una que se entienda sola, gana
la segunda.

## Cómo se trabaja acá

- **Todo en castellano**: nombres de archivos, variables, funciones,
  comentarios y mensajes de commit. Sin acentos en los commits ni en los
  identificadores; sí en lo que ve el usuario.
- **Los comentarios explican el *por qué*, no el *qué***. Si un comentario
  solo repite lo que dice la línea de abajo, no va. Los que están
  explican una decisión: por qué esa hora de cierre, por qué ese campo no
  se pregunta, qué se rompió la vez que se hizo al revés. Mantené ese
  tono.
- **Nada de datos personales en el repo**, que es público. El padrón de
  socios y los informes van en `/informes/`, que está en `.gitignore`.
  Tampoco claves: ni en el código, ni en los commits, ni en ejemplos.
- **Verificá en producción antes de decir que está hecho.** Vercel y el
  CDN mienten un rato: pedí la página con algo pegado atrás
  (`?v=123`) y buscá el texto nuevo.

## Arrancar en una máquina nueva

Los pasos están en `README.md`. En resumen:

```powershell
npm install
npx vercel link
npx vercel env pull .env.local
npx prisma generate
npm run dev
```

`.env.local` trae las credenciales reales de Neon y las claves del panel
desde Vercel: no se arman a mano y no se suben. `.env.example` tiene la
lista de variables con su explicación.

En Windows, `npx` puede estar bloqueado por la política de ejecución de
PowerShell. Si pasa, llamá al binario directo:
`node .\node_modules\prisma\build\index.js generate`.

## Ramas y deploy

- `master` es **producción**: cada push despliega solo. No se pushea a
  master nada a medio hacer.
- El trabajo en curso va en su rama. Si un cambio chico tiene que salir
  ya y la rama está a medias, se hace `cherry-pick` del commit a master
  en vez de arrastrar la rama entera.
- Hay una rama `comite-y-revista` con la portada del Comité y el
  Informativo a medio terminar.

## El mapa

**`src/lib/campanias.ts` es la fuente única de todo lo que es propio de
una campaña**: precio, premio, numeración, cuenta bancaria, teléfonos de
soporte, fotos, qué documento se le pide al comprador, si pregunta el
club, colores, logos, fecha de cierre y texto del sorteo. Las pantallas no
tienen nada de eso escrito: lo derivan de ahí. Cambiar una fecha o un
precio es editar el registro, nunca una página.

Otros lugares que conviene conocer antes de tocar:

| Archivo | Para qué |
| --- | --- |
| `lib/cierre.ts` | Cuándo cierra la venta. Hay 30 minutos de gracia: ya no se ofrece, pero se deja terminar lo empezado. |
| `lib/admin-auth.ts` | Quién entró al panel y qué puede ver. La clave *es* la identidad. |
| `lib/panel-sesion.ts` | Qué campaña mira el panel. |
| `lib/tickets.ts` | La grilla y las reservas. **Las reservas no vencen solas**: solo las libera un admin. |
| `lib/tarjeta-campania.tsx` | La tarjeta de WhatsApp de cualquier campaña. |
| `components/LogoInstitucion.tsx` | El único lugar donde se dibuja el logo de una institución. |
| `lib/con-limite.ts`, `lib/memoria-corta.ts` | Para que una base lenta no cuelgue una pantalla. |
| `scripts/` | Migrar, sembrar números, respaldar, revisar el esquema. |

Rutas: `/` es la portada, `/polioplus` y `/camiseta-solidaria` son las
campañas, `/comprar/[campania]/{cantidad,numeros,datos}` es la compra,
`/orden/[id]` el comprobante, `/admin/*` el panel, `/flyer/*` los
volantes.

## Las campañas

Dos, las dos en el registro:

- **`polioplus`** — la primera, cerrada y sorteada el 24/10/2026. La
  vendían los 119 clubes del distrito, de ahí el ranking entre clubes y
  el campo "qué club te invitó".
- **`camiseta-solidaria`** — Rotary Club de Neuquén con la Asociación
  Moiru. Camiseta del Club Cipolletti firmada por los jugadores, talle S.
  $2.500 el número, 1.000 números del 000 al 999, cierre y sorteo el
  sábado 19/12/2026 por las 3 últimas cifras de la nocturna de la Lotería
  de la Ciudad. Venta directa: no pregunta club y pide DNI, no CUIT.

El PolioPlus tiene cosas propias que las demás campañas no comparten:
textos en `lib/copy.ts`, su tarjeta en `lib/tarjeta.tsx`, el impacto en
vacunas, el ranking por club y el padrón del distrito.

## El panel y las claves

No hay usuarios: la clave con la que alguien entra decide qué ve.

- `ADMIN_SECRET` es la **clave maestra**: todas las campañas más las
  secciones del distrito (padrón de clubes, ranking, difusión).
- `ADMIN_SECRET_<SLUG>` es la clave de **una** campaña: ve las compras de
  esa campaña y nada más. El nombre sale del slug en mayúsculas con
  guiones bajos (`camiseta-solidaria` → `ADMIN_SECRET_CAMISETA_SOLIDARIA`).
  El `?campania=` de la URL no la deja espiar otra.

Las claves viven en Vercel y en `.env.local`. **Nunca en el repo ni en un
commit.** Si hay que cambiar una, se cambia en Vercel (`vercel env rm` +
`vercel env add`) y se redeploya: la sesión vieja deja de valer sola.

## La base

Neon Postgres vía Prisma 7. Dos URLs: `DATABASE_URL` (pooled, la que usa
la app) y `DATABASE_URL_UNPOOLED` (directa, la que hay que usar para
cualquier DDL). `prisma.config.ts` ya apunta la directa.

**Contra producción no se corre `prisma migrate dev` ni `db push`.** Hay
datos de gente que pagó. El camino es: sacar el SQL con
`prisma migrate diff --from-config-datasource --to-schema-datamodel
prisma/schema.prisma --script`, leerlo, y correrlo con un script en una
transacción que verifique y haga `ROLLBACK` si algo no cuadra — como
`scripts/migrar-campania.mjs`. Antes, `node scripts/respaldo.mjs`.

Para dar de alta los números de una campaña nueva:
`node scripts/sembrar-numeros.mjs <slug> <primer-numero> <cantidad>`
(es idempotente).

## Trampas que ya costaron caro

- **El optimizador de imágenes de Next cachea por URL.** Si reemplazás un
  archivo en `public/` dejando el mismo nombre, sigue sirviendo los bytes
  viejos. Renombralo.
- **La raíz está en `font-size: 120%`**, así que `1rem` son 19,2 px
  reales. Y en un `<Image>` dentro de un flex, el atributo `width` es la
  base del flex: si se calcula con el alto de escritorio, en un celular
  dos logos se apilan. Por eso existe `LogoInstitucion`.
- **WhatsApp cachea la vista previa por URL en el teléfono del que
  comparte.** Después de cambiar la tarjeta o un dato que aparece en ella,
  el link se reparte con algo pegado atrás (`?2`) o sigue mostrando lo de
  ayer.
- **Las fechas son con huso argentino.** `cierreAt` va en ISO con
  `-03:00` y los textos se arman con los helpers de `lib/dates.ts`, no con
  `toLocaleString` suelto.
- **`npx tsc --noEmit` puede tirar errores de `.next/types`** por rutas de
  otra rama. Son tipos generados, no errores reales: mirá si el archivo
  está bajo `.next/`.

## Antes de dar algo por terminado

1. `npx tsc --noEmit`
2. `npm run build`
3. Probarlo en el navegador, también a 375 px de ancho (se compra desde el
   celular).
4. Commit, push, y recién después verificar el texto nuevo en producción.
