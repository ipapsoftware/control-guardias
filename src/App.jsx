import { useState, useEffect } from "react";
import { auth, db } from "./firebase";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "firebase/auth";
import { doc, setDoc, serverTimestamp, collection, addDoc } from "firebase/firestore";

function App() {
  const [usuario, setUsuario] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nombre, setNombre] = useState("");
  const [modo, setModo] = useState("login");
  const [mensaje, setMensaje] = useState("");
  const [turnoActivo, setTurnoActivo] = useState(false);
  const [horaInicio, setHoraInicio] = useState(null);
  const [mostrarConfirmacion, setMostrarConfirmacion] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setUsuario(user);
        setMensaje(`✅ Bienvenido, ${user.email}`);
      } else {
        setUsuario(null);
      }
    });
    return () => unsubscribe();
  }, []);

  const manejarLogin = async (e) => {
    e.preventDefault();
    setMensaje("");
    try {
      if (modo === "registro") {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        await setDoc(doc(db, "guardias", userCredential.user.uid), {
          nombre: nombre,
          email: email,
          createdAt: serverTimestamp()
        });
        setMensaje("✅ Registro exitoso");
        setModo("login");
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (error) {
      setMensaje("❌ " + error.message);
    }
  };

  const cerrarSesion = async () => {
    await signOut(auth);
    setUsuario(null);
    setTurnoActivo(false);
    setMensaje("");
  };

  const iniciarTurno = async () => {
    try {
      await addDoc(collection(db, "registros"), {
        guardiaEmail: usuario.email,
        tipo: "ingreso",
        hora: serverTimestamp(),
        estado: "activo"
      });
      setTurnoActivo(true);
      setHoraInicio(new Date().toLocaleTimeString());
      setMensaje("🟢 Turno iniciado. Registro guardado.");
    } catch (error) {
      setMensaje("❌ Error: " + error.message);
    }
  };

  const finalizarTurno = async () => {
    try {
      await addDoc(collection(db, "registros"), {
        guardiaEmail: usuario.email,
        tipo: "egreso",
        hora: serverTimestamp(),
        estado: "inactivo"
      });
      setTurnoActivo(false);
      setMensaje(`🔴 Turno finalizado. Inicio: ${horaInicio}`);
      setHoraInicio(null);
    } catch (error) {
      setMensaje("❌ Error: " + error.message);
    }
  };

  // 🚨 BOTÓN DE PÁNICO CON GPS
  const activarPanico = async () => {
    setMostrarConfirmacion(false);
    setMensaje("📡 Obteniendo ubicación GPS...");

    if (!navigator.geolocation) {
      setMensaje("❌ Tu celular no soporta GPS");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const precision = Math.round(position.coords.accuracy);

        try {
          await addDoc(collection(db, "alertas"), {
            guardiaEmail: usuario.email,
            tipo: "PANICO",
            latitud: lat,
            longitud: lng,
            precisionMetros: precision,
            hora: serverTimestamp(),
            resuelta: false
          });

          // Link directo a Google Maps (para que la central vea dónde está)
          const linkMapa = `https://www.google.com/maps?q=${lat},${lng}`;
          
          setMensaje(`🚨 ¡ALERTA ENVIADA! 📍 ${lat.toFixed(6)}, ${lng.toFixed(6)} (±${precision}m)`);
          
          // Abrir Google Maps en el celular (para el guardia sepa dónde está)
          window.open(linkMapa, '_blank');
        } catch (error) {
          setMensaje("❌ Error al guardar alerta: " + error.message);
        }
      },
      (error) => {
        setMensaje("❌ No se pudo obtener GPS. Activá la ubicación del celular.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // ✅ REPORTE DE VIDA
  const reporteVida = async () => {
    try {
      await addDoc(collection(db, "reportes_vida"), {
        guardiaEmail: usuario.email,
        tipo: "reporte",
        hora: serverTimestamp(),
        estado: "ok"
      });
      setMensaje("✅ Reporte de vida enviado. Timer reiniciado.");
    } catch (error) {
      setMensaje("❌ Error: " + error.message);
    }
  };

  if (!usuario) {
    return (
      <div style={{ padding: "20px", fontFamily: "Arial", textAlign: "center", backgroundColor: "#1a1a1a", color: "white", minHeight: "100vh" }}>
        <h1 style={{ color: "#4CAF50" }}>🛡️ Control de Guardias</h1>
        <div style={{ maxWidth: "400px", margin: "0 auto", backgroundColor: "#2a2a2a", padding: "30px", borderRadius: "12px" }}>
          <h2>{modo === "login" ? "Iniciar Sesión" : "Registro"}</h2>
          <form onSubmit={manejarLogin}>
            {modo === "registro" && (
              <input type="text" placeholder="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} required
                style={{ width: "90%", padding: "12px", margin: "10px 0", borderRadius: "8px", border: "1px solid #4CAF50", backgroundColor: "#333", color: "white" }} />
            )}
            <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required
              style={{ width: "90%", padding: "12px", margin: "10px 0", borderRadius: "8px", border: "1px solid #4CAF50", backgroundColor: "#333", color: "white" }} />
            <input type="password" placeholder="Contraseña" value={password} onChange={(e) => setPassword(e.target.value)} required
              style={{ width: "90%", padding: "12px", margin: "10px 0", borderRadius: "8px", border: "1px solid #4CAF50", backgroundColor: "#333", color: "white" }} />
            <button type="submit" style={{ width: "95%", padding: "15px", fontSize: "18px", backgroundColor: "#4CAF50", color: "white", border: "none", borderRadius: "8px", cursor: "pointer", fontWeight: "bold", marginTop: "10px" }}>
              {modo === "login" ? "🔑 Ingresar" : "📝 Registrarse"}
            </button>
          </form>
          <p style={{ marginTop: "20px", fontSize: "14px" }}>
            {modo === "login" ? (
              <>¿No tenés cuenta? <button onClick={() => setModo("registro")} style={{ background: "none", border: "none", color: "#4CAF50", cursor: "pointer", textDecoration: "underline" }}>Registrate</button></>
            ) : (
              <>¿Ya tenés cuenta? <button onClick={() => setModo("login")} style={{ background: "none", border: "none", color: "#4CAF50", cursor: "pointer", textDecoration: "underline" }}>Iniciá sesión</button></>
            )}
          </p>
        </div>
        {mensaje && <p style={{ marginTop: "20px", color: mensaje.includes("✅") ? "#4CAF50" : "#ff4444" }}>{mensaje}</p>}
      </div>
    );
  }

  return (
    <div style={{ padding: "20px", fontFamily: "Arial", textAlign: "center", backgroundColor: "#1a1a1a", color: "white", minHeight: "100vh" }}>
      <h1 style={{ color: "#4CAF50" }}>🛡️ Control de Guardias</h1>
      <p style={{ fontSize: "18px" }}>👤 {usuario.email}</p>

      <div style={{ maxWidth: "500px", margin: "30px auto" }}>
        <div style={{ backgroundColor: "#2a2a2a", padding: "30px", borderRadius: "12px", marginBottom: "20px" }}>
          <h2 style={{ marginBottom: "20px" }}>Panel de Control</h2>

          {turnoActivo ? (
            <div style={{ backgroundColor: "#1b5e20", padding: "20px", borderRadius: "8px", marginBottom: "20px" }}>
              <p style={{ fontSize: "20px", color: "#4CAF50" }}>🟢 TURNO ACTIVO</p>
              <p>Inicio: {horaInicio}</p>
            </div>
          ) : (
            <div style={{ backgroundColor: "#424242", padding: "20px", borderRadius: "8px", marginBottom: "20px" }}>
              <p style={{ fontSize: "20px", color: "#ff9800" }}>⚪ SIN TURNO ACTIVO</p>
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "15px" }}>
            <button onClick={iniciarTurno} disabled={turnoActivo}
              style={{ padding: "20px", fontSize: "16px", backgroundColor: turnoActivo ? "#555" : "#4CAF50", color: "white", border: "none", borderRadius: "8px", cursor: turnoActivo ? "not-allowed" : "pointer", fontWeight: "bold" }}>
              ▶️ INICIAR TURNO
            </button>

            <button onClick={finalizarTurno} disabled={!turnoActivo}
              style={{ padding: "20px", fontSize: "16px", backgroundColor: !turnoActivo ? "#555" : "#f44336", color: "white", border: "none", borderRadius: "8px", cursor: !turnoActivo ? "not-allowed" : "pointer", fontWeight: "bold" }}>
              ⏹️ FINALIZAR TURNO
            </button>

            <button onClick={reporteVida}
              style={{ padding: "20px", fontSize: "16px", backgroundColor: "#2196F3", color: "white", border: "none", borderRadius: "8px", cursor: "pointer", fontWeight: "bold" }}>
              ✅ REPORTE DE VIDA
            </button>

            <button onClick={() => setMostrarConfirmacion(true)}
              style={{ padding: "20px", fontSize: "16px", backgroundColor: "#ff1744", color: "white", border: "none", borderRadius: "8px", cursor: "pointer", fontWeight: "bold" }}>
              🚨 PÁNICO
            </button>
          </div>
        </div>

        <button onClick={cerrarSesion} style={{ padding: "12px 24px", backgroundColor: "#666", color: "white", border: "none", borderRadius: "8px", cursor: "pointer" }}>
          🚪 Cerrar Sesión
        </button>
      </div>

      {/* MODAL DE CONFIRMACIÓN (evita activaciones accidentales) */}
      {mostrarConfirmacion && (
        <div style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%", backgroundColor: "rgba(0,0,0,0.85)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
          <div style={{ backgroundColor: "#2a2a2a", padding: "30px", borderRadius: "12px", maxWidth: "400px", border: "3px solid #ff1744" }}>
            <h2 style={{ color: "#ff1744" }}>🚨 ¿CONFIRMAR PÁNICO?</h2>
            <p>Se enviará tu ubicación GPS exacta a la central.</p>
            <div style={{ display: "flex", gap: "10px", marginTop: "20px" }}>
              <button onClick={activarPanico} style={{ flex: 1, padding: "15px", backgroundColor: "#ff1744", color: "white", border: "none", borderRadius: "8px", cursor: "pointer", fontWeight: "bold" }}>
                🚨 SÍ, ENVIAR ALERTA
              </button>
              <button onClick={() => setMostrarConfirmacion(false)} style={{ flex: 1, padding: "15px", backgroundColor: "#666", color: "white", border: "none", borderRadius: "8px", cursor: "pointer" }}>
                ❌ CANCELAR
              </button>
            </div>
          </div>
        </div>
      )}

      {mensaje && <p style={{ marginTop: "20px", fontSize: "16px", color: "#4CAF50" }}>{mensaje}</p>}
    </div>
  );
}

export default App;