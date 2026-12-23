@AGENTS.md

# Bono Solidario · Distrito Rotary 4921

Sitio del Comité de La Fundación Rotaria del Distrito 4921 (Neuquén, Río
Negro, La Pampa y sur de Buenos Aires). Hace dos cosas: **vende bonos
solidarios** —elegir números, subir el comprobante de la transferencia,
que un admin confirme el pago— y **publica el Informativo** mensual del
comité.

- Producción: https://rotary-bono-solidario-4921.vercel.app
- Panel: `/admin` (usuario y contraseña; en producción todavía con una
  clave suelta, ver más abajo)
- Repo: `EzequielBarbona/rotary-bono-solidario-4921` — **es público**
- **`PLAY-STORE.md`**: cómo se publica la app en Google Play. La app
  **es este mismo sitio** empaquetado como TWA, no un desarrollo aparte.
- **`PASOS-PENDIENTES.md`**: lo que falta poner en marcha (migraciones
  de Neon, claves de Google, Blob, push y Mercado Pago, permisos). Nada
  de eso es escribir código, y hasta que se haga hay funciones que
  están programadas y apagadas.

Lo usan rotarios voluntarios desde el celular, no gente técnica. Cuando
hay que elegir entre una pantalla prolija y una que se entienda sola, gana
la segunda.

**A dónde va esto.** El objetivo es que el sitio pase a ser la página
oficial del Distrito 4921, no solo el lugar donde se venden bonos. Se va
de a poco, pero cada cosa que se agrega se piensa para que aguante eso:
cualquiera que necesite editar algo o mirar datos va a tener cuenta —quien
organiza un bono, quien maneja el padrón de socios, quien escribe el
Informativo— y lo único que cambia entre ellos son los permisos. Por eso
los permisos son finos por sección y no roles cerrados: cuando aparezca
una sección nueva, se le agregan sus permisos al catálogo y las cuentas
que existen no se tocan.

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
- `tienda` es la rama donde se trabaja hoy: trae la portada del Comité,
  el Informativo, la tienda, el calendario, las subastas, las cuentas y
  las secciones. Va adelante de `master` sin divergir, así que la unión
  va a ser limpia. `comite-y-revista` quedó atrás, es de donde salió
  ésta.
- **A `master` no se toca hasta que se sortee la camiseta (19/12/2026).**
  Hay una venta en curso y una sola base de datos para las dos ramas: los
  cambios de esta rama son aditivos justamente por eso.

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
| `lib/admin-auth.ts` | Quién entró al panel y qué puede hacer. Todo pasa por `puede(sesion, permiso, sobre?)`. |
| `lib/permisos.ts` | **El catálogo de permisos.** Una sección nueva empieza acá. |
| `lib/usuarios.ts` | Alta, baja, cambio de clave, intentos fallidos. |
| `lib/clave.ts` | Hash de contraseñas con scrypt. |
| `lib/sesion-usuario.ts` | Las sesiones, que viven en la base. |
| `lib/auditoria.ts` | Quién hizo cada cosa. |
| `lib/panel-sesion.ts` | Qué campaña mira el panel. |
| `lib/campanias-base.ts` | **Los bonos que se dan de alta en el panel**, y `campanias()`, que los junta con los dos del código. |
| `lib/quiniela-tipos.ts` | Leer lo que contesta la Lotería de la Ciudad, **sin red ni Prisma**: las quinielas, el extracto y las últimas cifras. |
| `lib/quiniela.ts` | Preguntarle a la Lotería qué salió. Nunca tira: si no contesta, no hay número. |
| `lib/sorteos.ts` | **El sorteo de cada campaña**: la propuesta y el ganador publicado. |
| `lib/sorteos-tipos.ts` | Qué falta para sortear y cómo se nombra al ganador, en funciones puras. |
| `lib/tickets.ts` | La grilla y las reservas. **Las de transferencia no vencen solas**: las libera un admin. Las de Mercado Pago vencen a los 30 min. |
| `lib/mercadopago.ts` | Conectar la cuenta de un club, crear el cobro y preguntar por un pago. |
| `lib/confirmar-orden.ts` | **Dar una orden por pagada.** Lo usan la confirmación manual y el webhook. |
| `lib/secreto.ts` | Cifra lo que se guarda y no es nuestro (los tokens de Mercado Pago). |
| `lib/titular.ts` | **Quien cobra y quien vende**: `campania:<slug>`, `club:<nombre>` o `distrito`. |
| `lib/tienda.ts` | La ficha de cada club que vende y qué le falta para poder publicar. |
| `lib/cuit.ts` | El dígito verificador del CUIT, **sin tocar la base**: lo usa el formulario. |
| `lib/informativo.ts` | **El Informativo**: el tipo `Edicion` y todas las cuentas (totales, variaciones, podios, per cápita). No se guarda nada calculado. |
| `lib/informativo-datos.ts` | Las ediciones leídas de la base, con las de muestra como respaldo. |
| `lib/informativo-secciones.ts` | **Qué páginas lleva una edición y en qué orden**, en funciones puras y sin Prisma. |
| `lib/informativo-formulario.ts` | El puente entre lo que se escribe en el panel y la revista que se dibuja al lado. Sin Prisma. |
| `lib/informativo-pdf.ts` | **El PDF A4 de una edición**, dibujado con vectores: el que se imprime y el que se manda por WhatsApp. |
| `components/informativo/PaginasRevista.tsx` | El dibujo de cada página de la revista: tapa, carta, equipo, podio, tabla, proyecto, placa. |
| `lib/subir-foto.ts` | Las fotos a Vercel Blob. Lo usan el Informativo y la tienda. |
| `lib/envio.ts` | **Cuánto sale mandar un pedido.** El único lugar donde se cotiza. |
| `lib/carrito.ts` | El carrito, que vive en el navegador. **Sin Prisma y sin React**: lo usan el contador, la pantalla y el checkout. |
| `lib/tienda-publica.ts` | Lo que la tienda le muestra al que compra, y resolver un carrito contra la base. |
| `lib/confirmar-pedido.ts` | **Dar un pedido por pagado.** Lo usan la confirmación manual y el webhook. |
| `lib/pedidos.ts` | Los pedidos como los ve el panel, y `queEspera()`: qué le falta hacer al club. |
| `lib/subastas.ts` | Las subastas: leerlas, cerrarlas al vencer, las ofertas. |
| `lib/subastas-tipos.ts` | **Las reglas de las 5 modalidades**, en funciones puras y **sin Prisma**: cuánto hay que ofertar, quién gana y cuánto paga. |
| `app/manifest.ts` | Lo que hace que el sitio se pueda instalar en el celular, y lo que lee Bubblewrap para armar la app de Play. |
| `app/.well-known/assetlinks.json/route.ts` | **Lo que enlaza la app de Play con este dominio.** Sin las huellas, 404. |
| `public/sw.js` | El service worker. **No cachea ninguna pantalla**, a proposito. Ahi se dibuja el aviso que llega. |
| `lib/push.ts` | Los avisos al celular de los del panel. Quien recibe sale de los permisos. |
| `lib/pertenencia-tipos.ts` | **Rama, vínculo y club** en funciones puras y sin Prisma: las listas, y comparar dos clubes escritos distinto. |
| `lib/pertenencia.ts` | Declarar, cruzar con el padrón, confirmar y rechazar. |
| `lib/google.ts` | Entrar con Google. |
| `lib/tema.ts` | La cookie **no secreta** del color, el nombre y la foto. |
| `lib/marca-tipos.ts` | **La cara de cada rama** —logo, nombre y encabezado de la portada— en funciones puras y sin Prisma. |
| `lib/marca.ts` | Lo cargado en `/admin/apariencia`, y qué cara le toca a quien está mirando. |
| `lib/perfil-tipos.ts` | Los datos de la persona en funciones puras y sin Prisma: qué falta, las iniciales. |
| `lib/perfil.ts` | Leer y guardar el perfil. |
| `lib/mi-cuenta.ts` | **Lo suyo**: los bonos, los pedidos, las entradas y las ofertas de una persona, buscados por correo. |
| `lib/secciones-tipos.ts` | **Quién ve cada sección**, en funciones puras y sin Prisma: la lista, la regla, y por qué alguien se queda afuera. |
| `lib/secciones.ts` | Lo configurado en el panel, el estado de cada sección y el desvío de los archivos. |
| `components/SeccionCerrada.tsx` | **El cartel de una sección reservada y el portón `porticoDeSeccion()`**, que lo devuelve en lugar de la pantalla. |
| `components/MenuDelSitio.tsx` | La barra de arriba: qué secciones se ofrecen y en qué orden. |
| `components/IndiceDeSeccion.tsx` | El molde de las páginas índice (Rotary, Intercambios y becas). |
| `components/BarraDeRotashop.tsx` | La segunda línea de la barra: "Tienda y subastas" y "Bonos". |
| `lib/banners-tipos.ts` | **Las publicidades de la portada** en funciones puras y sin Prisma: qué destino es válido y qué le falta a una para publicarse. |
| `lib/banners.ts` | Esas publicidades contra la base: las que se dibujan y las que ve el panel. |
| `components/Publicidades.tsx` | Cómo se dibuja una publicidad, y el carrusel cuando hay más de una. |
| `components/Carrusel.tsx` | **La fila que se corre al costado**, con sus flechas. La usan la portada y las publicidades. |
| `lib/rotashop.ts` | Las cuentas de una subasta para dibujarla como tarjeta. Las comparten el catálogo y la portada. |
| `components/tienda/TarjetasDeRotashop.tsx` | **La tarjeta de un producto y la de una subasta**, las mismas en el catálogo y en la portada. |
| `lib/panel-mapa.ts` | **Qué pantallas tiene el panel y cómo se agrupan.** Una pantalla nueva se declara ahí y en ningún otro lado. |
| `lib/panel-mapa-tipos.ts` | La forma de esa barra y qué ruta ilumina qué solapa, **sin Prisma**: lo lee `NavAdmin`, que es de cliente. |
| `lib/socios-panel.ts` | **El padrón visto de cerca**: el tablero de clubes y la ficha de cada socio, cruzada con su cuenta, sus chapitas y lo que compró. |
| `lib/socios-estadisticas.ts` | Los números del padrón: cuántos son, cuántos entraron al sitio, quién se fue, cumpleaños del mes y qué falta cargar. |
| `lib/piezas.ts` | **Qué hay hoy para mandar por WhatsApp**, leído de lo que está publicado. |
| `lib/piezas-difusion.ts` | Cómo se arma ese mensaje, en funciones puras y sin Prisma. |
| `components/tienda/FiltroRotashop.tsx` | Los chips que eligen qué se ve en Rotashop. Recibe las dos listas **ya dibujadas**. |
| `lib/distintivos-tipos.ts` | **Las chapitas del perfil** en funciones puras y sin Prisma: los colores, el descuento que corresponde y el año rotario de una fecha. |
| `lib/distintivos.ts` | Las chapitas contra la base: ponerlas, vencerlas, y qué descuento le toca a quien mira. |
| `lib/polioplus-socios.ts` | **Los socios PolioPlus**: la carta compromiso, la cuenta por año rotario y qué está esperando cada uno. |
| `lib/polioplus-aportes.ts` | Guardar un comprobante de aporte. Lo usan las dos puertas: el socio y el gestor. |
| `components/tienda/AvisoPolioPlus.tsx` | La publicidad del descuento. Sin `use client`: la usan el catálogo, el carrito y el checkout. |
| `lib/pesos.ts` | Un monto como "$ 51.000", **a mano** para que el servidor y el navegador escriban igual. |
| `lib/calendario.ts` | Los eventos del distrito. Un evento sin publicar no existe para nadie de afuera. |
| `lib/calendario-tipos.ts` | Las listas del calendario (ramas, tipos, modalidades) **sin Prisma**, para el filtro del navegador. |
| `lib/ics.ts` | El calendario en iCalendar, para suscribirse desde Google, Apple u Outlook. |
| `lib/inscripciones-tipos.ts` | **Las reglas para anotarse a un evento** en funciones puras y sin Prisma: si entra, cuánto sale, cómo se escribe el código. |
| `lib/inscripciones.ts` | Las inscripciones contra la base: el código libre, los lugares tomados, confirmar, cancelar y vencer. |
| `components/calendario/FormularioDeInscripcion.tsx` | Anotarse: cuántos lugares, la pregunta extra y con qué se paga. |
| `components/admin/PanelDeInscripciones.tsx` | La lista de anotados: confirmar el pago, marcar quién llegó, las notas. |
| `components/admin/AvisoAca.tsx` | **El cartel de un error, dibujado en la parte del formulario que lo causó**, y `useIrAlAviso()` para los paneles que tienen el suyo. |
| `components/admin/ir-hasta.ts` | Mover la pantalla hasta algo, descontando la barra del panel. Lo comparten el ir al formulario y el ir al aviso. |
| `lib/tienda-formulario.ts` | De qué parte del formulario de un producto es cada campo, **sin Prisma**: lo usa la ruta para decir dónde va el error. |
| `lib/tarjeta-campania.tsx` | La tarjeta de WhatsApp de cualquier campaña. |
| `components/LogoInstitucion.tsx` | El único lugar donde se dibuja el logo de una institución. |
| `components/SiteHeader.tsx` | La barra blanca con el logo. **El logo vuelve al inicio.** |
| `components/VolverA.tsx` | La línea de "subir un nivel" de una pantalla que cuelga de otra. |
| `lib/con-limite.ts`, `lib/memoria-corta.ts` | Para que una base lenta no cuelgue una pantalla. |
| `components/BarraDeCarga.tsx` | La rayita que dice que el click se tomó, y el "está tardando" a los 8 segundos. |
| `lib/letra.ts`, `components/TamanoDeLetra.tsx` | **"Letra más grande"**: se guarda en el aparato y agranda todo, porque el sitio está en rem. |
| `components/Campo.tsx` | Un campo con su etiqueta a la vista, su ayuda y su error enganchados. |
| `components/ElegirCantidad.tsx` | El − / número / + de la cantidad. Lo usan el bono, la tienda y el carrito. |
| `lib/purchase-context.tsx` | La compra de un bono a medio hacer, guardada en `sessionStorage`. |
| `app/not-found.tsx`, `error.tsx`, `global-error.tsx` | Lo que se ve cuando algo no está o falló, en castellano y con salida. |
| `scripts/` | Migrar, sembrar números, respaldar, revisar el esquema. |

Rutas: `/` es la portada, `/polioplus` y `/camiseta-solidaria` son las
campañas escritas a mano, `/bonos` la lista de bonos y `/bono/<slug>`
cualquiera cargada desde el panel,
`/comprar/[campania]/{cantidad,numeros,datos}` es la compra,
`/orden/[id]` el comprobante, **`/rotashop` es el catálogo: productos y
subastas juntos**, `/tienda/<slug>` la ficha de un producto y
`/subastas/<slug>` la de una subasta, `/carrito`,
`/tienda/comprar/[titular]` el checkout, `/pedido/[id]` el
comprobante de un pedido, `/terminos` y `/arrepentimiento` lo que pide la
ley, `/entrar`, `/crear-cuenta`, `/recuperar` y `/mi-cuenta`
la cuenta de cada uno, `/admin/*` el panel, `/flyer/*` los volantes.
`/calendario/<slug>/inscribirme` es anotarse a un evento e
`/inscripcion/<id>` es la entrada con su código.
`/socio-polioplus` es la inscripción y los aportes de cada socio
PolioPlus, `/informativo/<corte>/revista.pdf` es esa edición en A4,
`/privacidad` es lo que se hace con los datos de la gente, `/instalar`
explica cómo dejar el ícono en el celular y
`/.well-known/assetlinks.json` es lo que enlaza la app de Play con el
sitio,
`/rotary` e `/intercambios-y-becas` son
páginas índice, **`/rotary/comite` es La Fundación Rotaria** —la revista,
a dónde va lo que se dona y el equipo del comité—, y `/rotaract`,
`/interact`, `/intercambios` y `/becas` son las secciones del distrito que
todavía no tienen contenido. **`/tienda` y `/subastas` a secas siguen existiendo y
redirigen a `/rotashop`**: son links que ya se repartieron.

## La portada es la vidriera del distrito

`/` **no presenta al Comité de La Fundación Rotaria: presenta al
distrito.** Arriba la marca y dos botones —comprar un bono y ver el
Rotashop—, después las publicidades, abajo una fila de productos y
subastas que se corre al costado, los bonos abiertos, los tres próximos
eventos y una banda con el último Informativo.

Lo que era de la Fundación **se mudó entero a `/rotary/comite`**: la
tarjeta grande del Informativo con los dólares aportados y la grilla de a
dónde va lo que se dona. Son las mismas piezas, movidas tal cual.

- **El que entra por un link de WhatsApp entra acá**, y casi siempre
  entra a comprar algo. La portada abría con los números de la
  Coordinación de la Fundación Rotaria del año anterior: es lo que el
  comité necesita mostrar, pero no es lo que vino a ver el vecino al que
  un socio le pasó el link.
- **La Fundación no se escondió: tiene su propia página.** Un bloque de
  la portada se mira de paso; una página se reparte por WhatsApp y
  aparece en el menú, abajo de Rotary. El comité pasó de ser un párrafo
  de la portada a ser una sección.
- **Por eso el encabezado por omisión pasó a ser el del distrito**
  (`MARCA_DISTRITO` en `lib/marca-tipos.ts`). Presentarse como el comité
  arriba de una fila de remeras es presentar otra cosa de la que se
  muestra. `/admin/apariencia` lo pisa igual, campo por campo.
- **`/rotary` y `/rotary/comite` tienen el mismo portón.** La página de
  la Fundación cuelga de Rotary pero muestra el Informativo y el
  calendario: con `exigirSeccion("rotary")` sola, un distrito que
  reservara Rotary y dejara abierta la revista escondería la revista.
- **Cada tramo de la portada se dibuja solo si hay algo adentro.** Sin
  bonos abiertos, sin productos o sin eventos no queda un título con nada
  abajo, que es la misma regla que una sección vacía de la revista.

### Las publicidades, que se cargan desde el panel

En **`/admin/banners`** (`banners.editar`, sin acotar: la portada es una
sola para los 119 clubes). Cada una es una imagen, un título, una bajada
y a dónde lleva.

- **Es una tabla (`Banner`) y no filas de `Setting`.** Las secciones y la
  apariencia son unas pocas filas y por eso viven ahí; las publicidades
  son varias, se ordenan entre sí y cada una tiene su imagen.
- **No tienen desde/hasta.** Una publicidad con fecha de fin es una
  publicidad que se apaga sola el día que nadie está mirando; se
  despublica con un botón, que es lo que alguien va a hacer igual.
- **Nace sin publicar y no se publica incompleta**, como el bono y la
  ficha de un vendedor: `faltaParaPublicar()` lista qué falta, la
  pantalla lo muestra y **la ruta lo vuelve a chequear**. Y una publicada
  que se edita hasta quedar incompleta se despublica en el mismo
  guardado, por lo mismo que un producto que deja de poder entregarse.
- **El destino es una ruta nuestra o un `https://`**, nada más: se
  escribe tal cual adentro de un `href`, así que un `javascript:` ahí es
  un script en la portada. No se valida con una URL a secas porque
  `/rotashop` no es una URL y es el destino más común.
- **Lo de afuera abre en otra pestaña** y con `rel="noopener"`. Lo de
  adentro navega con `<Link>`.
- **La imagen se sube al Blob nuestro**, igual que el logo y la foto de
  perfil, y por el mismo motivo: aceptar cualquier URL sería hacer que
  todo el que entra a la portada le pegue a un servidor de afuera.
- **El texto va sobre un degradado y no sobre la imagen pelada.** Una
  foto clara deja el título ilegible, y el que carga la publicidad no se
  entera hasta que alguien se lo dice.
- **La portada no lleva memoria corta.** Es dinámica y lo que se publica
  en el panel tiene que verse al recargar: media hora de espera se lee
  como que no guardó.

```bash
node ./scripts/respaldo.mjs           # siempre primero
node ./scripts/migrar-banners.mjs     # solo crea la tabla Banner
```

## Que lo pueda usar cualquiera

Entra gente de 12 a 90 años, casi toda desde el celular.

- **Texto: nunca menos de `/75` sobre claro ni de `/90` sobre azul.** Con
  `/50` o `/60` no se llega al contraste 4,5 a 1 y el que ve mal no lo
  lee. El dorado de la marca es para fondos: para escribir va
  `rotary-gold-texto` sobre claro y `rotary-gold-claro` sobre azul.
- **Un campo lleva su etiqueta a la vista**, no un placeholder: el
  placeholder desaparece justo cuando hace falta releerlo.
- **No hay `loading.tsx`, a propósito.** Con streaming, un 404 contesta
  200 y el ingreso deja de andar sin javascript. El aviso de que se está
  cargando es `BarraDeCarga`.
- **La compra a medias sobrevive a recargar** (`compra:<slug>`), menos el
  documento, que no se guarda en el aparato.
- **"No hay señal" y "no existe" son dos carteles distintos.** Decirle
  "no encontramos esa orden" al que se quedó sin señal es asustarlo con
  la plata ya transferida.
- **`/api/orders/<id>` no devuelve nombre ni correo.** Los ids son
  correlativos: cualquiera que cambie el número leía los datos de otro.

## Las campañas

Hay **dos fuentes y un solo tipo**. Las dos primeras están escritas en
`lib/campanias.ts`, con una página a medida cada una; las que se dan de
alta desde `/admin/campanias` viven en la tabla `CampaniaBono` y se
dibujan con la página de molde de `/bono/<slug>`. `campanias()` y
`campaniaDe(slug)` (`lib/campanias-base.ts`) las juntan y devuelven el
mismo `Campania`, así que **la compra, la grilla, el panel de ventas, los
avisos y la tarjeta de WhatsApp no distinguen una de otra**. El precio de
eso es que buscar una campaña por slug pasó a ser asincrónico: es la
única diferencia que se nota desde afuera.

Las dos del código:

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

### Dar de alta un bono desde el panel

En `/admin/campanias`. El permiso es `campanias.editar`, **acotado a un
club**: un club carga la suya, sin acotar es el distrito y puede con
todas. Publicar es otro permiso (`campanias.publicar`), porque es el
momento en que empieza a entrar plata.

- **Los números se siembran al dar de alta, en la misma transacción.**
  Los números son filas de `Ticket`; una campaña sin sembrar muestra la
  grilla vacía y no vende nada, y el que la cargó no se entera hasta que
  alguien entra a comprar. O queda la campaña con sus mil números, o no
  queda nada.
- **La numeración no se edita después.** Las filas ya están creadas y
  alguna puede estar vendida: bajar la tirada sería borrar un número que
  alguien pagó, y subirla no crearía las filas nuevas.
- **Se guarda incompleta y no se publica incompleta**, igual que la ficha
  de un vendedor de la tienda. Nadie tiene el CBU a mano el día que se le
  ocurre el bono. Lo que falta lo lista `faltaParaPublicar()` y lo vuelve
  a chequear la ruta.
- **Nace sin publicar y sin publicar da 404**, no una página que dice
  "próximamente". Es la regla del Informativo y del calendario: el club
  carga a medias sin que el link circule antes de tiempo. La portada sí
  la anuncia.
- **El titular no se cambia después del alta**, por lo mismo que el de un
  vendedor: los números y las órdenes ya cuelgan de la campaña.
- **Al que la da de alta se le dan los permisos de ventas de esa
  campaña**, en el acto y acotados a ella: son los de la plantilla
  "Organiza un bono". Sin eso, el que organiza el bono lo carga y no ve
  una sola compra hasta que el distrito se acuerde, que es el trámite que
  esta pantalla vino a sacar del medio. Los permisos se leen al entrar,
  así que hay que volver a entrar: la pantalla lo dice.
- **Va en `/bono/<slug>` y no en la raíz.** Ahí no puede chocar con
  `/rotary`, `/becas`, `/admin` ni con una sección que todavía no existe,
  y el que elige el slug es el que carga el bono.
- **Los colores salen de una lista, no de una caja de texto.** Quien
  carga el bono es el tesorero de un club: un campo que pide
  `linear-gradient(...)` se llena mal o se deja vacío. La ruta igual
  rechaza un color con `;`, `{` o `<`, porque eso se escribe tal cual
  adentro de un atributo `style`.
- **El encabezado y el pie reciben las campañas por props.** Son
  componentes de cliente —miran la ruta— y no pueden consultar: sin eso,
  el bono de un club mostraría la barra del distrito encima de su propio
  hero y el pie ofrecería el WhatsApp de otra campaña. El layout, que es
  del servidor, les pasa `livianasDeLaBase()`.

```bash
node ./scripts/respaldo.mjs           # siempre primero
node ./scripts/migrar-campanias.mjs   # solo crea la tabla CampaniaBono
```

### El ganador del sorteo

En `/admin/sorteos`. Se dice por qué lotería, qué quiniela, qué día y por
cuántas cifras se sortea un bono; el día del sorteo el sitio va a buscar
el extracto y propone el ganador. **Publicarlo lo hace una persona.**

- **La Lotería de la Ciudad no tiene API documentada, pero sí un JSON.**
  Su página de resultados se dibuja con
  `includes/resultados-data.php?sorteo=N`, que devuelve
  `window.RESULTADOS_DATA = [ … ]` con las 20 posiciones de cada
  jurisdicción; la de la Ciudad es la `"51"` y la cabeza es la `pos "01"`,
  de cuatro cifras. Qué número de sorteo es "la nocturna del 19/12" sale
  del desplegable de la portada, que trae los últimos 125. No se raspa
  nada más: son esos dos pedidos.
- **El sitio propone y una persona confirma.** Es la regla de las
  subastas: se cierran solas, no se adjudican solas. Un sorteo que publica
  solo le pone el nombre de un vecino en la página del distrito sin que
  nadie haya mirado si el extracto que contestó la lotería es el que
  corresponde.
- **El número se puede corregir antes de publicar.** Si el que salió no se
  vendió, cada bono tiene su regla —el inmediato superior, el siguiente
  vendido, volver a sortear— y eso no lo decide el código. El campo llega
  cargado con lo que dijo la lotería y se puede pisar; en la auditoría
  queda que lo cambió una persona. Si se publica igual, la página dice el
  número y que no se había vendido, que es mejor que un número suelto sin
  explicación.
- **En la página pública va el número y el nombre de pila con la inicial
  del apellido**: "Ganó el 347 · María G.". Alcanza para que el ganador se
  reconozca y no deja el nombre completo de alguien en una página que
  indexa Google. El teléfono queda en el panel, con sesión, que es desde
  donde se le escribe por WhatsApp.
- **La consulta se cuelga de que alguien abra el panel**, como el cierre de
  las subastas, porque no hay cron en Vercel. Tiene techo propio: no
  vuelve a preguntar antes de diez minutos y no pregunta antes del día del
  sorteo. El botón "volver a preguntarle a la lotería" saltea la espera.
- **El aviso al celular sale una sola vez**, cuando antes no había extracto
  y ahora sí. Sin eso, cada pantalla que se abre el día del sorteo manda
  el mismo aviso otra vez (es lo mismo que `cerrarVencidas()` con las
  subastas).
- **Es una tabla aparte y no columnas de `CampaniaBono`.** El PolioPlus y
  la camiseta también se sortean y no tienen fila ahí: `SorteoCampania` se
  cuelga del slug, igual que `Ticket` y `Setting`.
- **Los permisos van acotados a una campaña y no a un club**, por lo mismo:
  las dos del código no tienen club. Son `sorteo.configurar` y
  `sorteo.publicar`, y ya vienen en la plantilla "Organiza un bono".
- **Cambiar la fecha o la quiniela borra lo que se había traído.** Lo
  guardado es el extracto de otro sorteo, y mostrarlo al lado de la
  configuración nueva es la forma de publicar el número equivocado.

```bash
node ./scripts/respaldo.mjs         # siempre primero
node ./scripts/migrar-sorteos.mjs   # solo crea la tabla SorteoCampania
```

## El Informativo, que se ve como una revista

El Informativo del comité **no es una pantalla larga: es una secuencia de
páginas**, como el Informativo de la Coordinación de la Fundación Rotaria
que los clubes ya reciben por WhatsApp. Bandas de color de lado a lado, el
título arriba sobre blanco y el contenido abajo sobre el azul; el podio con
los círculos 1°/2°/3°, la tabla en su marco dorado, la ficha del proyecto
sobre fondo oscuro con sus fotos, y las placas de campaña a página
completa. Lo dibuja `components/informativo/PaginasRevista.tsx`; qué
páginas van y en qué orden lo decide `lib/informativo-secciones.ts`.

- **En pantalla no se copia el A4.** El PDF de referencia es una hoja
  vertical y la mayoría lo abre desde el celular: dibujar la hoja a escala
  deja la tabla de 119 clubes en letra de 4 px. Se copia el lenguaje visual
  —las bandas, los círculos, el marco amarillo— no la geometría del papel.
  Las columnas se apilan y las páginas son del alto que necesitan. El A4 de
  verdad existe, pero es un archivo aparte que se baja: ver "El PDF que se
  manda por WhatsApp" más abajo.
- **Los colores salen de la paleta y no están escritos**, así la revista se
  pinta sola con el color de la rama de quien la mira.
- **Qué páginas lleva cada edición se elige en el panel.** Se tildan, se
  destildan y se ordenan: una edición puede no tener proyecto para contar,
  o llevar tres, o no repetir la página del equipo todos los meses. Lo
  elegido se guarda en una columna de texto, un renglón por sección y con
  un guion adelante la que se sacó.
- **Lo que no está nombrado en esa columna entra donde iría por omisión**,
  que es la misma regla que las secciones del sitio: lo que no está
  configurado está abierto. Sin eso, una página que se agregue al código
  mañana quedaría invisible en todas las ediciones ya guardadas hasta que
  alguien se acuerde de ir al panel.
- **Una sección sacada no desaparece de la lista del panel**, y conserva su
  lugar. Si se fuera, no habría dónde volver a tildarla, y al volver a
  ponerla caería en cualquier parte. Costó una prueba en el navegador
  descubrirlo: el casillero se destildaba y la fila se evaporaba.
- **Una sección tildada pero vacía no se dibuja.** Un título con nada abajo
  se lee como que algo se rompió. El panel lo avisa en la lista ("vacía, no
  se va a ver") en vez de dejar que se publique así.
- **La tapa y la pagina del equipo no se sacan ni se mueven.** Una revista
  sin tapa no es una revista, y el equipo es la pagina por la que el lector
  sabe a quien escribirle: va en todas y siempre en el mismo lugar. Tampoco
  se las corre empujandolas con la de al lado, que es lo que pasaba cuando
  el control miraba solo la seccion que se movia; en el panel la flecha del
  vecino queda apagada, porque un boton que no hace nada se lee como que la
  pantalla se colgo.

### El PDF que se manda por WhatsApp

La revista en pantalla es una cosa y el PDF es otra: `/informativo/<corte>/revista.pdf`
baja la misma edición en **A4 vertical, una sección por hoja**, para
imprimirla o mandarla por WhatsApp, que es como circula el Informativo de
la Coordinación. Lo dibuja `lib/informativo-pdf.ts` con pdf-lib. El botón
está en la tapa; en el panel hay otro, que apunta a
`/admin/informativo/<slug>/revista.pdf` y **también baja los borradores**,
para poder mirar cómo va a quedar impreso antes de publicar.

- **Son dos dibujos y no un `@media print`.** La pantalla a propósito no
  es A4 —las columnas se apilan y las páginas son del alto que necesitan—,
  así que no hay una hoja de estilos de impresión que arregle eso: habría
  que rehacer la maqueta igual. Lo que **no** está duplicado es qué
  páginas lleva cada edición: el PDF llama a `paginasDeLaRevista()` y a
  `tieneContenido()`, las mismas que la pantalla.
- **`tieneContenido()` vive en `lib/informativo.ts`** y no adentro del
  componente, justamente por eso: estaba ahí y el PDF hubiera tenido que
  escribir su propia copia de cuándo una sección está vacía.
- **Se dibuja con vectores, no con una imagen por hoja.** El volante
  (`lib/volante.tsx`) arma un PNG y lo mete en un PDF; quince hojas A4 así
  son varios megas y WhatsApp no los manda. Dibujadas con texto y
  rectángulos, las diez hojas de una edición pesan unos 35 kB, y encima se
  puede buscar un club con Ctrl+F.
- **Las tipografías se incrustan subconjunteadas** (`@pdf-lib/fontkit` con
  `subset: true`), que es lo que hace que entren los acentos sin que el
  archivo crezca: las de pdf-lib no tienen "ñ" ni "ó".
- **La tabla de 119 clubes se parte sola y repite el encabezado**, y el
  comité también ("El comité (sigue)", con el subcomité de vuelta arriba).
  Una hoja que arranca con un nombre suelto no dice de qué subcomité es.
- **El PDF no lleva el color de la rama.** No hay `data-rama` en un
  archivo que se reenvía: lo abre cualquiera, así que siempre va con la
  cara del distrito.
- **Una foto que no baja no voltea el PDF.** `bajarFoto()` tiene techo de 6
  segundos y nunca tira: la revista sigue siendo la revista sin la foto de
  tapa, y una descarga que falla no se entiende desde el celular.
- **Pasa por el mismo portón que la pantalla** (`exigirSeccion("informativo")`).
  Si mañana el Informativo se reserva a socios, el PDF no puede ser la
  puerta de atrás. El del panel pide `informativo.ver` y contesta **404 y no
  401**, como el comprobante de un aporte.
- **Se sirve `inline` y no `attachment`**: en el celular abre el visor, y
  desde ahí se comparte. `attachment` lo deja en Descargas, que es un paso
  más para el que lo único que quiere es reenviarlo.

### El panel dibuja la revista al lado

En `/admin/informativo/<corte>` el formulario está a la izquierda y la
revista se va armando a la derecha, con **el mismo componente que se
publica**: una vista previa que se dibuja distinto de lo que se publica no
sirve para decidir si publicar. Lo que el formulario no edita —las filas de
la planilla, el corte anterior, el padrón— sale de la edición guardada, así
que los números son de verdad.

- **Se achica con `zoom` y no con `scale`.** `zoom` achica también el lugar
  que ocupa; con `scale` el panel queda con media pantalla en blanco abajo.
- **Se dibuja al ancho de una pantalla grande y después se achica.** Los
  cortes de Tailwind miran el ancho de la ventana y no el de la columna:
  una revista metida en una columna angosta se dibujaría apilada como en un
  celular, que no es lo que se está por publicar.
- Debajo de `xl` no entran las dos, así que la revista se abre con un
  botón.
- **Partir los párrafos, armar el ancla y hacer único un slug viven en un
  solo archivo** (`lib/informativo-formulario.ts`), que usan la vista
  previa, el guardado y el lector. Dos implementaciones de lo mismo son dos
  revistas distintas en cuanto una se corrija.

### El equipo del comité

Se carga en el mismo formulario pero **tiene su propio botón de guardar**,
porque no cuelga de la edición sino del año rotario: guardarlo junto con la
revista haría que corregirle una coma a la carta de marzo reescriba las
dieciséis personas del comité. El que no tiene foto va con sus iniciales y
no con un hueco, porque el comité se renueva cada año y las fotos llegan
tarde.

**La página se agrupa por subcomité.** El comité del distrito son la
conducción y nueve subcomités —Subvenciones, Proyectos, Fondo Anual,
PolioPlus, Donaciones Extraordinarias, Sociedad Paul Harris, Custodia de
Fondos, Becas ProPaz—, y así es como el comité se presenta. Cada uno se
guarda con su `subcomite`; **vacío es la conducción**, que va arriba y sin
encabezado, aunque se haya cargado después. Se agrupa por el orden en que
aparece el primero de cada subcomité y no por tramos seguidos: el que se
agrega al final a un subcomité que ya estaba quedaría con un segundo
encabezado repetido.

Y **el cargo es opcional si está el subcomité**. En casi todos son todos
integrantes, y repetir "Integrante" catorce veces abajo de cada nombre es
ruido: lo que el lector necesita es el nombre, el club y de qué subcomité
es.

Se lee con memoria corta de **20 segundos**, igual que las secciones, y esos
20 segundos son el techo de lo que tarda en verse lo que se carga. El panel
no la usa (`integrantesFrescos`), por lo de siempre: la ruta que guarda y la
pantalla que dibuja no comparten el `Map`. Antes eran 300 segundos, y el
efecto era que se cargaba el comité, se publicaba, y la página seguía sin
mostrarlo cinco minutos: se lee como que no guardó.

```bash
node ./scripts/respaldo.mjs                        # siempre primero
node ./scripts/migrar-informativo.mjs              # las tablas del Informativo
node ./scripts/migrar-informativo-secciones.mjs    # solo agrega una columna de texto
node ./scripts/migrar-comite-subcomite.mjs         # idem, en ComiteIntegrante
```

## Cómo se cobra

Dos medios, y la diferencia entre ellos no es cosmética.

**Transferencia al alias.** Es el que no paga comisión. El comprador sube
la captura y **una persona** la mira y confirma desde el panel. La cuenta
de cada campaña está en `lib/campanias.ts`.

**Mercado Pago.** Se confirma solo. Cada club autoriza su propia cuenta
por OAuth desde `/admin/pagos`, y la plata cae **en la cuenta del club**:
nunca pasa por una del distrito. Dos bonos de dos clubes pueden estar
vendiendo el mismo día, cada una cobrando en lo suyo. Cobrar todo junto y
repartir después sería mucho más fácil de programar y un problema
contable para el distrito, que pasaría a recibir plata que no es suya.

El recargo por pagar con MP es **un porcentaje por bono**, no un sí/no,
porque MP no cobra un número fijo: cobra según cómo pague la persona y eso
se sabe después del pago. El valor por omisión cubre pagar con saldo en
cuenta; **a quien pague con tarjeta de crédito, la diferencia la absorbe
el club**. Fue una decisión tomada, no un descuido, y está dicha en la
pantalla. Se ajusta desde `/admin/pagos` sin tocar código, porque MP
cambia sus aranceles más seguido que este repositorio.

### Las reglas que sostienen el webhook

- **El aviso de MP no es prueba de nada.** Trae un id y nada más que
  valga. El estado, el monto y de quién es el pago se le preguntan a MP
  con ese id. Confiar en el cuerpo del aviso sería dejar que cualquiera
  que conozca la URL acredite la orden que quiera.
- **El mismo aviso llega varias veces.** La idempotencia no se apoya en
  que el código se acuerde de chequear: `Order.mpPagoId` es única, así que
  la base misma impide acreditar dos veces el mismo pago.
- Se contesta 200 incluso cuando el pago no sirve. Un 500 hace que MP
  reintente durante horas, y no hay reintento que arregle un pago
  rechazado.
- Solo se ofrecen los medios instantáneos. El efectivo por Rapipago queda
  pendiente días y mientras tanto trabaría los números.

### Las reservas y el vencimiento

Las de transferencia **no vencen solas**, y eso no cambió: la regla existe
para no soltar los números de alguien que ya transfirió y todavía no
confirmamos. **Las de Mercado Pago vencen a los 30 minutos**, porque en un
checkout abandonado no transfirió nadie. Sin eso, cada pestaña que alguien
cierra deja números muertos hasta que un admin los libere a mano.

La limpieza la hace `liberarVencidasDeMercadoPago()` al leer la grilla y
antes de reservar, **no una tarea programada**: no hay ninguna, el sitio
corre en Vercel sin cron, y meter uno para esto sería una pieza más que
puede fallar en silencio.

### Las claves que hace falta configurar

`MP_CLIENT_ID` y `MP_CLIENT_SECRET` (la aplicación del distrito en el
panel de desarrolladores de MP, con
`https://<el-sitio>/api/mercadopago/autorizar` como URL de redirección),
`MP_WEBHOOK_SECRET` y `PAGOS_CLAVE`. Están explicadas en `.env.example`.
Sin ellas el sitio cobra solo por transferencia y la pantalla lo avisa, no
se rompe.

`PAGOS_CLAVE` cifra los tokens de los clubes. Un token de MP no sirve solo
para cobrar: con él se opera la cuenta. Si se cambia, los tokens guardados
dejan de poder leerse y cada club tiene que volver a autorizar.

```bash
node ./scripts/respaldo.mjs          # siempre primero
node ./scripts/migrar-pagos.mjs      # toca "Order": leer el encabezado del script
```

## La tienda y el calendario

La tienda es la tercera seccion del sitio, al lado de los bonos y el
Informativo. Los productos los carga un club desde el panel; el comprador
elige envio a domicilio o retiro en un evento del distrito.

**Quien vende se escribe como un titular, no como una campaña.** En
`lib/titular.ts`: `campania:<slug>`, `club:<nombre>` o `distrito`. Antes la
cuenta de Mercado Pago estaba atada a una campaña; pasar al titular es lo
que permite que un club conecte su cuenta **una sola vez** y le sirva para
su bono y para lo que venda en la tienda. Armar una segunda tabla de
cuentas para la tienda hubiera obligado al mismo club a autorizar dos
veces y a nosotros a mantener dos OAuth iguales.

**El que vende tiene ficha propia, y no es el que la carga.** En
`TiendaVendedor` va quién factura y quién responde: razón social, CUIT,
domicilio, de dónde despacha y por dónde reclama el comprador. Es lo que
la Ley de Defensa del Consumidor obliga a mostrar **antes** de pagar. No
se confunde con la cuenta de quien sube los productos: la comisión del
club cambia cada julio y el CUIT del club no, y un pedido de hace un año
tiene que seguir diciendo a quién se le compró.

Tres cosas decididas ahí:

- **El titular no se cambia después del alta.** Los productos y los
  pedidos apuntan a él; mover la ficha de un club a otro le pasaría al
  segundo las ventas del primero, con la plata ya cobrada en la cuenta de
  Mercado Pago del primero. Una ficha cargada sobre el club equivocado se
  desactiva y se da de alta la correcta.
- **Una ficha se puede guardar incompleta y no se puede publicar
  incompleta.** Al dar de alta un club casi nunca se tiene el CUIT a
  mano: obligarlo ahí termina en una pantalla abandonada o en un número
  inventado. El control está donde empieza la venta
  (`faltaParaVender()`), no donde se carga el dato.
- **Un vendedor no se borra: se desactiva.** Sus productos salen de la
  tienda y lo vendido queda en pie, porque el comprador tiene que poder
  reclamar durante todo el plazo en que puede reclamar.

Los permisos de la tienda están acotados a un club, pero el distrito
también vende y "distrito" no es un club: no hay valor de alcance que lo
nombre. Por eso `puedeSobreTitular()` en `lib/admin-auth.ts` resuelve lo
del distrito con el permiso **sin acotar**, en vez de agregar un tercer
tipo de alcance al editor de permisos y a las concesiones ya guardadas.
Y quién es el vendedor lo define el distrito, no el club: `tienda.vendedores`
va sin acotar, porque si un club pudiera editar su propia ficha podría
cambiarse el CUIT después de haber vendido.

**Un pedido es siempre de un solo vendedor.** Mercado Pago cobra un pago
en una cuenta, asi que un carrito con productos de dos clubes no se puede
pagar junto. La tienda no lo prohibe: va armando un carrito por club a
medida que el comprador suma productos, y cada uno se paga por separado.

**El stock se reserva, no se descuenta.** `ProductoVariante` tiene `stock`
y `reservado`: lo disponible es la resta. Asi una reserva que vence no
tiene que devolver nada, solo bajar `reservado`, y nunca queda un stock
inventado por una suma que se hizo dos veces. Las reservas de Mercado Pago
vencen a los 30 minutos, igual que en el bono; las de transferencia no.

**Las variantes existen siempre, aunque el formulario no las pregunte.**
El stock, la reserva y el precio viven en `ProductoVariante`, asi que un
producto sin ninguna obligaria a tener dos caminos para todo —uno con
variante y otro sin— y el del carrito es el que no puede equivocarse. Un
producto simple tiene una sola fila, llamada "Único", y el panel muestra
un solo casillero de stock: nadie se entera de que esta ahi. Prender las
variantes **le cambia el nombre a esa fila** en vez de agregar una al
lado, que es como queda un talle fantasma arriba de los talles de verdad.

**Un producto publicado que deja de poder entregarse sale de la tienda en
el mismo guardado.** Pasa de verdad: el club destilda "se manda por
correo" para cargar el retiro y guarda antes de terminar. Dejarlo
publicado es tener a la venta algo que nadie puede recibir, y el que lo
nota es el comprador. Lo mismo vale al reves: la pantalla dice que falta
y el boton de publicar no se puede apretar, pero **la ruta lo vuelve a
chequear**, porque entre que se dibujo la lista y el click el club pudo
quedar desactivado.

**Lo que se vendio no se borra.** Un producto con pedidos se pausa, que
lo saca de la tienda igual; una variante con reservas no se saca mientras
alguien la esta pagando, y una que alguna vez se vendio se desactiva en
vez de borrarse, porque el pedido viejo tiene que seguir diciendo que
talle se llevo. El slug del producto tampoco se recalcula al editar: es
el link que alguien reparte.

**El calendario es una seccion propia** (`EventoDistrito`), no una tabla
de la tienda. El distrito carga ahi sus eventos y fechas importantes en
`/admin/calendario`, y marca cuales habilitan retiro y hasta cuando. La
tienda lo usa de rebote: cuando un club acepta que un producto se retire
en un evento, lo que elige es una fila de esa tabla.

Un evento **sin publicar no existe para nadie de afuera**: no sale en la
lista y su pagina da 404, no una pagina vacia. Es la misma regla que el
Informativo. Y el slug **no se recalcula al editar**, porque el link del
evento es justamente lo que alguien reparte por WhatsApp: corregirle una
coma al titulo no puede romperlo.

La pantalla publica agrupa por mes y no dibuja un almanaque. El distrito
tiene unos pocos eventos grandes por año: una grilla de 31 casilleros para
cuatro eventos es mucho dibujo, poca informacion, y se lee peor en un
telefono. La portada muestra los tres proximos y manda al calendario.

**No todo lo que va al calendario es un evento al que se va.** La mitad de
lo que el distrito necesita avisar son fechas: hasta cuando se manda la
intencion de organizar algo, desde cuando se puede postular a una beca. De
ahi `tipo` (evento, apertura, fecha limite): misma tabla, porque van al
mismo calendario y la gente las busca en el mismo lugar, pero una fecha
limite no pregunta lugar ni cronograma, y en el .ics sale como
`TRANSP:TRANSPARENT`, que es "recordatorio" y no "estoy ocupado".

Un evento tambien dice **para quien es** (`ramas`: Rotary, Rotaract,
Interact, y se puede marcar mas de una) y **como se participa**
(`modalidad`). Vacio en ramas quiere decir abierto a todos, y el filtro
publico **nunca lo esconde**: hacerlo al reves sacaria del calendario
rotario justo los eventos abiertos, que son a los que puede ir mas gente.

El filtro de la pantalla publica corre en el navegador y no en el
servidor: son decenas de filas, no miles, y asi tocar un chip es
instantaneo en vez de una vuelta al servidor con la pagina parpadeando.

El **cronograma** es una tabla aparte (`EventoCronograma`) y no un texto
largo adentro del evento, porque se carga despues, a pedazos y por varias
personas: con un cuadro de texto, cada agregado es volver a escribir todo
y pisarse con el de al lado.

### Anotarse a un evento y pagar la entrada

Cada evento elige **cómo se anota la gente** (`inscripcion`), y son tres
cosas distintas:

- **`NINGUNA`** — se avisa y se va. Es lo normal en una reunión abierta.
- **`EXTERNA`** — el botón manda al formulario de Google que el
  organizador ya tenía (`inscripcionUrl`). Acá no queda ninguna lista, y
  eso es a propósito: la mitad de los eventos del distrito se organizan
  con un formulario que ya circuló por WhatsApp, y obligar a rehacerlo
  en el sitio es la forma de que el evento no se cargue.
- **`PROPIA`** — se anotan acá, con cupo si hay y con la entrada cobrada
  por transferencia o Mercado Pago. Queda la lista para controlar en la
  puerta.

Lo que es igual al resto del sitio, y por los mismos motivos:

- **Se paga como en la tienda y en los bonos**: transferencia con la
  captura que sube el que se anotó y confirma una persona, o Mercado
  Pago, que se acredita solo. Es la misma `crearPreferencia()`, con
  `external_reference` `inscripcion:<id>`, y el mismo webhook: el bono
  manda el número pelado y la tienda `pedido:<id>`.
- **Quien cobra es un titular con ficha de vendedor**
  (`TiendaVendedor`), no el evento. El CBU, el alias y la cuenta de
  Mercado Pago ya cuelgan del titular: armar una segunda forma de
  cobrar para las entradas obligaría al mismo club a cargar dos veces lo
  mismo. Sin ficha activa la ruta no deja guardar el precio.
- **Las reglas viven en un archivo sin Prisma**
  (`lib/inscripciones-tipos.ts`), y la pantalla y la ruta corren **la
  misma** `porQueNoEntra()`: la pantalla para avisar antes de mandar, la
  ruta porque el formulario se puede saltear y porque entre que se
  dibujó la página y el click el cupo se pudo llenar.
- **Los lugares de Mercado Pago se sueltan a la media hora** y los de
  transferencia no, igual que las reservas del bono y de la tienda.
  Lo hace `liberarInscripcionesVencidas()` al leer, no un cron.
- **El aviso al celular sale cuando hay algo que mirar**, no al
  anotarse: una inscripción recién hecha espera al que se anotó, no al
  distrito. Sale cuando entra el comprobante o cuando MP acredita, y va
  a quien tenga `calendario.inscripciones` (`avisarPorPermiso()`).

Y lo que es propio de esto:

- **Los datos salen del perfil, no de un formulario.** Nombre, correo,
  teléfono y DNI ya están cargados: volver a pedirlos es escribir dos
  veces lo mismo, y encima quedarían dos versiones del teléfono de la
  misma persona. Por eso hay que tener cuenta para anotarse, y la
  pantalla lista lo que falte con un link a `/mi-cuenta` en vez de
  mandar ahí sin decir nada. Lo único que se pregunta de más es
  `preguntaExtra`, un campo de texto que carga el que arma el evento.
- **Una inscripción puede llevar varios lugares** (hasta 10). El que va
  con la familia se anota una vez: dos filas con el mismo apellido es
  lo que hace que en la puerta se tilde una y quede la otra. Por eso el
  cupo cuenta `cantidad` y no filas.
- **El código es lo que se muestra en la puerta**, de 8 letras sin las
  que se confunden (ni O ni 0, ni I ni 1), escrito en dos grupos de
  cuatro. Se chequea contra la base al crearlo: es corto a propósito,
  porque se lee en voz alta.
- **Confirmar el pago y acreditar la llegada son dos cosas.** Pagó
  quien transfirió; llegó quien apareció. El día del evento la lista se
  mira parada en la puerta, y lo que se toca ahí es "Llegó", que se
  puede destildar.
- **Con gente anotada no se cambian las reglas**, igual que una subasta
  con ofertas: el modo, el precio y quién cobra quedan fijos, y el cupo
  no puede bajar de los lugares ya tomados. El texto, las fechas y subir
  el cupo sí.
- **Un evento con inscripciones no se borra**, por lo mismo que uno con
  pedidos para retirar: se saca del calendario.
- **Sin fecha de cierre, la inscripción cierra cuando empieza el
  evento**, y una fecha de cierre cargada vale hasta las 23:59 de ese
  día: "cierra el 10" incluye el 10 entero.
- **La entrada (`/inscripcion/<id>`) no pasa por
  `exigirSeccion("calendario")`**, por lo mismo que el arrepentimiento
  no pasa por el de la tienda: si mañana el distrito reserva el
  calendario a socios, el que ya pagó su entrada tiene que poder abrirla
  igual. Se abre comparando el correo de la sesión con el de la
  inscripción.

```bash
node ./scripts/respaldo.mjs                        # siempre primero
node ./scripts/migrar-eventos-inscripcion.mjs      # 1 tabla nueva + 8 columnas opcionales en EventoDistrito
```

### Sincronizar con Google y Apple

`/calendario.ics` es el calendario entero en iCalendar, para
**suscribirse**: el calendario de la persona vuelve a pedirlo cada tanto,
asi que un evento que el distrito corre de fecha se corre solo en el
telefono de todos. `/calendario/<slug>/evento.ics` baja uno solo, que
entra una vez y **queda congelado**: por eso la pantalla ofrece primero
suscribirse.

Dos cosas que no son obvias y rompen en silencio:

- **El UID tiene que ser estable entre descargas.** Sale del id de la base
  y del dominio, no de la fecha ni del titulo, que son justamente las dos
  cosas que cambian. Con un UID que cambia, cada relectura agrega un
  evento duplicado en vez de actualizar el que ya estaba.
- **Van todos los eventos publicados, tambien los que ya pasaron.** Desde
  el lado del calendario de la persona, una entrada que desaparece del
  archivo es una entrada cancelada: mandando solo los futuros, su historial
  se borraria solo al dia siguiente de cada evento.

El link de Google es el suyo (`calendar.google.com`) y el de Apple es
`webcal://`, que es el mismo https con otro nombre y es lo que hace que
Apple y Outlook se ofrezcan a suscribirse en vez de bajar el archivo.

**Lo que pide la ley.** El comprador tiene que poder ver, antes de pagar,
a quien le compra (razon social, CUIT, domicilio y contacto del club: por
eso existe `TiendaVendedor`), el precio final con envio incluido, y las
condiciones; queda guardado cuando las acepto. El **boton de
arrepentimiento** (Resolucion 424/2020) tiene que estar a la vista en la
pagina principal y resolverse en 10 dias corridos: lo que se pide queda en
`Arrepentimiento`, en el panel, porque el que tiene que contestar es el
club y por correo no se entera. **La factura la hace cada club por fuera
del sitio.**

Las tres pantallas que eso obliga a tener: `DatosDelVendedor` se dibuja en
la ficha del producto, en el checkout y en el comprobante —las tres veces
el mismo componente, porque es el dato que no puede quedar desactualizado
en una sola—, `/terminos` son las condiciones de compra y
`/arrepentimiento` es el formulario, linkeado desde el pie de **todas** las
pantallas. Esa pagina **no pasa por `exigirSeccion("tienda")`**: si el
distrito reservara la tienda a socios, el que compro antes se quedaria sin
poder arrepentirse. Y no pide sesion ni la fecha del pedido: se identifica
con el numero y el correo, y el plazo lo cuenta el club, porque el sitio no
sabe cuando se entrego.

### Como se compra

El carrito **vive en el navegador** (`localStorage`, `lib/carrito.ts`), no
en la base. El que compra una remera casi nunca tiene cuenta todavia, y
guardar carritos en la base significa una fila por cada persona que mira la
tienda y se va. Se guardan solo el id de la variante y la cantidad: el
precio, el stock y si el producto sigue publicado se resuelven contra la
base en cada pantalla (`resolverCarrito()`), asi un carrito de hace una
semana no cobra el precio de hace una semana.

- **Se lee con `useSyncExternalStore`, no con un efecto.** En el servidor no
  hay `localStorage`, asi que el primer dibujado va vacio y el navegador lo
  corrige; con `useState` + `useEffect` React avisaba de un cambio de estado
  adentro de un efecto y, peor, se podia ver el contador en cero un
  instante.
- **Un carrito por club, que se pagan por separado.** Ya estaba decidido
  arriba; la pantalla del carrito lo muestra tal cual, una tarjeta por club
  con su boton de comprar.
- **Para mirar y para armar el carrito no hace falta cuenta. Para terminar
  la compra si.** No es por registrar gente: es que el pedido tiene que
  decir a donde se despacha y a quien reclamarle, y pedirle todo eso en el
  checkout a alguien que ya lo tiene cargado en su perfil es escribir dos
  veces lo mismo. El checkout manda a `/entrar?volverA=...` y vuelve solo.
- **Una cuenta sin correo no puede comprar.** Las que crea el panel pueden
  no tenerlo, y el comprobante del pedido se identifica por correo. Antes la
  pantalla redirigia a `/mi-cuenta` sin decir nada, que se lee como que el
  sitio se colgo: ahora lo lista como un dato que falta y explica que con
  Google se completa solo.
- **El pedido no guarda `usuarioId`: guarda el correo.** Es el mismo motivo
  por el que el vendedor tiene ficha propia. Lo vendido tiene que seguir
  diciendo a quien se le mando aunque la cuenta se borre, y el comprobante
  se abre comparando el correo de la sesion con el del pedido.
- **El envio se vuelve a cotizar en el servidor al crear el pedido.** La
  pantalla cotiza mientras se escribe el codigo postal (con medio segundo de
  espera, para no pegarle a la API en cada tecla), pero ese numero llega del
  navegador: el total que se cobra lo arma la ruta.
- **Mientras falte el codigo postal, el renglon del envio no dice "sin
  cargo".** Decia, y se lee como envio gratis; ahora dice que falta el dato
  y el total avisa que todavia hay que sumarle el envio.

### A donde transfiere el comprador

`TiendaVendedor` tiene `cbu` y `alias`, opcionales. Van ahi y no en
`lib/campanias.ts` como los del bono porque **cada club cobra en lo suyo**
y las fichas se dan de alta desde el panel, no en un deploy. Si los dos
estan vacios y el club no conecto Mercado Pago, no hay con que pagarle: el
checkout no ofrece transferencia y **la ruta tambien lo rechaza**, porque
entre que se dibujo la pantalla y el click el club pudo borrar el alias.

### Del pedido hecho al pedido entregado

`PENDIENTE` → `PAGADO` → `EN_PREPARACION` → `ENVIADO` o `ENTREGADO`, y
`CANCELADO` desde cualquiera. Lo que mueve cada paso:

- **De PENDIENTE a PAGADO hay dos caminos y los dos pasan por
  `confirmarPedido()`**, igual que las ordenes del bono: el club confirma
  la transferencia desde el panel, o el webhook de Mercado Pago acredita.
  El `external_reference` del pago es `pedido:<id>` y el bono manda
  `orden:<id>`, que es lo que le permite al mismo webhook atender las dos.
  Ahi recien **baja el stock y se libera lo reservado**, en la misma
  transaccion.
- **El comprobante de la transferencia lo sube el comprador en
  `/pedido/<id>`** y se guarda en la base, no en Blob: es la captura de una
  transferencia, no una foto de producto, y no tiene que quedar en una URL
  publica. Se guardan los bytes, el tipo y el sha256.
- **El aviso al celular sale cuando hay algo que mirar, no al crear el
  pedido.** Un pedido recien hecho que nadie pago todavia no espera nada del
  club: espera al comprador. El aviso sale cuando entra el comprobante o
  cuando Mercado Pago acredita.
- **El panel se abre en lo que espera algo** (`queEspera()`), y la ficha de
  cada pedido arranca cerrada. Con treinta pedidos abiertos no se encuentra
  el que hay que despachar.
- **Cancelar devuelve el stock de dos maneras distintas**, y esa es la
  unica parte delicada: si el pedido nunca se pago, lo unico que hay que
  hacer es bajar `reservado`; si ya se habia cobrado, el stock ya bajo y hay
  que **sumarlo** de vuelta. Hacer siempre lo mismo deja stock inventado o
  stock perdido.
- **El permiso se chequea contra el titular leido de la base**, no contra
  uno que venga en el pedido (`puedeSobreTitular()`). Es la misma regla que
  la cola de pertenencias.
- **El arrepentimiento no lo resuelve el sitio.** Queda en el panel, en
  rojo, con el plazo escrito, un campo para anotar como se resolvio y un
  casillero para devolver el producto al stock. Quien devuelve la plata es
  el club.

**El envio se cotiza en un solo lugar**: `calcularEnvio()` en
`lib/envio.ts`. Ninguna pantalla sabe como se calcula. La firma ya pide el
destino aunque la tarifa plana de hoy no lo mire, porque agregarlo
despues significaria tocar el carrito, el checkout y la pagina del
producto para pasarles un dato que ya tenian a mano. Y la tarifa base
llega como argumento en vez de leerse de la base ahi adentro: asi la
cuenta se prueba sin levantar Postgres y el archivo no arrastra Prisma al
navegador. Cuando haya credenciales de Andreani se enchufa detras de la
misma funcion y la tarifa fija queda como respaldo para cuando su API no
contesta.

Las cuatro reglas que tiene adentro, con su por que:

- **Se cobra el mayor entre el peso real y el volumetrico** (las tres
  medidas en centimetros divididas por 4000, que es el numero del correo
  y no nuestro), y sobre el total del pedido, no item por item: lo que se
  despacha es un bulto. Por eso el producto pide peso **y** medidas: sin
  medidas, una caja grande y liviana sale mas barata en la pantalla que
  en la ventanilla.
- **Un pedido paga un solo envio**, el mas caro de las tarifas propias de
  sus productos. Sumarlas haria que llevar tres cosas del mismo club
  cueste tres envios.
- **Si un producto viaja gratis a partir de cierto monto, el pedido
  entero viaja gratis.** Va todo en la misma caja, y cobrar el envio
  igual porque el comprador sumo un llavero es la clase de detalle por el
  que se abandona un carrito.
- **Vacio no es cero.** Sin tarifa configurada la tienda dice que no
  puede mandar y ofrece solo retiro; cero es envio gratis, y es una
  decision que alguien toma. Por eso en `Setting` se guarda -1 para "no
  hay".

```bash
node ./scripts/respaldo.mjs           # siempre primero
node ./scripts/migrar-tienda.mjs      # solo crea tablas nuevas
node ./scripts/migrar-tienda-cobro.mjs  # 2 columnas opcionales en TiendaVendedor: cbu y alias
```

## Las subastas

Un club pone algo a subasta a beneficio, la gente oferta desde el sitio y
el club se queda con los datos del ganador. **Acá no se paga nada**: el
pago y la entrega los arregla el club con el ganador, igual que la
factura. Por eso una subasta no es un producto con un flag, es su propia
tabla: no tiene stock, no tiene variantes, no va al carrito y **no tiene
precio hasta que cierra**.

Eso es por dentro. **Por fuera se muestra en la misma grilla que los
productos**, en `/rotashop`: la diferencia le importa a quien la carga,
no a quien mira, que entra buscando algo para comprar y no le interesa
si se paga a precio fijo o se oferta. Separadas eran dos pantallas medio
vacías y la de subastas no la encontraba nadie. Lo que sigue siendo
distinto —el cierre, la modalidad, que no va al carrito— está escrito en
la tarjeta, con su etiqueta "Subasta" y su borde dorado; sin eso, un
precio que sube se lee como el precio de algo que se puede comprar ya.

Hay **cinco modalidades**, en `MODALIDADES` (`lib/subastas-tipos.ts`):
puja abierta, a sobre cerrado, a sobre cerrado con segundo precio
(Vickrey), precio que baja (holandesa) y varias unidades. Cada una trae
escrito en una línea cómo funciona y para qué sirve, y eso es lo que lee
el club en el panel y lo que lee el que oferta: una modalidad que hay que
explicar aparte es una modalidad que nadie elige. Las tres cosas que se
cruzan con cualquiera de ellas son el **precio de reserva** (no se
muestra: si la mejor oferta no llega, queda desierta), el **"lo compro
ya"** y el **incremento mínimo**.

Las decisiones que no son obvias:

- **Los datos de quien oferta no salen nunca a la pantalla pública.** Se
  muestran los montos y la hora, nada más, y solo en las modalidades
  donde la regla es que las ofertas se vean. Eso no está sostenido por
  acordarse de no mostrarlos: la función que usa la pantalla pública
  (`ofertasSinDatos()`) **no sabe leerlos**, así que un `select` de más
  no alcanza para filtrarlos.
- **Las reglas viven en un archivo sin Prisma.** El formulario público es
  un componente de cliente y no puede importar nada que toque la base
  (la trampa de siempre), y además son las cuentas que no pueden estar
  mal: así se prueban sin levantar Postgres. La pantalla y la ruta corren
  **la misma función** (`porQueNoEntra()`): la pantalla para avisar antes
  de mandar, la ruta porque el formulario se puede saltear y porque entre
  que se dibujó la página y el click alguien pudo ofertar más.
- **Una subasta se cierra sola al leerla** (`cerrarVencidas()`), igual
  que las reservas de Mercado Pago y por el mismo motivo: no hay cron en
  Vercel. **Pero no se adjudica sola.** Decidir quién ganó lo hace una
  persona desde el panel, porque una subasta que adjudica sola le avisa a
  alguien antes de que el club haya podido mirar si hubo una oferta en
  broma.
- **Una oferta no se borra: se anula, con motivo.** Queda guardada, igual
  que una venta.
- **Con ofertas entradas no se cambian las reglas.** Se corrigen el
  texto y las fotos; la modalidad, los montos y las fechas no, porque la
  gente ya ofertó sabiendo otra cosa.
- **Sin hora de cierre, cierra a las 23:59 de ese día.** Con 00:00, "la
  subasta cierra el 16" terminaría cuando termina el 15.
- **El reloj del servidor y el del navegador no son el mismo.** En la
  holandesa el precio baja con el tiempo, así que la pantalla se dibuja
  con la hora en que la subasta abrió —que es igual en los dos lados— y
  recién al montar el navegador la corrige. Calcularla al dibujar hace
  que React descarte la página entera.
- **Se pide DNI** además de nombre, teléfono y correo. No evita una
  oferta falsa, pero deja con qué reclamar. Y dos envíos del mismo DNI en
  30 segundos cuentan como uno: es el mismo dedo apretando dos veces.

```bash
node ./scripts/respaldo.mjs           # siempre primero
node ./scripts/migrar-subastas.mjs    # solo crea tablas nuevas
```

## Que se instale en el celular

El sitio es una PWA: desde Chrome en Android ofrece "Instalar app" y
queda con icono propio, sin la barra del navegador. **No es una app de
Google Play**, y esa es la gracia: es la misma web, se actualiza sola y
no hay que publicar una version nueva cada vez que se corrige un texto.
En iPhone no sale el cartel: es Compartir → "Agregar a inicio".

Son tres piezas: `app/manifest.ts`, los iconos de `public/` y
`public/sw.js` con su registro en `components/ServiceWorker.tsx`.

- **El service worker existe para poder instalar, no para cachear.**
  Chrome no ofrece instalar sin uno. Lo unico que hace es contestar la
  pantalla de "sin conexion" cuando falla una navegacion; **no guarda
  ninguna pantalla**, porque casi todo lo que se muestra sale de la base
  —numeros libres, ofertas de una subasta, pedidos— y servir eso de un
  cache deja a alguien eligiendo un numero ya vendido. Es la trampa de
  la memoria corta y el CDN otra vez, pero peor: este cache vive en el
  telefono de la persona y no se limpia con un redeploy. Lo que no es
  una navegacion (la API, las fotos, los estilos) pasa de largo.
- **La pantalla de "sin conexion" esta escrita adentro del service
  worker**, con los estilos pegados, y no es una ruta del sitio: sin
  señal tampoco bajan la hoja de estilos ni el javascript, asi que una
  pagina de Next guardada en el cache se veria sin formato.
- **Hay dos iconos de 512.** Android le recorta un circulo al icono
  (*maskable*), y el que sirve para el navegador queda con los dientes
  de la rueda comidos. El maskable trae el logo al 60% del lado, con
  aire. Se rehacen con `node ./scripts/iconos-pwa.mjs`.
- `appleWebApp` escribe la etiqueta nueva (`mobile-web-app-capable`),
  que es la que pide Chrome; la vieja de Apple va aparte en `other`,
  porque los iPhone viejos solo entienden esa y son los que mas hay
  entre los socios.

### Y en Google Play

**La app de Play es este mismo sitio**: la PWA empaquetada con Bubblewrap
en una TWA (*Trusted Web Activity*). Adentro corre Chrome sin barra de
direcciones, así que cada deploy a Vercel actualiza la app sin pasar por
Play; lo único que obliga a subir un `.aab` nuevo es cambiar
`app/manifest.ts` o el *target API level* anual de Google. Los pasos
están en **`PLAY-STORE.md`**; acá va solo lo que hay que saber antes de
tocar el código.

- **`/.well-known/assetlinks.json` es una ruta y no un archivo de
  `public/`.** Chrome le saca la barra de direcciones a la app sólo si
  encuentra ahí la huella del certificado, y esa huella no se sabe hasta
  que Google firma la app. Sale de `TWA_PAQUETE` y `TWA_HUELLAS`.
- **Son dos huellas, no una**: la de la clave de carga y la que genera
  Play al volver a firmar. Con una sola, anda en el teléfono del que
  compiló y muestra la barra en el de cualquiera que la baje de Play.
- **Sin las variables contesta 404, a propósito.** Un archivo con una
  huella de mentira hace que Chrome lo dé por bueno y deje de
  reintentar, y después no se entiende por qué sigue apareciendo la
  barra.
- **La app queda atada a un dominio.** Publicar con el `.vercel.app` y
  mudarse después obliga a publicar otra versión, y al que no actualice
  le vuelve la barra. Por eso el dominio propio va antes que todo lo
  demás.
- **Play no publica sin política de privacidad** en una URL pública y
  alcanzable desde adentro de la app: es `/privacidad`, linkeada desde
  el pie, que es lo único que está en todas las pantallas. Lo que
  declara el formulario de "Seguridad de los datos" de Play tiene que
  coincidir con esa página: **un dato nuevo en el sitio se toca en los
  dos lados**, y el que se olvida es el de Play.
- **Para el menor de 18, la cuenta es libre y la compra no.** Crear la
  cuenta, mirar el sitio y cargarse el perfil no piden permiso de nadie:
  en Interact hay socios menores y dejarlos afuera del sitio es dejarlos
  afuera de su propio club. Lo que pide el permiso de quien está a cargo
  es **comprar y anotarse a un evento**, que es donde hay plata y hay que
  ir a algun lado. Está dicho en `/privacidad` y en `/terminos` **con la
  misma regla en los dos**: la política y las condiciones de compra se
  leen juntas, y si una dijera que hace falta permiso para tener cuenta,
  el formulario de Play queda declarando algo que el sitio no hace.
  **Todavía no hay nada en el checkout ni en la inscripción que lo
  pregunte**: hoy es una condición escrita, no un casillero.
- **`/instalar` existe porque instalar una web es la función mejor
  escondida de los teléfonos.** En Android a veces sale el cartel y a
  veces no; en iPhone no sale nunca y hay que ir a Compartir → "Agregar
  a inicio", con cualquier navegador. Las tres instrucciones se dibujan
  siempre, sin detectar el aparato: la detección se equivoca con los
  iPad, y el que no encuentra la suya se queda sin saber qué hacer. El
  único atajo es `BotonInstalar`, que aparece donde el navegador dispara
  `beforeinstallprompt`.
- **En App Store no.** Apple rechaza con frecuencia las apps que son
  sólo un sitio adentro de un envoltorio (regla 4.2), cobra US$ 99 por
  año y pide una Mac con Xcode. "Agregar a inicio" deja lo mismo, y es
  además la única forma de que lleguen los avisos en iPhone.

## Los avisos al celular

Lo que hay que ir a hacer le llega al teléfono del que lo puede hacer:
un comprobante esperando que lo miren, un pago de Mercado Pago que
entró, una oferta nueva, una subasta que cerró. Se prenden en
`/admin/avisos`.

- **Son solo para los del panel.** Al que compra o oferta no le llega
  nada: no tiene cuenta, y pedirle que acepte notificaciones de un sitio
  donde entra una vez es perder la venta. Con esa persona se habla por
  teléfono.
- **Quién recibe sale de los permisos que ya existen**, no de una lista
  de suscriptores: el que puede confirmar las ventas de una campaña
  recibe los avisos de esa campaña (`ventas.confirmar`), y el que maneja
  las subastas de un club recibe las de ese club (`tienda.subastas`). Una
  lista aparte es lo que queda viejo cuando cambia la comisión del club.
  Por eso tampoco hay un permiso `avisos.*`: un casillero más que alguien
  se olvida de tildar, y el resultado de olvidarlo es que no se entera.
- **Se prenden por teléfono, no por cuenta.** Lo que se guarda en
  `SuscripcionPush` es la dirección que da el navegador de ese aparato.
  La misma persona entra desde la computadora del club y desde su
  celular: la pantalla dice "en este teléfono" y lista los otros, porque
  si no, el que ya los prendió en el celular ve el botón apagado en la
  computadora y cree que no le andan.
- **En el aviso no van datos de nadie.** Se ve en la pantalla bloqueada
  del teléfono, que mira cualquiera que pase: van el monto y el título,
  nunca el nombre, el teléfono ni el DNI del que ofertó. Para eso está el
  panel, con sesión.
- **Un aviso que no sale no puede voltear nada.** `avisarA()` nunca tira
  y tiene techo de 4 segundos (`conLimite`): un pago se confirma igual si
  el servicio de push no contesta, y el comprador no espera por un aviso
  que no es para él. Si el teléfono ya no existe (404 o 410 del servicio
  de push) la fila se borra en el acto, y a los 3 fallos seguidos
  también: reintentarla para siempre es frenar los avisos de los demás.
- **La etiqueta es lo que evita la pila de avisos.** Todos los de una
  subasta llevan `subasta-<id>`, así que en una puja movida queda el
  último y no veinte apilados.
- **El aviso de "cerró una subasta" sale una vez.** `cerrarVencidas()`
  la dispara cualquiera que abra la pantalla pública, así que cierra cada
  subasta con un `updateMany` que vuelve a pedir el estado y avisa solo si
  esa llamada fue la que la cerró. Sin eso, el aviso salía una vez por
  visitante.
- **La llave de emergencia no recibe avisos.** No es una persona: no hay
  a quién colgarle la suscripción. La pantalla lo dice en vez de mostrar
  un botón que no va a andar.
- En iPhone **solo funcionan si el sitio está agregado a la pantalla de
  inicio** y se abre desde ese ícono. Es de Apple, no nuestro.

Hacen falta `PUSH_VAPID_PUBLICA` y `PUSH_VAPID_PRIVADA` (están
explicadas en `.env.example`). Sin ellas la pantalla avisa que faltan y
el resto del sitio no se entera.

```bash
node ./scripts/respaldo.mjs       # siempre primero
node ./scripts/migrar-push.mjs    # solo crea la tabla de suscripciones
```

## Las cuentas y quién es cada uno

Cualquiera puede tener cuenta: el que organiza un bono, el que escribe
el Informativo y el que entró una vez a comprar un bono. **Es una sola
clase de cuenta.** Lo que cambia es lo que tiene colgado: los permisos
(qué puede hacer en el panel) y la pertenencia (quién es en la familia
rotaria). Dos sistemas de login hubieran sido dos tablas de sesión y
gente con dos cuentas.

Se entra de dos maneras y las dos llevan a la misma cuenta: con Google o
con correo y contraseña. `/entrar` y `/crear-cuenta` son las pantallas
públicas; `/admin` sigue teniendo su propio formulario porque es el
único con la clave de emergencia, que es la puerta de servicio y no
tiene que estar a la vista.

### La pertenencia son tres datos, no una categoría

`rama` (Rotary, Rotaract, Interact o vacío), `vinculo` (socio o
aspirante) y `club`. Sueltos porque se mueven por separado: se puede ser
aspirante de Rotaract hoy y socio en marzo sin cambiar de rama. Con una
sola lista de "tipos de usuario" habría que inventar "rotaractiano
aspirante sin verificar" y las otras once combinaciones.

**El aspirante existe** porque el que está por entrar a un club ya
participa de casi todo, y dejarlo como "no pertenece" lo deja afuera
justo de lo que tiene que ver para decidir si se suma.

### Se declara, pero lo confirma otro

`vinculoEstado` va de `SIN_DECLARAR` a `DECLARADO`, y de ahí a
`VERIFICADO` o `RECHAZADO`. Lo reservado a socios se abre **solo con
VERIFICADO**: si alcanzara con declararse, no habría nada reservado,
porque cualquiera elige "Rotary" en un desplegable. Declararse igual
sirve: la cuenta funciona, la persona compra y oferta, y queda en la
cola.

Confirma una de dos cosas:

- **El cruce con el padrón de My Rotary**, cuando el correo de la cuenta
  está en `ClubSocio` y es del club que declaró. Queda anotado como
  `verificadoPor = "padron"`. Hacer esperar a alguien para que una
  persona confirme lo que la base ya sabe es la forma más segura de que
  la cola no se mire nunca.
- **Una persona con `socios.verificar` sobre ese club.** Es el camino de
  Rotaract e Interact siempre: el padrón de My Rotary lista los clubes
  Rotaract pero no a sus socios, e Interact no figura. No es una
  limitación a arreglar, es cómo es el padrón.

La cola está en **`/admin/pertenencias`** ("Por confirmar"). Tres cosas
decididas ahí:

- **El link se ofrece con el permiso sobre un solo club**, no con el
  permiso sin acotar: el que más lo usa es el presidente de un club, y
  con `puedeSinAcotar` el único que vería la sección es el distrito.
- **El club que manda es el que declaró la persona, leído de la base**, no
  uno que venga en el pedido. Si llegara de afuera, cualquiera con
  permiso sobre un club podría confirmar al que dijo ser de otro.
  Comparar con `mismoClub()` tiene además un efecto buscado: el Rotary
  club y su Rotaract apadrinado cuentan como el mismo, y es justo quien
  tiene que confirmar a un rotaractiano.
- **No se decide dos veces.** `verificar()` y `rechazar()` vuelven a
  pedir DECLARADO en el `where` y devuelven false si no fueron ellas las
  que decidieron: la cola se abre en dos pestañas, y sin eso el segundo
  clic pisa en la auditoría el nombre del que había decidido primero.
  La pantalla dice "ya lo miró alguien" en vez de un error.

Y **la cookie del color se reescribe al abrir `/mi-cuenta`**
(`ActualizarApariencia`), porque entre que alguien entró y que le
confirmaron el club pasan días: sin eso tendría que cerrar la sesión y
volver a entrar para ver los colores de su rama, que es lo último que se
le ocurre probar. La escribe el navegador y no el servidor porque una
pantalla no puede escribir cookies mientras se dibuja, y **se puede
justamente porque esa cookie no es secreta**.

**Dos listas de clubes conviven y hay que poder cruzarlas.**
`DISTRICT_CLUBS` (`lib/clubs.ts`) viene del padrón y escribe "Neuquén" o
"Cipolletti (Rotaract)". `ClubDatos`, que es la de contactos, escribe
"Rotary Club de Neuquen". Ninguna se puede renombrar: una es la fuente
oficial para cotejar y la otra es lo que ya está cargado. Por eso
comparar clubes es `mismoClub()` y no un `===`.

### Entrar con Google

A mano y sin librería, como el OAuth de Mercado Pago: son dos pedidos y
una cuenta de validaciones, y una librería de autenticación traería su
propio modelo de usuarios y sesiones justo donde ya hay uno que funciona.

- **La cuenta se reconoce por el `sub` de Google, no por el correo.** El
  `sub` no cambia nunca; el correo sí. Y en un dominio propio, un correo
  que se libera puede terminar en manos de otro, que entraría a la
  cuenta del anterior.
- **El correo se usa una sola vez, para enganchar.** Si ya hay cuenta con
  ese correo y Google dice que está verificado, se enganchan las dos en
  vez de crear otra: es la misma persona, y dos cuentas significan
  permisos en una y compras en la otra.
- **El `id_token` no se verifica contra la firma de Google** y está bien:
  no llega por el navegador, llega de contestarnos el endpoint de token
  por TLS con nuestro secreto. Igual se chequean `aud`, `iss` y `exp`.
- Hacen falta `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` (están
  explicadas en `.env.example`, con las dos URL de redirección). Sin
  ellas el botón no aparece y se entra con contraseña.

### El color de la página según la rama

Rotary azure, Rotaract cranberry (#d41367) e Interact sky blue
(#00a2e0), los tres del brand center de Rotary. Es la misma página con
otra paleta: se pisan las variables CSS de `:root` sobre
`html[data-rama=...]` y cambia todo lo que usa `bg-rotary-azure`, sin
tocar una pantalla.

**Y no es sólo el color.** El logo del encabezado, el nombre con el que
el sitio se presenta y el encabezado de la portada también cambian: son
**tres caras** —el que entra sin cuenta ve la misma que un rotario, porque
el sitio es del distrito— y se cargan en `/admin/apariencia`
(`apariencia.editar`, sin acotar: la cara de Rotaract la ven los
rotaractianos de los 119 clubes).

- **Lo que no se carga no queda vacío: queda como el distrito**, campo por
  campo. Es la regla de las secciones —lo que no está configurado está
  abierto— y es lo que permite cargarlo de a poco: el logo hoy, la portada
  el mes que viene, sin que en el medio un rotaractiano entre a una
  pantalla a medio hacer.
- **El logo se sube desde el panel, no va en `public/`.** Los logos de
  Rotaract e Interact salen del Brand Center de My Rotary, que pide cuenta:
  no pueden estar en un repositorio público, y cargarlos no puede depender
  de un deploy. Se guarda en `Setting`, una fila por cara
  (`apariencia.rotaract`), sin migración.
- **Sólo una URL de nuestro propio Blob**, igual que la foto de perfil: si
  se aceptara cualquiera, el encabezado del sitio sería la forma de hacer
  que todo el que entra le pegue a un servidor de afuera. Y nada de SVG,
  que es un documento que puede traer script y acá se dibuja en todas las
  pantallas.
- **En una pantalla de campaña manda la campaña.** El que compra el bono
  de Cipolletti ve esa marca aunque sea interactiano; la rama sólo pinta
  donde el logo era el del distrito.
- **La tipografía no cambia**, y no es un olvido: la familia Rotary usa
  las mismas tipografías para las tres ramas. Lo que distingue a cada una
  en el brand center es el color, que es lo que ya cambia.

**Y no se lee de la sesión.** Leer la sesión en el layout raíz sería una
consulta más en cada visita, de cada persona, para pintar unos colores,
y encima un parpadeo: el color llegaría después del primer dibujado.
(Que el layout hoy sea dinámico por la barra de secciones no cambia
esto: lo que cuesta no es ser dinámico, es la consulta y el parpadeo.)
Va en una cookie **que no es secreta a propósito** (`apariencia`, ver
`lib/tema.ts`), y un script de dos líneas en el `<head>` le pone
`data-rama` al `<html>` antes del primer dibujado. Que cualquiera la
pueda editar no importa: lo único que consigue es ver su propia
pantalla de otro color. **No abre nada** — eso lo decide la sesión, que
sí es httpOnly y vive en la base.

Solo pinta la pertenencia **verificada**. Si el color saliera de lo
declarado, cambiar de color sería elegir una opción en un desplegable.

### El perfil de cada uno

Arriba a la derecha de **todas** las pantallas hay un circulito: la foto
de la persona, o sus iniciales. Lleva a `/mi-cuenta`, al panel si tiene
permisos, y a salir.

- **Flota y no está adentro del encabezado.** `SiteHeader` no se dibuja
  en la portada ni en la home de cada campaña, que traen su propia
  marca, y ahí también hay que poder entrar a la cuenta.
- **Sale de la cookie, no de la sesión**, por lo mismo que el color:
  está en el layout raíz y leer la sesión ahí sería una consulta más por
  visita, más el parpadeo de dibujarlo después. Por eso la cookie lleva,
  además de `tema` y `nombre`, la `foto`, si `falta` cargar datos y si
  tiene `panel`. Nada de eso decide acceso: el que la edite a mano
  consigue verse con otro nombre en su propia pantalla.
- **No se dibuja en `/admin`**: la barra del panel ya tiene el nombre y
  el botón de salir, y dos lugares para lo mismo terminan con alguien
  apretando el que no cierra sesión.

En `/mi-cuenta` se cargan nombre, foto, teléfono, DNI, cumpleaños,
domicilio y, para el que es de la casa, el número de socio de My Rotary
y el cargo en su club. Las decisiones:

- **No hay nada obligatorio salvo el nombre.** La persona entró a
  comprar un bono, no a llenar una ficha: un formulario que no deja
  guardar hasta completarlo es un formulario que no se completa. Lo que
  sí hace la pantalla es decir qué falta y para qué sirve, y el
  circulito lleva un punto dorado mientras falte algo.
- **El cumpleaños se guarda a mediodía UTC.** A medianoche, en el huso
  argentino cae a las 21 del día anterior y el saludo sale un día antes.
- **El número de socio de My Rotary confirma la pertenencia solo**, y es
  mejor llave que el correo: el correo cambia, se comparte entre un
  matrimonio y se reasigna cuando alguien deja el club; el id no.
  Igual tiene que coincidir el club, o cualquiera se declararía de otro.
  Como el id se carga en el perfil y el club se declara en otra pantalla
  —casi siempre antes—, `reintentarPadron()` vuelve a probar el cruce
  cada vez que se guardan los datos: sin eso, el que se declara el lunes
  y carga su id el martes se queda en la cola sin entender por qué.
  **Al RECHAZADO no se le reabre nada**: alguien ya lo miró, y darse
  vuelta cargando un id es justo lo que no puede pasar sin que nadie lo
  vea.
- **El cargo es declarado y no da ningún permiso.** El de My Rotary vive
  en `ClubSocio.rol` y lo pone el padrón. Que alguien se anote
  "presidente" no le abre nada: los permisos los da el panel.
- **En la auditoría van los nombres de los campos cargados, no los
  valores.** Es la ficha personal de alguien y el registro lo lee
  cualquiera que administre el panel.
- **La foto solo puede ser una URL de nuestro propio Blob.** Si se
  aceptara cualquiera, el perfil de una persona sería la forma de hacer
  que todo el que abre el panel le pegue a un servidor de afuera.

### Lo tuyo: encontrar lo que uno compró

Arriba de los datos, `/mi-cuenta` lista **los bonos, los pedidos del
Rotashop, las entradas a eventos y las ofertas en subastas** de quien
está mirando, cada fila con link al comprobante que ya existía. Antes de
esto el único camino a `/orden/<id>` o a `/pedido/<id>` era la pestaña
abierta o el correo de confirmación: el que la cerraba se quedaba sin
forma de volver a sus números.

- **Se busca por correo y no por `usuarioId`**, que es como están
  guardadas las cuatro cosas y como las abre cada comprobante. Una cuenta
  del panel sin correo no tiene nada que mostrar, y es correcto: no
  compró nada.
- **Va arriba de los datos.** El que vuelve a esta pantalla vuelve a
  buscar un comprobante, no a corregirse el teléfono.
- **Diez de cada cosa, y dice cuántas quedaron afuera.** Es la misma
  regla que el buscador del padrón: se piden once para saber si falta
  alguna sin una consulta de más. Sin techo, el que vende en su club se
  lleva la pantalla entera.
- **Las ofertas se agrupan por subasta.** En una puja abierta la persona
  oferta cinco veces y las cinco son la misma historia: queda una fila con
  su mejor oferta en pie y cuántas veces ofertó.
- **"Vas ganando" solo en la puja abierta.** A sobre cerrado sería contar
  justo lo que la modalidad esconde, y en la de varias unidades "primero"
  no quiere decir nada, porque ganan los primeros N. De los demás que
  ofertaron no sale nada a la pantalla, ni el monto que hay que superar.
- **`PENDIENTE` son dos cosas y se dicen distinto**: "Falta pagar"
  mientras no haya captura subida, "Lo están mirando" cuando ya la hay. Un
  solo texto deja al que ya transfirió creyendo que le falta hacer algo.
- **Si no compró nada, la sección no se dibuja**, como una sección vacía
  de la revista: un título con nada abajo se lee como que algo se rompió.

```bash
node ./scripts/respaldo.mjs         # siempre primero
node ./scripts/migrar-cuentas.mjs   # columnas nuevas en Usuario y CuentaExterna
node ./scripts/migrar-perfil.mjs    # las siete del perfil, todas opcionales
```

## Quién ve cada sección

No está escrito en el código para quién es cada sección del sitio: se
elige en **`/admin/secciones`**, sección por sección y rama por rama.
Con una lista cableada, abrirle el Informativo a los rotaractianos en
marzo sería un deploy; acá es un casillero.

Las secciones están en `lib/secciones-tipos.ts`: bonos, subastas,
tienda, Informativo, calendario, y las cinco del distrito que todavía no
tienen contenido (Rotary, Rotaract, Interact, intercambios y becas).
Cada una se guarda con tres datos —`publico`, qué `ramas` y si es
`soloSocios`— por lo mismo que la pertenencia son tres: "Rotary y
Rotaract, solo socios" y "cualquiera de la familia" son dos
combinaciones de los mismos campos, y con una lista de categorías habría
que inventar una por cada cruce.

- **El que no entra ve un cartel, no un 404.** Dice para quién es la
  sección —"esta sección es solo visible para los socios de Rotary y
  Rotaract"— y qué le falta a quien está mirando, que no es lo mismo
  para el que no inició sesión que para el que declaró su club y espera
  que se lo confirmen. Con sesión sin empezar, un botón para entrar.
  **Antes daba 404 y el cambio tiene un costo que se asumió**: el cartel
  le avisa a cualquiera que el distrito tiene una revista. Lo que sigue
  sin salir es lo que hay adentro, que es lo reservado, y a cambio el
  socio al que le falta la confirmación entiende por qué no entra en vez
  de creer que el sitio está roto.
- **Y el link se dibuja igual, con un candado.** Esconderlo era
  coherente con el 404; con el cartel es peor que mostrarlo, porque el
  que se queda afuera no tiene cómo enterarse de que hay una sección que
  se le va a abrir sola cuando le confirmen el club.
- **Lo que no está configurado está abierto.** Es la decisión importante
  de todo esto: con "reservada" por omisión, agregar una sección nueva
  la dejaría invisible para todos hasta que alguien se acuerde de ir al
  panel, y nadie se acuerda.
- **Reservada quiere decir pertenencia VERIFICADA.** Si alcanzara con
  declararse no habría nada reservado: declararse es elegir una opción
  en un desplegable.
- **El que tiene el permiso de esa sección en el panel entra siempre**,
  sea o no socio. El primero que se queda afuera de una sección
  reservada es el que la carga, y no poder ver lo que uno acaba de
  publicar se lee como que se rompió algo. Cuál es el permiso de cada
  sección está en `SECCIONES`, y el `satisfies` de abajo de la lista es
  lo que hace que un permiso mal escrito no compile.
- **Destildar la última rama no hace nada.** Eso sería "reservada para
  nadie", que no es lo que quiso hacer el que destildó.
- **Los bonos no se pueden reservar, ni por error.** Están en
  `SIEMPRE_ABIERTAS`: el panel no ofrece el casillero, la ruta rechaza
  el pedido y hasta una fila escrita a mano en la base se ignora al
  leer. El que compra un bono casi nunca tiene cuenta —es el vecino al
  que un socio le pasó el link por WhatsApp—, así que un clic de más
  ahí sería cortar la venta sin darse cuenta.
- **Se guarda en `Setting`, una fila por sección**, y no en una tabla
  propia: son unas pocas filas de configuración, que es exactamente para
  lo que existe `Setting`, y una tabla nueva sería otra migración sobre
  una base con una venta en curso.

**Reservar una sección la saca del caché, y eso no se puede evitar.**
Una pantalla que muestra distinto según quién mira no se puede servir
desde un caché compartido: el primero que entra deja su versión guardada
para todos. Por eso las seis pantallas que pasan por el portón —el
Informativo y su edición, el calendario, su evento y los dos `.ics`—
pasaron de `revalidate = 600` a `force-dynamic`. El costo es una
consulta más por visita y lo amortigua la memoria corta de
`lib/secciones.ts`.

Esa memoria corta dura 20 segundos, y es **el techo de lo que tarda en
hacerse efectivo lo que se cambia en el panel**. Vaciarla al guardar no
sirve —la ruta que guarda y la pantalla que dibuja no comparten el
`Map`, que es la trampa de `revalidatePath` otra vez—, así que la
pantalla del panel directamente no la usa (`accesosFrescos()`) y le
avisa a la persona que el cambio tarda hasta medio minuto en verse.

El portón es una línea arriba de todo en cada pantalla:

```ts
const reservada = await porticoDeSeccion("informativo");
if (reservada) return reservada;
```

Devuelve el cartel o `null`, y **no llama a `notFound()`: la URL se
conserva**, así que el que entró por un link de WhatsApp recarga después
de iniciar sesión y ya está adentro. El cartel lo dibuja
`components/SeccionCerrada.tsx`, que es donde vive esa función porque
devuelve JSX.

- **Las rutas de la API siguen contestando 404 o JSON** (`veoLaSeccion`):
  un cartel adentro de un JSON no lo lee nadie.
- **Los archivos que se bajan —el PDF de la revista y los dos `.ics`—
  redirigen al cartel** (`desvioDeSeccion`). Un archivo no puede
  explicar nada: lo abre un visor o el calendario del teléfono, así que
  el único lugar donde el que apretó "bajar la revista" se entera de por
  qué no la tiene es la pantalla.
- **Por qué no está escrita la razón en el código**: el motivo
  (`porQueNoVeo()` en `lib/secciones-tipos.ts`) corre la misma
  `puedeVerSeccion()` que el portón en vez de repetir la regla al revés.
  Dos funciones que opinan sobre lo mismo son un cartel que le explica a
  alguien por qué no entra justo cuando sí entraba.

`seccionesQueVeo()` es lo que usan la portada y la barra de arriba: la
portada esconde los bloques que no tienen nada adentro y la barra marca
con candado las secciones cerradas.

### La barra de secciones y las que todavía no tienen contenido

Arriba de todo, en todas las pantallas menos el panel, está la barra con
las secciones (`components/MenuDelSitio.tsx` arma la lista,
`BarraDelSitio.tsx` la dibuja). En el celular se despliega con un botón:
una fila que se corre al costado esconde justo las últimas y nadie se
entera de que hay más. El orden es el del distrito —primero quiénes
somos, después los programas, al final lo que se hace hoy— y no el de
`SECCIONES`.

**Son siete entradas y ninguna se despliega: cada padre es su propia
página.** Inicio, Rotary, Rotaract, Interact, Intercambios y becas,
Rotashop y Calendario. Lo que colgaría de un menú desplegable está en
una página índice con tarjetas (`components/IndiceDeSeccion.tsx`):
`/rotary` lleva al comité y de ahí a la revista. Un desplegable es lo
que no se puede usar con el dedo en un celular, que es desde donde se
entra casi siempre, y además deja sin lugar propio a la sección padre.
Con la página índice el link se reparte por WhatsApp y lleva a algo.

Cada entrada se ofrece si quien mira ve **alguna** de sus secciones
(`secciones: SeccionId[]`), y se pinta como activa también en las rutas
de adentro (`tambien: string[]`): sin eso, estar en `/tienda` no
iluminaba Rotashop y la barra parecía apagada.

**El logo de arriba vuelve al inicio.** Es lo primero que cualquiera
aprieta para volver, y hasta acá no hacía nada. Lleva a la home de lo
que ese logo representa: el del distrito a `/`, y el de una campaña a la
página de esa campaña, que es la marca que dibuja `SiteHeader` en los
tres pasos de la compra y `BarraDeCampania` en el comprobante.

- **El botón de atrás del navegador no alcanza.** Casi todo el que entra
  llega por un link de WhatsApp: esa es la primera pantalla de su
  historial y atrás no hay nada. Lo mismo el que abre el comprobante de
  su pedido en una pestaña nueva.
- **Es un solo link alrededor de los dos logos**, no uno por logo. En un
  celular, dos destinos pegados del ancho de un dedo se aprietan mal, y
  los dos llevarían al mismo lado.
- **Lleva `aria-label` y no se apoya en el `alt` de cada logo.** Lo que
  el link hace es volver; un lector de pantalla que anuncia "Rotary,
  Moiru" no dice a dónde lleva.
- En la portada y en la home de cada campaña no se dibuja esta barra
  —traen su propia marca adentro del hero— así que ahí no hay nada que
  linkear: ya se está en el inicio.

**Lo que cuelga de una sección lleva una línea de volver**
(`components/VolverA.tsx`): una edición sube al índice del Informativo,
el índice sube al comité y el comité sube a Rotary. Con la barra plana,
estando adentro se ilumina "Rotary" y nada más: no dice que hay dos
escalones en el medio ni cómo volver a ellos, y la revista no tenía
ninguna otra salida —la página de "Otras ediciones" solo se dibuja si hay
más de una publicada y si esa sección está tildada, así que la primera
edición del distrito no iba a tener ninguna—.

- **Es un link y no una miga completa** ("Inicio › Rotary › Comité"). El
  camino tiene dos escalones y el que falta, la portada, ya está en la
  barra como "Inicio".
- **Las pantallas de primer nivel no la llevan**: ahí la barra alcanza.
  `IndiceDeSeccion` la dibuja solo si recibe `vuelveA`.
- **Va arriba del contenido y no abajo**, por lo mismo que la segunda
  línea de Rotashop: queda siempre en el mismo lugar y no hay que ir a
  buscarla al final.
- En la edición se dibuja **en la página y no adentro de
  `RevistaEdicion`**, que lo usan también la vista previa y el formulario
  del panel: ahí un link al índice público no tiene sentido.

**Un comprobante también tiene que tener salida.** `/orden/<id>` no tenía
un solo link adentro: el que cerraba la pestaña se quedaba sin forma de
volver a sus números. Ahora termina en "Ver todas mis compras"
(`/mi-cuenta`, que ya los lista) y en la vuelta a su campaña, y las dos
se dibujan también cuando la orden venció o se canceló, que es justo
cuando la persona quiere volver a comprar.

**Un texto que manda a buscar algo envejece.** `/bonos` decía "usá el
link que te quedó al terminar la compra" para encontrar una orden, y era
cierto hasta que `/mi-cuenta` pasó a listarlas. Lo mismo el "Ver todas
las campañas" de cada campaña, que apuntaba a `/` desde antes de que los
bonos se mudaran a `/bonos`: **cuando algo se muda, los links que lo
nombran no avisan**.

**Rotashop no es una página índice: tiene una segunda línea de barra.**
Abajo de la del sitio aparecen dos solapas —"Tienda y subastas" y
"Bonos"— y se entra directo a la primera
(`components/BarraDeRotashop.tsx`). Una pantalla índice con tres
tarjetas es un clic de más cada vez que alguien quiere mirar qué hay, y
Rotashop es justo la sección a la que se entra a mirar. Lo que colgaba
de ella eran tres cosas, y dos se miran igual: se fundieron en una sola
grilla con chips de filtro (`FiltroRotashop`), como el del calendario y
por el mismo motivo —son decenas de filas, no miles, así que filtra el
navegador—. Los bonos quedan al lado y no adentro de la grilla: son
bonos, con numeración y sorteo, y mezclar números con remeras no ayuda
a nadie.

La línea va **pegada abajo de la barra del sitio y no adentro de cada
pantalla**: así no se mueve al cambiar de solapa, que es lo que hace que
se lean como dos solapas de un mismo lugar y no como dos páginas
distintas. Con una sola solapa visible no se dibuja, porque un botón
único es un título repetido, y afuera de Rotashop tampoco
(`RAICES`).

**Esa barra es lo que volvió dinámico el layout raíz.** Una barra que
muestra distinto según quién mira no puede venir de un caché
compartido. Hoy casi no cuesta nada: al poder reservarse, las pantallas
que se cacheaban ya habían pasado a dinámicas. Lo que **no** cambió es
que el color de la rama y el circulito de la cuenta siguen saliendo de
la cookie: leer la sesión en el layout sigue siendo una consulta más por
visita para pintar colores.

**Las cinco secciones del distrito existen sin contenido a propósito.**
`/rotary`, `/rotaract`, `/interact`, `/intercambios` y `/becas` muestran
`components/EnPreparacion.tsx`: un cartel que dice que la sección viene
y qué va a estar ahí. El lugar se designa antes de escribirlo, así el
menú ya la lista y el link lleva a algún lado en vez de a un 404. No es
un armazón para ir rellenando: cuando una se escriba de verdad, se
reemplaza la pantalla entera.

Las cinco comparten el permiso `paginas.editar` y no uno cada una:
todavía no hay nada que editar, y cinco casilleros que no abren nada son
cinco casilleros que alguien tilda sin saber para qué. Cuando una crezca
y tenga formulario propio, se le agrega el suyo.

## Los distintivos del perfil y los socios PolioPlus

Una persona puede llevar **chapitas** en su perfil, y una chapita puede
darle descuento en la tienda. La primera es la de **Socio PolioPlus**,
pero el catálogo es abierto: las chapitas se crean y se editan en
`/admin/distintivos` (`distintivos.editar`, sin acotar), no se escriben
en el código. El día que el distrito quiera una de "Socio Paul Harris" o
"Donante Extraordinario" no hay que tocar nada.

- **El descuento es el mayor y no la suma.** Dos chapitas del 10% no son
  20% (`descuentoDe()`). Sumar porcentajes es como se termina regalando
  un producto el día que alguien crea la tercera chapita sin acordarse
  de las otras dos.
- **Una chapita no se borra de una persona: se le pone fecha de fin**
  (`hastaAt`). Fue socia ese año y eso no deja de ser cierto; lo que
  deja de valer es el descuento.
- **Los colores salen de una lista cerrada**, por lo mismo que los de
  un bono: lo elegido termina adentro de un `className` y quien carga
  esto no escribe CSS.
- **Se le pone a alguien por correo o usuario, nunca por nombre.** Hay
  dos "María González" en el distrito.
- Las funciones puras viven en `lib/distintivos-tipos.ts` (sin Prisma),
  porque la chapita se dibuja en componentes de cliente: es la trampa de
  siempre.

### El compromiso de un socio PolioPlus

Son **cien dólares por año rotario** al Fondo PolioPlus hasta que la
polio esté erradicada. Casi nadie los manda de una vez: transfiere algo
todos los meses, alguien junta los comprobantes y, cuando llegan a los
100, se los pasa al coordinador de zona, que devuelve el pin y el
certificado. Eso se llevaba en un cuaderno; `lib/polioplus-socios.ts` es
ese cuaderno y el panel sólo lo dibuja.

La persona se inscribe en **`/socio-polioplus`**, que es una pantalla
propia y no un formulario de Google: el texto que firma, la fecha en que
lo firmó y lo que aportó después tienen que quedar en el mismo lugar.

- **La carta compromiso está escrita en el código y se copia entera en
  la fila de cada socio** (`cartaTexto`). Es el texto de un compromiso,
  no una configuración: corregirle una coma mañana no puede cambiar a
  qué se comprometió el que firmó hoy.
- **El año rotario empieza el 1 de julio y se calcula en horario
  argentino** (`anioRotarioDe()`). Una transferencia del 30 de junio a
  las 22 cae el 1 de julio en UTC y se contaría en el año siguiente, que
  es justo el borde donde se cierra el compromiso.
- **Sólo suman los aportes aceptados.** Hasta que el gestor no mira la
  captura no hay plata: el socio puede haber subido la equivocada, y una
  barra que llega a 100 con un comprobante que nadie miró es la forma de
  mandarle al coordinador de zona una tanda que no existe.
- **Los dólares de cada aporte los escribe una persona, no una
  cotización.** El dólar que vale es el que le reconoce Rotary ese mes,
  que no es el del día ni el del banco.
- **Hay dos puertas para cargar un comprobante y una sola función que
  guarda** (`guardarAporte()`): el socio lo sube desde su pantalla y
  queda sin revisar; el gestor lo carga por alguien que se lo mandó por
  WhatsApp y queda aceptado en el acto, porque lo está mirando. Dos
  copias de esto terminan con una validando el tamaño de la imagen y la
  otra no. Al gestor la captura le es **opcional**: a veces sólo tiene el
  extracto del banco a la vista, y obligarlo termina en una foto de la
  pantalla para poder guardar.
- **La captura va en la base y no en Blob**, igual que la de un pedido:
  es la transferencia de una persona y no tiene por qué quedar en una URL
  pública. Se sirve por `/api/admin/polioplus/aporte/<id>/comprobante`,
  que contesta 404 —y no 401— cuando el permiso no cubre ese club.
- **El panel se abre en lo que espera algo** (`queEsperaElSocio()`) y las
  fichas arrancan cerradas, como los pedidos. Pero **la ficha que se toca
  queda abierta**: cada operación puede dejar al socio sin nada
  esperando, y sin eso la tarjeta se cierra sola justo cuando la persona
  está mirando el resultado.
- **Un comprobante que no sirve no se borra: queda con la nota de por
  qué.** El socio la ve en su pantalla y es lo único que le explica que
  tiene que volver a subirlo; borrado, cree que se perdió solo.
- **El permiso es `polioplus.socios`, acotado a un club**, y se chequea
  contra el titular leído de la base (`puedeSobreTitular()`). Los ids son
  correlativos: un titular que llegara en el cuerpo convertiría el
  permiso sobre un club en el permiso sobre todos. Un socio sin titular
  lo gestiona el distrito.
- **Aprobar la inscripción es lo que le pone la chapita**, y darlo de
  baja es lo que se la vence. Al socio sin cuenta no se le puede poner
  ninguna: es socio igual, lo que no va a ver es el descuento, porque el
  descuento se aplica a una sesión.

### El descuento en la tienda

Arriba del catálogo, del carrito y del checkout va el mismo cartel
(`components/tienda/AvisoPolioPlus.tsx`), y el porcentaje sale de la
chapita: subirlo al 15% es editar la chapita, no tres pantallas. El
cartel no desaparece cuando la persona ya es socia: pasa a decirle que
el descuento ya está aplicado, porque un descuento que aparece en el
total sin que nada lo explique se lee como un precio mal calculado.

- **Cada producto dice si lo permite** (`aceptaDescuentos`, un casillero
  en el formulario del panel). Por omisión entra: la tienda le promete el
  descuento al socio y un producto que se carga sin pensarlo tiene que
  cumplirlo. Se destilda lo que se vende al costo.
- **Se descuenta antes del envío y antes del recargo.** El envío lo cobra
  el correo y no el club, y el recargo de Mercado Pago se calcula sobre
  lo que de verdad se le pasa a la tarjeta.
- **La cuenta la hace una sola función** (`descuentoDelPedido()`, en el
  archivo sin Prisma), que corren la pantalla del carrito, la del
  checkout y la ruta que crea el pedido. Es la misma regla que
  `porQueNoEntra()` en las subastas: si cada una hiciera su cuenta, el
  comprador vería un total y pagaría otro.
- **La chapita sale de la sesión, nunca del cuerpo del pedido.** Un
  descuento que el navegador pudiera declarar es un descuento que
  cualquiera se pone escribiendo una línea en la consola.
- **El pedido guarda cuánto se descontó y por qué**
  (`descuentoArs`, `descuentoMotivo`), como guarda el recargo: el
  comprobante de hace un año tiene que seguir explicando su total.

```bash
node ./scripts/respaldo.mjs             # siempre primero
node ./scripts/migrar-distintivos.mjs   # 5 tablas nuevas + 3 columnas; siembra la chapita socio-polioplus
```

## El panel por dentro

La barra del panel son **cinco entradas con una segunda línea de
solapas**, igual que Rotashop del lado público: Bonos, Rotashop, Socios,
Contenido y Ajustes. Antes eran dieciocho links en una fila sola, que en
una pantalla grande ocupaban tres renglones y no decían que "Sorteos" iba
con "Campañas" ni que "Quiénes venden" era de la tienda.

- **El mapa está en `lib/panel-mapa.ts` y en ningún otro lado.** El que
  agrega una pantalla la declara ahí con su permiso y listo. Antes la
  lista vivía escrita adentro del layout, y la tienda tenía además su
  propio `layout.tsx` con cuatro solapas: dos listas que se
  desincronizan a la primera pantalla nueva.
- **Un grupo que queda sin solapas visibles no se dibuja**, y el nombre
  del grupo lleva a su primera solapa visible. El que solo puede confirmar
  pertenencias ve "Socios" y nada más.
- **Con una sola solapa visible la segunda línea no se dibuja**, por lo
  mismo que en Rotashop: un botón único es un título repetido.
- **La solapa activa se elige por la coincidencia más larga.** Con el
  prefijo a secas, estar en `/admin/tienda/pedidos` encendía también
  "Productos". `/admin` es la excepción: se compara entera, porque es
  prefijo de todo el panel.
- **En la pantalla la palabra es siempre "bono", nunca "rifa".** Era un
  sinónimo suelto —la campaña entera se llamaba rifa y el número, bono— y
  en el panel se leían las dos sin que nada dijera que eran lo mismo. El
  texto quedó con una sola: "un bono nuevo", "este bono no acepta Mercado
  Pago", "Organiza un bono"; los comentarios y esta documentación también.
  **Los identificadores no se tocaron**: la sección sigue siendo
  `"rifas"` en `Setting`, la plantilla `organiza-rifa`, y `RifaEnPagos` se
  llama así. Renombrar el id de la sección sería dejar sin efecto lo que
  ya está guardado en el panel. La solapa de `/admin/campanias` se llama
  **"Campañas"** y no "Bonos", porque el grupo que la contiene ya se llama
  Bonos.
- **"Ventas por club" quedó en Bonos y no en Socios**: es el ranking de la
  copa, no información de los socios. Y **"Cómo se cobra" está en
  Ajustes**, porque la misma cuenta de Mercado Pago cobra bonos, tienda y
  entradas.

**Al apretar "Editar" la pantalla se va hasta el formulario**
(`components/admin/useIrAlFormulario.ts`). En casi todos los paneles el
formulario se dibuja arriba de la lista y el botón está abajo de todo: al
apretarlo aparecía, pero la pantalla se quedaba donde estaba y desde el
celular se lee como que el botón no hizo nada. Lo usan Productos,
Subastas, Quiénes venden, Bonos, Calendario y Distintivos.

- **Se mira *qué* se está editando, no si el formulario está abierto.** Con
  un booleano, apretar "Editar" en otra fila con el formulario ya abierto
  no movería nada, que es justo el caso en el que la pantalla quedó más
  lejos.
- **Se le descuenta el alto de la barra del panel, leído del DOM**
  (`[data-barra-panel]` en `NavAdmin`). Es `sticky`, así que sin eso el
  título del formulario queda tapado abajo de las solapas; y a 375 px la
  barra son dos renglones, no uno, así que el número no se puede escribir
  a mano.
- Respeta `prefers-reduced-motion`.

**Y el error de guardar se dibuja en la parte del formulario que lo
causó, no arriba de todo** (`components/admin/AvisoAca.tsx`). El
formulario de un producto tiene dos pantallas de alto: se aprieta
"Guardar" abajo de todo, el cartel salía arriba, y desde el celular se
lee como que el botón no hizo nada. Pasó de verdad corrigiendo un
producto del Rotashop.

- **Son dos cosas y las dos hacen falta**: el aviso va al lado del campo
  —para saber *qué* corregir— y la pantalla se mueve hasta ahí —para
  enterarse de que hay algo que corregir—. Con solo lo segundo, la
  persona llega a un lugar sin saber por qué.
- **Qué parte es lo dice la ruta, no el navegador.** La respuesta de
  `/api/admin/tienda/productos` trae `parte` además de `error`, y de un
  error de Zod sale del campo que falló (`parteDelCampo()` en
  `lib/tienda-formulario.ts`). Repetir las validaciones en el
  formulario sería tener dos opiniones sobre lo mismo, que es la regla
  de `porQueNoEntra()` en las subastas.
- **Lo que no es de ningún campo va arriba igual**: publicar, pausar,
  borrar y el servidor que no contesta. Esos botones están en la lista,
  no en el formulario, así que no hay a qué campo colgarlos.
- **La pantalla se mueve cuando cambia el objeto, no cuando cambia el
  texto.** Apretar "Guardar" dos veces sin corregir nada tiene que
  volver a mover la pantalla, que es justo el caso en el que la persona
  ya se fue para abajo a buscar el botón otra vez. Funciona porque todos
  los paneles apagan el cartel antes de pedirle algo al servidor: el
  aviso pasa por `null` y vuelve.
- **Los demás paneles conservan su propio cartel y comparten solo el
  movimiento** (`useIrAlAviso()`). El dibujo de cada uno es distinto
  —unos en verde, otros en azul—, y unificarlos sería repintar nueve
  pantallas para arreglar otra cosa. Lo tienen Banners, Campañas,
  Apariencia, Sorteos, el editor del Informativo, Calendario, Subastas,
  Quiénes venden, Cómo se cobra e Inscripciones.
- **El cartel queda 64 px abajo de la barra y no pegado a ella**, para
  que entre el título de la parte ("Cuántos hay", "Cómo se entrega").
  Con el aire justo, la barra del panel se come el título y el error
  queda sin decir de qué sección es.

**Lo que cuelga de una solapa lleva la misma línea de volver que el lado
público** (`components/VolverA.tsx`): los anotados a un evento suben al
calendario del panel y la vista previa de una edición sube a su editor.
Son las dos únicas pantallas del panel que no son una solapa.

- **La solapa encendida no es una salida.** Estando en los anotados se
  ilumina "Calendario", pero nadie aprieta la solapa en la que ya está:
  se lee como "acá estás", no como "volvé por acá".
- **Un link al lado público no reemplaza al de volver.** Los anotados
  ofrecían "Ver el evento ›", que lleva a la página pública: eso saca del
  panel al que estaba trabajando adentro.
- **La salida va afuera del cartel de estado, no adentro.** El "Volver a
  editarlo" de la vista previa vivía dentro del cartel ámbar de borrador,
  así que una edición ya publicada se miraba y no se volvía. Un cartel
  que aparece a veces no puede ser el único camino de vuelta.

### El panel de socios

Lo que era "Difusión" ahora es **Socios**, y la difusión es una solapa
más adentro. Lo principal pasó a ser la persona: hasta acá, del padrón se
sabía lo que trae My Rotary —nombre, club, cargo, correo y teléfono— y
eso vivía escondido adentro de una herramienta para mandar material.

**General** (`/admin/socios`) es una ficha por socio: si tiene cuenta en
el sitio y cómo entra, qué declaró y si se lo confirmaron, las chapitas,
el compromiso PolioPlus y si compró bonos, pidió algo en el Rotashop o se
anotó a un evento.

- **Se trabaja de a un club.** Son unos 1.800 socios y mandarlos todos en
  cada carga es lo que la pantalla de difusión ya evitaba. Se entra por un
  tablero de clubes; lo que cruza los 119 es el buscador, que corta en
  100 filas y dice cuántas quedaron afuera.
- **El buscador es un formulario que recarga, no un filtro del
  navegador**, justamente porque la búsqueda se resuelve en el servidor
  contra todo el padrón. Los chips de abajo sí filtran en el navegador:
  son las filas que ya están en pantalla.
- **La cuenta se engancha al socio del padrón por `socioId`, si no por
  `rotaryId`, si no por correo**, en ese orden. El `socioId` es el único
  seguro; el correo es el más flojo, porque un matrimonio comparte el del
  club.
- **Las fichas arrancan cerradas**, como los pedidos y los socios
  PolioPlus: de un vistazo van el nombre, el cargo y si entró al sitio. El
  correo, el teléfono y el documento se abren cuando hacen falta, que no
  es siempre y son datos de una persona.
- **El permiso es `socios.ver` acotado al club**, no sin acotar: el que
  más va a usar esto es el presidente de su club. El club llega por la URL,
  así que **se vuelve a chequear contra el alcance en la pantalla**: sin
  eso, pegar otro nombre en la barra de direcciones abría el padrón ajeno.
  `/admin/clubes`, que es el ranking de los 119, sigue pidiéndolo sin
  acotar.

**Estadísticas** (`/admin/socios/estadisticas`) son los números: socios
por club, cuántos tienen cuenta, verificados contra declarados, el reparto
por rama, los cumpleaños del mes y qué clubes tienen el padrón o las
autoridades sin cargar. No se guarda ningún total, se calculan al leer.

**Las altas y las bajas no se pueden reconstruir hacia atrás.** De cada
socio se guarda una sola fecha, la de la última vez que apareció en el
padrón (`ClubSocio.vistoAt`): de la carga anterior no queda rastro. Por
eso cada importación deja una fila en **`PadronCarga`** con cuántos
figuraban, cuántos entraron y cuántos se fueron, y por eso la pantalla
arranca vacía y lo dice en vez de mostrar un cero que parece un dato.

- **Las dos cuentas se hacen al importar**, que es el único momento en que
  se sabe quién entró y quién dejó de figurar: el alta es el socio que no
  estaba antes del upsert, y la baja el que quedó con la marca de la carga
  anterior.
- **Cada club se compara contra su propia importación anterior**, no
  contra una fecha del calendario: los padrones no se cargan todos el
  mismo día. Y se compara contra *esa* carga y no contra "cualquiera
  anterior a hoy", porque si no el que se fue en marzo seguiría contándose
  como baja en abril, en mayo y en todas las que siguen.

**Difusión** (`/admin/socios/difusion`) es la de siempre —el link de cada
club, el volante con el QR, las autoridades y la marca de "ya le mandé"—
con una cosa nueva arriba de todo: **qué mandar**.

- **Una pieza es lo que se manda**, y trae su propio texto y su link
  (`lib/piezas-difusion.ts`). Antes el mensaje del Bono Solidario estaba
  escrito adentro del botón de WhatsApp: cada cosa nueva que el distrito
  quisiera difundir era tocar el componente.
- **Las piezas salen de lo que está publicado**, no de una lista cargada a
  mano: los bonos abiertos, el Rotashop si tiene algo, los próximos cuatro
  eventos del calendario y el último Informativo. Un bono que cerró o un
  evento que ya pasó no se pueden mandar, y la lista no hay que
  mantenerla.
- **Solo los bonos tienen link y volante por club.** La venta se le
  acredita al club por el link, que es de lo que se trata la copa; lo
  demás es del distrito y el link es el mismo para los 119.
- **El texto del bono quedó palabra por palabra como estaba**, incluido
  que cambia según cómo venga vendiendo el club: es el que se mandó a los
  119 clubes y el que funciona.
- **El origen del link sale del navegador** y no de la configuración, así
  lo que se manda desde una vista previa apunta a esa vista previa.
- **`/admin/difusion` redirige a la solapa nueva**: es un link que está en
  el historial y en algún favorito del que lo usa todos los días. Es lo
  mismo que hacen `/tienda` y `/subastas` con Rotashop.

```bash
node ./scripts/respaldo.mjs              # siempre primero
node ./scripts/migrar-padron-cargas.mjs  # solo crea la tabla PadronCarga
```

## El panel: cuentas y permisos

En producción todavía rige lo viejo: no hay usuarios y la clave con la que
alguien entra decide qué ve. En esta rama hay cuentas.

**Una cuenta por persona.** Usuario (o correo) y contraseña propia.
Contraseña con scrypt, mínimo 12 caracteres, y se rechaza la que se parece
al nombre o al usuario. A los 5 intentos fallidos la cuenta se bloquea un
rato que va creciendo. La sesión vive en la base —no en un JWT— así que se
puede cortar de verdad: `/admin/usuarios` tiene "cerrar las sesiones".
Toda cuenta nueva arranca con clave provisoria y el panel no deja hacer
nada hasta cambiarla.

**Permisos, no roles.** Lo que se guarda es una lista de permisos
(`ventas.confirmar`, `socios.editar`, …), no un rol. Las plantillas del
editor solo tildan casilleros y no quedan guardadas: un rol cerrado obliga
a inventar uno nuevo cada vez que alguien necesita algo apenas distinto, y
con 119 clubes eso pasa siempre.

Un permiso puede estar **acotado**: los de ventas a campañas, los de
socios a clubes. Sin acotar significa todas. Un permiso que se chequea con
`puede(sesion, "socios.editar", club)` es lo que va a dejar que el
presidente de un club corrija sus datos sin ver los de los demás.

**Lo importante queda anotado** en `RegistroAuditoria`: quién entró, quién
confirmó o canceló un pago, quién tocó una cuenta. Las anotaciones de
plata van *dentro* de la transacción: si no se puede guardar quién lo
hizo, la confirmación no pasa.

### Las dos claves viejas, que siguen ahí

- `ADMIN_SECRET` pasó a ser la **llave de emergencia**. Abre todo, pero lo
  que hace se anota como "llave de emergencia" y no con nombre de persona.
  Lo único para lo que todavía hace falta es **entrar cuando no hay ninguna
  cuenta**: `crear-usuario.ts --primero` solo corre con la tabla vacía, así
  que mientras haya una sola cuenta de panel esa llave es la red por si se
  pierde el acceso. La importación del padrón ya no la necesita: ver abajo.
- `ADMIN_SECRET_<SLUG>` da los permisos de ventas de esa campaña
  (`camiseta-solidaria` → `ADMIN_SECRET_CAMISETA_SOLIDARIA`).

Cuando todos los que las usan tengan cuenta, se borran esas variables de
Vercel y dejan de funcionar solas, sin tocar código.

### El token que habilita una carga del padrón

El padrón de My Rotary se carga desde una pestaña abierta en su sitio, así
que el pedido llega **desde otro dominio**: no puede mandar la cookie de la
sesión, y un encabezado propio haría que el navegador pida permiso antes y
lo corte. Por eso la credencial va adentro del cuerpo. Lo que cambió es
cuál: antes era `ADMIN_SECRET`, que no vence, no es de nadie y abre todo el
panel; ahora es un token que se pide en **`/admin/socios/importar`**
(`socios.importar`, sin acotar: el que carga el padrón carga los 119).

- **Vale 6 horas y hay uno solo a la vez.** Una carga del padrón se hace de
  una sentada; un token que dura para siempre es `ADMIN_SECRET` otra vez,
  pegado en el historial de la consola de My Rotary. Emitir otro apaga el
  anterior en el acto, y la pantalla lo avisa antes.
- **Se muestra una sola vez y guardado queda solo su hash.** Por eso no hay
  botón de "ver el token": el que lo pierde emite otro, que es más barato
  que dejar una credencial legible en la base.
- **Va en `Setting`, una fila** (`padron.token`), como las secciones y la
  apariencia: son unas pocas filas de configuración y no justifican una
  migración sobre una base con una venta en curso.
- **Se hashea con sha256 y no con scrypt**, que es lo contrario de lo que
  se hace con las contraseñas y acá es correcto: no es una contraseña que
  alguien elija, es un valor al azar de ~140 bits, así que no hay
  diccionario que probar. Y la importación pega 119 veces, una por club: a
  200 ms de scrypt cada una serían 24 segundos de CPU para no agregar nada.
- **La carga queda firmada con la persona que pidió el token**, y eso es lo
  que vino a arreglar: hasta acá la importación no dejaba una sola línea en
  la auditoría, solo un `console.log`. Ahora deja una por club, con cuántos
  entraron, cuántos se fueron y si se usó el token o la llave vieja.
- **Una fila rota no voltea la importación.** Leerla devuelve `null` en vez
  de tirar: un JSON mal guardado contestaría 500 a los 119 pedidos y el que
  está cargando no entendería por qué.
- **`ADMIN_SECRET` se sigue aceptando mientras dure la transición.** El
  snippet que se pega en la consola de My Rotary no está en el repo, así que
  no se puede cambiar de un deploy: el día que nadie la use, se borra la
  variable de Vercel y esta ruta no se toca.

### Recuperar la contraseña por correo

En `/recuperar`. Se escribe el correo de la cuenta y llega un link que
vale **1 hora** para elegir una contraseña nueva. El link está en las dos
pantallas de ingreso (`/entrar` y `/admin`), no en `/admin?clave=1`: la
clave suelta no es la cuenta de nadie.

Esto **no reemplaza** el reseteo desde `/admin/usuarios`, y el comentario
de `resetearClave()` explica por qué se había elegido así: una
recuperación que depende de que el mail llegue a destino es una
recuperación que a veces no existe. Las dos conviven. La de correo es la
que hace falta cuando **hay una sola cuenta**: sin ella, el único camino
de vuelta es `ADMIN_SECRET`, que es justo la llave que se quiere retirar.

- **Un pedido a la vez por cuenta, y 2 minutos de espera entre uno y
  otro.** Sin eso, el formulario es un botón para llenarle la casilla a
  cualquiera cuyo correo se conozca. Un pedido nuevo invalida el anterior.
- **La respuesta es siempre la misma**, exista o no la cuenta, esté o no
  activa. Un "ese correo no está registrado" convierte el formulario en
  una forma de averiguar quién tiene cuenta en el distrito. Por eso
  también el envío va adentro de un `try`: que Resend falle no puede
  cambiar lo que se contesta.
- **Guardado queda solo el hash** (sha256, por lo mismo que el token del
  padrón: es un valor al azar, no una contraseña que alguien eligió), en
  `Setting`, una fila por cuenta (`clave.recuperar.<id>`). Sin migración.
- **El código empieza por el id** (`<id>-<secreto>`), así buscarlo es leer
  una fila y no recorrerlas todas.
- **En la auditoría no va el código**, solo cuándo vence. Quedan las dos
  líneas: quién lo pidió y quién lo usó.
- **El correo nunca lleva una contraseña**, solo el link. Y el link
  **no se escribe en el registro del servidor en producción**: sin
  `RESEND_API_KEY` queda una línea diciendo que no salió, y el cuerpo
  entero sólo se imprime fuera de producción, que es donde hace falta para
  poder probar esto sin mandar un correo. Un link en los logs convierte
  "ver los registros del proyecto" en "entrar como cualquiera".
- **Usar el link cierra todas las sesiones** de esa cuenta. Si alguien
  está pidiendo una contraseña nueva, la sesión abierta en otro lado es
  justamente lo que puede no ser suya.
- **Anda sin javascript**, como el ingreso: formularios nativos y 303. Es
  la pantalla a la que se llega cuando ya algo salió mal.
- **La cuenta sin correo no recibe nada** —las que crea el panel pueden no
  tenerlo— y la pantalla lo dice, con el camino de pedirle a alguien del
  comité que la resetee.

Las claves viven en Vercel y en `.env.local`. **Nunca en el repo ni en un
commit.** Si hay que cambiar una, se cambia en Vercel (`vercel env rm` +
`vercel env add`) y se redeploya: la sesión vieja deja de valer sola.

### Poner esto en marcha

```bash
node ./scripts/respaldo.mjs            # siempre primero
node ./scripts/migrar-usuarios.mjs     # crea las 4 tablas, en una transaccion
npx tsx ./scripts/crear-usuario.ts --primero --usuario <usuario> --nombre "<nombre>"
```

El último imprime una contraseña provisoria una sola vez. De ahí en
adelante las cuentas se dan de alta en `/admin/usuarios`, que es donde
queda anotado quién las creó.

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
- **`flex-1` no alcanza para que algo se achique: falta `min-w-0`.** Un
  elemento de flex no baja de su ancho propio, y el de un `<input>` es el
  de su atributo `size`. El buscador de socios era `flex-1` y en 375 px
  empujaba el botón "Buscar" fuera de la pantalla. Lo mismo una columna
  con un correo adentro, que es una palabra sola y no corta: va `min-w-0`
  en la columna y `break-all` en el texto. Se encuentra midiendo
  `document.documentElement.scrollWidth` contra `window.innerWidth`, no
  mirando la pantalla, porque unos pocos píxeles de más no se ven.
- **La raíz está en `font-size: 120%`**, así que `1rem` son 19,2 px
  reales. Y en un `<Image>` dentro de un flex, el atributo `width` es la
  base del flex: si se calcula con el alto de escritorio, en un celular
  dos logos se apilan. Por eso existe `LogoInstitucion`.
- **El aviso de Next sobre el ancho del logo está mirado y se deja
  así.** En el celular, Next avisa que el logo tiene "width or height
  modified, but not the other". Son dos redondeos que se suman: el alto
  en rem da 38,39 px y el atributo dice 38, y el bitmap que sirve el
  optimizador para un logo de 790×256 es de 128×41, cuya proporción
  (3,122) no es la declarada (3,086). Con `w-auto`, el ancho dibujado
  sale del bitmap: 120 px contra los 117 del atributo. Next avisa cuando
  **uno solo** de los dos cambió, así que en escritorio, donde cambian
  los dos, no aparece. **Ese bloque corre solo en desarrollo**
  (`NODE_ENV !== "production"`): no cuesta nada en el sitio. Callarlo
  pide fijar también el ancho por CSS, y el ancho es justo lo que no hay
  que tocar acá, por lo del flex de arriba.
- **WhatsApp cachea la vista previa por URL en el teléfono del que
  comparte.** Después de cambiar la tarjeta o un dato que aparece en ella,
  el link se reparte con algo pegado atrás (`?2`) o sigue mostrando lo de
  ayer.
- **Las fechas son con huso argentino.** `cierreAt` va en ISO con
  `-03:00` y los textos se arman con los helpers de `lib/dates.ts`, no con
  `toLocaleString` suelto.
- **En una ruta de la API se pide `sesionUsableDePedido`, no
  `sesionDePedido`.** La segunda no mira si la clave sigue siendo
  provisoria. Estuvo así un rato y con la clave que te dictan por teléfono
  se podía confirmar una transferencia. Lo encontró una prueba en el
  navegador, no una lectura del código.
- **Probar el panel con Playwright: `waitUntil: "load"`, no
  `"domcontentloaded"`.** React hidrata después, pisa con su estado vacío
  lo que se escribió en el campo, y el `required` del formulario bloquea el
  envío sin que salga ningún pedido. El síntoma es desconcertante: el click
  no hace nada y el servidor no registra nada. Conviene escribir y
  verificar con `inputValue()` que el texto quedó.
- **Un script que escribe en el `<html>` antes de hidratar es una
  diferencia para React.** El de `SCRIPT_APARIENCIA` le pone `data-rama`
  leyendo la cookie, y React avisaba de un atributo que su dibujado no
  tiene. Lleva `suppressHydrationWarning` en el `<html>`, que es
  exactamente para esto y tapa solo los atributos de ese elemento. **Lo
  que no hay que hacer es escribir `data-rama` desde el servidor para que
  coincida**: el día que el layout vuelva a cachearse, el HTML guardado
  le pinta a todos la rama del primero que entró. Solo pasaba con sesión
  iniciada, que es cuando existe la cookie, así que no se veía probando
  sin entrar.
- **`revalidatePath` no vacía `memoria-corta`.** Son dos cachés
  distintos: uno es de Next y el otro es un `Map` del proceso. Una página
  que se revalida al publicar no puede llevar memoria corta encima, porque
  vuelve a leer el `Map` viejo; y en Vercel la función que publica casi
  nunca es la misma instancia que la que dibuja, así que limpiarlo desde
  la API tampoco alcanza. La edición recién publicada daba 404 hasta dos
  minutos. La memoria corta es para pantallas dinámicas (la portada), no
  para las que tienen `revalidate`.
- **Un componente de cliente no puede importar un archivo que toque la
  base.** `lib/calendario.ts` importa Prisma, y el filtro del calendario
  —que es `"use client"`— pedia sus listas de ahi: el build se cayo con
  "Can't resolve 'dns'" y "'fs'", porque Turbopack intentaba meter Prisma
  en el paquete del navegador. Las constantes compartidas viven aparte
  (`lib/calendario-tipos.ts`, `lib/recargo.ts`) y el archivo de servidor
  las re-exporta.
- **Un slug y un titular son dos cadenas distintas.** Al generalizar la
  cuenta de Mercado Pago de campaña a titular, `comoCobra(campania.slug)`
  siguio compilando y la pantalla de compra dejo de ofrecer Mercado Pago
  sin un solo error: el selector simplemente no aparecia. Por eso
  `CadenaTitular` es un tipo marcado en `lib/titular.ts`. Si hay que pasar
  una cadena que viene de la base o de un formulario, va por
  `comoTitular()`, que devuelve `null` si no es un titular valido.
- **`textContent("body")` trae tambien lo que React mando y ya no se ve.**
  Next deja la respuesta del servidor en unos `<script>` del final, asi que
  despues de un `router.refresh()` el body sigue conteniendo el texto
  anterior y una prueba que busca una palabra ahi da verde cuando deberia
  dar rojo (y al reves). Lo que cambio en el navegador se chequea contra el
  DOM: `locator(...).count()`, `inputValue()`.
- **Un click y despues `waitForLoadState("load")` no esperan nada**: la
  pagina vieja todavia esta ahi y el load que se espera es el suyo. Va
  `waitForURL(/regex/)`, o directamente `goto`.
- **Un formulario que manda con `fetch` no anda hasta que React hidrata, y
  mientras tanto no se ve que no anda.** La pantalla la dibuja el servidor y
  se ve entera, pero sin el `onSubmit` el formulario manda un GET a su
  propia URL: el boton recarga la pagina, borra lo escrito y no manda nada,
  asi que **en el servidor no queda ni el intento fallido**. Desde el
  celular se describe como "aprieto entrar y abre algo y se cierra". Con
  una raya de señal pasa en cada intento. Por eso **el ingreso anda sin
  javascript**: el formulario lleva `action="/api/entrar"` y `method`, la
  ruta reconoce el `content-type` del formulario crudo y contesta con un
  303 en vez de un JSON, y el cambio a la clave del panel es un link
  (`/admin?clave=1`) y no un boton. Quedarse afuera del panel porque no
  cargo un chunk no es aceptable. Crear la cuenta sigue pidiendo
  javascript —`/api/cuenta` solo habla JSON—, y ahi el boton espera a
  `useHidratado()`.
- **"¿Hay sesion?" y "¿hay una persona?" no son la misma pregunta.** Las
  llaves viejas (`ADMIN_SECRET` y las de campaña) abren el panel pero **no
  son la cuenta de nadie**: su sesion viene con `usuarioId` en null, sin
  correo, sin perfil y sin la cookie de apariencia. El que todavia tenia
  en el celular la cookie de la clave del panel —cualquiera que haya
  entrado a `/admin` antes de que existieran las cuentas— quedo encerrado
  afuera: el boton flotante sale de la cookie de apariencia, que esa llave
  no escribe nunca, asi que decia "Entrar"; `/entrar` preguntaba
  `sesionActiva()`, encontraba la llave y lo mandaba de vuelta a la
  pantalla de la que venia; y `/mi-cuenta`, que pide `usuarioId`, lo
  mandaba a `/entrar`. Apretar "Entrar" lo devolvia al mismo lugar —"no me
  lleva a ningun lado"— y `/mi-cuenta` era un rebote infinito entre las dos
  pantallas. **Nunca llegaba a ver un formulario, asi que en el servidor no
  quedaba ni el intento**: la auditoria no tenia una sola linea suya, que
  es por lo que no se encontro mirando los registros. Las pantallas que
  preguntan "¿ya entraste?" para no mostrar la puerta usan
  `sesionDeCuenta()`; las de `/admin` siguen con `sesionActiva()`, porque
  ahi la llave tiene que seguir abriendo. Y la leccion que se repite: **dos
  cookies que opinan distinto sobre si entraste es una puerta girando sobre
  si misma.**
- **Un `<Link>` que se cuelga esperando al servidor no mueve la pantalla y
  no avisa.** Es el mismo problema que el de arriba, un escalon antes: el
  que aprieta "Entrar" no llega nunca al formulario. `<Link>` intercepta el
  click y pide la pantalla nueva al servidor antes de navegar; con media
  raya de señal ese pedido **no falla, se cuelga**, y mientras tanto no
  pasa nada: ni barra de carga, ni error, ni la pantalla vieja avisando.
  Desde el celular se describe como "aprieto el boton entrar y no me lleva
  a ningun lado". (Si el pedido **falla** de verdad, Next recarga la pagina
  y se entra igual: el caso que mata es el que tarda, no el que corta.) Por
  eso **los links que llevan a la cuenta son `<a>` pelados**: el flotante de
  `MenuDeCuenta`, el del pie, los de las dos pantallas de ingreso y el de la
  clave del panel. Un `<a>` lo navega el navegador, con su barra de carga, y
  si de verdad no hay señal contesta el service worker con la pantalla de
  "sin conexion". Se paga recargar la pagina entera, y para el link que te
  deja entrar es barato. `salir()` usa `location.assign` por lo mismo. En el
  resto del sitio `<Link>` sigue siendo lo correcto: lo que no se puede
  aceptar es quedarse afuera de la propia cuenta sin un cartel.
- **Lo que se manda se lee del formulario, no del estado de React.** El que
  escribe antes de que la pantalla hidrate —o el gestor de contraseñas del
  celular, que rellena sin avisarle a React— deja el texto en el campo y el
  estado vacio. El panel mandaba usuario y clave en blanco y el servidor
  contestaba **"Contraseña incorrecta."** sobre una clave que estaba bien
  escrita ahi en la pantalla: manda a cambiar lo unico que no estaba mal.
  Van con `name` y se leen con `new FormData(e.currentTarget)`. El `name`
  ademas es lo que el gestor de contraseñas del celular necesita para poder
  guardarla.
- **El origen de un link que va adentro de un correo no sale de
  `request.url`.** El pedido se contesta donde esta corriendo el sitio, y
  eso no siempre es la direccion por la que la gente entra: con
  `next start` el origen es `http://localhost:3000` aunque el encabezado
  `Host` diga otra cosa, y en una vista previa de Vercel es la URL larga
  del deploy. Para una pantalla da igual —el link es relativo y el que
  navega ya esta ahi—, pero un correo se abre despues, en otro aparato:
  tiene que llevar la direccion canonica. De ahi `siteOrigin()` en
  `lib/config.ts`, que lee `NEXT_PUBLIC_SITE_URL`. Lo encontro una prueba
  que buscaba el link en el registro del servidor y lo encontro apuntando
  a localhost.
- **`generateStaticParams` no puede leer cookies, y el porton no va
  ahi.** `/calendario/[evento]` y `/informativo/[edicion]` tenian
  `exigirSeccion()` adentro de `generateStaticParams`. Andaba: las dos
  paginas son `force-dynamic`, asi que Next vuelve a correr esa funcion
  en cada pedido y el porton cerraba. Pero **tambien corre en el build**,
  donde no hay pedido ni cookies, y ahi Next corta con "used `cookies()`
  inside `generateStaticParams`". No se veia porque la rama de
  `veoLaSeccion()` que llega a `sesionActiva()` solo se recorre cuando la
  seccion **no** esta publica: con las dos abiertas, `accesoDe()`
  contesta antes y nunca se piden las cookies. El dia que una se reserve
  —o que esa consulta conteste otra cosa— se cae el deploy entero, y el
  error no nombra la seccion sino "Failed to collect page data". El
  porton es una linea arriba de todo **en el componente de la pagina**,
  que es lo que corre por pedido; `generateStaticParams` se fue, porque
  en una pagina dinamica no prerenderiza nada. **Y `generateMetadata`
  tampoco es el lugar**: lo tenian `/subastas/[subasta]` y
  `/comprar/[campania]`, y andaba por lo mismo —corre por pedido—, pero
  lo unico que esa funcion puede devolver es el titulo de la pestaña. El
  dia que el porton paso a devolver un cartel en vez de llamar a
  `notFound()`, ahi no habia donde ponerlo.
- **`npx tsc --noEmit` puede tirar errores de `.next/types`** por rutas de
  otra rama. Son tipos generados, no errores reales: mirá si el archivo
  está bajo `.next/`.

## Antes de dar algo por terminado

1. `npx tsc --noEmit`
2. `npm run build`
3. Probarlo en el navegador, también a 375 px de ancho (se compra desde el
   celular).
4. Commit, push, y recién después verificar el texto nuevo en producción.
