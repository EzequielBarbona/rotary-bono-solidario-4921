# Lo que falta hacer, paso a paso

Este archivo es para quien tenga que terminar de poner en marcha lo que
ya está programado. **Nada de lo que está acá es escribir código**: son
migraciones de base, claves que hay que crear en tres servicios, y
configuración desde el panel. Lo que sí queda por programar está al
final, en "Lo que todavía no está hecho".

Si lo lee una IA: leer antes `CLAUDE.md` entero, que explica cómo está
armado el proyecto y por qué. Este archivo no lo repite.

**Primero de todo, saber en qué estado está esto hoy:**

```bash
node ./scripts/revisar-pendientes.mjs
```

Mira el `.env.local` y la base, y contesta con una lista de tildes qué
clave está cargada, qué migración ya corrió, cuántas cuentas hay, qué
permisos están repartidos y qué secciones están reservadas. **No
imprime ninguna clave ni ningún dato de ninguna persona**, solo cuenta
filas, y no escribe nada. Correrlo de nuevo después de cada paso.

---

## Lo que hay que saber antes de tocar nada

**El repositorio es público** (`EzequielBarbona/rotary-bono-solidario-4921`).
Ninguna clave, ningún token y ningún dato personal puede quedar en un
archivo del repo, en un commit, en un mensaje de commit ni en un
ejemplo. Las claves viven en Vercel y en `.env.local`, que está
ignorado. Si en algún paso hay que mostrar una clave, se muestra en la
pantalla de quien la está creando y no se pega en ningún lado más.

**A `master` no se toca hasta el 19/12/2026.** Es producción y hay un
bono vendiéndose (la camiseta solidaria, que se sortea ese día). El
trabajo va en la rama `tienda`, que es la que está adelante. Un cambio
chico y urgente va a master por `cherry-pick`, nunca arrastrando la
rama.

**Hay una sola base de datos para las dos ramas.** Por eso todas las
migraciones de abajo son *aditivas*: agregan tablas y columnas opcionales
y no tocan ni borran nada de lo que ya existe. Eso es lo que permite
correrlas hoy, con el bono andando, sin esperar a diciembre.

**Las migraciones se corren contra Neon de producción.** No hay base de
staging. Por eso cada script está escrito como una transacción que
cuenta las filas antes y después y hace `ROLLBACK` si algo no cuadra, y
por eso el primer paso siempre es el respaldo.

**Contra esa base no se corre nunca `prisma migrate dev` ni
`prisma db push`.** Hay datos de gente que pagó.

---

## Paso 0 · Dejar la máquina lista

```bash
git clone https://github.com/EzequielBarbona/rotary-bono-solidario-4921
cd rotary-bono-solidario-4921
git checkout tienda
npm install
npx vercel link            # elegir el proyecto existente
npx vercel env pull .env.local
npx prisma generate
```

`.env.local` queda con las credenciales reales de Neon y las claves que
hoy están cargadas en Vercel. **No se arma a mano y no se sube.**

En Windows, si PowerShell bloquea `npx`, llamar al binario directo:
`node .\node_modules\prisma\build\index.js generate`.

Comprobar que la base que ve la máquina es la que se cree:

```bash
node ./scripts/revisar-esquema.mjs
```

Imprime, sin mostrar credenciales, si las dos URLs de Neon
(`DATABASE_URL` pooleada y `DATABASE_URL_UNPOOLED` directa) apuntan a la
misma base. Si apuntan a ramas distintas de Neon, **parar acá**: un
cambio de esquema se aplicaría en una y no se vería en la otra.

Y después, el estado de todo lo demás:

```bash
node ./scripts/revisar-pendientes.mjs
```

Si ese script avisa que la base es **local** y no Neon, el `env pull`
no trajo lo que tenía que traer: revisar el `vercel link` antes de
seguir, porque todo lo que sigue se estaría corriendo contra la base
equivocada.

---

## Paso 1 · Las migraciones de Neon

Esto es lo más importante y lo único que no se puede deshacer con un
clic. Hacerlo en este orden y leyendo lo que imprime cada script.

### 1.1 Respaldo, siempre primero

```bash
node ./scripts/respaldo.mjs
```

Deja la base en archivos JSON (no incluye las fotos de los
comprobantes, que ya están en disco en `informes/`). **No seguir si
este paso falla.** Guardar esa carpeta en algún lado que no sea la
máquina de uno.

### 1.2 Los scripts, en orden

Cada uno es **idempotente**: se puede correr dos veces y la segunda no
hace nada. Si alguno ya fue corrido, lo va a decir y seguir de largo.
Correrlos de a uno y leer la salida antes del siguiente.

```bash
node ./scripts/migrar-subastas.mjs   # 3 tablas nuevas: subastas y ofertas
node ./scripts/migrar-push.mjs       # 1 tabla nueva: avisos al celular
node ./scripts/migrar-cuentas.mjs    # columnas nuevas en Usuario + tabla CuentaExterna (Google)
node ./scripts/migrar-perfil.mjs     # 7 columnas nuevas en Usuario, todas opcionales
node ./scripts/migrar-campanias.mjs  # 1 tabla nueva: bonos dados de alta desde el panel
node ./scripts/migrar-sorteos.mjs    # 1 tabla nueva: por donde se sortea cada bono y quien gano
node ./scripts/migrar-informativo-secciones.mjs  # 1 columna de texto: que paginas lleva cada edicion
node ./scripts/migrar-comite-subcomite.mjs       # 1 columna de texto: en que subcomite esta cada integrante
node ./scripts/migrar-tienda-cobro.mjs            # 2 columnas opcionales en TiendaVendedor: a donde transfiere el comprador
node ./scripts/migrar-distintivos.mjs            # 5 tablas nuevas (chapitas y socios PolioPlus) + 3 columnas; siembra la chapita "socio-polioplus"
node ./scripts/migrar-eventos-inscripcion.mjs    # 1 tabla nueva (InscripcionEvento) + 8 columnas opcionales en EventoDistrito
node ./scripts/migrar-padron-cargas.mjs          # 1 tabla nueva (PadronCarga): la foto de cada importacion del padron
node ./scripts/migrar-banners.mjs                # 1 tabla nueva (Banner): las publicidades de la portada
```

Si alguno corta con `ROLLBACK`, **no insistir ni "arreglarlo a mano"**:
leer el mensaje, que dice qué chequeo falló. Un rollback significa que
la base quedó exactamente como estaba.

Puede pasar que falten también migraciones anteriores, si la base nunca
las recibió. El orden completo, de más vieja a más nueva, es:
`migrar-usuarios` → `migrar-informativo` → `migrar-pagos` →
`migrar-tienda` → `migrar-subastas` → `migrar-push` →
`migrar-cuentas` → `migrar-perfil` → `migrar-campanias` →
`migrar-sorteos` → `migrar-informativo-secciones` →
`migrar-comite-subcomite` → `migrar-tienda-cobro` →
`migrar-distintivos` → `migrar-eventos-inscripcion` →
`migrar-padron-cargas` → `migrar-banners`. Correr solo las que
falten; las ya aplicadas no hacen nada.

### 1.3 Verificar que no quedó nada pendiente

```bash
node ./node_modules/prisma/build/index.js migrate diff \
  --from-config-datasource ./prisma.config.ts \
  --to-schema ./prisma/schema.prisma --script
```

Tiene que imprimir **"This is an empty migration."** Si imprime SQL,
la base todavía no coincide con el esquema: leer ese SQL, no correrlo
suelto, y escribir el script de migración que falte siguiendo el
formato de los que ya están (transacción, `IF NOT EXISTS`, conteo de
filas antes y después, `ROLLBACK` si no cuadra).

> Nota: `migrate diff` se corre **desde la raíz del repo**. Desde otra
> carpeta no encuentra `prisma.config.ts`.

---

## Paso 2 · Vercel Blob (las fotos)

Sin esto, las pantallas que suben fotos avisan que falta configurar el
almacenamiento. El resto del sitio anda igual.

1. En Vercel, en el proyecto: **Storage → Create Database → Blob**.
2. Conectarlo a este proyecto. Vercel agrega solo la variable
   `BLOB_READ_WRITE_TOKEN` a los tres entornos.
3. En la máquina: `npx vercel env pull .env.local` otra vez.

No escribir ese token a mano en ningún lado.

**Por qué no va en `public/`:** el repositorio es público y Vercel sirve
el disco en solo lectura, así que una foto que sube una persona no
tendría dónde caer.

---

## Paso 3 · Entrar con Google

Hoy el botón de Google **no aparece**, y está bien: el código está
hecho, pero faltan las dos variables. Sin ellas el sitio no se rompe, se
entra con correo y contraseña.

1. Ir a `console.cloud.google.com` con la cuenta del distrito (no la
   personal de nadie: cuando esa persona se va del club, el proyecto se
   va con ella).
2. Crear un proyecto (por ejemplo "Distrito 4921").
3. Configurar la **pantalla de consentimiento** como **Externa**. Pide
   nombre de la app, correo de soporte y correo del desarrollador.
   Mientras esté en modo "Prueba" solo entran los correos que se
   agreguen a mano: para abrirlo a todos hay que **publicarla**.
4. **Credenciales → Crear credenciales → ID de cliente de OAuth →
   Aplicación web.**
5. En **URI de redireccionamiento autorizados** van estas dos, exactas:

   ```
   https://rotary-bono-solidario-4921.vercel.app/api/entrar/google/vuelta
   http://localhost:3000/api/entrar/google/vuelta
   ```

   Google las compara carácter por carácter: una barra de más al final y
   la vuelta falla con `redirect_uri_mismatch`. Si se quiere probar en
   el deploy de la rama antes de que llegue a producción, agregar
   también la URL estable de esa rama (la que Vercel arma con el nombre
   de la rama, no la que cambia en cada deploy).
6. Copiar el **ID de cliente** y el **secreto de cliente** y cargarlos
   en Vercel como `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`, en los
   tres entornos (Production, Preview, Development).
7. `npx vercel env pull .env.local`, `npm run dev`, y comprobar que en
   `/entrar` ahora aparece el botón de Google y que entrar con una
   cuenta crea la cuenta y deja la sesión abierta.

**Dos cosas que ya están resueltas en el código y conviene no "mejorar":**
la cuenta se reconoce por el `sub` de Google y no por el correo (el
correo cambia de dueño, el `sub` no), y si ya hay una cuenta con ese
correo verificado se engancha en vez de crear una segunda.

---

## Paso 4 · Los avisos al celular (VAPID)

Hoy `/admin/avisos` dice que faltan configurar. Las dos claves se
generan una sola vez, juntas:

```bash
node -e "const w=require('web-push');const k=w.generateVAPIDKeys();console.log(k.publicKey);console.log(k.privateKey)"
```

La primera línea es `PUSH_VAPID_PUBLICA` (la ve el navegador, no es
secreta) y la segunda `PUSH_VAPID_PRIVADA` (**sí lo es**). Cargarlas en
Vercel y volver a hacer `env pull`.

**Si alguna de las dos se cambia después, todos los teléfonos
suscriptos dejan de recibir** y cada uno tiene que volver a prender los
avisos desde `/admin/avisos`. Generarlas una vez y no tocarlas.

Para probar que andan hace falta un celular Android con Chrome, o un
iPhone **con el sitio agregado a la pantalla de inicio** (en iPhone, si
se abre desde Safari y no desde el ícono, los avisos no existen; es de
Apple, no del sitio).

---

## Paso 5 · Mercado Pago

Sin esto el sitio cobra solo por transferencia con comprobante, que es
como viene funcionando. No es urgente, pero es lo que saca el trabajo
manual de confirmar cada pago.

1. En el panel de desarrolladores de Mercado Pago, con la cuenta del
   **distrito**, crear una aplicación. Es una sola para todo el sitio:
   después cada club conecta *su* cuenta desde `/admin/pagos` y la plata
   cae en la cuenta del club, nunca en una del distrito.
2. En esa aplicación, configurar como URL de redirección:
   `https://rotary-bono-solidario-4921.vercel.app/api/mercadopago/autorizar`
3. Configurar el webhook y copiar el **secreto de firma** que MP muestra
   en esa misma pantalla.
4. Generar la clave con la que se cifran los tokens de cada club:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```

5. Cargar en Vercel: `MP_CLIENT_ID`, `MP_CLIENT_SECRET`,
   `MP_WEBHOOK_SECRET` y `PAGOS_CLAVE`.

**`PAGOS_CLAVE` no se cambia nunca después.** Si se cambia, los tokens
guardados dejan de poder leerse y cada club tiene que volver a
autorizar su cuenta.

### 5.1 La ficha de cada club que vende en la tienda

En `/admin/tienda/vendedores`, por cada club que vaya a vender:

1. **Razón social, CUIT, domicilio y contacto.** Es lo que la ley
   obliga a mostrarle al comprador antes de que pague, y sin eso el
   club no puede publicar un producto.
2. **A dónde transfiere el comprador: alias y CBU.** Si quedan vacíos,
   el checkout de ese club **no ofrece transferencia**. Un club sin
   alias y sin cuenta de Mercado Pago conectada no tiene con qué
   cobrar: carga productos y nadie puede pagárselos.

Y en `/admin/calendario`, marcar qué eventos habilitan retiro y hasta
cuándo: es lo que hace que un producto se pueda retirar en mano en vez
de ir por correo. La tarifa base de envío se carga una sola vez, en la
misma pantalla de vendedores (vacía quiere decir "no se manda", que no
es lo mismo que envío gratis: eso es cargar cero).

---

## Paso 6 · Las cuentas del panel y los permisos

Las migraciones del paso 1 no crean ninguna cuenta. La primera se crea
desde la máquina:

```bash
npx tsx ./scripts/crear-usuario.ts --primero --usuario <usuario> --nombre "<nombre y apellido>"
```

Imprime una contraseña provisoria **una sola vez**. Con esa clave se
entra a `/admin` y el panel obliga a cambiarla antes de dejar hacer
nada. De ahí en adelante las cuentas se dan de alta en
`/admin/usuarios`, que es donde queda anotado quién las creó.

Permisos que conviene repartir apenas haya cuentas (en
`/admin/usuarios`, tildando casilleros; las plantillas de arriba son
atajos y no quedan guardadas):

- `ventas.confirmar`, acotado a la campaña — al que mira los
  comprobantes de ese bono. Es además quien recibe los avisos de esa
  campaña.
- `socios.verificar`, acotado al club — al presidente o secretario de
  cada club, para que confirme quién es socio de ahí desde
  `/admin/pertenencias`. Sin esto, la cola de verificación la tiene que
  mirar el distrito para los 119 clubes.
- `tienda.subastas`, acotado al club — al que maneja las subastas de
  ese club. **Hoy no lo tiene nadie**, así que nadie recibe los avisos
  de ofertas.
- `secciones.configurar`, sin acotar — a quien decida qué sección ve
  quién, en `/admin/secciones`. Es delicado: una marca de más esconde
  el Informativo a los 119 clubes.
- `paginas.editar`, sin acotar — a quien vaya a escribir las secciones
  nuevas del distrito cuando tengan contenido.
- `polioplus.socios`, acotado al club — **a quien junta los
  comprobantes de los socios PolioPlus**, que es casi siempre alguien
  del club. Sin esto nadie aprueba las inscripciones ni acepta los
  aportes, y la pantalla `/admin/polioplus` no le aparece a nadie salvo
  al distrito. Es además quien recibe los avisos de "hay un comprobante
  PolioPlus para revisar".
- `distintivos.editar`, sin acotar — a quien cree o edite las chapitas
  del perfil en `/admin/distintivos`. Es delicado: una chapita con
  descuento se la cobra la tienda a todos los clubes que vendan.
- `campanias.editar`, acotado a la campaña o al club — a quien arme
  bonos nuevos desde `/admin/campanias`.
- `calendario.inscripciones`, sin acotar — **a quien atienda a los que
  se anotan a un evento**: confirma los pagos de las entradas y marca
  quién llegó, en `/admin/calendario/<evento>/inscripciones`. Sin esto
  nadie ve la lista y nadie recibe el aviso de "hay un comprobante de
  una entrada para mirar". Es delicado: la lista lleva el correo, el
  teléfono y el DNI de cada anotado.
- `sorteo.configurar` y `sorteo.publicar`, acotados a la campaña — al
  que anota qué sorteo de la quiniela define cada bono y al que después
  confirma el número ganador en `/admin/sorteos`. Sin esto el ganador
  no se publica solo: la lotería lo propone, pero nadie lo firma.
- `informativo.ver`, `informativo.editar`, `informativo.importar` y
  `informativo.publicar`, sin acotar — a quien escriba la revista: ver
  las ediciones, cargarlas, subir la planilla de La Fundación y
  publicarlas. El equipo del comité se carga con `informativo.editar`.
- `apariencia.editar`, sin acotar — a quien cargue el logo y la portada
  de cada rama en `/admin/apariencia`. **Hoy no lo tiene nadie**, así
  que Rotaract e Interact ven la portada del distrito (con su color,
  eso ya funciona solo).

Cuando todos los que hoy usan las claves sueltas tengan cuenta, se
borran de Vercel `ADMIN_SECRET_CAMISETA_SOLIDARIA` y
`ADMIN_SECRET_POLIOPLUS` y dejan de funcionar solas, sin tocar código.
`ADMIN_SECRET` queda: es la llave de emergencia para entrar cuando no
hay ninguna cuenta, y la usa la importación del padrón de My Rotary.

---

## Paso 7 · Decidir qué sección ve quién

En `/admin/secciones`. **Hoy está todo abierto a todo el mundo**, que es
el valor por omisión a propósito. Lo que hay para decidir:

- El **Informativo** tiene los números de donaciones club por club.
  ¿Lo ve cualquiera o solo la familia rotaria confirmada?
- El **calendario** del distrito, ídem.
- Las secciones nuevas (Rotary, Rotaract, Interact, intercambios,
  becas) están abiertas y todavía no tienen contenido.

Tres cosas de esa pantalla que no son obvias:

1. Reservar una sección pide **pertenencia confirmada**, no declarada.
   El que se declara rotario queda en la cola de `/admin/pertenencias`
   hasta que alguien lo confirma (o hasta que el cruce con el padrón de
   My Rotary lo confirme solo, si su correo o su id de My Rotary están
   ahí).
2. El que no entra **no ve nada**: 404 y el link tampoco se dibuja. No
   hay cartel de "esto es para socios".
3. Un cambio tarda **hasta medio minuto** en verse en el sitio. La
   pantalla lo avisa. No es que no guardó.

Los **bonos no se pueden reservar** y eso es deliberado: el que compra
un bono casi nunca tiene cuenta.

---

## Paso 8 · Verificar en producción

Vercel y el CDN mienten un rato. Pedir la página con algo pegado atrás
(`?v=123`) y buscar el texto nuevo, no confiar en que el deploy dijo
"listo".

Lo que conviene probar a mano, **también a 375 px de ancho** (se usa
todo desde el celular):

- Entrar con Google y que quede la sesión abierta.
- Crear una cuenta con correo y contraseña, declararse de un club, y
  que aparezca en `/admin/pertenencias`.
- Confirmar esa pertenencia y ver que la página cambia de color según
  la rama.
- Subir una foto en `/mi-cuenta` (prueba el Blob).
- Prender los avisos en `/admin/avisos` desde un celular.
- Reservar el Informativo a Rotary, abrir el sitio en una ventana de
  incógnito y comprobar que no aparece ni en el menú ni en la portada,
  y que `/informativo` da 404. Después volver a abrirlo.

---

## Lo que todavía no está hecho (esto sí es programar)

En orden de lo que más falta hace:

1. **Mi cuenta**: que cada uno vea sus compras, sus pedidos y sus
   ofertas. Los datos personales ya están.
2. **El PDF para imprimir del Informativo.**
3. **Las cinco secciones nuevas**, cuando el distrito tenga el
   contenido. Hoy muestran un cartel de "en preparación" con la lista
   de lo que va a estar ahí.

La tienda pública —catálogo, carrito, checkout con envío o retiro,
pedidos en el panel y lo que pide la ley— ya está escrita. Lo que le
falta es configuración, no código: el paso 5.1 de acá abajo.

---

## Reglas que no se negocian

Para quien siga, sea persona o IA:

- Todo en castellano: archivos, variables, funciones, comentarios y
  mensajes de commit. Sin acentos en commits ni identificadores; sí en
  lo que lee el usuario.
- Los comentarios explican **el porqué**, no el qué. Un comentario que
  repite la línea de abajo no va.
- Nada de datos personales ni claves en el repo, que es público.
- Antes de dar algo por terminado: `npx tsc --noEmit`, `npm run build`,
  probarlo en el navegador (también a 375 px), commit, push, y recién
  ahí verificar en producción.
- Leer "Trampas que ya costaron caro" en `CLAUDE.md` antes de pelearse
  con algo raro. Varias de esas ya costaron un día cada una.

## Publicar la app en Google Play

Los pasos completos, con los comandos, estan en **`PLAY-STORE.md`**. El
resumen de lo que hay que hacer afuera del codigo, en orden:

1. **Sacar el dominio propio** y cargarlo en Vercel. Va primero: la app
   queda atada al dominio con el que se publica.
2. **Crear la cuenta de Google Play Console** (US$ 25 una vez), de
   organizacion y a nombre del distrito. Pide un numero D-U-N-S, que es
   gratis y tarda unos dias. Una cuenta personal obliga ademas a una
   prueba con 12 testers durante 14 dias seguidos antes de publicar.
3. **Generar el .aab con Bubblewrap** y guardar el `.keystore` y su
   contrasena en un gestor de contraseñas. Sin eso no se puede volver a
   publicar nunca.
4. **Cargar `TWA_PAQUETE` y `TWA_HUELLAS` en Vercel** con las dos
   huellas que da Play Console, y redeployar. Sin esto la app muestra la
   barra del navegador.
5. **Armar la ficha de Play**: grafico de 1024x500, capturas, textos, y
   el formulario de Seguridad de los datos, que tiene que coincidir con
   `/privacidad`.
6. **Cargar `PLAY_URL` en Vercel** una vez publicada, para que
   `/instalar` ofrezca el boton de bajarla.

En App Store no se publica: Apple rechaza con frecuencia los
envoltorios de un sitio web. En iPhone se agrega desde Compartir, y
`/instalar` lo explica.
