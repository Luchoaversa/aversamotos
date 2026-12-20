// ============================================================
// TALLER DE MOTOS — Firebase (Auth + Firestore) o modo demo local
// 1) Completá CFG con los datos de tu taller.
// 2) Pegá la config de Firebase abajo. Si la dejás con PEGAR_, funciona en MODO DEMO
//    (datos solo en este navegador, admin con el PIN de CFG.demoPin).
// ============================================================
const CFG = {
  nombre: 'Aversa Motos',
  whatsapp: '5492245528782',           // 54 + 9 + área + número, sin + ni espacios
  instagram: 'https://www.instagram.com/aversa_motos?jplx=MTB1YWY5ajY3dG1xYw==',
  direccion: 'Sarmiento 852, Dolores, Buenos Aires',   // se usa para el mapa
  admins: ['luchoaversa@gmail.com'],             // mails con permiso de administrador
  demoPin: '1234'
};
const firebaseConfig = {
  apiKey: 'AIzaSyDdo3PiezZoUDI1i2c-OBgwrokI7q06MKY',
  authDomain: 'aversamotos-73857.firebaseapp.com',
  projectId: 'aversamotos-73857',
  appId: '1:154527533774:web:7077e4b3e6348ce54dde9f'
};
let FB = !Object.values(firebaseConfig).some(v => v.includes('PEGAR_'));
let auth = null, db = null, fbError = '';
try { if (FB) { firebase.initializeApp(firebaseConfig); auth = firebase.auth(); db = firebase.firestore(); } }
catch (e) { console.error('Firebase no pudo iniciar:', e); FB = false; fbError = String(e.message || e); }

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
  nosotros: 'Aversa Motos es un taller familiar de Dolores que abrió sus puertas en 1992. \n\n La mayoría de los trabajos se entregan en el día. Si hay que abrir el motor, te avisamos antes y coordinamos los tiempos.',
  hacemos: ['Service y mantenimiento', 'Frenos', 'Cadena y transmisión', 'Electricidad y batería', 'Carburador e inyección', 'Embrague y motor', 'Cubiertas', 'Diagnóstico'],
  como: [{ t: 'Diagnóstico claro', d: 'Revisamos la moto y te explicamos qué tiene, sin vueltas.' }, { t: 'Precio antes de empezar', d: 'Calculá tu presupuesto online. Si hay que abrir el motor, te avisamos antes.' }, { t: 'Entrega en el día', d: 'La mayoría de los trabajos están listos el mismo día.' }],
  foto: '',
  firma: 'Guillermo Aversa | Mecánico',
  pagos: [{ t: 'Efectivo', d: 'En el taller' }, { t: 'Tarjetas', d: 'Crédito y débito' }, { t: 'Billeteras virtuales', d: 'Mercado Pago, Cuenta DNI y todas las demás' }],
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
D.sintomas = SINT.map(s => { const f = ids => ids.reduce((a, id) => a + (D.servicios.find(v => v.id === id)?.p || 0), 0), mn = f(s.s); return { n: s.n, i: s.i, min: mn, max: mn + f(s.x) }; });   // el admin los edita desde la web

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

const S = { contactos: {}, pending: null, cfg: structuredClone(D), turnos: [], admin: false, user: null, view: 'inicio', sel: new Set(), prefill: '', mine: LS('tm_mine') || [], cal: { y: today().getFullYear(), m: today().getMonth() } };

// ---------- Capa de datos ----------
let unsubs = [];
const isMine = t => !!S.user && t.uid === S.user.uid;
const demoUsers = () => LS('tm_users') || {};
// Lo público (config + agenda sin datos personales) lo ve cualquiera. Los datos de contacto solo su dueño y el admin.
function startPublic() {
  if (FB) {
    unsubs.push(db.doc('config/main').onSnapshot(d => { if (d.exists) S.cfg = { ...D, ...d.data() }; render(); }, e => console.error(e)));
    unsubs.push(db.collection('agenda').onSnapshot(q => { S.turnos = q.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, e => { console.error(e); toast('No se pudo leer la agenda (revisá las reglas de Firestore)'); }));
  } else { S.cfg = { ...D, ...(LS('tm_cfg') || {}) }; S.turnos = LS('tm_turnos') || []; }
}
let unsubUser = [];
async function init() {
  $('#authBrand').textContent = CFG.nombre; authMode(false);
  startPublic();
  if (FB) auth.onAuthStateChanged(onUser);
  else { const e = sessionStorage.tm_user; onUser(e ? { uid: 'd_' + e, email: e, displayName: (demoUsers()[e] || {}).n || '' } : null); }
}
function onUser(u) {
  unsubUser.forEach(f => f()); unsubUser = []; S.contactos = {};
  S.user = u; S.admin = !!u && CFG.admins.some(a => a.toLowerCase() === (u.email || '').toLowerCase());
  document.body.classList.toggle('authed', !!u); if (u) $('#authScreen').hidden = true;
  if (u && FB) {
    const q = S.admin ? db.collection('contactos') : db.collection('contactos').where('uid', '==', u.uid);
    unsubUser.push(q.onSnapshot(snap => { S.contactos = Object.fromEntries(snap.docs.map(d => [d.id, d.data()])); render(); }, e => console.error(e)));
  }
  render();
}
async function saveCfg() { FB ? await db.doc('config/main').set(S.cfg) : LS('tm_cfg', S.cfg); render(); }
async function addTurno(t) {
  t.uid = S.user.uid; t.email = S.user.email;
  if (FB) {
    const ref = db.collection('agenda').doc(), b = db.batch();
    b.set(ref, t.block ? { date: t.date, uid: t.uid, block: true } : { date: t.date, uid: t.uid, creado: t.creado || Date.now() });
    if (!t.block) b.set(db.collection('contactos').doc(ref.id), { uid: t.uid, date: t.date, email: t.email, nombre: t.nombre, tel: t.tel, moto: t.moto, motivo: t.motivo });
    await b.commit(); return ref.id;
  }
  t.id = 't' + Date.now(); S.turnos.push(t); LS('tm_turnos', S.turnos); return t.id;
}
async function delTurno(id) {
  if (FB) {
    const t = S.turnos.find(x => x.id === id), b = db.batch();
    b.delete(db.collection('agenda').doc(id)); if (!t || !t.block) b.delete(db.collection('contactos').doc(id));
    await b.commit();
  } else { S.turnos = S.turnos.filter(t => t.id !== id); LS('tm_turnos', S.turnos); }
  render();
}
const symList = () => (S.cfg.sintomas || D.sintomas).map(s => {
  if ('min' in s || 'max' in s) return s;
  const f = ids => (ids || []).reduce((a, id) => a + (srv(id)?.p || 0), 0), mn = +s.p > 0 ? +s.p : f(s.s);
  return { n: s.n, i: s.i, min: mn, max: +s.p > 0 ? +s.p : mn + f(s.x) };
});
const tview = t => ({ ...t, ...(S.contactos[t.id] || {}) });
const dayTurnos = k => S.turnos.filter(t => t.date === k).map(tview);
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

const normPago = p => typeof p === 'string' ? { t: p, d: '' } : p;
const PAYICO = {
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 9v.01M18 15v.01"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
  wallet: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M10 12l1.5 1.5L14.5 10"/>',
  ok: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>'
};
const payIcon = t => `<svg viewBox="0 0 24 24" aria-hidden="true">${PAYICO[/efectivo/i.test(t) ? 'cash' : /tarjeta|cr[eé]dito|d[eé]bito/i.test(t) ? 'card' : /billetera|mercado|dni|naranja|qr|transfer/i.test(t) ? 'wallet' : 'ok']}</svg>`;
// ---------- Render ----------
function render() {
  const c = S.cfg, map = `<iframe loading="lazy" title="Mapa" src="https://maps.google.com/maps?q=${encodeURIComponent(CFG.direccion)}&output=embed"></iframe>`;
  $('#brandName').textContent = CFG.nombre; document.title = CFG.nombre;
  $('#igLink').href = $('#igBtn').href = CFG.instagram; $('#waBubble').href = wa('Hola! Quería consultar por mi moto.');
  $('#addr').textContent = CFG.direccion; $('#foot').textContent = `© ${new Date().getFullYear()} ${CFG.nombre}`;
  $$('.adm').forEach(b => b.hidden = !S.admin);
  $('#navLogout').hidden = !S.user;
  const mp = $('#mePill'); mp.className = 'mepill ' + (S.user ? 'in' : 'out');
  mp.textContent = S.user ? (S.admin ? '👑 Admin' : '👤 ' + (S.user.displayName || S.user.email).split(/[ @]/)[0]) : 'Ingresar';
  $('#who').textContent = S.user ? (S.admin ? '👑 Admin' : (S.user.displayName || S.user.email).split(/[ @]/)[0]) : '';
  if (!$('#map1').firstChild) $('#map1').innerHTML = map;
  $('#addr2').textContent = CFG.direccion; $('#goBtn').href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(CFG.direccion); $('#waBtn2').href = wa('Hola! Quería consultar por mi moto.');

  $('#promos').innerHTML = c.promos.map(p => `<div class="promo"><b>${esc(p.t)}</b><span>${esc(p.d)}</span></div>`).join('');
  $('#works').innerHTML = c.trabajos.map(w => `<div class="work"><div class="img" style="${w.img ? `background-image:url('${esc(w.img)}')` : ''}">${w.img ? '' : '🏍️'}</div><div class="t"><b>${esc(w.t)}</b><span>${esc(w.d)}</span></div></div>`).join('');
  $('#hours').innerHTML = c.horarios.map(h => { const i = h.indexOf(': '); if (i < 1) return `<li>${esc(h)}</li>`; const t = h.slice(i + 2).trim(); return `<li class="${/cerrad/i.test(t) ? 'off' : ''}"><span>${esc(h.slice(0, i))}</span><b>${esc(t)}</b></li>`; }).join('');
  $('#about').textContent = c.nosotros;
  $('#pagos').innerHTML = c.pagos.map(normPago).map(p => `<li><span class="pi">${payIcon(p.t)}</span><b>${esc(p.t)}</b>${p.d ? `<small>${esc(p.d)}</small>` : ''}</li>`).join('');
  $('#srvList').innerHTML = c.hacemos.map(s => `<li>${esc(s)}</li>`).join('');
  $('#how').innerHTML = c.como.map(x => `<div><h3>${esc(x.t)}</h3><p class="mut">${esc(x.d)}</p></div>`).join('');
  const src = c.foto || 'media/papa.jpg', ph = $('#photos');
  if (ph.dataset.src !== src) { ph.dataset.src = src; ph.innerHTML = `<img alt="Nuestro mecánico" onerror="this.outerHTML='<div class=ph>🏍️</div>'">`; ph.firstChild.src = src; }
  { let cap = ph.querySelector('.pcap'); if (!cap) { cap = document.createElement('div'); cap.className = 'pcap'; ph.appendChild(cap); }
    const [fn, fr] = (c.firma || D.firma || '').split('|').map(s => s.trim()); cap.hidden = !fn; cap.innerHTML = fn ? `<b>${esc(fn)}</b>${fr ? `<span>${esc(fr)}</span>` : ''}` : ''; }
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
    const dt = new Date(y, m, d), k = iso(dt), cnt = dayCount(k), full = cnt >= c.max, mine = dayTurnos(k).some(t => isMine(t));
    const dis = dt < t0 || c.cerrados.includes(dt.getDay());
    const cls = dis ? 'off' : mine ? 'mine' : full ? 'full' : cnt ? 'part' : '';
    h += `<button class="day ${cls}" data-k="${k}">${d}<small>${dis ? '' : mine ? 'Tu turno' : full ? 'Completo' : cnt ? `${cnt}/${c.max}` : ''}</small></button>`;
  }
  $('#grid').innerHTML = h; $$('.day[data-k]').forEach(b => b.onclick = () => openDay(b.dataset.k));
}
function renderList() {
  const k0 = iso(today()), list = S.turnos.map(tview).filter(t => !t.block && t.date >= k0 && (S.admin || isMine(t))).sort((a, b) => a.date.localeCompare(b.date));
  $('#listTitle').textContent = S.admin ? 'Próximos turnos (todos)' : 'Mis turnos';
  $('#turnoList').innerHTML = list.length ? list.map(t => { const d = fromIso(t.date); return `<div class="item"><div class="d">${d.getDate()}<small>${d.toLocaleDateString('es-AR', { month: 'short' })}</small></div><div><b>${esc(t.nombre)}</b><span>${esc(t.moto)} · ${esc(t.motivo)}</span>${S.admin ? `<span>📞 ${esc(t.tel)}</span>` : ''}</div><button class="btn danger sm" data-del="${t.id}">${S.admin ? 'Borrar' : 'Cancelar'}</button></div>`; }).join('') : (S.user ? '<p class="empty-msg">Todavía no tenés turnos reservados.</p>' : '<p class="empty-msg">Iniciá sesión para ver y administrar tus turnos. <button class="link" data-login>Iniciar sesión</button></p>');
  $$('[data-del]').forEach(b => b.onclick = () => askDel(b.dataset.del));
}
function askDel(id) { if (confirm(S.admin ? '¿Borrar este turno?' : '¿Seguro que querés cancelar tu turno?')) delTurno(id).then(() => { toast('Turno cancelado'); closeSheet(); }); }

function openDay(k) {
  const c = S.cfg, ts = dayTurnos(k), cnt = dayCount(k), left = c.max - cnt, blocked = ts.some(t => t.block);
  const long = fromIso(k).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  let h = `<h3>${esc(long)}</h3><p class="mut">${blocked ? 'Día bloqueado (motor abierto / sin turnos).' : left > 0 ? `Quedan ${left} de ${c.max} lugares.` : 'Este día está completo.'}</p>`;
  const mine = ts.filter(t => isMine(t));
  if (S.admin) {
    h += '<div class="list" style="margin:12px 0">' + ts.map(t => `<div class="item"><div><b>${t.block ? '⛔ Bloqueado' : esc(t.nombre)}</b>${t.block ? '' : `<span>${esc(t.moto)} · ${esc(t.motivo)}</span><span>📞 ${esc(t.tel)}</span>`}</div><button class="btn danger sm" data-del="${t.id}">Borrar</button></div>`).join('') + '</div>';
    if (!blocked) h += `<button class="btn ghost" id="blockBtn" style="width:100%">⛔ Bloquear día (abrir motor)</button>`;
  } else if (mine.length) {
    h += mine.map(t => `<div class="item" style="margin:12px 0"><div><b>✅ Reservado a nombre de ${esc(t.nombre)}</b><span>${esc(t.moto)} · ${esc(t.motivo)}</span></div><button class="btn danger sm" data-del="${t.id}">Cancelar</button></div>`).join('');
  }
  if (!S.user && left > 0 && !blocked) {
    h += '<div class="login-box"><p>Para reservar un turno necesitás iniciar sesión o crear una cuenta. Es rápido y gratis.</p><button class="btn blue" id="loginToBook">Iniciar sesión o registrarme</button></div>';
  } else if ((S.admin || !mine.length) && left > 0 && !blocked) {
    const opts = c.servicios.map(s => `<option>${esc(s.n)}</option>`).join('') + '<option>Otro / no sé qué tiene</option>';
    h += `<form class="f" id="tf"><label>Nombre<input name="nombre" required value="${esc(S.user?.displayName || '')}"></label><label>Teléfono<input name="tel" type="tel" required></label><label>Moto (marca y modelo)<input name="moto" required placeholder="Ej: Honda CB 250"></label><label>Motivo<select name="motivo">${opts}</select></label><button class="btn blue">${S.admin ? 'Agregar turno' : 'Reservar turno'}</button></form>`;
  } else if (left <= 0 && !S.admin && !mine.length) h += '<button class="btn white" data-close style="width:100%">Elegir otro día</button>';
  sheet(h);
  $$('#sheetBody [data-del]').forEach(b => b.onclick = () => askDel(b.dataset.del));
  $('#loginToBook')?.addEventListener('click', () => { S.pending = () => openDay(k); closeSheet(); showAuth(); });
  if (S.prefill && $('#tf')) { const o = [...$('#tf').motivo.options].find(o => o.text === S.prefill); if (o) o.selected = true; }
  $('#blockBtn')?.addEventListener('click', async () => { await addTurno({ date: k, block: true, nombre: 'Bloqueado' }); closeSheet(); toast('Día bloqueado'); });
  $('#tf')?.addEventListener('submit', async e => {
    e.preventDefault(); if (dayCount(k) >= S.cfg.max) return toast('Ese día se acaba de completar');
    const f = Object.fromEntries(new FormData(e.target));
    try { await addTurno({ date: k, ...f, creado: Date.now() }); S.prefill = ''; closeSheet(); toast('¡Turno reservado! ✅'); }
    catch (err) { console.error(err); toast('No se pudo reservar. Revisá la conexión e intentá de nuevo'); }
  });
}

// ---------- Presupuestos ----------
const rango = (a, b) => b <= 0 ? 'A consultar' : b > a ? `${money(a)} – ${money(b)}` : money(a);
function renderSym() {
  const SY = symList();
  [...S.sel].forEach(i => { if (!SY[i]) S.sel.delete(i); });
  $('#sym').innerHTML = SY.map((s, i) => `<button class="sy ${S.sel.has(i) ? 'on' : ''}" data-i="${i}"><span>${esc(s.i || '🔧')}</span>${esc(s.n)}</button>`).join('');
  $$('.sy').forEach(b => b.onclick = () => { const i = +b.dataset.i; S.sel.has(i) ? S.sel.delete(i) : S.sel.add(i); renderSym(); });
  if (!S.sel.size) { $('#total').innerHTML = '<p>Elegí uno o más síntomas para ver tu estimado.</p>'; return; }
  const sel = [...S.sel].map(i => SY[i]), min = sel.reduce((a, s) => a + (+s.min || 0), 0), max = sel.reduce((a, s) => a + Math.max(+s.min || 0, +s.max || 0), 0);
  const resumen = `Hola! Calculé un presupuesto en la web: ${sel.map(s => s.n).join(', ')}. Estimado ${rango(min, max)}.`;
  $('#total').innerHTML = `<small>Estimado</small><div class="big">${rango(min, max)}</div><ul>${sel.map(s => `<li>${esc(s.n)} — ${rango(+s.min || 0, Math.max(+s.min || 0, +s.max || 0))}</li>`).join('')}</ul><p class="small" style="color:#44506b">Es una aproximación: el valor final se confirma cuando revisamos la moto en el taller.</p><div class="row"><a class="btn white" href="#turnos" id="goTurno">Sacar turno</a><a class="btn white" target="_blank" rel="noopener" href="${wa(resumen)}">Consultar por WhatsApp</a></div>`;
  $('#goTurno').onclick = () => { S.prefill = 'Otro / no sé qué tiene'; };
}
function renderPrices() {
  $('#prices').innerHTML = S.cfg.servicios.map((s, i) => S.admin
    ? `<div class="price"><input class="n" data-n="${i}" value="${esc(s.n)}"><input type="number" min="0" data-p="${i}" value="${s.p}"><button class="x" data-rm="${i}">✕</button></div>`
    : `<div class="price"><b>${esc(s.n)}</b><span class="v">${money(s.p)}</span></div>`).join('');
  $$('[data-p]').forEach(i => i.onchange = () => { S.cfg.servicios[i.dataset.p].p = Math.max(0, +i.value || 0); saveCfg(); toast('Precio guardado'); });
  $$('[data-n]').forEach(i => i.onchange = () => { S.cfg.servicios[i.dataset.n].n = i.value.trim() || 'Servicio'; saveCfg(); });
  $$('[data-rm]').forEach(b => b.onclick = () => { if (confirm('¿Eliminar este servicio?')) { S.cfg.servicios.splice(+b.dataset.rm, 1); saveCfg(); } });
}
$('#addSrv').onclick = () => { if (!S.admin) return; S.cfg.servicios.push({ id: 's' + Date.now(), n: 'Nuevo servicio', p: 0 }); saveCfg(); };

// ---------- Acceso: cada persona con su usuario y contraseña ----------
let modoReg = false;
function authMode(reg) {
  modoReg = reg; $('#authScreen').classList.toggle('reg', reg); $('#authBadge').hidden = !reg;
  { const b = $('.auth-box'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
  $('#tabLogin').classList.toggle('on', !reg); $('#tabReg').classList.toggle('on', reg); $('#authNameWrap').hidden = !reg; $('#authName').required = reg;
  $('#authTitle').innerHTML = reg ? 'Creá tu<br>cuenta.' : 'Tus turnos.<br>Tu moto.';
  $('#authSub').textContent = reg ? 'Registrate para sacar y administrar tus turnos.' : 'Iniciá sesión para sacar y ver tus turnos.';
  $('#authSubmit').textContent = reg ? 'Crear cuenta' : 'Iniciar sesión';
  $('#authToggle').textContent = reg ? '¿Ya tenés cuenta? Iniciá sesión' : '¿No tenés cuenta? Registrate acá';
  $('#authForgot').hidden = reg; $('#authErr').textContent = ''; $('#authPass').autocomplete = reg ? 'new-password' : 'current-password';
}
const AERR = { 'auth/invalid-credential': 'Email o contraseña incorrectos.', 'auth/wrong-password': 'Email o contraseña incorrectos.', 'auth/user-not-found': 'Email o contraseña incorrectos.', 'auth/email-already-in-use': 'Ese email ya tiene una cuenta. Iniciá sesión.', 'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.', 'auth/invalid-email': 'El email no es válido.', 'auth/too-many-requests': 'Demasiados intentos. Probá más tarde.', 'auth/network-request-failed': 'Sin conexión a internet.', 'auth/operation-not-allowed': 'Falta activar Correo/Contraseña en Firebase.', 'auth/unauthorized-domain': 'Este dominio no está autorizado en Firebase.' };
$('#authToggle').onclick = () => authMode(!modoReg);
$('#tabLogin').onclick = () => authMode(false); $('#tabReg').onclick = () => authMode(true);
$('#mePill').onclick = () => { if (!S.user) showAuth(); };
function showAuth() { authMode(false); $('#authScreen').hidden = false; closeNav(); }
function afterLogin(msg) { if (msg) toast(msg); const p = S.pending; S.pending = null; if (p) setTimeout(p, 300); }
$('#authClose').onclick = () => { S.pending = null; $('#authScreen').hidden = true; };
document.addEventListener('click', e => { if (e.target.closest('[data-login]')) showAuth(); });
$('#togglePass').onclick = () => { const p = $('#authPass'); p.type = p.type === 'password' ? 'text' : 'password'; };
$('#authForm').onsubmit = async e => {
  e.preventDefault(); const em = $('#authEmail').value.trim(), pw = $('#authPass').value, nm = $('#authName').value.trim();
  $('#authErr').textContent = ''; $('#authSubmit').disabled = true;
  try {
    if (FB) {
      if (modoReg) { const c = await auth.createUserWithEmailAndPassword(em, pw); await c.user.updateProfile({ displayName: nm }); onUser(auth.currentUser); }
      else await auth.signInWithEmailAndPassword(em, pw);
    } else {
      const U = demoUsers(), k = em.toLowerCase();
      if (modoReg) { if (U[k]) throw { code: 'auth/email-already-in-use' }; if (pw.length < 6) throw { code: 'auth/weak-password' }; U[k] = { p: pw, n: nm }; LS('tm_users', U); }
      else if (!U[k] || U[k].p !== pw) throw { code: 'auth/invalid-credential' };
      sessionStorage.tm_user = k; onUser({ uid: 'd_' + k, email: k, displayName: U[k].n });
    }
    const quien = nm || (FB ? auth.currentUser?.displayName : S.user?.displayName) || em.split('@')[0], creada = modoReg;
    e.target.reset(); afterLogin(creada ? `✅ ¡Cuenta creada! Bienvenido/a, ${quien}` : `✅ Sesión iniciada. ¡Hola, ${quien}!`);
  } catch (err) { console.error(err); $('#authErr').textContent = AERR[err.code] || 'No se pudo entrar. Probá de nuevo.'; }
  $('#authSubmit').disabled = false;
};
$('#authForgot').onclick = async () => {
  const em = $('#authEmail').value.trim();
  if (!FB) { $('#authErr').textContent = 'No disponible en modo demo.'; return; }
  if (!em) { $('#authErr').textContent = 'Escribí tu email arriba y volvé a tocar.'; return; }
  try { await auth.sendPasswordResetEmail(em); $('#authErr').textContent = 'Te enviamos un mail para cambiar la contraseña.'; }
  catch (err) { $('#authErr').textContent = AERR[err.code] || 'No se pudo enviar el mail.'; }
};
async function logout() { if (FB) await auth.signOut(); else { sessionStorage.removeItem('tm_user'); onUser(null); } closeNav(); closeSheet(); location.hash = '#inicio'; scrollTo(0, 0); toast('👋 Cerraste sesión'); }
$('#navLogout').onclick = e => { e.preventDefault(); S.user ? logout() : showAuth(); };
const lines = (arr, f) => arr.map(f).join('\n');
// Fotos: se achican en el navegador (máx. 800 px) y se guardan junto al resto del contenido
function shrink(file, max = 800, q = 0.7) {
  return new Promise((ok, no) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url); ok(cv.toDataURL('image/jpeg', q));
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('img')); };
    img.src = url;
  });
}
function setThumb(row, src) {
  row.dataset.img = src; const th = row.querySelector('.th'), shown = src || row.dataset.fb || '';
  th.style.backgroundImage = shown ? `url("${shown}")` : ''; th.textContent = shown ? '' : '🏍️';
}
const workRow = w => `<div class="wk" data-img="${esc(w.img || '')}"><div class="th" style="${w.img ? `background-image:url('${esc(w.img)}')` : ''}">${w.img ? '' : '🏍️'}</div><div class="fl"><input class="wt" placeholder="Trabajo (ej: Service completo)" value="${esc(w.t)}"><input class="wd" placeholder="Moto (ej: Honda CB 250)" value="${esc(w.d)}"><div class="acts"><label class="btn ghost sm up">📷 Subir foto<input type="file" accept="image/*" hidden></label><button type="button" class="btn ghost sm rm-img">Quitar foto</button><button type="button" class="x del" aria-label="Borrar trabajo">✕</button></div></div></div>`;
const pair = l => { const [t, d] = l.split('|').map(s => s.trim()); return { t, d: d || '' }; };
const symRow = s => `<div class="syr" data-i="${esc(s.i || '🔧')}"><input class="syn" placeholder="Síntoma (ej: No arranca)" value="${esc(s.n)}"><div class="syp2"><label>Desde $<input class="smin" type="number" min="0" step="500" value="${+s.min || 0}"></label><label>Hasta $<input class="smax" type="number" min="0" step="500" value="${+s.max || 0}"></label><button type="button" class="x sydel" aria-label="Borrar síntoma">✕</button></div></div>`;
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
// Cada sección se edita por separado: f = campos del formulario, g = qué cambia al guardar
const SEC = {
  promos: { t: 'promos',
    f: c => `<label>Una por línea: Título | Descripción<textarea name="promos" style="min-height:150px">${esc(lines(c.promos, p => `${p.t} | ${p.d}`))}</textarea></label>`,
    g: (fd, L) => ({ promos: L('promos').map(pair) }) },
  trabajos: { t: 'trabajos recientes',
    f: c => `<div id="wk">${c.trabajos.map(workRow).join('')}</div><button type="button" class="btn ghost sm" id="addWk">+ Agregar trabajo</button>`,
    g: () => ({ trabajos: $$('#wk .wk').map(r => ({ t: r.querySelector('.wt').value.trim(), d: r.querySelector('.wd').value.trim(), img: r.dataset.img || '' })).filter(w => w.t || w.img) }) },
  horarios: { t: 'horarios',
    f: c => `<label>Uno por línea, con el formato Día: horario<textarea name="horarios" style="min-height:150px">${esc(c.horarios.join('\n'))}</textarea></label>`,
    g: (fd, L) => ({ horarios: L('horarios') }) },
  pagos: { t: 'medios de pago',
    f: c => `<label>Uno por línea: Título | Detalle<textarea name="pagos" style="min-height:120px">${esc(lines(c.pagos.map(normPago), p => `${p.t} | ${p.d}`))}</textarea></label>`,
    g: (fd, L) => ({ pagos: L('pagos').map(pair) }) },
  turnos: { t: 'turnos',
    f: c => `<label>Turnos máximos por día<input name="max" type="number" min="1" max="20" value="${c.max}"></label><label>Días cerrados</label><div class="chk">${DIAS.map((d, i) => `<label><input type="checkbox" name="cer" value="${i}" ${c.cerrados.includes(i) ? 'checked' : ''}>${d}</label>`).join('')}</div>`,
    g: fd => ({ max: Math.max(1, +fd.get('max') || 5), cerrados: fd.getAll('cer').map(Number) }) },
  nosotros: { t: 'quiénes somos',
    f: c => `<label>Foto</label><div class="wk" id="fotoRow" data-fb="media/papa.jpg" data-img="${esc(c.foto || '')}"><div class="th" style="background-image:url('${esc(c.foto || 'media/papa.jpg')}')"></div><div class="fl"><div class="acts"><label class="btn ghost sm up">📷 Cambiar foto<input type="file" accept="image/*" hidden></label><button type="button" class="btn ghost sm rm-img">Usar la original</button></div></div></div>
  <label>Nombre bajo la foto (Nombre | Cargo)<input name="firma" value="${esc(c.firma || D.firma)}"></label>
  <label>Descripción<textarea name="nosotros" style="min-height:220px">${esc(c.nosotros)}</textarea></label>`,
    g: fd => ({ nosotros: fd.get('nosotros'), firma: fd.get('firma').trim(), foto: $('#fotoRow').dataset.img || '' }) },
  hacemos: { t: 'qué hacemos',
    f: c => `<label>Una cosa por línea<textarea name="hacemos" style="min-height:180px">${esc(c.hacemos.join('\n'))}</textarea></label>`,
    g: (fd, L) => ({ hacemos: L('hacemos') }) },
  como: { t: 'cómo trabajamos',
    f: c => `<label>Título | Descripción, uno por línea<textarea name="como" style="min-height:150px">${esc(lines(c.como, x => `${x.t} | ${x.d}`))}</textarea></label>`,
    g: (fd, L) => ({ como: L('como').map(pair) }) },
  sintomas: { t: 'síntomas del presupuesto',
    f: () => `<p class="mut small">Escribí el síntoma y el precio estimado: desde cuánto hasta cuánto. Con la ✕ lo sacás.</p><div id="sy-ed">${symList().map(symRow).join('')}</div><button type="button" class="btn ghost sm" id="addSy">+ Agregar síntoma</button>`,
    g: () => { S.sel.clear(); return { sintomas: $$('#sy-ed .syr').map(r => { const mn = Math.max(0, +r.querySelector('.smin').value || 0), mx = Math.max(mn, +r.querySelector('.smax').value || 0); return { n: r.querySelector('.syn').value.trim(), i: r.dataset.i || '🔧', min: mn, max: mx }; }).filter(s => s.n) }; } }
};
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-edit]'), sec = btn && SEC[btn.dataset.edit]; if (!sec || !S.admin) return; const c = S.cfg;
  sheet(`<h3>Editar ${sec.t}</h3><form class="f" id="ef">${sec.f(c)}<button class="btn blue">Guardar</button></form>`);
  $('#addWk')?.addEventListener('click', () => { $('#wk').insertAdjacentHTML('beforeend', workRow({ t: '', d: '', img: '' })); });
  $('#addSy')?.addEventListener('click', () => { const b = $('#sy-ed'); b.insertAdjacentHTML('beforeend', symRow({ n: '', i: '🔧', min: 0, max: 0 })); b.lastElementChild.querySelector('.syn').focus(); });
  $('#sy-ed')?.addEventListener('click', e => { if (e.target.closest('.sydel')) e.target.closest('.syr').remove(); });
  $('#ef').addEventListener('click', e => {
    const row = e.target.closest('.wk'); if (!row) return;
    if (e.target.closest('.del')) row.remove();
    if (e.target.closest('.rm-img')) setThumb(row, '');
  });
  $('#ef').addEventListener('change', async e => {
    if (!e.target.matches('input[type=file]') || !e.target.files[0]) return;
    const row = e.target.closest('.wk');
    try { setThumb(row, await shrink(e.target.files[0])); toast('Foto cargada. Tocá Guardar para publicarla'); }
    catch { toast('No se pudo leer esa foto. Probá con un JPG o PNG'); }
    e.target.value = '';
  });
  $('#ef').onsubmit = async ev => {
    ev.preventDefault(); const fd = new FormData(ev.target), L = k => fd.get(k).split('\n').map(s => s.trim()).filter(Boolean);
    const next = { ...c, ...sec.g(fd, L) };
    if (new Blob([JSON.stringify(next)]).size > 900000) { toast('Las fotos pesan demasiado: quitá alguna o borrá trabajos viejos'); return; }
    try { S.cfg = next; await saveCfg(); closeSheet(); toast('Cambios guardados'); }
    catch (err) { console.error(err); toast('No se pudo guardar. Revisá la conexión o las reglas de Firestore'); }
  };
});

go();
init().catch(e => { console.error(e); render(); });
if (fbError) setTimeout(() => toast('Firebase no cargó: modo demo'), 800);
