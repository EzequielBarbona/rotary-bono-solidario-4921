import Link from "next/link";
import { formatArtDiaLargo } from "@/lib/dates";
import { RAMAS } from "@/lib/pertenencia-tipos";
import type { EstadisticasDeSocios } from "@/lib/socios-estadisticas";

/**
 * Los numeros del padron.
 *
 * No es un componente de cliente y no lleva un solo boton: todo lo que
 * se ve es el estado de hoy, y filtrarlo en el navegador obligaria a
 * mandar las filas de los 119 clubes para que la persona mire tres
 * numeros. Lo que se toca —ver un club, confirmar una pertenencia— esta
 * en las otras solapas y se linkea desde aca.
 */

const A_LA_VISTA = 12;

const NOMBRE_DE_RAMA = new Map<string, string>(RAMAS.map((r) => [r.id, r.nombre]));

export function PanelDeEstadisticasDeSocios({
  datos,
  clubes,
}: {
  datos: EstadisticasDeSocios;
  /** Cuantos clubes le tocan a quien mira, o null si son todos. */
  clubes: string[] | null;
}) {
  const conPadron = datos.clubes.filter((c) => c.socios > 0);
  const socios = conPadron.reduce((a, c) => a + c.socios, 0);
  const conContacto = conPadron.reduce((a, c) => a + c.conContacto, 0);
  const sinPadron = datos.clubes.filter((c) => c.socios === 0);
  const sinAutoridades = conPadron.filter((c) => c.autoridades === 0);
  const anioActual = new Date().getUTCFullYear();

  const movidos = datos.movimiento.filter((m) => m.altas > 0 || m.bajas > 0);
  const altas = datos.movimiento.reduce((a, m) => a + m.altas, 0);
  const bajas = datos.movimiento.reduce((a, m) => a + m.bajas, 0);

  return (
    <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-8 flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold text-rotary-ink">Estadísticas de socios</h1>
        <p className="text-sm text-foreground/75 text-pretty">
          {clubes
            ? `Los números de ${clubes.length === 1 ? "tu club" : `los ${clubes.length} clubes que podés mirar`}.`
            : "Los números del padrón de My Rotary cruzados con las cuentas del sitio."}{" "}
          Se calculan al abrir la pantalla: no hay nada guardado que pueda
          quedar viejo.
        </p>
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-rotary-ink">El padrón hoy</h2>
        <dl className="grid gap-3 sm:grid-cols-4">
          <Numero titulo="Socios" valor={socios} />
          <Numero titulo="Clubes con padrón" valor={`${conPadron.length} de ${datos.clubes.length}`} />
          <Numero
            titulo="Con correo o teléfono"
            valor={porciento(conContacto, socios)}
            detalle={`${conContacto} personas`}
          />
          <Numero
            titulo="Socios por club"
            valor={conPadron.length ? Math.round(socios / conPadron.length) : 0}
            detalle="promedio"
          />
        </dl>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-rotary-ink">Quién entró y quién se fue</h2>
        {datos.sinCargas ? (
          <p className="rounded-2xl border border-dashed border-rotary-ink/20 bg-white px-4 py-5 text-sm text-foreground/75 text-pretty">
            Todavía no hay ninguna importación del padrón registrada. Las altas
            y las bajas no se pueden calcular hacia atrás —de cada socio se
            guarda una sola fecha, la de la última vez que apareció—, así que
            se empiezan a contar con la próxima importación y se comparan
            contra ella de ahí en adelante.
          </p>
        ) : (
          <>
            <dl className="grid gap-3 sm:grid-cols-3">
              <Numero titulo="Altas" valor={`+${altas}`} />
              <Numero titulo="Bajas" valor={bajas ? `−${bajas}` : "0"} />
              <Numero titulo="Neto" valor={neto(altas - bajas)} />
            </dl>
            <p className="text-xs text-foreground/60 text-pretty">
              Cada club se compara contra su propia importación anterior, no
              contra una fecha del calendario: los padrones no se cargan todos
              el mismo día.
            </p>
            {movidos.length === 0 ? (
              <p className="text-sm text-foreground/70">
                Desde la importación anterior no entró ni se fue nadie.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {movidos.map((m) => (
                  <li
                    key={m.club}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-2xl border border-rotary-ink/10 bg-white px-4 py-3"
                  >
                    <Link
                      href={`/admin/socios?club=${encodeURIComponent(m.club)}`}
                      className="font-bold text-rotary-ink hover:text-rotary-azure"
                    >
                      {m.club}
                    </Link>
                    <span className="text-sm tabular-nums text-foreground/70">
                      {m.altas > 0 && (
                        <span className="font-bold text-emerald-700">+{m.altas}</span>
                      )}
                      {m.altas > 0 && m.bajas > 0 && " · "}
                      {m.bajas > 0 && <span className="font-bold text-red-700">−{m.bajas}</span>}
                      {" · "}
                      {m.socios} {m.socios === 1 ? "socio" : "socios"} al{" "}
                      {formatArtDiaLargo(new Date(m.cargadoAt), anioActual)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-rotary-ink">Cuentas en el sitio</h2>
        <dl className="grid gap-3 sm:grid-cols-4">
          <Numero titulo="Cuentas" valor={datos.cuentas.total} />
          <Numero
            titulo="Pertenencia verificada"
            valor={datos.cuentas.verificados}
            detalle={porciento(datos.cuentas.verificados, datos.cuentas.total)}
          />
          <Numero
            titulo="Esperando confirmación"
            valor={datos.cuentas.declarados}
            detalle={datos.cuentas.declarados > 0 ? "hay cola por mirar" : undefined}
          />
          <Numero
            titulo="Sin declarar club"
            valor={datos.cuentas.sinDeclarar}
            detalle="entraron a comprar"
          />
        </dl>
        <ul className="flex flex-col gap-2">
          {datos.cuentas.ramas.map((r) => (
            <li
              key={r.rama}
              className="flex flex-wrap items-baseline justify-between gap-x-4 rounded-2xl border border-rotary-ink/10 bg-white px-4 py-3"
            >
              <span className="font-bold text-rotary-ink">
                {NOMBRE_DE_RAMA.get(r.rama) ?? r.rama}
              </span>
              <span className="text-sm tabular-nums text-foreground/70">
                {r.cuentas} {r.cuentas === 1 ? "cuenta" : "cuentas"} ·{" "}
                {r.verificadas} verificada{r.verificadas === 1 ? "" : "s"}
              </span>
            </li>
          ))}
          <li className="flex flex-wrap items-baseline justify-between gap-x-4 rounded-2xl border border-rotary-ink/10 bg-white px-4 py-3">
            <span className="font-bold text-rotary-ink">No es de la familia rotaria</span>
            <span className="text-sm tabular-nums text-foreground/70">
              {datos.cuentas.sinRama}{" "}
              {datos.cuentas.sinRama === 1 ? "cuenta" : "cuentas"}
            </span>
          </li>
        </ul>
        {datos.cuentas.declarados > 0 && (
          <Link
            href="/admin/pertenencias"
            className="self-start text-sm font-bold text-rotary-azure hover:underline"
          >
            Ver las {datos.cuentas.declarados} que esperan confirmación ›
          </Link>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-rotary-ink">Cumplen este mes</h2>
        {datos.cumples.length === 0 ? (
          <p className="text-sm text-foreground/70">
            Nadie cargó su cumpleaños para este mes. Es un dato opcional del
            perfil.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {datos.cumples.map((c, i) => (
              <li
                key={`${c.nombre}-${i}`}
                className="rounded-full border border-rotary-gold/40 bg-rotary-gold/10 px-3 py-1 text-sm"
              >
                <span className="font-bold text-rotary-ink">{c.dia}</span> · {c.nombre}
                {c.club && <span className="text-foreground/60"> ({c.club})</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-rotary-ink">Lo que falta cargar</h2>
        <Falta
          titulo="Clubes sin padrón importado"
          clubes={sinPadron.map((c) => c.club)}
          detalle="De estos no se sabe quiénes son los socios. El padrón se importa desde My Rotary."
        />
        <Falta
          titulo="Clubes sin autoridades con contacto"
          clubes={sinAutoridades.map((c) => c.club)}
          detalle="No hay a quién escribirle para mover una campaña. Se cargan en Difusión."
        />
        <Falta
          titulo="Clubes donde falta el contacto de la mitad"
          clubes={conPadron
            .filter((c) => c.conContacto * 2 < c.socios)
            .map((c) => `${c.club} (${c.conContacto} de ${c.socios})`)}
          detalle="My Rotary no trae correo ni teléfono de todos; lo que falta se completa cruzando con las compras."
        />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-rotary-ink">Club por club</h2>
        <div className="overflow-x-auto rounded-2xl border border-rotary-ink/10 bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-foreground/60">
              <tr className="border-b border-rotary-ink/10">
                <th className="px-4 py-2 font-bold">Club</th>
                <th className="px-4 py-2 font-bold text-right">Socios</th>
                <th className="px-4 py-2 font-bold text-right">Con contacto</th>
                <th className="px-4 py-2 font-bold text-right">Con cuenta</th>
                <th className="px-4 py-2 font-bold text-right">Verificados</th>
              </tr>
            </thead>
            <tbody>
              {datos.clubes.map((c) => (
                <tr key={c.club} className="border-b border-rotary-ink/5 last:border-0">
                  <td className="px-4 py-2">
                    <Link
                      href={`/admin/socios?club=${encodeURIComponent(c.club)}`}
                      className="font-bold text-rotary-ink hover:text-rotary-azure"
                    >
                      {c.club}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{c.socios}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{c.conContacto}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{c.conCuenta}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{c.verificados}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

const porciento = (parte: number, total: number) =>
  total > 0 ? `${Math.round((parte / total) * 100)}%` : "—";

const neto = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");

function Numero({
  titulo,
  valor,
  detalle,
}: {
  titulo: string;
  valor: string | number;
  detalle?: string;
}) {
  return (
    <div className="rounded-2xl border border-rotary-ink/10 bg-white px-4 py-3">
      <dt className="text-xs uppercase tracking-wide text-foreground/60">{titulo}</dt>
      <dd className="text-xl font-extrabold text-rotary-ink tabular-nums">{valor}</dd>
      {detalle && <dd className="text-xs text-foreground/60">{detalle}</dd>}
    </div>
  );
}

/** Una lista de clubes a los que les falta algo, o el aviso de que no falta. */
function Falta({
  titulo,
  clubes,
  detalle,
}: {
  titulo: string;
  clubes: string[];
  detalle: string;
}) {
  return (
    <div className="rounded-2xl border border-rotary-ink/10 bg-white px-4 py-3 flex flex-col gap-1">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-bold text-rotary-ink">{titulo}</span>
        <span className="text-sm tabular-nums text-foreground/60">{clubes.length}</span>
      </p>
      {clubes.length === 0 ? (
        <p className="text-sm text-emerald-700">No falta ninguno.</p>
      ) : (
        <>
          <p className="text-xs text-foreground/60 text-pretty">{detalle}</p>
          {/* El dia que falte medio distrito, la lista entera es una
              pared de nombres que nadie lee y que tapa las otras dos
              secciones. Se nombran los primeros y se dice cuantos mas
              hay. */}
          <p className="text-sm text-foreground/80 text-pretty">
            {clubes.slice(0, A_LA_VISTA).join(" · ")}
            {clubes.length > A_LA_VISTA && ` y ${clubes.length - A_LA_VISTA} más`}
          </p>
        </>
      )}
    </div>
  );
}
