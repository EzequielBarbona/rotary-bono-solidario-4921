# Publicar la app en Google Play

La app de Android **es este mismo sitio**. No se reescribe nada: se
empaqueta la PWA en una TWA (*Trusted Web Activity*) con Bubblewrap y
eso es lo que se sube a Play. Adentro corre Chrome sin barra de
direcciones, así que el que la baja ve exactamente lo que ve en el
navegador, y cada deploy a Vercel actualiza la app sin pasar por Play.

Solo hay que volver a subir algo a Play cuando cambia
`src/app/manifest.ts` —el nombre, el ícono, los colores— o cuando Google
sube el *target API level* mínimo, que es una vez por año.

## Lo que ya está hecho en el repo

- **`src/app/manifest.ts`** tiene todo lo que Bubblewrap necesita leer:
  nombre, nombre corto, `start_url`, `scope`, `display: standalone`,
  colores, ícono de 192, de 512 y el *maskable* de 512. Y `id`, que
  identifica la app aunque mañana cambie `start_url`.
- **`/.well-known/assetlinks.json`** es una ruta que arma sola el
  archivo de Digital Asset Links con las variables `TWA_PAQUETE` y
  `TWA_HUELLAS`. Mientras falten, contesta 404 a propósito.
- **`/privacidad`** es la política de privacidad, que Play exige en una
  URL pública y linkeada desde adentro de la app. Está en el pie, que se
  dibuja en todas las pantallas.
- **`/instalar`** explica cómo dejar el ícono en la pantalla de inicio en
  Android y en iPhone, y si está la variable `PLAY_URL` ofrece arriba el
  link a Play.

## Lo que falta, en orden

### 1. El dominio propio

**Esto va primero y no se puede saltear.** La TWA queda atada al dominio
con el que se publica: Chrome le saca la barra de direcciones solamente
en el dominio que figura en `assetlinks.json`. Si se publica con
`rotary-bono-solidario-4921.vercel.app` y después el distrito saca su
dominio, hay que publicar una versión nueva de la app, y al que no la
actualice le aparece la barra del navegador arriba.

Se compra el dominio donde sea (NIC Argentina para un `.org.ar`,
Namecheap, Cloudflare) y se agrega en Vercel, en Settings → Domains, que
dicta los registros DNS a cargar. Una vez que el sitio responde ahí,
recién empieza lo demás.

### 2. La cuenta de Google Play Console

US$ 25 una sola vez, para siempre.

Conviene que sea **cuenta de organización, a nombre del distrito**, por
dos motivos. Uno: la app queda a nombre del Distrito 4921 y no de una
persona, así que no hay que mudarla cuando cambie la conducción. Dos: a
las cuentas **personales** creadas después del 13 de noviembre de 2023
Google les exige, antes de dejar publicar al público, una prueba cerrada
con **12 testers como mínimo, anotados 14 días seguidos**; si alguno se
baja en el medio, el conteo se reinicia. Google escribe esa regla
apuntando a las cuentas personales, y las guías lo leen como que las de
organización quedan afuera, pero Google no lo dice con todas las letras:
**conviene confirmarlo en la propia consola antes de contar con eso**.

La cuenta de organización pide verificar la identidad de la
organización, y para eso un número **D-U-N-S**, que es gratis y lo emite
Dun & Bradstreet; tarda unos días.

### 3. Generar la app con Bubblewrap

Con Node instalado, en cualquier carpeta **fuera de este repo** (lo que
genera no va acá: trae una clave de firma):

```bash
npm i -g @bubblewrap/cli
bubblewrap init --manifest https://<el-dominio>/manifest.webmanifest
```

Pregunta varias cosas; las que importan:

- **Package name**: el dominio al revés, por ejemplo `ar.org.distrito4921.app`.
  **No se cambia nunca más**: es la identidad de la app en Play.
- **Host**: el dominio, sin `https://`.
- **Signing key**: que la cree él. El archivo `.keystore` y su
  contraseña son **la llave de la app**: sin ellos no se puede volver a
  publicar nunca. Van a un gestor de contraseñas, no al repo y no a un
  Drive compartido.

La primera vez se baja el JDK y el Android SDK solo (es un rato y casi
un giga). Después:

```bash
bubblewrap build
```

Deja un `app-release-bundle.aab`, que es lo que se sube a Play, y un
`app-release-signed.apk` para probar en un teléfono con el cable.

### 4. Enganchar la app con el sitio

Sin este paso la app funciona pero muestra la barra del navegador
arriba, y entonces no se entiende para qué se instaló.

1. Subir el `.aab` a Play Console, aunque sea a una prueba interna.
2. En Play Console, **Prueba y versiones → Firma de aplicaciones**,
   copiar la **huella del certificado SHA-256**. Hay dos: la de la clave
   de carga y la que genera Google al volver a firmar (Play App
   Signing). **Van las dos.**
3. En Vercel, Settings → Environment Variables:
   - `TWA_PAQUETE` = el package name del paso 3.
   - `TWA_HUELLAS` = las dos huellas separadas por coma.
4. Redeploy, y comprobar que `https://<el-dominio>/.well-known/assetlinks.json`
   devuelve el JSON con las dos.

Olvidarse de la segunda huella es el error clásico: en el teléfono del
que compiló anda bien, y en el de cualquiera que la baje de Play aparece
la barra.

### 5. La ficha de Play

Lo que hay que tener a mano:

- **Ícono**: 512 × 512 PNG. Está en `public/icono-512.png`.
- **Gráfico de funciones**: 1024 × 500 PNG. Hay que hacerlo.
- **Capturas**: mínimo 2 de teléfono. Sirven las del sitio en un celular.
- **Descripción corta** (80 caracteres) y **larga** (4000).
- **URL de la política de privacidad**: `https://<el-dominio>/privacidad`.
- **Seguridad de los datos**: el formulario donde se declara qué se
  recoge. Tiene que coincidir con lo que dice `/privacidad`; si se
  agrega un dato nuevo al sitio, hay que tocar las dos cosas.
- **Clasificación de contenido**: el cuestionario. Ojo con la parte de
  compras: el sitio cobra por transferencia y por Mercado Pago, pero
  **no** usa la facturación de Google Play.

Sobre eso último: Google exige su propia facturación para vender bienes
digitales dentro de la app. Acá se venden bienes físicos (remeras,
llaveros) y bonos de una rifa solidaria, que no son bienes digitales,
así que va por afuera. Igual conviene decirlo claro en la descripción.

### 6. Cuando esté publicada

Cargar en Vercel la variable `PLAY_URL` con el link de la app
(`https://play.google.com/store/apps/details?id=<package>`). Con eso,
`/instalar` ofrece arriba el botón para bajarla de Play.

## Y el iPhone

En iPhone no hay App Store de por medio, y está bien que así sea: Apple
rechaza con frecuencia las apps que son solamente un sitio adentro de un
envoltorio (regla 4.2, *Minimum Functionality*), cobra US$ 99 por año y
hace falta una Mac con Xcode para compilar y subir.

Lo que sí funciona, y es casi lo mismo para el que lo usa: **Compartir →
Agregar a inicio**, desde Safari o desde Chrome. Queda con ícono propio,
sin barra del navegador, y es además la única forma de que lleguen los
avisos al celular en iPhone, que solo funcionan si el sitio se abre
desde ese ícono. Eso es lo que explica `/instalar`.
