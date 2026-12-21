import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sesionUsableDePedido, puedeSobreTitular } from "@/lib/admin-auth";
import { ACCION, ipDePedido, registrar } from "@/lib/auditoria";
import {
  slugDeProducto,
  slugLibreDeProducto,
  titularDeTienda,
} from "@/lib/tienda";
import { parteDelCampo, type ParteDeProducto } from "@/lib/tienda-formulario";

/*
 * Cada error dice **de que parte del formulario es**, y el panel lo
 * dibuja ahi en vez de arriba de todo. Un formulario de dos pantallas
 * de alto con un solo renglon de error arriba es un error que no se ve:
 * se aprieta "Guardar" abajo, el boton parece no hacer nada y la
 * persona cree que guardo.
 */
const malo = (error: string, estado = 400, parte?: ParteDeProducto) =>
  NextResponse.json({ error, parte }, { status: estado });

const entero = (max: number) => z.number().int().min(0).max(max);

const Variante = z.object({
  /** Las que ya existen vienen con id: se corrigen en vez de rehacerse. */
  id: z.number().int().positive().optional(),
  nombre: z.string().trim().min(1, "Una variante necesita nombre.").max(80),
  codigo: z.string().trim().max(60).optional(),
  stock: entero(1_000_000),
  precioArs: entero(100_000_000).optional(),
  pesoGramos: entero(1_000_000).optional(),
});

const Foto = z.object({
  url: z.string().trim().url().max(500),
  alt: z.string().trim().max(200).optional(),
});

const Formulario = z.object({
  id: z.number().int().positive().optional(),
  titular: z.string().trim().min(1).max(200),
  nombre: z.string().trim().min(3, "El nombre es muy corto.").max(160),
  descripcion: z.string().trim().max(6000).optional(),
  precioArs: entero(100_000_000),
  esFisico: z.boolean().optional(),
  aceptaDescuentos: z.boolean().optional(),
  pesoGramos: entero(1_000_000).optional(),
  largoCm: entero(500).optional(),
  anchoCm: entero(500).optional(),
  altoCm: entero(500).optional(),
  localidadOrigen: z.string().trim().max(120).optional(),
  provinciaOrigen: z.string().trim().max(120).optional(),
  codigoPostalOrigen: z.string().trim().max(20).optional(),
  aceptaEnvio: z.boolean().optional(),
  aceptaRetiroEnEventos: z.boolean().optional(),
  aceptaRetiroAcordado: z.boolean().optional(),
  detalleRetiro: z.string().trim().max(1000).optional(),
  envioFijoArs: entero(100_000_000).optional(),
  envioGratisDesdeArs: entero(100_000_000).optional(),
  fotos: z.array(Foto).max(12).optional(),
  variantes: z.array(Variante).min(1, "Falta el stock.").max(60),
  eventos: z.array(z.number().int().positive()).max(40).optional(),
});

const vacioEsNulo = (texto?: string) => (texto && texto.length > 0 ? texto : null);
const ceroEsNulo = (n?: number) => (n === undefined || n === 0 ? null : n);

export async function POST(request: Request) {
  const cuerpo = await request.json().catch(() => null);
  const op = cuerpo?.op;

  const sesion = await sesionUsableDePedido(request);
  if (!sesion) return malo("No autorizado.", 401);

  const refrescar = (slug?: string) => {
    revalidatePath("/rotashop");
    if (slug) revalidatePath(`/tienda/${slug}`);
  };

  // ------------------------------------------------------------ guardar
  if (op === "guardar") {
    const leido = Formulario.safeParse(cuerpo?.producto);
    if (!leido.success) {
      const problema = leido.error.issues[0];
      return malo(
        problema?.message ?? "Datos inválidos.",
        400,
        parteDelCampo(problema?.path?.[0])
      );
    }
    const d = leido.data;

    if (!titularDeTienda(d.titular)) {
      return malo("Eso no es un club ni el distrito.", 400, "club");
    }
    /*
     * El permiso se chequea contra el titular del producto y no contra
     * "tiene el permiso en algun lado": sin esto, quien carga los
     * productos de un club podria mandar el titular de otro y cargarle
     * productos que ese otro club tendria que despachar.
     */
    if (!puedeSobreTitular(sesion, "tienda.productos", d.titular)) {
      return malo("No autorizado.", 401);
    }

    const vendedor = await prisma.tiendaVendedor.findUnique({
      where: { titular: d.titular },
      select: { id: true },
    });
    if (!vendedor) {
      return malo("Ese club todavía no está cargado como vendedor.", 400, "club");
    }

    // Dos variantes con el mismo nombre son un error de carga, no un
    // choque de base: se avisa con el nombre en vez de un error de Prisma.
    const nombres = d.variantes.map((v) => v.nombre.toLowerCase());
    const repetido = nombres.find((n, i) => nombres.indexOf(n) !== i);
    if (repetido) {
      return malo(`Hay dos variantes que se llaman igual: "${repetido}".`, 400, "variantes");
    }

    if (d.esFisico !== false && d.aceptaRetiroEnEventos && (d.eventos ?? []).length === 0) {
      return malo("Marcaste retiro en eventos pero no elegiste ninguno.", 400, "eventos");
    }

    /*
     * Los eventos tienen que habilitar retiro. No alcanza con que existan:
     * un producto apuntado a un evento que no recibe pedidos manda al
     * comprador a un lugar donde nadie lo espera.
     */
    const eventos = d.eventos ?? [];
    if (eventos.length > 0) {
      const buenos = await prisma.eventoDistrito.count({
        where: { id: { in: eventos }, habilitaRetiro: true },
      });
      if (buenos !== eventos.length) {
        return malo("Alguno de esos eventos ya no permite retirar pedidos.", 400, "eventos");
      }
    }

    const datos = {
      nombre: d.nombre,
      descripcion: vacioEsNulo(d.descripcion),
      precioArs: d.precioArs,
      esFisico: d.esFisico !== false,
      // Por omision entra: la tienda le promete el descuento al socio, y
      // un producto que se carga sin pensarlo tiene que cumplirlo.
      aceptaDescuentos: d.aceptaDescuentos !== false,
      pesoGramos: ceroEsNulo(d.pesoGramos),
      largoCm: ceroEsNulo(d.largoCm),
      anchoCm: ceroEsNulo(d.anchoCm),
      altoCm: ceroEsNulo(d.altoCm),
      localidadOrigen: vacioEsNulo(d.localidadOrigen),
      provinciaOrigen: vacioEsNulo(d.provinciaOrigen),
      codigoPostalOrigen: vacioEsNulo(d.codigoPostalOrigen),
      aceptaEnvio: Boolean(d.aceptaEnvio),
      aceptaRetiroEnEventos: Boolean(d.aceptaRetiroEnEventos),
      aceptaRetiroAcordado: Boolean(d.aceptaRetiroAcordado),
      detalleRetiro: vacioEsNulo(d.detalleRetiro),
      envioFijoArs: ceroEsNulo(d.envioFijoArs),
      envioGratisDesdeArs: ceroEsNulo(d.envioGratisDesdeArs),
    };

    const fotos = (d.fotos ?? []).map((f, i) => ({
      url: f.url,
      alt: vacioEsNulo(f.alt),
      orden: i,
    }));

    // ------------------------------------------------------- corregir
    if (d.id) {
      const antes = await prisma.producto.findUnique({
        where: { id: d.id },
        select: {
          titular: true,
          slug: true,
          estado: true,
          variantes: { select: { id: true, nombre: true, reservado: true } },
          fotos: { select: { id: true, url: true } },
        },
      });
      if (!antes) return malo("Ese producto ya no está.", 404);
      // Tambien sobre el titular que tenia: mover un producto de club es
      // llevarse las ventas de otro, asi que hace falta poder sobre los dos.
      if (!puedeSobreTitular(sesion, "tienda.productos", antes.titular)) {
        return malo("No autorizado.", 401);
      }

      const quedan = new Set(d.variantes.filter((v) => v.id).map((v) => v.id));
      const sacadas = antes.variantes.filter((v) => !quedan.has(v.id));

      /*
       * Una variante con reservas no se borra ni se desactiva: hay alguien
       * pagandola en este momento. Borrarla deja su pedido apuntando a una
       * fila que no existe, y es un pedido que ya puede estar cobrado.
       */
      const conReserva = sacadas.find((v) => v.reservado > 0);
      if (conReserva) {
        return malo(
          `No se puede sacar "${conReserva.nombre}": hay alguien comprándola en este momento.`,
          409,
          "variantes"
        );
      }
      // Las que alguna vez se vendieron se desactivan, no se borran: el
      // pedido viejo tiene que seguir diciendo que talle se llevo.
      const vendidas = new Set(
        (
          await prisma.pedidoItem.findMany({
            where: { varianteId: { in: sacadas.map((v) => v.id) } },
            select: { varianteId: true },
            distinct: ["varianteId"],
          })
        ).map((i) => i.varianteId)
      );

      for (const v of d.variantes) {
        const previa = v.id ? antes.variantes.find((x) => x.id === v.id) : null;
        if (previa && v.stock < previa.reservado) {
          return malo(
            `"${v.nombre}" tiene ${previa.reservado} reservados: el stock no puede quedar en ${v.stock}.`,
            400,
            "variantes"
          );
        }
      }

      /*
       * Un producto publicado que deja de poder venderse sale de la
       * tienda en el mismo guardado. Pasa de verdad: el club destilda
       * "se manda por correo" para cargar el retiro y guarda antes de
       * terminar. Dejarlo publicado es tener a la venta algo que nadie
       * puede recibir, y el que lo nota es el comprador.
       */
      const sinEntrega =
        datos.esFisico &&
        !datos.aceptaEnvio &&
        !datos.aceptaRetiroEnEventos &&
        !datos.aceptaRetiroAcordado;
      const pausar =
        antes.estado === "PUBLICADO" && (sinEntrega || datos.precioArs <= 0);

      const urls = new Set(fotos.map((f) => f.url));
      const fotosQueSalen = antes.fotos.filter((f) => !urls.has(f.url));
      const yaEstaban = new Map(antes.fotos.map((f) => [f.url, f.id]));

      await prisma.$transaction([
        prisma.producto.update({
          where: { id: d.id },
          data: {
            ...datos,
            ...(pausar ? { estado: "PAUSADO" as const } : {}),
            editadoPor: sesion.actor.nombre,
            editadoAt: new Date(),
          },
        }),
        ...sacadas
          .filter((v) => !vendidas.has(v.id))
          .map((v) => prisma.productoVariante.delete({ where: { id: v.id } })),
        ...sacadas
          .filter((v) => vendidas.has(v.id))
          .map((v) =>
            prisma.productoVariante.update({ where: { id: v.id }, data: { activa: false } })
          ),
        ...d.variantes.map((v, i) =>
          v.id
            ? prisma.productoVariante.update({
                where: { id: v.id },
                data: {
                  nombre: v.nombre,
                  codigo: vacioEsNulo(v.codigo),
                  stock: v.stock,
                  precioArs: ceroEsNulo(v.precioArs),
                  pesoGramos: ceroEsNulo(v.pesoGramos),
                  orden: i,
                  activa: true,
                },
              })
            : prisma.productoVariante.create({
                data: {
                  productoId: d.id!,
                  nombre: v.nombre,
                  codigo: vacioEsNulo(v.codigo),
                  stock: v.stock,
                  precioArs: ceroEsNulo(v.precioArs),
                  pesoGramos: ceroEsNulo(v.pesoGramos),
                  orden: i,
                },
              })
        ),
        ...fotosQueSalen.map((f) => prisma.productoFoto.delete({ where: { id: f.id } })),
        ...fotos.map((f) => {
          const id = yaEstaban.get(f.url);
          return id
            ? prisma.productoFoto.update({
                where: { id },
                data: { alt: f.alt, orden: f.orden },
              })
            : prisma.productoFoto.create({
                data: { ...f, productoId: d.id!, subidaPor: sesion.actor.nombre },
              });
        }),
        prisma.productoEvento.deleteMany({ where: { productoId: d.id } }),
        ...eventos.map((eventoId) =>
          prisma.productoEvento.create({ data: { productoId: d.id!, eventoId } })
        ),
      ]);

      await registrar({
        actor: sesion.actor,
        accion: ACCION.productoEditado,
        objeto: "producto",
        objetoId: antes.slug,
        ip: ipDePedido(request),
      });
      refrescar(antes.slug);
      return NextResponse.json({ ok: true, id: d.id, slug: antes.slug, pausado: pausar });
    }

    // ----------------------------------------------------------- nuevo
    const slug = await slugLibreDeProducto(slugDeProducto(d.nombre));
    const producto = await prisma.producto.create({
      data: {
        ...datos,
        slug,
        titular: d.titular,
        creadoPor: sesion.actor.nombre,
        fotos: {
          create: fotos.map((f) => ({ ...f, subidaPor: sesion.actor.nombre })),
        },
        variantes: {
          create: d.variantes.map((v, i) => ({
            nombre: v.nombre,
            codigo: vacioEsNulo(v.codigo),
            stock: v.stock,
            precioArs: ceroEsNulo(v.precioArs),
            pesoGramos: ceroEsNulo(v.pesoGramos),
            orden: i,
          })),
        },
        eventos: { create: eventos.map((eventoId) => ({ eventoId })) },
      },
      select: { id: true, slug: true },
    });

    await registrar({
      actor: sesion.actor,
      accion: ACCION.productoCreado,
      objeto: "producto",
      objetoId: producto.slug,
      ip: ipDePedido(request),
    });
    refrescar(producto.slug);
    return NextResponse.json({ ok: true, ...producto });
  }

  // ------------------------------------------------- publicar / pausar
  if (op === "publicar" || op === "pausar") {
    const id = z.number().int().positive().safeParse(cuerpo?.id);
    if (!id.success) return malo("Falta el producto.");

    const producto = await prisma.producto.findUnique({
      where: { id: id.data },
      select: { titular: true, slug: true },
    });
    if (!producto) return malo("Ese producto ya no está.", 404);
    if (!puedeSobreTitular(sesion, "tienda.publicar", producto.titular)) {
      return malo("No autorizado.", 401);
    }

    const publicar = op === "publicar";

    /*
     * Lo que la pantalla ya avisa se vuelve a chequear aca: la lista de
     * lo que falta se dibuja con los datos de cuando se cargo la pagina,
     * y entre eso y el click el club pudo quedar desactivado.
     */
    if (publicar) {
      const completo = await prisma.producto.findUnique({
        where: { id: id.data },
        select: {
          precioArs: true,
          esFisico: true,
          aceptaEnvio: true,
          aceptaRetiroEnEventos: true,
          aceptaRetiroAcordado: true,
        },
      });
      const v = await prisma.tiendaVendedor.findUnique({
        where: { titular: producto.titular },
        select: { activo: true, razonSocial: true, cuit: true, domicilio: true },
      });
      if (!v || !v.activo || !v.razonSocial || !v.cuit || !v.domicilio) {
        return malo(
          "El club no puede vender todavía: le falta completar la ficha o está desactivado."
        );
      }
      if (!completo || completo.precioArs <= 0) return malo("Falta el precio.");
      if (
        completo.esFisico &&
        !completo.aceptaEnvio &&
        !completo.aceptaRetiroEnEventos &&
        !completo.aceptaRetiroAcordado
      ) {
        return malo("Falta decir cómo se entrega.");
      }
    }

    await prisma.producto.update({
      where: { id: id.data },
      data: {
        estado: publicar ? "PUBLICADO" : "PAUSADO",
        editadoPor: sesion.actor.nombre,
        editadoAt: new Date(),
      },
    });

    await registrar({
      actor: sesion.actor,
      accion: publicar ? ACCION.productoPublicado : ACCION.productoPausado,
      objeto: "producto",
      objetoId: producto.slug,
      ip: ipDePedido(request),
    });
    refrescar(producto.slug);
    return NextResponse.json({ ok: true });
  }

  // ------------------------------------------------------------- borrar
  if (op === "borrar") {
    const id = z.number().int().positive().safeParse(cuerpo?.id);
    if (!id.success) return malo("Falta el producto.");

    const producto = await prisma.producto.findUnique({
      where: { id: id.data },
      select: { titular: true, slug: true },
    });
    if (!producto) return malo("Ese producto ya no está.", 404);
    if (!puedeSobreTitular(sesion, "tienda.productos", producto.titular)) {
      return malo("No autorizado.", 401);
    }

    /*
     * Un producto que se vendio no se borra: el pedido guarda el nombre y
     * el precio del momento, pero el comprador que entra a su comprobante
     * tiene que poder llegar al producto. Se pausa, que lo saca de la
     * tienda igual.
     */
    const vendidos = await prisma.pedidoItem.count({ where: { productoId: id.data } });
    if (vendidos > 0) {
      return malo(
        `No se puede borrar: ya se vendió ${vendidos === 1 ? "una vez" : `${vendidos} veces`}. Se puede pausar, que lo saca de la tienda.`,
        409
      );
    }

    await prisma.producto.delete({ where: { id: id.data } });
    await registrar({
      actor: sesion.actor,
      accion: ACCION.productoBorrado,
      objeto: "producto",
      objetoId: producto.slug,
      ip: ipDePedido(request),
    });
    refrescar(producto.slug);
    return NextResponse.json({ ok: true });
  }

  return malo("Operación desconocida.");
}
