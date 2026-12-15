import { useState, useEffect } from "react";
import { auth, db } from "./firebase";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "firebase/auth";
import { doc, setDoc, getDoc, serverTimestamp, collection, addDoc, updateDoc, query, where, onSnapshot, limit } from "firebase/firestore";

function App() {
  const [usuario, setUsuario] = useState(null);
  const [rol, setRol] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nombre, setNombre] = useState("");
  const [modo, setModo] = useState("login");
  const [mensaje, setMensaje] = useState("");
  const [turnoActivo, setTurnoActivo] = useState(false);
  const [horaInicio, setHoraInicio] = useState(null);
  const [mostrarConfirmacion, setMostrarConfirmacion] = useState(false);
  const [alertas, setAlertas] = useState([]);
  const [errorJefe, setErrorJefe] = useState(""); // para ver errores en pantalla

  // Detectar sesión + leer el ROL
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setUsuario(user);
        try {
          const snap = await getDoc(doc(db, "guardias", user.uid));
          setRol(snap.exists() ? (snap.data().rol || "guardia") : "guardia");
        } catch { setRol("guardia"); }
      } else {
        setUsuario(null);
        setRol(null);
      }
    });
    return () => unsubscribe();
  }, []);

  // JEFE: escuchar alertas SIN orderBy (evita el índice compuesto)
  useEffect(() => {
    if (rol !== "jefe") return;
    const q = query(collection(db, "alertas"), where("resuelta", "==", false), limit(20));
    const unsub = onSnapshot(q,
      (snapshot) => {
        // Ordenar en el FRONTEND (no en la base de datos)
        const lista = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        lista.sort((a, b) => (b.hora?.seconds || 0) - (a.hora?.seconds || 0));
        setAlertas(lista);
        setErrorJefe("");
      },
      (error) => {
        console.error("Error en consulta de alertas:", error);
        setErrorJefe("⚠️ Error al leer alertas: " + error.message);
      }
    );
    return () => unsub();
  }, [rol]);

  const manejarLogin = async (e) => {
    e.preventDefault();
    setMensaje("");
    try {
      if (modo === "registro") {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await setDoc(doc(db, "guardias", cred.user.uid), {
          nombre, email, rol: "guardia",
          createdAt: serverTimestamp()
        });
        setMensaje("✅ Registro exitoso");
        setModo("login");
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (error) { setMensaje("❌ " + error.message); }
  };

  const cerrarSesion = async () => { await signOut(auth); setUsuario(null); setTurnoActivo(false); };

  const iniciarTurno = async () => {
    await addDoc(collection(db, "registros"), { guardiaEmail: usuario.email, tipo: "ingreso", hora: serverTimestamp(), estado: "activo" });
    setTurnoActivo(true); setHoraInicio(new Date().toLocaleTimeString());
    setMensaje("🟢 Turno iniciado. Guardado en la base de datos.");
  };

  const finalizarTurno = async () => {
    await addDoc(collection(db, "registros"), { guardiaEmail: usuario.email, tipo: "egreso", hora: serverTimestamp(), estado: "inactivo" });
    setTurnoActivo(false); setMensaje(`🔴 Turno finalizado. Inicio: ${horaInicio}`); setHoraInicio(null);
  };

  const activarPanico = async () => {
    setMostrarConfirmacion(false); setMensaje("📡 Obteniendo GPS...");
    if (!navigator.geolocation) { setMensaje("❌ Este dispositivo no tiene GPS"); return; }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await addDoc(collection(db, "alertas"), {
            guardiaEmail: usuario.email, tipo: "PANICO",
            latitud: pos.coords.latitude, longitud: pos.coords.longitude,
            precisionMetros: Math.round(pos.coords.accuracy), hora: serverTimestamp(), resuelta: false
          });
          setMensaje("🚨 ¡ALERTA ENVIADA A LA CENTRAL!");
        } catch (err) { setMensaje("❌ Error al guardar: " + err.message); }
      },
      (err) => setMensaje("❌ No se pudo obtener GPS: " + err.message),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const reporteVida = async () => {
    await addDoc(collection(db, "reportes_vida"), { guardiaEmail: usuario.email, tipo: "reporte", hora: serverTimestamp(), estado: "ok" });
    setMensaje("✅ Reporte de vida enviado.");
  };

  const resolverAlerta = async (id) => {
    await updateDoc(doc(db, "alertas", id), { resuelta: true, resueltaPor: usuario.email });
    setMensaje("✅ Alerta marcada como resuelta.");
  };

  const inputStyle = { width: "90%", padding: "12px", margin: "10px 0", borderRadius: "8px", border: "1px solid #4CAF50", backgroundColor: "#333", color: "white" };
  const btnStyle = (bg) => ({ padding: "20px", fontSize: "16px", backgroundColor: bg, color: "white", border: "none", borderRadius: "8px", cursor: "pointer", fontWeight: "bold" });

  // ============ LOGIN ============
  if (!usuario) {
    return (
      <div style={{ padding: "20px", fontFamily: "Arial", textAlign: "center", backgroundColor: "#1a1a1a", color: "white", minHeight: "100vh" }}>
        <h1 style={{ color: "#4CAF50" }}>🛡️ Control de Guardias</h1>
        <div style={{ maxWidth: "400px", margin: "0 auto", backgroundColor: "#2a2a2a", padding: "30px", borderRadius: "12px" }}>
          <h2>{modo === "login" ? "Iniciar Sesión" : "Registro"}</h2>
          <form onSubmit={manejarLogin}>
            {modo === "registro" && <input type="text" placeholder="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} required style={inputStyle} />}
            <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required style={inputStyle} />
            <input type="password" placeholder="Contraseña" value={password} onChange={(e) => setPassword(e.target.value)} required style={inputStyle} />
            <button type="submit" style={{ width: "95%", ...btnStyle("#4CAF50"), marginTop: "10px" }}>{modo === "login" ? "🔑 Ingresar" : "📝 Registrarse"}</button>
          </form>
          <p style={{ marginTop: "20px", fontSize: "14px" }}>
            {modo === "login" ? <>¿No tenés cuenta? <button onClick={() => setModo("registro")} style={{ background: "none", border: "none", color: "#4CAF50", cursor: "pointer", textDecoration: "underline" }}>Registrate</button></> : <>¿Ya tenés cuenta? <button onClick={() => setModo("login")} style={{ background: "none", border: "none", color: "#4CAF50", cursor: "pointer", textDecoration: "underline" }}>Iniciá sesión</button></>}
          </p>
        </div>
        {mensaje && <p style={{ marginTop: "20px", color: "#4CAF50" }}>{mensaje}</p>}
      </div>
    );
  }

  // ============ PANEL DEL JEFE ============
  if (rol === "jefe") {
    return (
      <div style={{ padding: "20px", fontFamily: "Arial", backgroundColor: "#1a1a1a", color: "white", minHeight: "100vh" }}>
        <h1 style={{ color: "#ff9800", textAlign: "center" }}>👔 Panel del Jefe</h1>
        <p style={{ textAlign: "center" }}>👤 {usuario.email}</p>
        {errorJefe && <p style={{ textAlign: "center", color: "#ff1744" }}>{errorJefe}</p>}
        <div style={{ maxWidth: "600px", margin: "0 auto" }}>
          <h2 style={{ color: alertas.length > 0 ? "#ff1744" : "#4CAF50" }}>
            {alertas.length > 0 ? `🚨 ALERTAS ACTIVAS (${alertas.length})` : "✅ Sin alertas activas"}
          </h2>
          {alertas.map(a => (
            <div key={a.id} style={{ backgroundColor: "#2a2a2a", border: "2px solid #ff1744", borderRadius: "12px", padding: "20px", marginBottom: "15px" }}>
              <p style={{ fontSize: "18px", fontWeight: "bold", color: "#ff1744" }}>🚨 PÁNICO de {a.guardiaEmail}</p>
              <p>📍 Lat: {a.latitud?.toFixed(5)} | Lng: {a.longitud?.toFixed(5)} (±{a.precisionMetros}m)</p>
              <p>🕐 {a.hora?.toDate ? a.hora.toDate().toLocaleString("es-AR") : "..."}</p>
              <div style={{ display: "flex", gap: "10px", marginTop: "10px", flexWrap: "wrap" }}>
                <a href={`https://www.google.com/maps?q=${a.latitud},${a.longitud}`} target="_blank" rel="noreferrer" style={{ ...btnStyle("#2196F3"), textDecoration: "none", display: "inline-block" }}>🗺️ VER EN MAPA</a>
                <button onClick={() => resolverAlerta(a.id)} style={btnStyle("#4CAF50")}>✅ RESUELTA</button>
              </div>
            </div>
          ))}
        </div>
        <div style={{ textAlign: "center", marginTop: "30px" }}>
          <button onClick={cerrarSesion} style={{ padding: "12px 24px", backgroundColor: "#666", color: "white", border: "none", borderRadius: "8px", cursor: "pointer" }}>🚪 Cerrar Sesión</button>
        </div>
        {mensaje && <p style={{ textAlign: "center", marginTop: "20px", color: "#4CAF50" }}>{mensaje}</p>}
      </div>
    );
  }

  // ============ PANEL DEL GUARDIA ============
  return (
    <div style={{ padding: "20px", fontFamily: "Arial", textAlign: "center", backgroundColor: "#1a1a1a", color: "white", minHeight: "100vh" }}>
      <h1 style={{ color: "#4CAF50" }}>🛡️ Control de Guardias</h1>
      <p style={{ fontSize: "18px" }}>👤 {usuario.email}</p>
      <div style={{ maxWidth: "500px", margin: "30px auto" }}>
        <div style={{ backgroundColor: "#2a2a2a", padding: "30px", borderRadius: "12px", marginBottom: "20px" }}>
          <h2 style={{ marginBottom: "20px" }}>Panel de Control</h2>
          {turnoActivo ? (
            <div style={{ backgroundColor: "#1b5e20", padding: "20px", borderRadius: "8px", marginBottom: "20px" }}><p style={{ fontSize: "20px", color: "#4CAF50" }}>🟢 TURNO ACTIVO</p><p>Inicio: {horaInicio}</p></div>
          ) : (
            <div style={{ backgroundColor: "#424242", padding: "20px", borderRadius: "8px", marginBottom: "20px" }}><p style={{ fontSize: "20px", color: "#ff9800" }}>⚪ SIN TURNO ACTIVO</p></div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "15px" }}>
            <button onClick={iniciarTurno} disabled={turnoActivo} style={btnStyle(turnoActivo ? "#555" : "#4CAF50")}>▶️ INICIAR TURNO</button>
            <button onClick={finalizarTurno} disabled={!turnoActivo} style={btnStyle(!turnoActivo ? "#555" : "#f44336")}>⏹️ FINALIZAR TURNO</button>
            <button onClick={reporteVida} style={btnStyle("#2196F3")}>✅ REPORTE DE VIDA</button>
            <button onClick={() => setMostrarConfirmacion(true)} style={btnStyle("#ff1744")}>🚨 PÁNICO</button>
          </div>
        </div>
        <button onClick={cerrarSesion} style={{ padding: "12px 24px", backgroundColor: "#666", color: "white", border: "none", borderRadius: "8px", cursor: "pointer" }}>🚪 Cerrar Sesión</button>
      </div>
      {mostrarConfirmacion && (
        <div style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%", backgroundColor: "rgba(0,0,0,0.85)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
          <div style={{ backgroundColor: "#2a2a2a", padding: "30px", borderRadius: "12px", maxWidth: "400px", border: "3px solid #ff1744" }}>
            <h2 style={{ color: "#ff1744" }}>🚨 ¿CONFIRMAR PÁNICO?</h2><p>Se enviará tu ubicación GPS exacta a la central.</p>
            <div style={{ display: "flex", gap: "10px", marginTop: "20px" }}>
              <button onClick={activarPanico} style={{ flex: 1, ...btnStyle("#ff1744") }}>🚨 SÍ, ENVIAR</button>
              <button onClick={() => setMostrarConfirmacion(false)} style={{ flex: 1, ...btnStyle("#666") }}>❌ CANCELAR</button>
            </div>
          </div>
        </div>
      )}
      {mensaje && <p style={{ marginTop: "20px", fontSize: "16px", color: "#4CAF50" }}>{mensaje}</p>}
    </div>
  );
}

export default App;