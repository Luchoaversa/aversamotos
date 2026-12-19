// ============================================================
// TALLER DE MOTOS — Firebase (Auth + Firestore) o modo demo local
// 1) Completá CFG con los datos de tu taller.
// 2) Pegá la config de Firebase abajo. Si la dejás con PEGAR_, funciona en MODO DEMO
//    (datos solo en este navegador, admin con el PIN de CFG.demoPin).
// ============================================================
const CFG = {
  nombre: 'TALLER MOTOS',
  whatsapp: '5492210000000',               // código país + área + número, sin + ni espacios
  instagram: 'https://www.instagram.com/aversa_motos?jplx=MTB1YWY5ajY3dG1xYw==',
  direccion: 'Sarmiento 852, Dolores, Buenos Aires',   // se usa para el mapa
  admins: ['luchoaversa@gmail.com'],             // mails con permiso de administrador
  demoPin: '1234'
};
const firebaseConfig = {
  apiKey: 'COPIAR_DESDE_LA_PANTALLA',
  authDomain: 'aversamotos-73857.firebaseapp.com',
  projectId: 'aversamotos-73857',
  appId: '1:154527533774:web:7077e4b3e6348ce54dde9f'
};
const FB = !Object.values(firebaseConfig).some(v => v.includes('PEGAR_'));
let auth = null, db = null;
if (FB) { firebase.initializeApp(firebaseConfig); auth = firebase.auth(); db = firebase.firestore(); }

// ---------- Datos por defecto (todo editable por el admin) ----------
const D = {
  max: 5,
  cerrados: [0],                            // 0 = domingo
  promos: [
    { t: '20% OFF en service', d: 'Cambio de aceite + filtro + revisión general, de lunes a miércoles.' },
    { t: 'Diagnóstico gratis', d: 'Si hacés la reparación con nosotros, el diagnóstico va de regalo.' }
  ],
  trabajos: [
    { t: 'Service completo', d: 'Honda CB 250' }, { t: 'Cambio de cadena y piñones', d: 'Yamaha FZ 150' },
    { t: 'Regulación de válvulas', d: 'Zanella ZB 110' }
  ],
  horarios: ['Lunes a viernes: 9:00 a 13:00 y 16:00 a 20:00', 'Sábados: 9:00 a 13:00', 'Domingos: cerrado'],
  nosotros: 'Somos un taller familiar con más de 30 años de experiencia. Mi papá arregla motos desde chico y sigue atendiendo cada una como si fuera suya.\n\nLa mayoría de los trabajos se entregan en el día. Si hay que abrir el motor, te avisamos antes y coordinamos los tiempos.',
  servicios: [
    { id: 'diag', n: 'Diagnóstico', p: 8000 }, { id: 'service', n: 'Service general', p: 35000 },
    { id: 'aceite', n: 'Cambio de aceite y filtro', p: 18000 }, { id: 'bujia', n: 'Cambio de bujía', p: 6000 },
    { id: 'carb', n: 'Limpieza de carburador / inyección', p: 24000 }, { id: 'bateria', n: 'Batería (colocación)', p: 5000 },
    { id: 'electrica', n: 'Revisión eléctrica', p: 15000 }, { id: 'pastillas', n: 'Pastillas de freno', p: 15000 },
    { id: 'cadena', n: 'Kit de transmisión (cadena y piñones)', p: 45000 }, { id: 'cubierta', n: 'Cambio de cubierta (mano de obra)', p: 8000 },
    { id: 'valvulas', n: 'Regulación de válvulas', p: 40000 }, { id: 'embrague', n: 'Cambio de embrague', p: 50000 },
    { id: 'motor', n: 'Reparación de motor (apertura)', p: 150000, motor: true }
  ]
};
// síntomas: s = trabajos probables, x = trabajos posibles
const SINT = [
  { n: 'No arranca', i: '🔑', s: ['diag', 'bateria'], x: ['bujia', 'carb', 'electrica'] },
  { n: 'Pierde fuerza / tironea', i: '💨', s: ['bujia', 'carb'], x: ['valvulas', 'aceite'] },
  { n: 'Frenos blandos o ruidosos', i: '🛑', s: ['pastillas'], x: ['diag'] },
  { n: 'Ruido o juego en la cadena', i: '⛓️', s: ['cadena'], x: [] },
  { n: 'Humo / consume aceite', i: '🌫️', s: ['aceite', 'diag'], x: ['motor'] },
  { n: 'Ruidos raros en el motor', i: '🔧', s: ['diag', 'valvulas'], x: ['motor'] },
  { n: 'Luces / problema eléctrico', i: '💡', s: ['electrica'], x: ['bateria'] },
  { n: 'Embrague patina o duro', i: '⚙️', s: ['embrague'], x: ['diag'] },
  { n: 'Cubierta gastada o pinchada', i: '🛞', s: ['cubierta'], x: [] },
  { n: 'Mantenimiento general', i: '🧰', s: ['service'], x: ['aceite'] }
];

// ---------- Utilidades ----------
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + Math.round(n).toLocaleString('es-AR');
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromIso = k => new Date(k + 'T00:00');
const LS = (k, v) => v === undefined ? JSON.parse(localStorage.getItem(k) || 'null') : localStorage.setItem(k, JSON.stringify(v));
const wa = t => `https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent(t)}`;
const ph = () => Object.assign(document.createElement('div'), { className: 'ph', textContent: '🏍️' });
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 2600); };
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

const S = { cfg: structuredClone(D), turnos: [], admin: false, view: 'inicio', sel: new Set(), prefill: '', mine: LS('tm_mine') || [], cal: { y: today().getFullYear(), m: today().getMonth() } };

// ---------- Capa de datos ----------
async function init() {
  if (FB) {
    try { await auth.signInAnonymously(); } catch (e) { console.warn(e); }
    db.doc('config/main').onSnapshot(d => { if (d.exists) S.cfg = { ...D, ...d.data() }; render(); });
    db.collection('turnos').onSnapshot(q => { S.turnos = q.docs.map(d => ({ id: d.id, ...d.data() })); render(); });
    auth.onAuthStateChanged(u => { S.admin = !!u && !u.isAnonymous && CFG.admins.includes(u.email); render(); });
  } else {
    S.cfg = { ...D, ...(LS('tm_cfg') || {}) }; S.turnos = LS('tm_turnos') || [];
    S.admin = sessionStorage.tm_admin === '1'; render();
  }
}
async function saveCfg() { FB ? await db.doc('config/main').set(S.cfg) : LS('tm_cfg', S.cfg); render(); }
async function addTurno(t) {
  if (FB) { t.uid = auth.currentUser?.uid || ''; return (await db.collection('turnos').add(t)).id; }
  t.id = 't' + Date.now(); S.turnos.push(t); LS('tm_turnos', S.turnos); return t.id;
}
async function delTurno(id) {
  if (FB) await db.collection('turnos').doc(id).delete();
  else { S.turnos = S.turnos.filter(t => t.id !== id); LS('tm_turnos', S.turnos); }
  S.mine = S.mine.filter(x => x !== id); LS('tm_mine', S.mine); render();
}
const dayTurnos = k => S.turnos.filter(t => t.date === k);
const dayCount = k => dayTurnos(k).some(t => t.block) ? S.cfg.max : dayTurnos(k).length;
const srv = id => S.cfg.servicios.find(s => s.id === id);

// ---------- Navegación ----------
function go() {
  const v = (location.hash || '#inicio').slice(1); S.view = ['inicio', 'turnos', 'presupuestos', 'nosotros'].includes(v) ? v : 'inicio';
  $$('.view').forEach(e => e.classList.toggle('active', e.id === 'v-' + S.view));
  $$('nav a[data-v]').forEach(a => a.classList.toggle('on', a.dataset.v === S.view));
  closeNav(); scrollTo(0, 0);
}
const openNav = () => { $('#nav').classList.add('open'); $('#scrim').classList.add('on'); };
const closeNav = () => { $('#nav').classList.remove('open'); $('#scrim').classList.remove('on'); };
$('#burger').onclick = openNav; $('#closeNav').onclick = closeNav; $('#scrim').onclick = closeNav;
addEventListener('hashchange', go);

// ---------- Sheet ----------
function sheet(html) { $('#sheetBody').innerHTML = html; $('#overlay').classList.add('on'); }
function closeSheet() { $('#overlay').classList.remove('on'); }
$('#overlay').onclick = e => { if (e.target.id === 'overlay') closeSheet(); };
document.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(); });

// ---------- Render ----------
function render() {
  const c = S.cfg, map = `<iframe loading="lazy" title="Mapa" src="https://maps.google.com/maps?q=${encodeURIComponent(CFG.direccion)}&output=embed"></iframe>`;
  $('#brandName').textContent = CFG.nombre; document.title = CFG.nombre;
  $('#igLink').href = $('#igBtn').href = CFG.instagram; $('#waBubble').href = wa('Hola! Quería consultar por mi moto.');
  $('#addr').textContent = CFG.direccion; $('#foot').textContent = `© ${new Date().getFullYear()} ${CFG.nombre}`;
  $('#adminStrip').hidden = !S.admin; $$('.adm').forEach(b => b.hidden = !S.admin);
  $('#adminBtn').style.display = S.admin ? 'none' : '';
  if (!$('#map1').firstChild) $('#map1').innerHTML = $('#map2').innerHTML = map;

  $('#promos').innerHTML = c.promos.map(p => `<div class="promo"><b>${esc(p.t)}</b><span>${esc(p.d)}</span></div>`).join('');
  $('#works').innerHTML = c.trabajos.map(w => `<div class="work"><div class="img" style="${w.img ? `background-image:url('${esc(w.img)}')` : ''}">${w.img ? '' : '🏍️'}</div><div class="t"><b>${esc(w.t)}</b><span>${esc(w.d)}</span></div></div>`).join('');
  $('#hours').innerHTML = c.horarios.map(h => `<li>${esc(h)}</li>`).join('');
  $('#about').textContent = c.nosotros;
  renderCal(); renderList(); renderSym(); renderPrices();
}

// ---------- Turnos ----------
function renderCal() {
  const c = S.cfg, t0 = today(), { y, m } = S.cal;
  $('#turnosInfo').textContent = `Hasta ${c.max} motos por día: casi todas se entregan en el momento. Elegí un día disponible.`;
  $('#months').innerHTML = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(t0.getFullYear(), t0.getMonth() + i, 1);
    return `<button class="${d.getFullYear() === y && d.getMonth() === m ? 'on' : ''}" data-y="${d.getFullYear()}" data-m="${d.getMonth()}">${d.toLocaleDateString('es-AR', { month: 'short', year: i && d.getMonth() ? undefined : 'numeric' })}</button>`;
  }).join('');
  $$('#months button').forEach(b => b.onclick = () => { S.cal = { y: +b.dataset.y, m: +b.dataset.m }; renderCal(); });
  const off = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
  let h = '<div class="day empty"></div>'.repeat(off);
  for (let d = 1; d <= n; d++) {
    const dt = new Date(y, m, d), k = iso(dt), cnt = dayCount(k), full = cnt >= c.max, mine = dayTurnos(k).some(t => S.mine.includes(t.id));
    const dis = dt < t0 || c.cerrados.includes(dt.getDay());
    const cls = dis ? 'off' : mine ? 'mine' : full ? 'full' : cnt ? 'part' : '';
    h += `<button class="day ${cls}" data-k="${k}">${d}<small>${dis ? '' : mine ? 'Tu turno' : full ? 'Completo' : cnt ? `${cnt}/${c.max}` : ''}</small></button>`;
  }
  $('#grid').innerHTML = h; $$('.day[data-k]').forEach(b => b.onclick = () => openDay(b.dataset.k));
}
function renderList() {
  const k0 = iso(today()), list = S.turnos.filter(t => !t.block && t.date >= k0 && (S.admin || S.mine.includes(t.id))).sort((a, b) => a.date.localeCompare(b.date));
  $('#listTitle').textContent = S.admin ? 'Próximos turnos (todos)' : 'Mis turnos';
  $('#turnoList').innerHTML = list.length ? list.map(t => { const d = fromIso(t.date); return `<div class="item"><div class="d">${d.getDate()}<small>${d.toLocaleDateString('es-AR', { month: 'short' })}</small></div><div><b>${esc(t.nombre)}</b><span>${esc(t.moto)} · ${esc(t.motivo)}</span>${S.admin ? `<span>📞 ${esc(t.tel)}</span>` : ''}</div><button class="btn danger sm" data-del="${t.id}">${S.admin ? 'Borrar' : 'Cancelar'}</button></div>`; }).join('') : '<p class="empty-msg">Todavía no tenés turnos reservados.</p>';
  $$('[data-del]').forEach(b => b.onclick = () => askDel(b.dataset.del));
}
function askDel(id) { if (confirm(S.admin ? '¿Borrar este turno?' : '¿Seguro que querés cancelar tu turno?')) delTurno(id).then(() => { toast('Turno cancelado'); closeSheet(); }); }

function openDay(k) {
  const c = S.cfg, ts = dayTurnos(k), cnt = dayCount(k), left = c.max - cnt, blocked = ts.some(t => t.block);
  const long = fromIso(k).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  let h = `<h3>${esc(long)}</h3><p class="mut">${blocked ? 'Día bloqueado (motor abierto / sin turnos).' : left > 0 ? `Quedan ${left} de ${c.max} lugares.` : 'Este día está completo.'}</p>`;
  const mine = ts.filter(t => S.mine.includes(t.id));
  if (S.admin) {
    h += '<div class="list" style="margin:12px 0">' + ts.map(t => `<div class="item"><div><b>${t.block ? '⛔ Bloqueado' : esc(t.nombre)}</b>${t.block ? '' : `<span>${esc(t.moto)} · ${esc(t.motivo)}</span><span>📞 ${esc(t.tel)}</span>`}</div><button class="btn danger sm" data-del="${t.id}">Borrar</button></div>`).join('') + '</div>';
    if (!blocked) h += `<button class="btn ghost" id="blockBtn" style="width:100%">⛔ Bloquear día (abrir motor)</button>`;
  } else if (mine.length) {
    h += mine.map(t => `<div class="item" style="margin:12px 0"><div><b>✅ Reservado a nombre de ${esc(t.nombre)}</b><span>${esc(t.moto)} · ${esc(t.motivo)}</span></div><button class="btn danger sm" data-del="${t.id}">Cancelar</button></div>`).join('');
  }
  if ((S.admin || !mine.length) && left > 0 && !blocked) {
    const opts = c.servicios.map(s => `<option>${esc(s.n)}</option>`).join('') + '<option>Otro / no sé qué tiene</option>';
    h += `<form class="f" id="tf"><label>Nombre<input name="nombre" required></label><label>Teléfono<input name="tel" type="tel" required></label><label>Moto (marca y modelo)<input name="moto" required placeholder="Ej: Honda CB 250"></label><label>Motivo<select name="motivo">${opts}</select></label><button class="btn blue">${S.admin ? 'Agregar turno' : 'Reservar turno'}</button></form>`;
  } else if (left <= 0 && !S.admin && !mine.length) h += '<button class="btn white" data-close style="width:100%">Elegir otro día</button>';
  sheet(h);
  $$('#sheetBody [data-del]').forEach(b => b.onclick = () => askDel(b.dataset.del));
  if (S.prefill && $('#tf')) { const o = [...$('#tf').motivo.options].find(o => o.text === S.prefill); if (o) o.selected = true; }
  $('#blockBtn')?.addEventListener('click', async () => { await addTurno({ date: k, block: true, nombre: 'Bloqueado' }); closeSheet(); toast('Día bloqueado'); });
  $('#tf')?.addEventListener('submit', async e => {
    e.preventDefault(); if (dayCount(k) >= S.cfg.max) return toast('Ese día se acaba de completar');
    const f = Object.fromEntries(new FormData(e.target)), id = await addTurno({ date: k, ...f, creado: Date.now() });
    if (!S.admin) { S.mine.push(id); LS('tm_mine', S.mine); }
    S.prefill = ''; closeSheet(); render(); toast('¡Turno reservado! ✅');
  });
}

// ---------- Presupuestos ----------
function renderSym() {
  $('#sym').innerHTML = SINT.map((s, i) => `<button class="sy ${S.sel.has(i) ? 'on' : ''}" data-i="${i}"><span>${s.i}</span>${s.n}</button>`).join('');
  $$('.sy').forEach(b => b.onclick = () => { const i = +b.dataset.i; S.sel.has(i) ? S.sel.delete(i) : S.sel.add(i); renderSym(); });
  const P = new Set(), X = new Set(); [...S.sel].forEach(i => { SINT[i].s.forEach(x => P.add(x)); SINT[i].x.forEach(x => X.add(x)); });
  [...P].forEach(x => X.delete(x));
  const sum = set => [...set].reduce((a, id) => a + (srv(id)?.p || 0), 0), min = sum(P), max = min + sum(X);
  if (!S.sel.size) { $('#total').innerHTML = '<p>Elegí uno o más síntomas para ver tu estimado.</p>'; return; }
  const li = (set, tag) => [...set].filter(srv).map(id => `<li>${esc(srv(id).n)} ${tag} — ${money(srv(id).p)}</li>`).join('');
  const motor = [...P, ...X].some(id => srv(id)?.motor);
  const resumen = `Hola! Calculé un presupuesto en la web: ${[...S.sel].map(i => SINT[i].n).join(', ')}. Estimado ${money(min)}${max > min ? ' a ' + money(max) : ''}.`;
  $('#total').innerHTML = `<small>Estimado</small><div class="big">${money(min)}${max > min ? ' – ' + money(max) : ''}</div><ul>${li(P, '(probable)')}${li(X, '(posible)')}</ul>${motor ? '<div class="warn">⚠️ Podría requerir abrir el motor: en ese caso la moto queda unos días en el taller.</div>' : ''}<p class="small" style="color:#44506b">Es una aproximación: el valor final se confirma tras revisar la moto.</p><div class="row"><a class="btn white" href="#turnos" id="goTurno">Sacar turno</a><a class="btn white" target="_blank" rel="noopener" href="${wa(resumen)}">Consultar por WhatsApp</a></div>`;
  $('#goTurno').onclick = () => { S.prefill = [...P].map(id => srv(id)?.n).find(Boolean) || ''; };
}
function renderPrices() {
  $('#prices').innerHTML = S.cfg.servicios.map((s, i) => S.admin
    ? `<div class="price"><input class="n" data-n="${i}" value="${esc(s.n)}"><input type="number" min="0" data-p="${i}" value="${s.p}"><button class="x" data-rm="${i}">✕</button></div>`
    : `<div class="price"><b>${esc(s.n)}</b><span class="v">${money(s.p)}</span></div>`).join('');
  $$('[data-p]').forEach(i => i.onchange = () => { S.cfg.servicios[i.dataset.p].p = Math.max(0, +i.value || 0); saveCfg(); toast('Precio guardado'); });
  $$('[data-n]').forEach(i => i.onchange = () => { S.cfg.servicios[i.dataset.n].n = i.value.trim() || 'Servicio'; saveCfg(); });
  $$('[data-rm]').forEach(b => b.onclick = () => { if (confirm('¿Eliminar este servicio?')) { S.cfg.servicios.splice(+b.dataset.rm, 1); saveCfg(); } });
}
$('#addSrv').onclick = () => { S.cfg.servicios.push({ id: 's' + Date.now(), n: 'Nuevo servicio', p: 0 }); saveCfg(); };

// ---------- Admin ----------
$('#adminBtn').onclick = () => sheet(`<h3>Acceso administrador</h3><form class="f" id="lf">${FB ? '<label>Email<input name="e" type="email" required></label><label>Contraseña<input name="p" type="password" required></label>' : '<label>PIN (modo demo)<input name="p" type="password" required></label>'}<button class="btn blue">Entrar</button></form>`) || ($('#lf').onsubmit = async e => {
  e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
  try {
    if (FB) await auth.signInWithEmailAndPassword(f.e, f.p);
    else { if (f.p !== CFG.demoPin) throw 0; sessionStorage.tm_admin = '1'; S.admin = true; render(); }
    closeSheet(); toast('Modo administrador activado');
  } catch { toast('Datos incorrectos'); }
});
$('#logoutBtn').onclick = async () => { if (FB) { await auth.signOut(); await auth.signInAnonymously(); } else { sessionStorage.removeItem('tm_admin'); S.admin = false; render(); } };
const lines = (arr, f) => arr.map(f).join('\n');
document.addEventListener('click', e => {
  if (!e.target.closest('[data-edit]')) return; const c = S.cfg;
  sheet(`<h3>Editar contenido</h3><form class="f" id="ef">
  <label>Promos (una por línea: Título | Descripción)<textarea name="promos">${esc(lines(c.promos, p => `${p.t} | ${p.d}`))}</textarea></label>
  <label>Trabajos (Título | Descripción | URL de foto opcional)<textarea name="trabajos">${esc(lines(c.trabajos, w => `${w.t} | ${w.d}${w.img ? ' | ' + w.img : ''}`))}</textarea></label>
  <label>Horarios (uno por línea)<textarea name="horarios">${esc(c.horarios.join('\n'))}</textarea></label>
  <label>Texto de "Quiénes somos"<textarea name="nosotros" style="min-height:140px">${esc(c.nosotros)}</textarea></label>
  <label>Turnos máximos por día<input name="max" type="number" min="1" max="20" value="${c.max}"></label>
  <label>Días cerrados</label><div class="chk">${['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map((d, i) => `<label><input type="checkbox" name="cer" value="${i}" ${c.cerrados.includes(i) ? 'checked' : ''}>${d}</label>`).join('')}</div>
  <button class="btn blue">Guardar</button></form>`);
  $('#ef').onsubmit = async ev => {
    ev.preventDefault(); const fd = new FormData(ev.target), L = k => fd.get(k).split('\n').map(s => s.trim()).filter(Boolean);
    c.promos = L('promos').map(l => { const [t, d] = l.split('|').map(s => s.trim()); return { t, d: d || '' }; });
    c.trabajos = L('trabajos').map(l => { const [t, d, img] = l.split('|').map(s => s.trim()); return { t, d: d || '', img: img || '' }; });
    c.horarios = L('horarios'); c.nosotros = fd.get('nosotros'); c.max = Math.max(1, +fd.get('max') || 5); c.cerrados = fd.getAll('cer').map(Number);
    await saveCfg(); closeSheet(); toast('Cambios guardados');
  };
});

go(); init();