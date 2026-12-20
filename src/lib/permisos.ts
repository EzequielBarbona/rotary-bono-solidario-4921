/*
 * Que puede hacer cada persona en el panel.
 *
 * El catalogo de permisos vive **en codigo y no en la base**. La razon es
 * simple: un permiso solo existe si hay una linea que lo chequea. Si la
 * lista viviera en una tabla, alguien podria crear "informativo.borrar"
 * desde el panel, asignarlo, y no pasaria absolutamente nada —ni para
 * bien ni para mal—. Teniendolo aca, agregar una seccion al sitio es
 * agregar sus permisos a este archivo y los chequeos donde corresponda,
 * en el mismo commit.
 *
 * El sitio va camino a ser el del distrito entero, no el de un bono, asi
 * que el modelo tiene que aguantar casos que todavia no existen: el que
 * organiza un bono y no tiene que ver las otras, el que solo necesita
 * datos de los socios de su club, el que escribe el Informativo y no
 * toca la plata. De ahi las dos ideas que siguen.
 *
 * **Uno: el permiso puede tener alcance.** "ventas.confirmar" a secas es
 * todas las campañas; con alcance "campania:camiseta-solidaria" es esa y
 * ninguna otra. Asi el que organiza su bono recibe los permisos de
 * ventas acotados a lo suyo, sin que haya que inventar un permiso nuevo
 * por cada campaña que aparezca. Lo mismo vale para los clubes.
 *
 * **Dos: los roles son plantillas, no una tabla.** Lo que se guarda de
 * una persona es siempre su lista de permisos. Las plantillas de abajo
 * solo premarcan casillas en el formulario de alta, porque nadie quiere
 * tildar dieciocho cosas para dar de alta a un tesorero. Si los roles
 * fueran una tabla de verdad, cada necesidad nueva seria una migracion;
 * asi, cambiarle el nivel de acceso a alguien es tildar una casilla.
 */

/** El tipo de cosa a la que un permiso puede quedar acotado. */
export type TipoAlcance = "campania" | "club";

type Declaracion = {
  /** Lo que lee la persona que asigna el permiso. */
  etiqueta: string;
  /** Que habilita, en una linea, para el que no escribio el codigo. */
  detalle: string;
  /**
   * A que puede acotarse, o null si solo tiene sentido para todo el
   * distrito. Importar el padron de My Rotary, por ejemplo, es una sola
   * operacion que entra clubes de todo el distrito: acotarla a un club
   * no querria decir nada.
   */
  alcance: TipoAlcance | null;
  /**
   * Marca el permiso como delicado en el panel: da acceso a datos
   * personales de terceros o mueve plata. No cambia lo que hace; cambia
   * lo que ve el que lo asigna, para que no lo tilde de corrido.
   */
  delicado?: boolean;
};

/*
 * El catalogo. La clave es el permiso tal cual se escribe en los
 * chequeos: "seccion.accion", siempre en minuscula.
 */
export const PERMISOS = {
  // ---------------------------------------------------------- ventas
  "ventas.ver": {
    etiqueta: "Ver las compras",
    detalle: "La lista de órdenes, los números vendidos y los totales.",
    alcance: "campania",
  },
  "ventas.comprobante": {
    etiqueta: "Ver los comprobantes",
    detalle:
      "La foto de la transferencia que subió el comprador. Es un dato bancario de un tercero.",
    alcance: "campania",
    delicado: true,
  },
  "ventas.confirmar": {
    etiqueta: "Confirmar pagos",
    detalle: "Dar por pagada una orden, que es lo que entrega los números.",
    alcance: "campania",
    delicado: true,
  },
  "ventas.cancelar": {
    etiqueta: "Cancelar órdenes",
    detalle: "Dar de baja una orden y devolver sus números a la venta.",
    alcance: "campania",
    delicado: true,
  },
  "ventas.avisar": {
    etiqueta: "Marcar avisos al comprador",
    detalle: "Tildar que ya se le avisó por WhatsApp que el pago entró.",
    alcance: "campania",
  },
  "ventas.exportar": {
    etiqueta: "Descargar las ventas",
    detalle: "Bajar la planilla con los datos de contacto de los compradores.",
    alcance: "campania",
    delicado: true,
  },

  // ------------------------------------------------------- campanias
  /*
   * Dar de alta un bono es decidir el premio, el precio y en que cuenta
   * cae la plata, asi que esta acotado a un club igual que lo de la
   * tienda: el club que organiza la suya, y nada mas. Sin acotar es el
   * distrito, que puede con todas.
   */
  "campanias.editar": {
    etiqueta: "Dar de alta y editar bonos",
    detalle:
      "Crear una campaña de bonos nueva, con su premio, su precio, su numeración y la cuenta donde se transfiere.",
    alcance: "club",
    delicado: true,
  },
  "campanias.publicar": {
    etiqueta: "Poner un bono a la venta",
    detalle:
      "Abrir la venta de una campaña cargada, o cerrarla. Mientras no esté publicada no la ve nadie.",
    alcance: "club",
    delicado: true,
  },
  // Los dos de abajo van acotados a una **campaña** y no a un club,
  // aunque esten al lado de los de arriba: el PolioPlus y la camiseta
  // tambien se sortean y no tienen club, asi que un alcance por club
  // dejaria afuera justo a las dos campañas que hay hoy.
  "sorteo.configurar": {
    etiqueta: "Configurar el sorteo",
    detalle:
      "Decir por qué lotería y qué quiniela se sortea una campaña, qué día y por cuántas cifras.",
    alcance: "campania",
  },
  "sorteo.publicar": {
    etiqueta: "Publicar el ganador",
    detalle:
      "Dar por bueno el número que trajo la lotería y publicarlo en la página de la campaña.",
    alcance: "campania",
    delicado: true,
  },

  "apariencia.editar": {
    etiqueta: "La cara del sitio por rama",
    detalle:
      "El logo, el nombre y el encabezado de la portada que ve cada rama. No cambia quién entra a qué.",
    // Es del distrito: la cara de Rotaract la ven los rotaractianos de
    // los 119 clubes, no los de uno.
    alcance: null,
  },

  /*
   * Las publicidades de la portada van sin acotar por lo mismo: la
   * portada es una sola y la ven los 119 clubes. Un club que pudiera
   * publicar la suya estaria poniendo su aviso arriba de todo en la
   * pagina del distrito.
   */
  "banners.editar": {
    etiqueta: "Las publicidades de la portada",
    detalle:
      "Las franjas con imagen que se ven arriba de todo en el inicio: qué dicen, a dónde llevan y en qué orden.",
    alcance: null,
  },

  // ---------------------------------------------------------- socios
  "socios.ver": {
    etiqueta: "Ver socios y autoridades",
    detalle: "El padrón del distrito: nombres, cargos, correos y teléfonos.",
    alcance: "club",
    delicado: true,
  },
  "socios.importar": {
    etiqueta: "Importar el padrón",
    detalle: "Subir el padrón de My Rotary y cruzarlo con las compras.",
    alcance: null,
    delicado: true,
  },
  "socios.verificar": {
    etiqueta: "Confirmar quién es de un club",
    detalle:
      "Aprobar o rechazar la pertenencia que alguien declaró al registrarse. Es lo que decide qué secciones reservadas a socios ve esa persona.",
    alcance: "club",
  },
  "socios.editar": {
    etiqueta: "Corregir datos de contacto",
    detalle: "Arreglar el teléfono, el correo o el cargo de una autoridad.",
    alcance: "club",
  },

  // ---------------------------------------------------------- secciones
  /*
   * Las paginas del distrito que todavia no tienen contenido (Rotary,
   * Rotaract, Interact, intercambios, becas) comparten un solo permiso
   * y no uno cada una: hoy no hay nada que editar, y cinco casilleros
   * que no abren nada son cinco casilleros que alguien tilda sin saber
   * para que. Cuando una crezca y tenga su propio formulario, se le
   * agrega el suyo.
   */
  "paginas.editar": {
    etiqueta: "Editar las páginas del distrito",
    detalle:
      "Las secciones de Rotary, Rotaract, Interact, intercambios y becas. Todavía no tienen contenido para cargar.",
    alcance: null,
  },

  // ------------------------------------------- distintivos y PolioPlus
  /*
   * Las chapitas del perfil las define el distrito y no un club: una de
   * ellas descuenta en la tienda de todos, asi que un club que pudiera
   * crear la suya estaria haciendo un descuento sobre lo que venden los
   * demas.
   */
  "distintivos.editar": {
    etiqueta: "Administrar los distintivos",
    detalle:
      "Crear las chapitas del perfil (Socio PolioPlus y las que vengan), ponérselas a una cuenta y decir cuánto descuentan en la tienda.",
    alcance: null,
    delicado: true,
  },
  /*
   * Acotado a club, como la cola de pertenencias: el que junta los
   * comprobantes casi siempre es alguien del club, y sin acotar el unico
   * que veria la pantalla seria el distrito.
   */
  "polioplus.socios": {
    etiqueta: "Gestionar los socios PolioPlus",
    detalle:
      "Aprobar las inscripciones, cargar los comprobantes de aporte, llevar la cuenta de los 100 dólares y anotar cuándo llegaron el pin y el certificado.",
    alcance: "club",
  },

  "secciones.configurar": {
    etiqueta: "Decidir qué sección ve quién",
    detalle:
      "Abrir o reservar las secciones del sitio (bonos, tienda, subastas, Informativo, calendario) a Rotary, Rotaract, Interact o solo socios.",
    alcance: null,
    delicado: true,
  },

  // ---------------------------------------------------------- difusion
  "difusion.ver": {
    etiqueta: "Ver la difusión",
    detalle: "A qué clubes se les mandó el material y a cuáles falta.",
    alcance: null,
  },
  "difusion.avisar": {
    etiqueta: "Marcar clubes avisados",
    detalle: "Tildar que a un club ya se le mandó el material.",
    alcance: null,
  },
  "ranking.publicar": {
    etiqueta: "Publicar el ranking de clubes",
    detalle: "Prender o apagar la tabla de clubes que se ve en el sitio.",
    alcance: null,
  },

  // ---------------------------------------------------------- pagos
  "pagos.ver": {
    etiqueta: "Ver cómo cobra el bono",
    detalle: "Si acepta Mercado Pago, con qué cuenta y cuánto recarga.",
    alcance: "campania",
  },
  "pagos.conectar": {
    etiqueta: "Conectar la cuenta de Mercado Pago",
    detalle:
      "Autorizar la cuenta donde cae la plata del bono, cambiar el recargo y desconectarla.",
    alcance: "campania",
    delicado: true,
  },

  // ---------------------------------------------------------- informativo
  "informativo.ver": {
    etiqueta: "Ver los borradores del Informativo",
    detalle: "Leer una edición antes de que esté publicada.",
    alcance: null,
  },
  "informativo.editar": {
    etiqueta: "Escribir el Informativo",
    detalle:
      "Crear una edición, cargar los textos y subir las fotos. No alcanza para publicarla.",
    alcance: null,
  },
  "informativo.importar": {
    etiqueta: "Subir el informe mensual",
    detalle: "Cargar el archivo de contribuciones de La Fundación Rotaria.",
    alcance: null,
  },
  "informativo.publicar": {
    etiqueta: "Publicar una edición",
    detalle: "Dejar una edición del Informativo a la vista de todos.",
    alcance: null,
  },

  // ---------------------------------------------------------- calendario
  "calendario.ver": {
    etiqueta: "Ver el calendario del distrito",
    detalle: "Los eventos cargados, incluidos los que todavía no se publicaron.",
    alcance: null,
  },
  "calendario.editar": {
    etiqueta: "Cargar eventos del distrito",
    detalle:
      "Crear y corregir eventos y fechas importantes, y marcar en cuáles se puede retirar lo que se compró en la tienda.",
    alcance: null,
  },
  "calendario.publicar": {
    etiqueta: "Publicar un evento",
    detalle: "Dejar un evento a la vista de todos en el calendario.",
    alcance: null,
  },
  /*
   * Va sin acotar como los otros tres del calendario: el calendario es
   * del distrito entero, no hay uno por club. Y es delicado porque la
   * lista de anotados trae el telefono y el documento de cada uno.
   */
  "calendario.inscripciones": {
    etiqueta: "Ver y atender los anotados a un evento",
    detalle:
      "La lista de inscriptos con sus datos, confirmar los pagos, cancelar una inscripción y marcar quién llegó.",
    alcance: null,
    delicado: true,
  },

  // ---------------------------------------------------------- tienda
  "tienda.ver": {
    etiqueta: "Ver la tienda por dentro",
    detalle: "Los clubes que venden, sus productos y sus pedidos.",
    alcance: null,
  },
  /*
   * Dar de alta a un club que vende es cargar quien factura y quien
   * responde por lo que se vende: lo que el comprador va a ver como "a
   * quien le estoy comprando". No es un dato mas de un formulario, asi
   * que va sin alcance y marcado como delicado. Un club corrige sus
   * productos; quien es el vendedor lo define el distrito.
   */
  "tienda.vendedores": {
    etiqueta: "Dar de alta a los que venden",
    detalle:
      "Cargar y corregir la razón social, el CUIT, el domicilio y el contacto de cada club que vende en la tienda.",
    alcance: null,
    delicado: true,
  },
  "tienda.productos": {
    etiqueta: "Cargar productos",
    detalle:
      "Crear y corregir los productos de su club: fotos, precio, stock, peso y cómo se entregan. No alcanza para publicarlos.",
    alcance: "club",
  },
  "tienda.publicar": {
    etiqueta: "Publicar un producto",
    detalle: "Dejar un producto a la venta, o sacarlo de la tienda.",
    alcance: "club",
  },
  /*
   * Una sola llave para toda la subasta: cargarla, publicarla, ver los
   * datos de quien oferto y adjudicar. Partirla en cuatro suena mas
   * prolijo y en la practica la subasta la lleva una persona de punta a
   * punta; lo que se gana con la division es que a alguien le falte el
   * permiso de adjudicar el dia que cierra.
   *
   * Incluye ver nombre, telefono, correo y DNI de los que ofertaron, que
   * es dato personal: por eso esta marcado como delicado aunque este
   * acotado al club.
   */
  "tienda.subastas": {
    etiqueta: "Llevar las subastas",
    detalle:
      "Cargar y publicar subastas del club, ver quién ofertó y con qué datos, anular una oferta y adjudicar.",
    alcance: "club",
    delicado: true,
  },
  "tienda.pedidos": {
    etiqueta: "Atender los pedidos",
    detalle:
      "Ver los pedidos de su club, marcarlos preparados, despachados o entregados, y contestar los arrepentimientos.",
    alcance: "club",
  },

  // ---------------------------------------------------------- usuarios
  "usuarios.ver": {
    etiqueta: "Ver los usuarios",
    detalle: "Quienes tienen cuenta y que puede hacer cada uno.",
    alcance: null,
  },
  "usuarios.administrar": {
    etiqueta: "Administrar usuarios",
    detalle:
      "Crear cuentas, cambiar permisos, resetear claves y dar de baja. Incluye poder darse permisos a sí mismo.",
    alcance: null,
    delicado: true,
  },
  "auditoria.ver": {
    etiqueta: "Ver el registro de acciones",
    detalle: "Quién confirmó cada pago, quién canceló, quién importó un padrón.",
    alcance: null,
    delicado: true,
  },
} as const satisfies Record<string, Declaracion>;

export type Permiso = keyof typeof PERMISOS;

export const TODOS_LOS_PERMISOS = Object.keys(PERMISOS) as Permiso[];

/** Si el texto es un permiso del catalogo. Lo que vino de la base puede no serlo. */
export const esPermiso = (texto: string): texto is Permiso => texto in PERMISOS;

export const declaracionDe = (permiso: Permiso): Declaracion => PERMISOS[permiso];

/** El tipo de alcance que admite un permiso, o null si es solo del distrito. */
export const alcanceDe = (permiso: Permiso): TipoAlcance | null =>
  PERMISOS[permiso].alcance;

/*
 * Las secciones, para dibujar el formulario de permisos agrupado.
 *
 * El orden es el del panel, no el alfabetico: quien asigna permisos va a
 * buscarlos donde los vio en la barra de arriba.
 */
export const SECCIONES: { id: string; titulo: string; permisos: Permiso[] }[] = [
  {
    id: "ventas",
    titulo: "Ventas de un bono",
    permisos: [
      "ventas.ver",
      "ventas.comprobante",
      "ventas.confirmar",
      "ventas.cancelar",
      "ventas.avisar",
      "ventas.exportar",
    ],
  },
  {
    id: "campanias",
    titulo: "Campañas de bonos",
    permisos: [
      "campanias.editar",
      "campanias.publicar",
      "sorteo.configurar",
      "sorteo.publicar",
    ],
  },
  {
    id: "socios",
    titulo: "Socios y autoridades",
    permisos: [
      "socios.ver",
      "socios.importar",
      "socios.verificar",
      "socios.editar",
    ],
  },
  {
    id: "polioplus",
    titulo: "Distintivos y socios PolioPlus",
    permisos: ["distintivos.editar", "polioplus.socios"],
  },
  {
    id: "secciones",
    titulo: "Secciones del sitio",
    permisos: [
      "paginas.editar",
      "secciones.configurar",
      "apariencia.editar",
      "banners.editar",
    ],
  },
  {
    id: "difusion",
    titulo: "Difusión",
    permisos: ["difusion.ver", "difusion.avisar", "ranking.publicar"],
  },
  {
    id: "calendario",
    titulo: "Calendario del distrito",
    permisos: [
      "calendario.ver",
      "calendario.editar",
      "calendario.publicar",
      "calendario.inscripciones",
    ],
  },
  {
    id: "tienda",
    titulo: "Tienda del distrito",
    permisos: [
      "tienda.ver",
      "tienda.vendedores",
      "tienda.productos",
      "tienda.publicar",
      "tienda.subastas",
      "tienda.pedidos",
    ],
  },
  {
    id: "pagos",
    titulo: "Cómo cobra el bono",
    permisos: ["pagos.ver", "pagos.conectar"],
  },
  {
    id: "informativo",
    titulo: "Informativo",
    permisos: [
      "informativo.ver",
      "informativo.editar",
      "informativo.importar",
      "informativo.publicar",
    ],
  },
  {
    id: "usuarios",
    titulo: "Usuarios del panel",
    permisos: ["usuarios.ver", "usuarios.administrar", "auditoria.ver"],
  },
];

/*
 * Las plantillas de alta.
 *
 * No son roles guardados: son atajos del formulario. Al elegir una se
 * premarcan sus casillas y despues se corrigen a mano, y lo que queda
 * guardado es la lista de permisos resultante. Por eso cambiar una
 * plantilla aca no le cambia los permisos a nadie que ya exista: el que
 * esta dado de alta tiene su propia lista, y es la unica verdad.
 */
export const PLANTILLAS: {
  id: string;
  nombre: string;
  detalle: string;
  /** Si conviene acotarla: el formulario pide a que campaña o club. */
  pideAlcance: TipoAlcance | null;
  permisos: Permiso[];
}[] = [
  {
    id: "organiza-rifa",
    nombre: "Organiza un bono",
    detalle:
      "Todo lo de su campaña: ve las compras, confirma los pagos, avisa y publica el ganador del sorteo. No ve las otras campañas ni el padrón del distrito.",
    pideAlcance: "campania",
    permisos: [
      "ventas.ver",
      "ventas.comprobante",
      "ventas.confirmar",
      "ventas.cancelar",
      "ventas.avisar",
      "ventas.exportar",
      "pagos.ver",
      "pagos.conectar",
      "sorteo.configurar",
      "sorteo.publicar",
    ],
  },
  {
    id: "tesoreria",
    nombre: "Controla los pagos",
    detalle:
      "Mira los comprobantes y confirma los pagos, pero no cancela órdenes ni descarga datos de contacto.",
    pideAlcance: "campania",
    permisos: [
      "ventas.ver",
      "ventas.comprobante",
      "ventas.confirmar",
      "ventas.avisar",
      "pagos.ver",
    ],
  },
  {
    id: "difusion",
    nombre: "Difusión del distrito",
    detalle:
      "Contacta a los clubes y lleva el seguimiento de a quién se le mandó el material.",
    pideAlcance: null,
    permisos: ["difusion.ver", "difusion.avisar", "socios.ver", "socios.editar"],
  },
  {
    id: "calendario",
    nombre: "Lleva el calendario",
    detalle:
      "Carga los eventos y las fechas importantes del distrito, los publica y atiende a los que se anotan. No toca ventas ni la tienda.",
    pideAlcance: null,
    permisos: [
      "calendario.ver",
      "calendario.editar",
      "calendario.publicar",
      "calendario.inscripciones",
    ],
  },
  {
    id: "vende-en-la-tienda",
    nombre: "Vende en la tienda",
    detalle:
      "Carga y publica los productos de su club y atiende sus pedidos. No ve los de los demás clubes ni cambia los datos del vendedor.",
    pideAlcance: "club",
    permisos: [
      "tienda.ver",
      "tienda.productos",
      "tienda.publicar",
      "tienda.subastas",
      "tienda.pedidos",
    ],
  },
  {
    id: "tienda-del-distrito",
    nombre: "Administra la tienda",
    detalle:
      "Da de alta a los clubes que venden y ve la tienda entera. Para quien la coordina desde el distrito.",
    pideAlcance: null,
    permisos: [
      "tienda.ver",
      "tienda.vendedores",
      "tienda.productos",
      "tienda.publicar",
      "tienda.subastas",
      "tienda.pedidos",
    ],
  },
  {
    id: "informativo",
    nombre: "Escribe el Informativo",
    detalle: "Sube el informe mensual y publica las ediciones. No toca ventas.",
    pideAlcance: null,
    permisos: [
      "informativo.ver",
      "informativo.editar",
      "informativo.importar",
      "informativo.publicar",
    ],
  },
  {
    id: "autoridad-de-club",
    nombre: "Autoridad de un club",
    detalle:
      "El presidente o el secretario de un club: corrige los datos de contacto de su club y confirma quién es socio de ahí. No ve nada de los otros clubes.",
    pideAlcance: "club",
    permisos: ["socios.ver", "socios.editar", "socios.verificar"],
  },
  {
    id: "polioplus",
    nombre: "Junta los aportes PolioPlus",
    detalle:
      "Aprueba las inscripciones de socios PolioPlus de su club, carga los comprobantes mes a mes y avisa cuando se juntaron los 100 dólares.",
    pideAlcance: "club",
    permisos: ["polioplus.socios"],
  },
  {
    id: "solo-lectura",
    nombre: "Solo mira números",
    detalle:
      "Ve las compras y la difusión sin poder cambiar nada. Para quien necesita el dato y no la responsabilidad.",
    pideAlcance: null,
    permisos: ["ventas.ver", "difusion.ver"],
  },
  {
    id: "distrito",
    nombre: "Administra todo el distrito",
    detalle:
      "Todos los permisos, incluido dar de alta a otras personas. Que haya pocas cuentas así.",
    pideAlcance: null,
    permisos: TODOS_LOS_PERMISOS,
  },
];
