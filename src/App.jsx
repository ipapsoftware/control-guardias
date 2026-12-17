import { useState, useEffect, useRef } from "react";
import * as XLSX from "xlsx";
import { auth, db } from "./firebase";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "firebase/auth";
import { doc, setDoc, getDoc, getDocs, serverTimestamp, collection, addDoc, updateDoc, query, where, orderBy, onSnapshot, limit, Timestamp } from "firebase/firestore";

/* ===== SENTINEL · Control de Guardias · Excel profesional: día → subtotal → total general ===== */

const REPORTE_HS = 2;
const TOLERANCIA_HS = 0.5;
const LIM_ESTADO = 1000;
const LIM_RECIENTES = 300;
const LIM_PROPIOS = 2000;
const LIM_EXCEL = 10000;

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=IBM+Plex+Mono:wght@500;600&display=swap');
:root{--bg:#060a10;--bg2:#0b1220;--surf:#101a2b;--surf2:#16233a;--line:#1e3050;
--green:#3ddc84;--green2:#16a34a;--amber:#ffb020;--red:#ff3b5c;--blue:#38bdf8;--violet:#8b7bff;
--text:#e8f0ff;--muted:#8fa3c0}
*{box-sizing:border-box}html,body,#root{margin:0;min-height:100%}
body{background:var(--bg);color:var(--text);font-family:'Chakra Petch',system-ui,sans-serif}
::-webkit-scrollbar{width:9px;height:9px}
::-webkit-scrollbar-track{background:var(--bg2)}
::-webkit-scrollbar-thumb{background:var(--line);border-radius:8px;border:2px solid var(--bg2)}
::-webkit-scrollbar-thumb:hover{background:var(--green2)}
.app{min-height:100vh;background:
 radial-gradient(900px 420px at 15% -10%,rgba(61,220,132,.10),transparent 60%),
 radial-gradient(900px 420px at 85% -10%,rgba(56,189,248,.09),transparent 60%),
 repeating-linear-gradient(0deg,transparent 0 39px,rgba(30,48,80,.22) 39px 40px),
 repeating-linear-gradient(90deg,transparent 0 39px,rgba(30,48,80,.22) 39px 40px),var(--bg)}
.mono{font-family:'IBM Plex Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums}
.topbar{position:sticky;top:0;z-index:50;display:flex;align-items:center;gap:12px;flex-wrap:wrap;
 padding:12px 20px;background:rgba(6,10,16,.9);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.topbar::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:2px;
 background:linear-gradient(90deg,var(--green),var(--blue),var(--amber),var(--red));opacity:.7}
.logo{display:flex;align-items:center;gap:10px}
.logo svg{filter:drop-shadow(0 0 8px rgba(61,220,132,.6))}
.brand{font-weight:700;letter-spacing:.22em;font-size:18px}
.brand small{display:block;letter-spacing:.3em;font-size:9px;color:var(--muted);font-weight:600}
.clock{margin-left:auto;color:var(--green);font-size:13px;letter-spacing:.08em}
.chip{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;font-size:11px;
 letter-spacing:.12em;font-weight:700;border:1px solid var(--line);background:var(--surf)}
.chip.jefe{color:var(--amber);border-color:rgba(255,176,32,.5)}
.chip.guardia{color:var(--green);border-color:rgba(61,220,132,.5)}
.chip.alert{color:var(--red);border-color:rgba(255,59,92,.6)}
.wrap{max-width:1400px;margin:0 auto;padding:20px 18px 60px}
.h2{font-size:13px;letter-spacing:.2em;font-weight:700;color:var(--muted);text-transform:uppercase;
 border-bottom:1px solid var(--line);padding-bottom:8px;margin:22px 0 12px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.h2 b{color:var(--text)}
.card{background:linear-gradient(160deg,var(--surf),var(--surf2));border:1px solid var(--line);border-radius:14px;padding:16px;animation:rise .35s ease both}
@keyframes rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:12px 14px;margin:0 0 16px}
.bar label{font-size:10px;letter-spacing:.14em;color:var(--muted);font-weight:700}
.inp,.sel{padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:var(--bg2);color:var(--text);
 font-family:inherit;font-size:13px;outline:none;transition:border .2s,box-shadow .2s}
.inp:focus,.sel:focus{border-color:var(--green);box-shadow:0 0 0 3px rgba(61,220,132,.15)}
.inp[type=date]{color-scheme:dark}
.sel{cursor:pointer}
.btn{border:none;border-radius:12px;padding:14px 18px;font-family:inherit;font-weight:700;font-size:14px;
 letter-spacing:.06em;color:#04140b;cursor:pointer;transition:transform .15s,box-shadow .2s,filter .2s}
.btn:hover:not(:disabled){transform:translateY(-2px);filter:brightness(1.1)}
.btn:disabled{opacity:.4;cursor:not-allowed}
.btn.green{background:linear-gradient(135deg,var(--green),#22c55e);box-shadow:0 6px 20px rgba(61,220,132,.25)}
.btn.red{background:linear-gradient(135deg,var(--red),#e11d48);color:#fff;box-shadow:0 6px 20px rgba(255,59,92,.3)}
.btn.blue{background:linear-gradient(135deg,var(--blue),#0ea5e9);color:#03202f;box-shadow:0 6px 20px rgba(56,189,248,.25)}
.btn.amber{background:linear-gradient(135deg,var(--amber),#f59e0b);color:#241300;box-shadow:0 6px 20px rgba(255,176,32,.25)}
.btn.ghost{background:var(--surf2);color:var(--muted);border:1px solid var(--line)}
.btn.sm{padding:9px 14px;font-size:12px;border-radius:10px}
.btn.big{padding:22px 12px;font-size:15px;display:flex;flex-direction:column;gap:8px;align-items:center}
.btn.big span{font-size:26px}
.actions{display:grid;grid-template-columns:1fr 1fr;gap:14px}
@media(max-width:430px){.actions{grid-template-columns:1fr}}
.board{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:16px}
.obj{border:1px solid var(--line);border-left:4px solid var(--oc,var(--green));border-radius:14px;overflow:hidden;
 background:linear-gradient(165deg,var(--surf),var(--surf2));animation:rise .35s ease both}
.obj header{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--line);background:rgba(255,255,255,.02)}
.obj header h3{margin:0;font-size:14px;letter-spacing:.1em;color:var(--oc,var(--green));text-transform:uppercase;
 flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.obj .body{max-height:380px;overflow-y:auto;padding:4px 12px}
.g{padding:9px 4px;border-bottom:1px dashed rgba(30,48,80,.7)}
.g:last-child{border:none}
.g .n{font-weight:700;font-size:13px;display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.g .t{font-size:11.5px;color:var(--muted);margin-top:4px;display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.g.off{opacity:.55}
.badge{font-size:10px;font-weight:700;padding:2px 8px;border-radius:999px;letter-spacing:.08em}
.badge.red{background:rgba(255,59,92,.15);color:var(--red);border:1px solid rgba(255,59,92,.5)}
.badge.warn{background:rgba(255,176,32,.12);color:var(--amber);border:1px solid rgba(255,176,32,.5)}
.badge.ok{background:rgba(61,220,132,.12);color:var(--green);border:1px solid rgba(61,220,132,.45)}
.dot{width:9px;height:9px;border-radius:50%;background:var(--red);display:inline-block;animation:pulse 1.1s infinite}
.live{width:8px;height:8px;border-radius:50%;background:var(--green);display:inline-block;animation:pulse 1.6s infinite}
@keyframes pulse{0%,100%{box-shadow:0 0 0 0 rgba(255,59,92,.55)}50%{box-shadow:0 0 0 8px rgba(255,59,92,0)}}
.panic{border:1px solid rgba(255,59,92,.7);box-shadow:0 0 24px rgba(255,59,92,.18),inset 0 0 30px rgba(255,59,92,.06)}
.banner{border-radius:14px;padding:18px;text-align:center;border:1px solid var(--line);margin-bottom:16px}
.banner.on{background:linear-gradient(135deg,rgba(22,163,74,.25),rgba(61,220,132,.08));border-color:rgba(61,220,132,.5)}
.banner.off{background:var(--surf)}
.banner h3{margin:0;font-size:20px;letter-spacing:.14em}
.prog{height:8px;border-radius:999px;background:var(--bg2);border:1px solid var(--line);overflow:hidden;margin:12px auto 6px;max-width:420px}
.prog i{display:block;height:100%;transition:width .5s linear}
.scrim{position:fixed;inset:0;background:rgba(3,6,10,.86);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;z-index:100;padding:20px}
.modal{max-width:420px;width:100%;border:2px solid var(--red);border-radius:16px;padding:26px;text-align:center;
 background:linear-gradient(160deg,var(--surf),var(--surf2));box-shadow:0 0 60px rgba(255,59,92,.35);animation:rise .25s ease}
.toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:120;padding:12px 22px;border-radius:12px;
 background:var(--surf2);border:1px solid var(--green);color:var(--green);font-weight:700;font-size:14px;
 box-shadow:0 10px 30px rgba(0,0,0,.5);animation:rise .25s ease;max-width:92vw;text-align:center}
.toast.err{border-color:var(--red);color:var(--red)}
.login{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px}
.login .card{max-width:420px;width:100%;padding:34px;border-color:rgba(61,220,132,.35);box-shadow:0 0 60px rgba(61,220,132,.12)}
.login h1{margin:0 0 4px;letter-spacing:.2em;font-size:24px;text-align:center}
.login .sub{text-align:center;color:var(--muted);font-size:11px;letter-spacing:.28em;margin:0 0 24px}
.login .inp{width:100%;margin:8px 0;padding:12px}
.link{background:none;border:none;color:var(--blue);cursor:pointer;font-family:inherit;font-size:13px;text-decoration:underline}
.tbl{width:100%;border-collapse:collapse;font-size:12.5px}
.tbl th{font-size:10px;letter-spacing:.14em;color:var(--muted);text-align:left;padding:8px 6px;border-bottom:1px solid var(--line)}
.tbl td{padding:8px 6px;border-bottom:1px solid rgba(30,48,80,.5)}
.tbl tr:hover td{background:rgba(56,189,248,.05)}
.tbl tfoot td{border-top:2px solid var(--green2);border-bottom:none;font-weight:700;color:var(--green);padding:10px 6px}
.mut{color:var(--muted)}.amber{color:var(--amber)}.green{color:var(--green)}.red{color:var(--red)}
.empty{color:var(--muted);padding:18px;text-align:center;font-size:13px}
.row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 6px;border-bottom:1px solid rgba(30,48,80,.6);font-size:12.5px;flex-wrap:wrap}
.row:last-child{border:none}
.tag{font-weight:700;letter-spacing:.08em;font-size:11px}
.tag.in{color:var(--green)}.tag.out{color:var(--red)}
details.act{margin-top:20px}
details.act summary{cursor:pointer;list-style:none;font-size:12px;letter-spacing:.18em;font-weight:700;color:var(--muted);
 padding:10px 14px;border:1px solid var(--line);border-radius:12px;background:var(--surf);transition:color .2s}
details.act summary:hover{color:var(--text)}
details.act[open] summary{border-bottom-left-radius:0;border-bottom-right-radius:0;color:var(--blue)}
details.act .card{border-top-left-radius:0;border-top-right-radius:0;padding:6px 12px}
.legend{display:flex;gap:14px;flex-wrap:wrap;font-size:11px;color:var(--muted);margin:0 0 12px}
`;

const Estilos = () => <style>{CSS}</style>;
const HUES = ["#3ddc84", "#38bdf8", "#ffb020", "#8b7bff", "#22d3ee", "#f472b6", "#fb923c", "#a3e635"];
const hue = s => HUES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];
const pad = n => String(n).padStart(2, "0");
const diaKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hoyKey = () => diaKey(new Date());
const hace = n => diaKey(new Date(Date.now() - n * 864e5));
const fH = ts => ts?.toDate ? ts.toDate().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false }) : "—";
const fF = ts => ts?.toDate ? ts.toDate().toLocaleString("es-AR", { hour12: false }) : "—";
const fFecha = k => { const [y, m, d] = k.split("-"); return `${d}/${m}/${y}`; };
const hsDesde = ts => ts?.toDate ? (Date.now() - ts.toDate().getTime()) / 3600000 : null;
const fmtHoras = hs => { const t = Math.max(0, Math.round((hs || 0) * 60)); return `${Math.floor(t / 60)}:${pad(t % 60)}`; };
const fmtDur = hs => { const m = Math.max(0, Math.round(hs * 60)); return `${Math.floor(m / 60)}h ${pad(m % 60)}m`; };
const esHoy = ts => ts?.toDate && diaKey(ts.toDate()) === hoyKey();
const diaExcel = hs => (hs || 0) / 24;

/* días → renglones por objetivo (extras repartidas en orden hasta superar la jornada) */
function calcular(regs, desde, hasta, jornada) {
  const por = {};
  regs.forEach(r => {
    if (!r.hora?.toDate) return;
    const k = diaKey(r.hora.toDate());
    if (k < desde || k > hasta) return;
    const g = (por[r.guardiaEmail] ||= { nombre: r.guardiaNombre || r.guardiaEmail, dias: {} });
    if (r.guardiaNombre) g.nombre = r.guardiaNombre;
    (g.dias[k] ||= []).push(r);
  });
  const out = [];
  Object.entries(por).forEach(([email, g]) => {
    let tMs = 0, eMs = 0; const dias = []; const objs = new Set();
    Object.keys(g.dias).sort().forEach(k => {
      const ev = g.dias[k].sort((a, b) => a.hora.seconds - b.hora.seconds);
      const segs = []; const porObj = {};
      ev.forEach(r => {
        const ob = r.objetivo || "Sin objetivo";
        const s = (porObj[ob] ||= { objetivo: ob, ms: 0, first: null, last: null, open: null, enCurso: false, orden: segs.length });
        if (!segs.includes(s)) segs.push(s);
        objs.add(ob);
        if (r.tipo === "ingreso") { if (s.open === null) { s.open = r.hora.toDate().getTime(); s.first ||= fH(r.hora); } }
        else if (r.tipo === "egreso" && s.open !== null) { s.ms += r.hora.toDate().getTime() - s.open; s.last = fH(r.hora); s.open = null; }
      });
      segs.forEach(s => { if (s.open !== null) { s.ms += Date.now() - s.open; s.last = "EN CURSO"; s.enCurso = true; s.first ||= "—"; } });
      segs.sort((a, b) => a.orden - b.orden);
      const dayMs = segs.reduce((a, s) => a + s.ms, 0);
      const jMs = jornada * 3600000;
      let acc = 0;
      const rows = segs.map(s => {
        const antes = Math.max(0, acc - jMs);
        acc += s.ms;
        const despues = Math.max(0, acc - jMs);
        const extra = despues - antes;
        return { dia: k, objetivo: s.objetivo, ingreso: s.first || "—", egreso: s.last || "—", hs: s.ms / 3600000, extra: extra / 3600000, enCurso: s.enCurso };
      });
      const dayExtra = Math.max(0, dayMs - jMs);
      tMs += dayMs; eMs += dayExtra;
      dias.push({ dia: k, rows, totalHs: dayMs / 3600000, totalExtra: dayExtra / 3600000, multi: rows.length > 1 });
    });
    out.push({ email, nombre: g.nombre, objetivos: [...objs].join(" / "), totalHs: tMs / 3600000, extraHs: eMs / 3600000, dias, detalle: dias.flatMap(d => d.rows) });
  });
  return out.sort((a, b) => a.nombre.localeCompare(b.nombre));
}

function hoja(filas, colsHora, anchos) {
  const ws = XLSX.utils.aoa_to_sheet(filas);
  ws["!cols"] = anchos.map(w => ({ wch: w }));
  colsHora.forEach(c => {
    for (let r = 1; r < filas.length; r++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (cell && typeof cell.v === "number") { cell.t = "n"; cell.z = "[h]:mm"; }
    }
  });
  return ws;
}

/* Libro profesional: HORAS POR DIA (día → total día → subtotal guardia → total general) + RESUMEN con fórmulas SUM */
function descargarXLSX(nombre, liq) {
  const wb = XLSX.utils.book_new();
  const ops = [];
  const det = [["FECHA", "GUARDIA", "OBJETIVO", "ENTRADA", "SALIDA", "HORAS (hh:mm)", "EXTRA (hh:mm)", "ESTADO"]];
  const subGuardias = [];
  liq.forEach(l => {
    const celdasGuardia = [];
    l.dias.forEach(d => {
      const inicio = det.length + 1;
      d.rows.forEach(r => det.push([fFecha(d.dia), l.nombre, r.objetivo, r.ingreso, r.egreso, diaExcel(r.hs), diaExcel(r.extra), r.enCurso ? "EN CURSO" : "CERRADO"]));
      if (d.multi) {
        const fin = det.length;
        det.push([fFecha(d.dia), l.nombre, "TOTAL DÍA", "", "", null, null, ""]);
        const ri = det.length - 1;
        ops.push({ r: ri, c: 5, f: `SUM(F${inicio}:F${fin})` }, { r: ri, c: 6, f: `SUM(G${inicio}:G${fin})` });
        celdasGuardia.push(`F${ri + 1}`);
      } else celdasGuardia.push(`F${inicio}`);
    });
    det.push(["SUBTOTAL", l.nombre, `${l.dias.length} día(s)`, "", "", null, null, ""]);
    const ri = det.length - 1;
    ops.push({ r: ri, c: 5, f: celdasGuardia.join("+") }, { r: ri, c: 6, f: celdasGuardia.join("+").replace(/F/g, "G") });
    subGuardias.push(`F${ri + 1}`);
  });
  det.push(["TOTAL GENERAL", "", `${liq.length} guardia(s)`, "", "", null, null, ""]);
  const riG = det.length - 1;
  ops.push({ r: riG, c: 5, f: subGuardias.join("+") }, { r: riG, c: 6, f: subGuardias.join("+").replace(/F/g, "G") });
  const wsD = hoja(det, [5, 6], [12, 28, 30, 10, 12, 14, 14, 12]);
  ops.forEach(o => { wsD[XLSX.utils.encode_cell({ r: o.r, c: o.c })] = { t: "n", f: o.f, z: "[h]:mm" }; });
  XLSX.utils.book_append_sheet(wb, wsD, "HORAS POR DIA");

  const res = [["GUARDIA", "DÍAS TRABAJADOS", "HORAS (hh:mm)", "HORAS EXTRA (hh:mm)", "OBJETIVOS"]];
  liq.forEach(l => res.push([l.nombre, l.dias.length, diaExcel(l.totalHs), diaExcel(l.extraHs), l.objetivos]));
  res.push(["TOTAL GENERAL", liq.reduce((s, l) => s + l.dias.length, 0), null, null, ""]);
  const wsR = hoja(res, [2, 3], [30, 16, 15, 18, 46]);
  const rT = res.length - 1;
  wsR[XLSX.utils.encode_cell({ r: rT, c: 2 })] = { t: "n", f: `SUM(C2:C${rT})`, z: "[h]:mm" };
  wsR[XLSX.utils.encode_cell({ r: rT, c: 3 })] = { t: "n", f: `SUM(D2:D${rT})`, z: "[h]:mm" };
  wsR["!autofilter"] = { ref: `A1:E${rT}` };
  XLSX.utils.book_append_sheet(wb, wsR, "RESUMEN");
  XLSX.writeFile(wb, nombre);
}

export default function App() {
  const [usuario, setUsuario] = useState(null);
  const [nombrePerfil, setNombrePerfil] = useState("");
  const [rol, setRol] = useState(null);
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [nombre, setNombre] = useState(""); const [modo, setModo] = useState("login");
  const [mensaje, setMensaje] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const [objetivo, setObjetivo] = useState(() => localStorage.getItem("ultimoObjetivo") || "");
  const [alertas, setAlertas] = useState([]);
  const [estado, setEstado] = useState([]);
  const [recientes, setRecientes] = useState([]);
  const [reportes, setReportes] = useState([]);
  const [registros, setRegistros] = useState([]);
  const [miEstado, setMiEstado] = useState(null);
  const [tick, setTick] = useState(0);
  const [busca, setBusca] = useState("");
  const [fObj, setFObj] = useState("todos");
  const [fEst, setFEst] = useState("todos");
  const [orden, setOrden] = useState("objetivo");
  const [jornada, setJornada] = useState(() => +localStorage.getItem("jornada") || 8);
  const [rango, setRango] = useState({ desde: hace(6), hasta: hoyKey() });
  const prevRep = useRef(null);
  const syncRef = useRef(false);

  useEffect(() => { localStorage.setItem("jornada", jornada); }, [jornada]);
  useEffect(() => { if (!usuario) return; const id = setInterval(() => setTick(t => t + 1), 1000); return () => clearInterval(id); }, [usuario]);
  useEffect(() => { if (!mensaje) return; const t = setTimeout(() => setMensaje(""), 6000); return () => clearTimeout(t); }, [mensaje]);

  useEffect(() => onAuthStateChanged(auth, async u => {
    if (u) {
      setUsuario(u);
      try {
        const s = await getDoc(doc(db, "guardias", u.uid));
        setRol(s.exists() ? (s.data().rol || "guardia") : "guardia");
        setNombrePerfil(s.exists() ? (s.data().nombre || "") : "");
      } catch { setRol("guardia"); }
    } else { setUsuario(null); setRol(null); setRegistros([]); setEstado([]); setMiEstado(null); syncRef.current = false; prevRep.current = null; }
  }), []);

  useEffect(() => {
    if (!usuario || rol !== "jefe") return;
    const uE = onSnapshot(query(collection(db, "estado_guardias"), limit(LIM_ESTADO)),
      s => setEstado(s.docs.map(d => ({ id: d.id, ...d.data() }))));
    const uR = onSnapshot(query(collection(db, "registros"), orderBy("hora", "desc"), limit(LIM_RECIENTES)),
      s => setRecientes(s.docs.map(d => ({ id: d.id, ...d.data() }))));
    const uP = onSnapshot(query(collection(db, "reportes_vida"), orderBy("hora", "desc"), limit(LIM_RECIENTES)),
      s => {
        const l = s.docs.map(d => ({ id: d.id, ...d.data() }));
        setReportes(l);
        const first = l[0];
        if (first && prevRep.current && prevRep.current !== first.id)
          setMensaje(`✅ Reporte de vida: ${first.guardiaNombre || first.guardiaEmail}${first.objetivo ? " · " + first.objetivo : ""}`);
        prevRep.current = first?.id || null;
      });
    const uA = onSnapshot(query(collection(db, "alertas"), where("resuelta", "==", false), limit(200)),
      s => { const l = s.docs.map(d => ({ id: d.id, ...d.data() })); l.sort((a, b) => (b.hora?.seconds || 0) - (a.hora?.seconds || 0)); setAlertas(l); });
    return () => { uE(); uR(); uP(); uA(); };
  }, [rol, usuario]);

  useEffect(() => {
    if (!usuario || rol !== "guardia") return;
    const u1 = onSnapshot(query(collection(db, "registros"), where("guardiaEmail", "==", usuario.email), limit(LIM_PROPIOS)),
      s => { const l = s.docs.map(d => ({ id: d.id, ...d.data() })); l.sort((a, b) => (b.hora?.seconds || 0) - (a.hora?.seconds || 0)); setRegistros(l); });
    const u2 = onSnapshot(doc(db, "estado_guardias", usuario.uid), s => setMiEstado(s.exists() ? s.data() : null));
    return () => { u1(); u2(); };
  }, [rol, usuario]);

  useEffect(() => {
    if (!usuario || rol !== "guardia" || syncRef.current || registros.length === 0) return;
    syncRef.current = true;
    (async () => {
      try {
        const s = await getDoc(doc(db, "estado_guardias", usuario.uid));
        if (!s.exists()) {
          const u = registros[0];
          await setDoc(doc(db, "estado_guardias", usuario.uid), {
            email: usuario.email, nombre: nombrePerfil || usuario.email,
            objetivo: u.objetivo || "Sin objetivo",
            estado: u.tipo === "ingreso" ? "en_turno" : "fuera",
            entrada: u.tipo === "ingreso" ? u.hora : null,
            salida: u.tipo === "egreso" ? u.hora : null,
            ultimoReporte: null, updatedAt: serverTimestamp()
          }, { merge: true });
        }
      } catch { }
    })();
  }, [usuario, rol, registros, nombrePerfil]);

  const marcarEstado = patch => setDoc(doc(db, "estado_guardias", usuario.uid), {
    email: usuario.email, nombre: nombrePerfil || usuario.email, updatedAt: serverTimestamp(), ...patch
  }, { merge: true }).catch(() => { });

  const mioUlt = registros[0];
  const enTurnoMio = mioUlt?.tipo === "ingreso";
  const objActual = enTurnoMio ? (mioUlt.objetivo || "—") : objetivo;
  const hsHoyMias = calcular(registros, hoyKey(), hoyKey(), jornada)[0]?.totalHs || 0;
  const misHoras = calcular(registros, rango.desde, rango.hasta, jornada)[0];
  const objsSugeridos = [...new Set(registros.map(r => r.objetivo).filter(Boolean))];
  const baseRep = miEstado?.ultimoReporte || (enTurnoMio ? mioUlt?.hora : null);
  const hsRep = hsDesde(baseRep);
  const restanteRep = hsRep === null ? null : REPORTE_HS - hsRep;

  const legacy = {};
  recientes.forEach(r => {
    const g = (legacy[r.guardiaEmail] ||= { email: r.guardiaEmail, nombre: r.guardiaNombre || r.guardiaEmail, objetivo: "Sin objetivo", entrada: null, salida: null, enTurno: false, ult: r });
    if (r.guardiaNombre) g.nombre = r.guardiaNombre;
    if (!g.entrada && r.tipo === "ingreso") { g.entrada = r.hora; g.objetivo = r.objetivo || "Sin objetivo"; }
    if (!g.salida && r.tipo === "egreso") g.salida = r.hora;
  });
  Object.values(legacy).forEach(g => { g.enTurno = g.ult.tipo === "ingreso"; if (g.enTurno) g.salida = null; });
  const repLegacy = {}; reportes.forEach(r => { if (!repLegacy[r.guardiaEmail]) repLegacy[r.guardiaEmail] = r.hora; });

  const porEmail = {};
  estado.forEach(e => {
    porEmail[e.email] = {
      email: e.email, nombre: e.nombre || e.email, objetivo: e.objetivo || "Sin objetivo",
      entrada: e.entrada || null, salida: e.salida || null, enTurno: e.estado === "en_turno",
      ultimoReporte: e.ultimoReporte || null, ult: { hora: e.updatedAt }
    };
  });
  Object.values(legacy).forEach(g => { if (!porEmail[g.email]) porEmail[g.email] = { ...g, ultimoReporte: repLegacy[g.email] || null }; });

  const alertaPor = {}; alertas.forEach(a => { if (!alertaPor[a.guardiaEmail]) alertaPor[a.guardiaEmail] = a; });
  const estadoRep = g => {
    if (!g.enTurno) return null;
    const hs = hsDesde(g.ultimoReporte);
    if (hs === null) return "vencido";
    if (hs > REPORTE_HS + TOLERANCIA_HS) return "vencido";
    if (hs > REPORTE_HS) return "porvencer";
    return "ok";
  };

  let filas = Object.values(porEmail).map(g => ({
    ...g,
    alerta: alertaPor[g.email],
    rep: estadoRep(g),
    visible: g.enTurno || !!alertaPor[g.email] || esHoy(g.entrada) || esHoy(g.salida) || esHoy(g.ultimoReporte) || esHoy(g.ult?.hora)
  })).filter(g => g.visible);

  const objetivos = [...new Set(Object.values(porEmail).map(g => g.objetivo))].sort();
  const q = busca.trim().toLowerCase();
  if (q) filas = filas.filter(g => g.nombre.toLowerCase().includes(q) || g.email.toLowerCase().includes(q) || g.objetivo.toLowerCase().includes(q));
  if (fObj !== "todos") filas = filas.filter(g => g.objetivo === fObj);
  if (fEst === "turno") filas = filas.filter(g => g.enTurno);
  if (fEst === "fuera") filas = filas.filter(g => !g.enTurno);
  if (fEst === "sinrep") filas = filas.filter(g => g.rep === "vencido");
  if (fEst === "porvencer") filas = filas.filter(g => g.rep === "porvencer");
  if (fEst === "alerta") filas = filas.filter(g => g.alerta);
  filas.sort((a, b) => orden === "nombre" ? a.nombre.localeCompare(b.nombre)
    : orden === "entrada" ? (b.entrada?.seconds || 0) - (a.entrada?.seconds || 0)
    : a.objetivo.localeCompare(b.objetivo) || a.nombre.localeCompare(b.nombre));
  const grupos = {};
  filas.forEach(g => (grupos[g.objetivo] ||= []).push(g));
  const enTurnoTotal = Object.values(porEmail).filter(g => g.enTurno).length;
  const vencidos = Object.values(porEmail).filter(g => estadoRep(g) === "vencido").length;

  const exportJefe = async () => {
    setMensaje("⏳ Generando Excel…");
    try {
      const ini = Timestamp.fromDate(new Date(rango.desde + "T00:00:00"));
      const fin = Timestamp.fromDate(new Date(rango.hasta + "T23:59:59"));
      const snap = await getDocs(query(collection(db, "registros"), where("hora", ">=", ini), where("hora", "<=", fin), orderBy("hora", "asc"), limit(LIM_EXCEL)));
      const liq = calcular(snap.docs.map(d => d.data()), rango.desde, rango.hasta, jornada);
      if (liq.length === 0) return setMensaje("❌ No hay turnos en ese rango.");
      descargarXLSX(`SENTINEL_horas_${rango.desde}_a_${rango.hasta}.xlsx`, liq);
      setMensaje(`📥 Excel listo (${liq.length} guardias).`);
    } catch (e) { setMensaje("❌ " + e.message); }
  };
  const exportMio = () => {
    if (!misHoras) return setMensaje("❌ No hay horas en ese rango.");
    descargarXLSX(`SENTINEL_mis_horas_${rango.desde}_a_${rango.hasta}.xlsx`, [misHoras]);
    setMensaje("📥 Tus horas descargadas.");
  };

  const login = async e => {
    e.preventDefault(); setMensaje("");
    try {
      if (modo === "registro") {
        const c = await createUserWithEmailAndPassword(auth, email, password);
        await setDoc(doc(db, "guardias", c.user.uid), { nombre, email, rol: "guardia", createdAt: serverTimestamp() });
        setMensaje("✅ Registro exitoso. Iniciá sesión."); setModo("login");
      } else await signInWithEmailAndPassword(auth, email, password);
    } catch (err) { setMensaje("❌ " + err.message); }
  };
  const salir = async () => { await signOut(auth); setRegistros([]); };
  const iniciar = async () => {
    const ob = objetivo.trim();
    if (!ob) return setMensaje("❌ Escribí el objetivo antes de iniciar el turno.");
    localStorage.setItem("ultimoObjetivo", ob);
    await addDoc(collection(db, "registros"), { guardiaEmail: usuario.email, guardiaNombre: nombrePerfil || usuario.email, objetivo: ob, tipo: "ingreso", hora: serverTimestamp(), estado: "activo" });
    await marcarEstado({ objetivo: ob, estado: "en_turno", entrada: serverTimestamp(), salida: null });
    setMensaje("🟢 Turno iniciado en " + ob + ".");
  };
  const finalizar = async () => {
    await addDoc(collection(db, "registros"), { guardiaEmail: usuario.email, guardiaNombre: nombrePerfil || usuario.email, objetivo: objActual, tipo: "egreso", hora: serverTimestamp(), estado: "inactivo" });
    await marcarEstado({ estado: "fuera", salida: serverTimestamp() });
    setMensaje("🔴 Turno finalizado.");
  };
  const reportar = async () => {
    await addDoc(collection(db, "reportes_vida"), { guardiaEmail: usuario.email, guardiaNombre: nombrePerfil || usuario.email, objetivo: objActual, tipo: "reporte", hora: serverTimestamp(), estado: "ok" });
    await marcarEstado({ ultimoReporte: serverTimestamp() });
    setMensaje("✅ Reporte de vida enviado. Próximo en 2h.");
  };
  const panico = () => {
    setConfirmar(false); setMensaje("📡 Obteniendo GPS…");
    if (!navigator.geolocation) return setMensaje("❌ Este dispositivo no tiene GPS.");
    navigator.geolocation.getCurrentPosition(async p => {
      try {
        await addDoc(collection(db, "alertas"), {
          guardiaEmail: usuario.email, guardiaUid: usuario.uid, guardiaNombre: nombrePerfil || usuario.email, objetivo: objActual, tipo: "PANICO",
          latitud: p.coords.latitude, longitud: p.coords.longitude, precisionMetros: Math.round(p.coords.accuracy),
          hora: serverTimestamp(), resuelta: false
        });
        setMensaje("🚨 ¡ALERTA ENVIADA A LA CENTRAL!");
      } catch (e) { setMensaje("❌ " + e.message); }
    }, e => setMensaje("❌ GPS: " + e.message), { enableHighAccuracy: true, timeout: 10000 });
  };
  const resolver = async id => { await updateDoc(doc(db, "alertas", id), { resuelta: true, resueltaPor: usuario.email }); setMensaje("✅ Alerta resuelta."); };

  const Shield = () => (
    <svg width="30" height="34" viewBox="0 0 30 34"><path d="M15 1 28 6v10c0 9-6 14-13 17C8 30 2 25 2 16V6Z" fill="none" stroke="#3ddc84" strokeWidth="2"/><path d="M9 16l4 4 8-9" fill="none" stroke="#38bdf8" strokeWidth="2.4" strokeLinecap="round"/></svg>
  );
  const Toast = () => mensaje ? <div className={"toast" + (mensaje.includes("❌") ? " err" : "")}>{mensaje}</div> : null;
  const Top = () => (
    <div className="topbar">
      <div className="logo"><Shield /><div className="brand">SENTINEL<small>CONTROL DE GUARDIAS</small></div></div>
      <span className={"chip " + rol}>{rol === "jefe" ? "👔 JEFE" : "🛡️ GUARDIA"}</span>
      {rol === "jefe" && <span className="chip guardia">🟢 {enTurnoTotal} EN TURNO</span>}
      {rol === "jefe" && vencidos > 0 && <span className="chip alert">⚠️ {vencidos} SIN REPORTE</span>}
      {rol === "jefe" && alertas.length > 0 && <span className="chip alert"><span className="dot" /> {alertas.length}</span>}
      <span className="clock mono"><span className="live" /> {new Date().toLocaleString("es-AR", { hour12: false })}</span>
      <button className="btn ghost sm" onClick={salir}>🚪 SALIR</button>
    </div>
  );
  const BadgeRep = ({ rep, ts }) => rep === "vencido"
    ? <span className="badge red">🔴 VENCIDO {ts ? "" : "(nunca reportó)"}</span>
    : rep === "porvencer" ? <span className="badge warn">🟡 REPORTAR YA (tolerancia)</span>
      : rep === "ok" ? <span className="badge ok">✅ AL DÍA</span> : null;

  if (!usuario) return (
    <div className="app login"><Estilos />
      <div className="card">
        <div style={{ textAlign: "center", marginBottom: 10 }}><Shield /></div>
        <h1>SENTINEL</h1><p className="sub">CONTROL DE GUARDIAS</p>
        <form onSubmit={login}>
          {modo === "registro" && <input className="inp" placeholder="Nombre completo" value={nombre} onChange={e => setNombre(e.target.value)} required />}
          <input className="inp" type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required />
          <input className="inp" type="password" placeholder="Contraseña" value={password} onChange={e => setPassword(e.target.value)} required />
          <button className="btn green" style={{ width: "100%", marginTop: 12 }}>{modo === "login" ? "🔑 INGRESAR" : "📝 REGISTRARME"}</button>
        </form>
        <p style={{ textAlign: "center", marginTop: 18, fontSize: 13 }} className="mut">
          {modo === "login" ? <>¿No tenés cuenta? <button className="link" onClick={() => setModo("registro")}>Registrate</button></> : <>¿Ya tenés cuenta? <button className="link" onClick={() => setModo("login")}>Iniciá sesión</button></>}
        </p>
      </div><Toast />
    </div>
  );

  if (rol !== "jefe") {
    const pct = hsRep === null ? 0 : Math.min(100, (hsRep / (REPORTE_HS + TOLERANCIA_HS)) * 100);
    const colorProg = hsRep === null ? "var(--muted)" : hsRep > REPORTE_HS + TOLERANCIA_HS ? "var(--red)" : hsRep > REPORTE_HS ? "var(--amber)" : "var(--green)";
    return (
      <div className="app"><Estilos /><Top />
        <div className="wrap" style={{ maxWidth: 680 }}>
          <div className={"banner " + (enTurnoMio ? "on" : "off")}>
            <h3 className={enTurnoMio ? "green" : "mut"}>{enTurnoMio ? "🟢 TURNO ACTIVO" : "⚪ SIN TURNO ACTIVO"}</h3>
            {enTurnoMio && <>
              <p className="mono mut" style={{ margin: "8px 0 0" }}>📍 {objActual} · Entrada {fH(mioUlt.hora)} · Hoy <b className="green">{fmtHoras(hsHoyMias)} h</b>{hsHoyMias > jornada && <b className="amber"> · ＋EXTRA</b>}</p>
              <div className="prog"><i style={{ width: pct + "%", background: colorProg }} /></div>
              <p className="mono" style={{ margin: 0, fontSize: 13, color: colorProg }}>
                {hsRep === null ? "⚠️ Todavía no reportaste vida en este turno"
                  : restanteRep > 0 ? `✅ Próximo reporte de vida en ${fmtDur(restanteRep)}`
                    : hsRep <= REPORTE_HS + TOLERANCIA_HS ? `🟡 Reportá ahora · tolerancia ${fmtDur(REPORTE_HS + TOLERANCIA_HS - hsRep)} más`
                      : "🔴 Reporte VENCIDO · la central está avisada"}
              </p>
              <p className="mut" style={{ margin: "4px 0 0", fontSize: 11 }}>Cada 2h · tolerancia 30min · último: {fH(baseRep)}</p>
            </>}
          </div>
          <div className="card bar" style={{ marginBottom: 14 }}>
            <label>📍 OBJETIVO</label>
            <input className="inp" style={{ flex: 1, minWidth: 180 }} list="objs" placeholder="Ej: Banco Nación · Centro" value={enTurnoMio ? objActual : objetivo} disabled={enTurnoMio} onChange={e => setObjetivo(e.target.value)} />
            <datalist id="objs">{objsSugeridos.map(o => <option key={o} value={o} />)}</datalist>
          </div>
          <div className="actions">
            <button className="btn green big" onClick={iniciar} disabled={enTurnoMio}><span>▶️</span>INICIAR TURNO</button>
            <button className="btn red big" onClick={finalizar} disabled={!enTurnoMio}><span>⏹️</span>FINALIZAR TURNO</button>
            <button className="btn blue big" onClick={reportar} disabled={!enTurnoMio}><span>✅</span>REPORTE DE VIDA</button>
            <button className="btn red big" onClick={() => setConfirmar(true)} style={{ background: "linear-gradient(135deg,#ff3b5c,#b91c3c)" }}><span>🚨</span>PÁNICO</button>
          </div>

          <div className="h2">⏱️ <b>Mis horas trabajadas</b> <span className="mut" style={{ fontSize: 10 }}>· h:mm (60 min = 1 h)</span></div>
          <div className="card bar" style={{ margin: 0 }}>
            <label>DESDE</label><input className="inp" type="date" value={rango.desde} onChange={e => setRango({ ...rango, desde: e.target.value })} />
            <label>HASTA</label><input className="inp" type="date" value={rango.hasta} onChange={e => setRango({ ...rango, hasta: e.target.value })} />
            <button className="btn amber sm" onClick={exportMio}>📥 EXCEL</button>
          </div>
          <div className="card" style={{ marginTop: 14, padding: 6 }}>
            {!misHoras || misHoras.detalle.length === 0 ? <p className="empty">Sin turnos en ese rango.</p> : (
              <table className="tbl">
                <thead><tr><th>FECHA</th><th>OBJETIVO</th><th>ING.</th><th>EG.</th><th>HORAS</th><th>EXTRA</th></tr></thead>
                <tbody>{misHoras.detalle.map((d, i) => (
                  <tr key={d.dia + d.objetivo + i}><td className="mono">{fFecha(d.dia)}</td><td>{d.objetivo || "—"}</td><td className="mono green">{d.ingreso}</td><td className="mono red">{d.egreso}</td><td className="mono">{fmtHoras(d.hs)}</td><td className="mono amber">{d.extra > 0 ? "+" + fmtHoras(d.extra) : "—"}</td></tr>
                ))}</tbody>
                <tfoot><tr><td colSpan={4}>TOTAL DEL RANGO · {misHoras.dias.length} día(s)</td><td className="mono">{fmtHoras(misHoras.totalHs)}</td><td className="mono amber">{misHoras.extraHs > 0 ? "+" + fmtHoras(misHoras.extraHs) : "—"}</td></tr></tfoot>
              </table>
            )}
          </div>
        </div>
        {confirmar && (
          <div className="scrim"><div className="modal">
            <h2 className="red" style={{ letterSpacing: ".14em" }}>🚨 ¿CONFIRMAR PÁNICO?</h2>
            <p className="mut">Se enviará tu ubicación GPS y tu objetivo ({objActual}) a la central.</p>
            <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
              <button className="btn red" style={{ flex: 1 }} onClick={panico}>SÍ, ENVIAR</button>
              <button className="btn ghost" style={{ flex: 1 }} onClick={() => setConfirmar(false)}>CANCELAR</button>
            </div>
          </div></div>
        )}
        <Toast />
      </div>
    );
  }

  return (
    <div className="app"><Estilos /><Top />
      <div className="wrap">
        {alertas.length > 0 && (
          <>
            <div className="h2 red"><span className="dot" /> <b>Emergencias activas ({alertas.length})</b></div>
            <div className="board" style={{ marginBottom: 8 }}>
              {alertas.map(a => (
                <div key={a.id} className="card panic">
                  <b className="red" style={{ fontSize: 15 }}>🚨 {a.guardiaNombre || a.guardiaEmail}</b>
                  <div className="mut" style={{ fontSize: 12, margin: "4px 0" }}>📍 {a.objetivo || "—"}</div>
                  <div className="mono mut" style={{ fontSize: 11.5 }}>{a.latitud?.toFixed(5)}, {a.longitud?.toFixed(5)} (±{a.precisionMetros}m) · {fF(a.hora)}</div>
                  <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                    <a className="btn blue sm" style={{ textDecoration: "none" }} href={`https://www.google.com/maps?q=${a.latitud},${a.longitud}`} target="_blank" rel="noreferrer">🗺️ MAPA</a>
                    <button className="btn green sm" onClick={() => resolver(a.id)}>✅ RESUELTA</button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="card bar">
          <input className="inp" style={{ flex: 1, minWidth: 170 }} placeholder="🔍 Buscar guardia u objetivo…" value={busca} onChange={e => setBusca(e.target.value)} />
          <select className="sel" value={fObj} onChange={e => setFObj(e.target.value)}>
            <option value="todos">Todos los objetivos</option>
            {objetivos.map(o => <option key={o} value={o}>{o}</option>)}
          </select>
          <select className="sel" value={fEst} onChange={e => setFEst(e.target.value)}>
            <option value="todos">Todos</option><option value="turno">🟢 En turno</option><option value="fuera">⚪ Fuera</option>
            <option value="porvencer">🟡 Por vencer (2h–2:30)</option><option value="sinrep">🔴 Vencidos (+2:30)</option>
            <option value="alerta">🚨 Con alerta</option>
          </select>
          <select className="sel" value={orden} onChange={e => setOrden(e.target.value)}>
            <option value="objetivo">Orden: objetivo</option><option value="nombre">Orden: nombre</option><option value="entrada">Orden: entrada</option>
          </select>
          <label>JORNADA (h)</label><input className="inp" type="number" min="1" max="24" style={{ width: 62 }} value={jornada} onChange={e => setJornada(+e.target.value || 8)} />
          <label>DESDE</label><input className="inp" type="date" value={rango.desde} onChange={e => setRango({ ...rango, desde: e.target.value })} />
          <label>HASTA</label><input className="inp" type="date" value={rango.hasta} onChange={e => setRango({ ...rango, hasta: e.target.value })} />
          <button className="btn amber sm" onClick={exportJefe}>📥 EXCEL</button>
        </div>

        <div className="h2">🗂️ <b>Personal por objetivo</b> <span className="mut" style={{ fontSize: 10 }}>· {filas.length} visible(s) · hoy + turnos activos</span></div>
        <div className="legend">
          <span><span className="badge ok">✅ AL DÍA</span> reportó hace ≤2h</span>
          <span><span className="badge warn">🟡 POR VENCER</span> entre 2h y 2h30</span>
          <span><span className="badge red">🔴 VENCIDO</span> +2h30 o nunca reportó</span>
        </div>
        {Object.keys(grupos).length === 0 ? (
          <div className="card"><p className="empty">Sin actividad hoy ni turnos activos. Cuando un guardia inicie turno en un objetivo, aparece acá agrupado.</p></div>
        ) : (
          <div className="board">
            {Object.keys(grupos).sort().map(ob => (
              <div key={ob} className="obj" style={{ "--oc": hue(ob) }}>
                <header>
                  <h3 title={ob}>📍 {ob}</h3>
                  <span className="badge ok">🟢 {grupos[ob].filter(g => g.enTurno).length}</span>
                  <span className="badge" style={{ color: "var(--muted)", border: "1px solid var(--line)" }}>⚪ {grupos[ob].filter(g => !g.enTurno).length}</span>
                  {grupos[ob].some(g => g.alerta) && <span className="badge red"><span className="dot" /></span>}
                </header>
                <div className="body">
                  {grupos[ob].map(g => (
                    <div key={g.email} className={"g" + (g.enTurno ? "" : " off")}>
                      <div className="n">
                        {g.enTurno ? <span className="live" /> : <span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--muted)", display: "inline-block" }} />}
                        {g.nombre}
                        {g.alerta && <span className="badge red">🚨 PÁNICO</span>}
                        <BadgeRep rep={g.rep} ts={g.ultimoReporte} />
                      </div>
                      <div className="t mono">
                        <span className="green">⬆ {fH(g.entrada)}</span>
                        <span className="red">⬇ {g.enTurno ? "—" : fH(g.salida)}</span>
                        <span className={g.rep === "vencido" ? "red" : g.rep === "porvencer" ? "amber" : ""}>✅ {g.ultimoReporte ? fH(g.ultimoReporte) : "sin reporte"}</span>
                        {g.enTurno && <span>{fmtHoras(hsDesde(g.entrada))} h</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <details className="act">
          <summary>📋 ACTIVIDAD RECIENTE (últimos movimientos)</summary>
          <div className="card">
            {recientes.slice(0, 12).map(r => (
              <div key={r.id} className="row">
                <span className={"tag " + (r.tipo === "ingreso" ? "in" : "out")}>{r.tipo === "ingreso" ? "🟢 INGRESO" : "🔴 EGRESO"}</span>
                <span>{r.guardiaNombre || r.guardiaEmail}</span>
                <span className="mut">📍 {r.objetivo || "—"}</span>
                <span className="mono mut">{fH(r.hora)}</span>
              </div>
            ))}
          </div>
        </details>
      </div>
      <Toast />
    </div>
  );
}