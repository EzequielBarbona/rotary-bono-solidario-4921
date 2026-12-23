"use client";

/*
 * Lo mismo que error.tsx pero para cuando se rompe el layout, que es
 * donde esta el <html>: por eso trae el suyo y los estilos escritos a
 * mano, sin contar con la hoja del sitio.
 */
export default function ErrorGeneral({ retry }: { retry: () => void }) {
  return (
    <html lang="es-AR">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: 24,
          textAlign: "center",
          fontFamily: "system-ui, sans-serif",
          fontSize: 20,
          color: "#393a4a",
          background: "#f2f3f5",
        }}
      >
        <title>Algo no salió bien</title>
        <main>
          <h1 style={{ color: "#17458f" }}>Algo no salió bien</h1>
          <p>El sitio no pudo cargar. Esperá un momento y probá de nuevo.</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              border: 0,
              borderRadius: 999,
              padding: "14px 32px",
              fontSize: 20,
              fontWeight: 700,
              color: "#fff",
              background: "#0067c8",
            }}
          >
            Probar de nuevo
          </button>
        </main>
      </body>
    </html>
  );
}
