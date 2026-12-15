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
  const [registros, setRegistros] = useState([]);
  const [reportes, setReportes] = useState([]);
  const [errorJefe, setErrorJefe] = useState("");
  const [tick, setTick] = useState(0);
  // ===== NUEVO: Liquidación =====
  const hoy = new Date().toISOString().slice(0, 10); // "2026-12-15"
  const [fechaFiltro, setFechaFiltro] = useState(hoy);
  const [valorHora, setValorHora] = useState(() => parseFloat(localStorage.getItem("valorHora")) || 3500);

  useEffect(() => { localStorage.setItem("valorHora", valorHora); }, [valorHora]);

  useEffect(() => {
    if (rol !== "jefe") return;
    const id = setInterval(() => setTick(t => t + 1), 30000);
    return () => clearInterval(id);
  }, [rol]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setUsuario(user);
        try {
          const snap = await getDoc(doc(db, "guardias", user.uid));
          setRol(snap.exists() ? (snap.data().rol || "guardia") : "guardia");
        } catch { setRol("guardia"); }
      } else { setUsuario(null); setRol(null); }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (rol !== "jefe") return;
    const unsub1 = onSnapshot(query(collection(db, "alertas"), where("resuelta", "==", false), limit(20)),
      (snap) => {
        const l = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        l.sort((a, b) => (b.hora?.seconds || 0) - (a.hora?.seconds || 0));
        setAlertas(l); setErrorJefe("");
      },
      (e) => setErrorJefe("⚠️ " + e.message)
    );
    const unsub2 = onSnapshot(query(collection(db, "registros"), limit(200)),
      (snap) => {
        const l = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        l.sort((a, b) => (b.hora?.seconds || 0) - (a.hora?.seconds || 0));
        setRegistros(l);
      }
    );
    const unsub3 = onSnapshot(query(collection(db, "reportes_vida"), limit(50)),
      (snap) => {
        const l = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        l.sort((a, b) => (b.hora?.seconds || 0) - (a.hora?.seconds || 0));
        setReportes(l);
      }
    );
    return () => { unsub1(); unsub2(); unsub3(); };
  }, [rol]);

  // ===== NUEVO: calcular liquidación de un día =====
  const calcularLiquidacion = () => {
    const porGuardia = {};
    registros.forEach(r => {
      if (!r.hora?.toDate) return;
      const d = r.hora.toDate();
      const rDia = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      if (rDia !== fechaFiltro) return;
      if (!porGuardia[r.guardiaEmail]) porGuardia[r.guardiaEmail] = [];
      porGuardia[r.guardiaEmail].push(r);
    });
    const resultado = [];
    Object.entries(porGuardia).forEach(([mail, regs]) => {
      regs.sort((a, b) => a.hora.seconds - b.hora.seconds);
      let totalMs = 0, ingresoActual = null;
      regs.forEach(r => {
        if (r.tipo === "ingreso") ingresoActual = r.hora.toDate().getTime();
        else if (r.tipo === "egreso" && ingresoActual !== null) {
          totalMs += r.hora.toDate().getTime() - ingresoActual;
          ingresoActual = null;
        }
      });
      if (ingresoActual !== null) totalMs += Date.now() - ingresoActual; // turno en curso
      resultado.push({
        email: mail,
        horas: totalMs / 3600000,
        enCurso: ingresoActual !== null,
        primerIngreso: regs.find(r => r.tipo === "ingreso")?.hora?.toDate?.()?.toLocaleTimeString("es-AR") || "—"
      });
    });
    resultado.sort((a, b) => b.horas - a.horas);
    return resultado;
  };

  // ===== NUEVO: exportar a Excel (CSV) =====
  const exportarCSV = () => {
    const liq = calcularLiquidacion();
    const totalHs = liq.reduce((s, l) => s + l.horas, 0);
    let csv = "\uFEFF"; // BOM para que Excel lea tildes bien
    csv += `Liquidación de horas - ${fechaFiltro}\n\n`;
    csv += "Guardia,Primer Ingreso,Horas Trabajadas,Costo Estimado (ARS)\n";
    liq.forEach(l => {
      csv += `"${l.email}","${l.primerIngreso}",${l.horas.toFixed(2)},${(l.horas * valorHora).toFixed(0)}\n`;
    });
    csv += `\nTOTAL,,"${totalHs.toFixed(2)}","${(totalHs * valorHora).toFixed(0)}"\n`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `liquidacion_${fechaFiltro}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setMensaje("📥 Archivo Excel descargado.");
  };

  const liquidacion = calcularLiquidacion();
  const totalHoras = liquidacion.reduce((s, l) => s + l.horas, 0);
  const costoTotal = totalHoras * valorHora;

  const estadoGuardias = {};
  registros.forEach(r => { if (!estadoGuardias[r.guardiaEmail]) estadoGuardias[r.guardiaEmail] = r; });
  const enTurno = Object.values(estadoGuardias).filter(r => r.tipo === "ingreso");
  const ultimoReporte = {};
  reportes.forEach(r => { if (!ultimoReporte[r.guardiaEmail]) ultimoReporte[r.guardiaEmail] = r; });
  const horasDesde = (ts) => ts?.toDate ? (Date.now() - ts.toDate().getTime()) / 3600000 : null;

  const manejarLogin = async (e) => {
    e.preventDefault(); setMensaje("");
    try {
      if (modo === "registro") {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await setDoc(doc(db, "guardias", cred.user.uid), { nombre, email, rol: "guardia", createdAt: serverTimestamp() });
        setMensaje("✅ Registro exitoso"); setModo("login");
      } else await signInWithEmailAndPassword(auth, email, password);
    } catch (error) { setMensaje("❌ " + error.message); }
  };
  const cerrarSesion = async () => { await signOut(auth); setUsuario(null); setTurnoActivo(false); };
  const iniciarTurno = async () => {
    await addDoc(collection(db, "registros"), { guardiaEmail: usuario.email, tipo: "ingreso", hora: serverTimestamp(), estado: "activo" });
    setTurnoActivo(true); setHoraInicio(new Date().toLocaleTimeString()); setMensaje("🟢 Turno iniciado.");
  };
  const finalizarTurno = async () => {
    await addDoc(collection(db, "registros"), { guardiaEmail: usuario.email, tipo: "egreso", hora: serverTimestamp(), estado: "inactivo" });
    setTurnoActivo(false); setMensaje(`🔴 Turno finalizado. Inicio: ${horaInicio}`); setHoraInicio(null);
  };
  const activarPanico = async () => {
    setMostrarConfirmacion(false); setMensaje("📡 Obteniendo GPS...");
    if (!navigator.geolocation) { setMensaje("❌ Sin GPS"); return; }
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        await addDoc(collection(db, "alertas"), {
          guardiaEmail: usuario.email, tipo: "PANICO",
          latitud: pos.coords.latitude, longitud: pos.coords.longitude,
          precisionMetros: Math.round(pos.coords.accuracy), hora: serverTimestamp(), resuelta: false
        });
        setMensaje("🚨 ¡ALERTA ENVIADA!");
      } catch (err) { setMensaje("❌ " + err.message); }
    }, (err) => setMensaje("❌ " + err.message), { enableHighAccuracy: true, timeout: 10000 });
  };
  const reporteVida = async () => {
    await addDoc(collection(db, "reportes_vida"), { guardiaEmail: usuario.email, tipo: "reporte", hora: serverTimestamp(), estado: "ok" });
    setMensaje("✅ Reporte de vida enviado.");
  };
  const resolverAlerta = async (id) => {
    await updateDoc(doc(db, "alertas", id), { resuelta: true, resueltaPor: usuario.email });
    setMensaje("✅ Alerta resuelta.");
  };

  const inputStyle = { width: "90%", padding: "12px", margin: "10px 0", borderRadius: "8px", border: "1px solid #4CAF50", backgroundColor: "#333", color: "white" };
  const btnStyle = (bg) => ({ padding: "20px", fontSize: "16px", backgroundColor: bg, color: "white", border: "none", borderRadius: "8px", cursor: "pointer", fontWeight: "bold" });
  const card = (border) => ({ backgroundColor: "#2a2a2a", borderLeft: `5px solid ${border}`, borderRadius: "8px", padding: "15px", marginBottom: "10px" });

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

  if (rol === "jefe") {
    return (
      <div style={{ padding: "20px", fontFamily: "Arial", backgroundColor: "#1a1a1a", color: "white", minHeight: "100vh" }}>
        <h1 style={{ color: "#ff9800", textAlign: "center", margin: "10px 0" }}>👔 Panel del Jefe</h1>
        <p style={{ textAlign: "center", color: "#aaa", margin: "0 0 20px" }}>👤 {usuario.email} | 🕐 {new Date().toLocaleString("es-AR")}</p>
        {errorJefe && <p style={{ textAlign: "center", color: "#ff1744" }}>{errorJefe}</p>}

        {/* ===== NUEVO: TARJETAS RESUMEN DE LIQUIDACIÓN ===== */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "15px", maxWidth: "1200px", margin: "0 auto 25px" }}>
          <div style={{ backgroundColor: "#2a2a2a", borderRadius: "12px", padding: "20px", textAlign: "center", border: "2px solid #FFD700" }}>
            <p style={{ margin: 0, fontSize: "13px", color: "#aaa" }}>💰 COSTO ESTIMADO DEL DÍA</p>
            <p style={{ margin: "8px 0 0", fontSize: "26px", fontWeight: "bold", color: "#FFD700" }}>${costoTotal.toFixed(0)}</p>
          </div>
          <div style={{ backgroundColor: "#2a2a2a", borderRadius: "12px", padding: "20px", textAlign: "center", border: "2px solid #4CAF50" }}>
            <p style={{ margin: 0, fontSize: "13px", color: "#aaa" }}>⏱️ HORAS TOTALES</p>
            <p style={{ margin: "8px 0 0", fontSize: "26px", fontWeight: "bold", color: "#4CAF50" }}>{totalHoras.toFixed(2)}h</p>
          </div>
          <div style={{ backgroundColor: "#2a2a2a", borderRadius: "12px", padding: "20px", textAlign: "center", border: "2px solid #2196F3" }}>
            <p style={{ margin: 0, fontSize: "13px", color: "#aaa" }}>👥 GUARDIAS QUE TRABAJARON</p>
            <p style={{ margin: "8px 0 0", fontSize: "26px", fontWeight: "bold", color: "#2196F3" }}>{liquidacion.length}</p>
          </div>
        </div>

        {/* ===== NUEVO: CONTROLES DE LIQUIDACIÓN ===== */}
        <div style={{ maxWidth: "1200px", margin: "0 auto 20px", backgroundColor: "#2a2a2a", borderRadius: "12px", padding: "15px", display: "flex", gap: "15px", flexWrap: "wrap", alignItems: "center", justifyContent: "center" }}>
          <label style={{ color: "#aaa" }}>📅 Fecha: </label>
          <input type="date" value={fechaFiltro} onChange={(e) => setFechaFiltro(e.target.value)}
            style={{ padding: "10px", borderRadius: "8px", border: "1px solid #FFD700", backgroundColor: "#333", color: "white" }} />
          <label style={{ color: "#aaa" }}>💵 Valor hora: $</label>
          <input type="number" value={valorHora} onChange={(e) => setValorHora(parseFloat(e.target.value) || 0)}
            style={{ width: "90px", padding: "10px", borderRadius: "8px", border: "1px solid #FFD700", backgroundColor: "#333", color: "white" }} />
          <button onClick={exportarCSV} style={btnStyle("#FFD700")}>📥 EXPORTAR EXCEL</button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "20px", maxWidth: "1200px", margin: "0 auto" }}>
          {/* ===== IZQUIERDA: GUARDIAS + LIQUIDACIÓN ===== */}
          <div>
            <h2 style={{ color: "#FFD700", borderBottom: "2px solid #444", paddingBottom: "8px" }}>💰 Liquidación del Día</h2>
            {liquidacion.length === 0 ? (
              <p style={{ color: "#888", padding: "15px" }}>No hay turnos registrados el {fechaFiltro}</p>
            ) : liquidacion.map(l => (
              <div key={l.email} style={card(l.enCurso ? "#4CAF50" : "#FFD700")}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                  <div>
                    <p style={{ margin: 0, fontWeight: "bold" }}>👤 {l.email} {l.enCurso && "🟢"}</p>
                    <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#aaa" }}>Ingreso: {l.primerIngreso}</p>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <p style={{ margin: 0, fontSize: "20px", fontWeight: "bold", color: "#FFD700" }}>{l.horas.toFixed(2)}h</p>
                    <p style={{ margin: 0, fontSize: "14px", color: "#4CAF50" }}>${(l.horas * valorHora).toFixed(0)}</p>
                  </div>
                </div>
              </div>
            ))}

            <h2 style={{ color: "#4CAF50", borderBottom: "2px solid #444", paddingBottom: "8px", marginTop: "30px" }}>🛡️ En Turno Ahora ({enTurno.length})</h2>
            {enTurno.length === 0 ? <p style={{ color: "#888" }}>Ningún guardia adentro</p> : enTurno.map(g => {
              const hs = horasDesde(ultimoReporte[g.guardiaEmail]?.hora);
              const sinReporte = hs === null || hs > 2;
              return (
                <div key={g.id} style={{ ...card(sinReporte ? "#ff1744" : "#4CAF50"), border: sinReporte ? "2px solid #ff1744" : "none" }}>
                  <p style={{ margin: 0, fontWeight: "bold" }}>🟢 {g.guardiaEmail}</p>
                  <p style={{ margin: "4px 0 0", fontSize: "13px", color: sinReporte ? "#ff1744" : "#4CAF50" }}>
                    {sinReporte ? "⚠️ SIN REPORTE DE VIDA" : `✅ Reporte hace ${hs.toFixed(1)}h`}
                  </p>
                </div>
              );
            })}
          </div>

          {/* ===== DERECHA: ALERTAS + MOVIMIENTOS + REPORTES ===== */}
          <div>
            <h2 style={{ color: alertas.length > 0 ? "#ff1744" : "#4CAF50", borderBottom: "2px solid #444", paddingBottom: "8px" }}>
              {alertas.length > 0 ? `🚨 ALERTAS ACTIVAS (${alertas.length})` : "✅ Sin alertas activas"}
            </h2>
            {alertas.map(a => (
              <div key={a.id} style={{ backgroundColor: "#2a2a2a", border: "2px solid #ff1744", borderRadius: "12px", padding: "20px", marginBottom: "15px" }}>
                <p style={{ fontSize: "18px", fontWeight: "bold", color: "#ff1744", margin: "0 0 10px" }}>🚨 PÁNICO de {a.guardiaEmail}</p>
                <p style={{ margin: "5px 0" }}>📍 {a.latitud?.toFixed(5)}, {a.longitud?.toFixed(5)} (±{a.precisionMetros}m)</p>
                <p style={{ margin: "5px 0" }}>🕐 {a.hora?.toDate ? a.hora.toDate().toLocaleString("es-AR") : "..."}</p>
                <div style={{ display: "flex", gap: "10px", marginTop: "15px", flexWrap: "wrap" }}>
                  <a href={`https://www.google.com/maps?q=${a.latitud},${a.longitud}`} target="_blank" rel="noreferrer" style={{ ...btnStyle("#2196F3"), textDecoration: "none", display: "inline-block" }}>🗺️ MAPA</a>
                  <button onClick={() => resolverAlerta(a.id)} style={btnStyle("#4CAF50")}>✅ RESUELTA</button>
                </div>
              </div>
            ))}

            <h2 style={{ color: "#2196F3", borderBottom: "2px solid #444", paddingBottom: "8px", marginTop: "30px" }}>✅ Reportes de Vida</h2>
            {reportes.slice(0, 10).map(r => (
              <div key={r.id} style={{ display: "flex", justifyContent: "space-between", padding: "8px", borderBottom: "1px solid #333", fontSize: "13px" }}>
                <span style={{ color: "#4CAF50", fontWeight: "bold" }}>OK</span>
                <span style={{ color: "#ccc" }}>{r.guardiaEmail}</span>
                <span style={{ color: "#888" }}>{r.hora?.toDate ? r.hora.toDate().toLocaleTimeString("es-AR") : "..."}</span>
              </div>
            ))}

            <h2 style={{ color: "#888", borderBottom: "2px solid #444", paddingBottom: "8px", marginTop: "30px" }}>📋 Últimos Movimientos</h2>
            {registros.slice(0, 10).map(r => (
              <div key={r.id} style={{ display: "flex", justifyContent: "space-between", padding: "8px", borderBottom: "1px solid #333", fontSize: "13px" }}>
                <span style={{ color: r.tipo === "ingreso" ? "#4CAF50" : "#f44336", fontWeight: "bold" }}>{r.tipo === "ingreso" ? "🟢 INGRESO" : "🔴 EGRESO"}</span>
                <span style={{ color: "#ccc" }}>{r.guardiaEmail}</span>
                <span style={{ color: "#888" }}>{r.hora?.toDate ? r.hora.toDate().toLocaleTimeString("es-AR") : "..."}</span>
              </div>
            ))}
          </div>
        </div>

        <div style={{ textAlign: "center", marginTop: "30px" }}>
          <button onClick={cerrarSesion} style={{ padding: "12px 24px", backgroundColor: "#666", color: "white", border: "none", borderRadius: "8px", cursor: "pointer" }}>🚪 Cerrar Sesión</button>
        </div>
        {mensaje && <p style={{ textAlign: "center", marginTop: "20px", color: "#4CAF50" }}>{mensaje}</p>}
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