'use strict';
require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const Database = require('better-sqlite3');
const Calc = require('./public/calc.js');
const { seed } = require('./seed');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const UP = path.join(DATA_DIR, 'uploads');
const GEN = path.join(DATA_DIR, 'generated');
fs.mkdirSync(UP, { recursive: true });
fs.mkdirSync(GEN, { recursive: true });

/* ---------- database ---------- */
const db = new Database(path.join(DATA_DIR, 'kitchen.db'));
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS categories(id INTEGER PRIMARY KEY AUTOINCREMENT, grp TEXT NOT NULL DEFAULT 'A', name TEXT NOT NULL, sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS materials(id INTEGER PRIMARY KEY AUTOINCREMENT, category_id INTEGER NOT NULL, name TEXT NOT NULL,
  description TEXT DEFAULT '', recommend TEXT DEFAULT '', brands TEXT DEFAULT '', colors TEXT DEFAULT '', sizes TEXT DEFAULT '', finishes TEXT DEFAULT '',
  price REAL DEFAULT 0, unit TEXT DEFAULT 'piece', basis TEXT DEFAULT 'piece', def_qty REAL DEFAULT 1, head TEXT DEFAULT 'additional',
  image TEXT DEFAULT '', available INTEGER DEFAULT 1, has_apply INTEGER DEFAULT 0, sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS labour(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, description TEXT DEFAULT '', unit TEXT DEFAULT 'fixed',
  rate REAL DEFAULT 0, basis TEXT DEFAULT 'fixed', def_qty REAL DEFAULT 1, kind TEXT DEFAULT 'labour', available INTEGER DEFAULT 1, sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS layouts(id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL, name TEXT NOT NULL, description TEXT DEFAULT '', image TEXT DEFAULT '', available INTEGER DEFAULT 1, sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS styles(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, description TEXT DEFAULT '', image TEXT DEFAULT '', available INTEGER DEFAULT 1, sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS leads(id INTEGER PRIMARY KEY AUTOINCREMENT, ref TEXT UNIQUE, created_at TEXT DEFAULT (datetime('now')), name TEXT, phone TEXT, city TEXT,
  kitchen_type TEXT, budget REAL DEFAULT 0, total REAL DEFAULT 0, status TEXT DEFAULT 'new', notes TEXT DEFAULT '', admin_notes TEXT DEFAULT '', data TEXT);
`);
seed(db);

const getSettings = () => Object.fromEntries(db.prepare('SELECT key,value FROM settings').all().map(r => [r.key, r.value]));
const byId = rows => Object.fromEntries(rows.map(r => [String(r.id), r]));

/* ---------- helpers ---------- */
const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : process.env.TRUST_PROXY);
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});
app.use(express.json({ limit: '1mb' }));

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const clean = (v, max = 200) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const FILE_RE = /^[a-f0-9]{24}\.(png|jpg|webp)$/;
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

function limiter(max, windowMs) {
  const hits = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.reset < now) hits.delete(k); }, windowMs).unref();
  return (req, res, next) => {
    const now = Date.now(); const k = req.ip;
    let h = hits.get(k); if (!h || h.reset < now) { h = { n: 0, reset: now + windowMs }; hits.set(k, h); }
    if (++h.n > max) return res.status(429).json({ error: 'Too many requests. Please try again a little later.' });
    next();
  };
}

function sniff(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'webp';
  return null;
}
const randName = ext => crypto.randomBytes(12).toString('hex') + '.' + ext;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 6 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => EXT[file.mimetype] ? cb(null, true) : cb(new HttpError(400, 'Only JPG, PNG or WEBP images are allowed.'))
});
function saveUpload(req) {
  if (!req.file) throw new HttpError(400, 'No image received.');
  const ext = sniff(req.file.buffer);
  if (!ext) throw new HttpError(400, 'That file is not a valid JPG, PNG or WEBP image.');
  const file = randName(ext);
  fs.writeFileSync(path.join(UP, file), req.file.buffer);
  return { file, url: '/uploads/' + file, name: clean(req.file.originalname, 80) };
}

/* ---------- static ---------- */
const staticOpts = { dotfiles: 'deny', index: false, maxAge: '7d', setHeaders: r => r.setHeader('Content-Disposition', 'inline') };
app.use('/uploads', express.static(UP, staticOpts));
app.use('/generated', express.static(GEN, staticOpts));
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

/* ---------- public API ---------- */
app.get('/api/catalog', (req, res) => {
  const mats = db.prepare('SELECT * FROM materials ORDER BY sort,id').all();
  res.json({
    categories: db.prepare('SELECT * FROM categories ORDER BY grp,sort,id').all(),
    materials: mats,
    labour: db.prepare('SELECT * FROM labour ORDER BY sort,id').all(),
    layouts: db.prepare('SELECT * FROM layouts WHERE available=1 ORDER BY sort,id').all(),
    styles: db.prepare('SELECT * FROM styles WHERE available=1 ORDER BY sort,id').all(),
    settings: getSettings(),
    ai: { enabled: !!process.env.GEMINI_API_KEY }
  });
});

app.post('/api/upload', limiter(40, 3600e3), upload.single('image'), wrap((req, res) => {
  res.json(saveUpload(req));
}));

/* Build the server-side selection object used for pricing and prompts */
function normalizeSelection(b) {
  b = b || {};
  const d = b.details || {};
  const nums = ['lengthFt', 'lengthIn', 'widthFt', 'widthIn', 'heightFt', 'heightIn', 'ceilFt', 'ceilIn', 'area', 'budget'];
  const details = {
    name: clean(d.name, 80), phone: clean(d.phone, 20), city: clean(d.city, 80),
    type: ['New Construction', 'Renovation', 'Replacement of Existing Kitchen'].includes(d.type) ? d.type : 'New Construction'
  };
  nums.forEach(k => { const v = Number(d[k]); details[k] = Number.isFinite(v) && v >= 0 && v < 1e9 ? v : 0; });
  const layout = db.prepare('SELECT * FROM layouts WHERE id=?').get(Number(b.layout)) || null;
  const st = b.style || {};
  const style = {
    id: Number(st.id) || null, upper: clean(st.upper, 9), upperName: clean(st.upperName, 40), lower: clean(st.lower, 9), lowerName: clean(st.lowerName, 40),
    finish: clean(st.finish, 30), wood: clean(st.wood, 40), marble: clean(st.marble, 40), handle: clean(st.handle, 60)
  };
  const mats = {};
  for (const [id, e] of Object.entries(b.materials || {})) {
    if (!/^\d+$/.test(id) || !e || typeof e !== 'object') continue;
    mats[id] = { brand: clean(e.brand, 60), brandCustom: clean(e.brandCustom, 60), model: clean(e.model, 80), color: clean(e.color, 40), size: clean(e.size, 40),
      finish: clean(e.finish, 40), qty: Number(e.qty) || 0, manual: !!e.manual, install: !!e.install,
      apply: Array.isArray(e.apply) ? e.apply.filter(k => Calc.APPLY[k]) : [] };
  }
  const lab = {};
  for (const [id, e] of Object.entries(b.labour || {})) if (/^\d+$/.test(id) && e && typeof e === 'object') lab[id] = { qty: Number(e.qty) || 0, manual: !!e.manual };
  const cm = (Array.isArray(b.customMaterials) ? b.customMaterials : []).slice(0, 30).map(c => ({ name: clean(c.name, 120), qty: Number(c.qty) || 1, price: Number(c.price) || 0, note: clean(c.note, 200) }));
  const cl = (Array.isArray(b.customLabour) ? b.customLabour : []).slice(0, 30).map(c => ({ name: clean(c.name, 120), qty: Number(c.qty) || 1, rate: Number(c.rate) || 0, unit: clean(c.unit, 20) }));
  const filesOf = a => (Array.isArray(a) ? a : []).map(x => (typeof x === 'string' ? x : x && x.file)).filter(f => typeof f === 'string' && FILE_RE.test(f));
  return {
    details, layout: layout ? layout.id : null, layoutCode: layout ? layout.code : '', layoutName: layout ? layout.name : '', layoutNote: clean(b.layoutNote, 500),
    style, materials: mats, labour: lab, customMaterials: cm, customLabour: cl, package: b.package,
    photos: filesOf(b.photos).slice(0, 3), refs: filesOf(b.refs).slice(0, 5), notes: clean(b.notes, 1000)
  };
}
function priceSelection(sel) {
  const mats = byId(db.prepare('SELECT * FROM materials').all());
  const labs = byId(db.prepare('SELECT * FROM labour').all());
  return Calc.compute(sel, mats, labs, getSettings());
}
const inr = n => '₹' + Math.round(n || 0).toLocaleString('en-IN');
const dimStr = d => `${d.lengthFt}'${d.lengthIn || 0}" x ${d.widthFt}'${d.widthIn || 0}"`;

/* ---------- Gemini image generation ---------- */
const genLimiter = limiter(Number(process.env.GEN_PER_IP_HOUR) || 8, 3600e3);
let daily = { day: '', n: 0 };
function dailyCap() {
  const day = new Date().toISOString().slice(0, 10);
  if (daily.day !== day) daily = { day, n: 0 };
  if (daily.n >= (Number(process.env.GEN_DAILY_CAP) || 300)) throw new HttpError(429, 'Our AI design studio has reached its daily limit. Please try again tomorrow or contact us directly.');
  daily.n++;
}

function geminiConfig() {
  const key = process.env.GEMINI_API_KEY || '';
  if (!key) throw new HttpError(503, 'AI image generation is not configured yet. Please contact the business.');
  let provider = (process.env.GEMINI_PROVIDER || 'auto').toLowerCase();
  if (provider === 'auto') provider = key.startsWith('AQ.') ? 'vertex' : 'studio';   // AI Studio keys start with "AIza", Vertex AI express keys with "AQ."
  const models = (process.env.GEMINI_MODELS || 'gemini-3.1-flash-image,gemini-3-pro-image,gemini-2.5-flash-image').split(',').map(s => s.trim()).filter(Boolean);
  return { key, provider, models };
}

async function callGemini(parts) {
  const { key, provider, models } = geminiConfig();
  const base = process.env.GEMINI_BASE_URL || (provider === 'vertex' ? 'https://aiplatform.googleapis.com/v1/publishers/google' : 'https://generativelanguage.googleapis.com/v1beta');
  let lastError = null;
  for (const model of models) {
    for (const withImageConfig of [true, false]) {
      const url = `${base}/models/${model}:generateContent` + (provider === 'vertex' ? `?key=${encodeURIComponent(key)}` : '');
      const headers = { 'Content-Type': 'application/json' };
      if (provider !== 'vertex') headers['x-goog-api-key'] = key;
      const generationConfig = { responseModalities: ['TEXT', 'IMAGE'] };
      if (withImageConfig) generationConfig.imageConfig = { aspectRatio: '3:2' };
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 150000);
      let r, body;
      try {
        r = await fetch(url, { method: 'POST', headers, signal: ctl.signal, body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig }) });
        body = await r.text();
      } catch (e) {
        clearTimeout(timer);
        console.error('[gemini] network error', model, e.name);
        throw new HttpError(504, e.name === 'AbortError' ? 'The AI took too long to respond. Please try again.' : 'Could not reach the AI service. Please try again.');
      }
      clearTimeout(timer);
      let json = null; try { json = JSON.parse(body); } catch { /* ignore */ }
      if (!r.ok) {
        const msg = (json && json.error && json.error.message) || body.slice(0, 300);
        console.error(`[gemini] ${model} -> HTTP ${r.status}: ${msg}`);
        lastError = { status: r.status, msg };
        if (r.status === 400 && withImageConfig && /image_?config|aspect/i.test(msg)) continue;   // retry same model without imageConfig
        if (r.status === 404 || (r.status === 400 && /not found|not supported|unsupported/i.test(msg))) break;   // try next model
        if (r.status === 429) throw new HttpError(429, 'The AI service is busy or its usage limit was reached. Please wait a minute and try again.');
        if (r.status === 401 || r.status === 403) throw new HttpError(502, 'The AI service rejected our credentials. The business owner needs to check the API key.');
        throw new HttpError(502, 'The AI service could not process this request. Please try again.');
      }
      const cand = json && json.candidates && json.candidates[0];
      if (json && json.promptFeedback && json.promptFeedback.blockReason) throw new HttpError(422, 'The AI declined this request. Try adjusting your notes or reference images.');
      const outParts = (cand && cand.content && cand.content.parts) || [];
      const img = outParts.map(p => p.inlineData || p.inline_data).find(Boolean);
      if (!img || !img.data) {
        const text = outParts.map(p => p.text).filter(Boolean).join(' ').slice(0, 200);
        console.error('[gemini] no image in response', cand && cand.finishReason, text);
        throw new HttpError(502, 'The AI did not return an image this time. Please try again.');
      }
      return { buffer: Buffer.from(img.data, 'base64'), mime: img.mimeType || img.mime_type || 'image/png', model };
    }
  }
  throw new HttpError(502, lastError && lastError.status === 404 ? 'No supported Gemini image model was found. Check GEMINI_MODELS in the server settings.' : 'The AI service could not process this request.');
}

const VIEWS = {
  main: 'MAIN VIEW: wide-angle eye-level photograph from the kitchen entrance showing the whole kitchen layout, camera height about 1.5 m.',
  alt: 'ALTERNATIVE VIEW: a different camera angle from the opposite corner at eye level, showing the same kitchen from another side.',
  closeup: 'CLOSE-UP VIEW: tight detail shot of the cabinet shutters, handles, countertop edge, backsplash tiles and under-cabinet lighting, shallow depth of field.'
};

function buildPrompt(sel, view, variation) {
  const d = sel.details, dims = Calc.dimsFrom(d), st = sel.style;
  const mats = byId(db.prepare('SELECT m.*, c.grp, c.name AS cat FROM materials m JOIN categories c ON c.id=m.category_id').all());
  const styleRow = st.id ? db.prepare('SELECT * FROM styles WHERE id=?').get(st.id) : null;
  const layout = sel.layout ? db.prepare('SELECT * FROM layouts WHERE id=?').get(sel.layout) : null;
  const ft = v => `${Math.floor(v)} ft ${Math.round((v - Math.floor(v)) * 12) % 12} in`;
  const picks = {};
  for (const [id, e] of Object.entries(sel.materials)) {
    const m = mats[id]; if (!m) continue;
    const b = Calc.brandOf(e);
    const txt = [m.name, b && `brand ${b}`, e.color && `colour ${e.color}`, e.finish && `${e.finish} finish`, e.size && e.size, e.model && `model ${e.model}`].filter(Boolean).join(', ');
    (picks[m.grp] = picks[m.grp] || []).push(txt);
  }
  const L = (g, n = 10) => (picks[g] || []).slice(0, n).join('; ') || 'not specified (choose tasteful defaults)';
  const parts = [
    'Create ONE photorealistic, high-resolution 3D architectural visualization (V-Ray / Corona render quality) of a completed, professionally designed Indian residential modular kitchen interior.',
    VIEWS[view] || VIEWS.main,
    'FOLLOW THIS SPECIFICATION EXACTLY:',
    `- Layout: ${layout ? layout.name + ' – ' + layout.description : 'as described by the customer'}${sel.layoutNote ? '. Customer layout notes: ' + sel.layoutNote : ''}.`,
    `- Room size: ${ft(dims.L)} long x ${ft(dims.W)} wide, ${ft(dims.H || 10)} wall height. Keep correct, realistic cabinet proportions for this room size (base cabinets 2 ft deep and about 34 in high, wall cabinets about 12 in deep).`,
    `- Design style: ${styleRow ? styleRow.name + ' – ' + styleRow.description : 'modern'}.`,
    `- Upper / wall cabinets: ${st.upperName || 'neutral'} ${st.upper ? '(' + st.upper + ')' : ''}. Lower / base cabinets: ${st.lowerName || 'neutral'} ${st.lower ? '(' + st.lower + ')' : ''}. Shutter finish: ${st.finish || 'matte'}.`,
    `- Wood texture accent: ${st.wood && st.wood !== 'None' ? st.wood : 'none'}. Marble / stone texture: ${st.marble && st.marble !== 'None' ? st.marble : 'as per countertop below'}. Handle design: ${st.handle || 'modern'}.`,
    `- Carcass / structure materials: ${L('A', 4)}.`,
    `- Shutter and finishing materials: ${L('B', 6)}.`,
    `- Hardware and accessories visible (pull-outs, baskets, handles, skirting): ${L('C', 8)}.`,
    `- Countertop, backsplash and floor: ${L('D', 6)}.`,
    `- Sink and faucet: ${L('E', 3)}.`,
    `- Appliances and lighting: ${L('F', 10)}.`,
    `- Other: ${L('G', 5)}.`,
    sel.notes ? `- Customer notes: ${sel.notes}` : '',
    'REQUIREMENTS: realistic materials and textures, physically accurate lighting (soft daylight from a window plus warm LED under-cabinet lighting), tidy and uncluttered styling with a few tasteful props, correct perspective. Colours must match the specification precisely. Typical Indian home setting. Do NOT include people, text, logos, watermarks or price tags.',
    variation ? `Create a fresh variation of the composition (variation #${variation}) while keeping every specified material and colour.` : ''
  ].filter(Boolean);
  return parts.join('\n');
}

app.post('/api/generate', genLimiter, wrap(async (req, res) => {
  geminiConfig();                                                       // fail fast if not configured
  const b = req.body || {};
  const view = ['main', 'alt', 'closeup'].includes(b.view) ? b.view : 'main';
  const sel = normalizeSelection(b.selection);
  if (!sel.layout) throw new HttpError(400, 'Please choose a kitchen layout first.');
  const d = sel.details;
  if (!(d.lengthFt || d.lengthIn) || !(d.widthFt || d.widthIn)) throw new HttpError(400, 'Please enter the kitchen length and width first.');

  const parts = [];
  const intro = [];
  const addImg = (dir, file, label) => {
    const p = path.join(dir, file); if (!fs.existsSync(p)) return;
    const buf = fs.readFileSync(p); if (buf.length > 6.5 * 1024 * 1024) return;
    parts.push({ inlineData: { mimeType: MIME[path.extname(file).slice(1)], data: buf.toString('base64') } });
    intro.push(`Image ${parts.length}: ${label}`);
  };
  if (b.baseImage && FILE_RE.test(b.baseImage) && view !== 'main') addImg(GEN, b.baseImage, 'the already-generated MAIN VIEW of this exact kitchen. Keep the identical design, colours, materials and layout; only change the camera as requested.');
  sel.photos.slice(0, 1).forEach(f => addImg(UP, f, "the customer's ACTUAL kitchen photograph. Preserve the room's real architecture (walls, windows, doors, ceiling, proportions) and redesign it with the specification below."));
  sel.refs.slice(0, 2).forEach(f => addImg(UP, f, 'a REFERENCE design the customer likes. Take inspiration from its look and feel, but follow the specification below for materials and colours.'));

  dailyCap();
  const prompt = (intro.length ? 'INPUT IMAGES:\n' + intro.join('\n') + '\n\n' : '') + buildPrompt(sel, view, Number(b.variation) || 0);
  parts.push({ text: prompt });
  const out = await callGemini(parts);
  const ext = EXT[out.mime] || 'png';
  const file = randName(ext);
  fs.writeFileSync(path.join(GEN, file), out.buffer);
  res.json({ file, url: '/generated/' + file, view, model: out.model });
}));

/* ---------- leads ---------- */
function summaryLines(calc, cats) {
  const catMap = byId(cats);
  return {
    materials: calc.matLines.map(l => ({ section: l.custom ? 'Custom' : (catMap[l.cat] || {}).name || '', ...l })),
    labour: calc.labLines
  };
}
function waText(lead, sel, calc, baseUrl, imgs) {
  const d = sel.details, s = sel.style;
  const keyMats = calc.matLines.filter(l => !l.custom).slice(0, 10).map(l => l.name + (l.brand ? ` (${l.brand})` : ''));
  const lines = [
    `*New Kitchen Enquiry* – Ref ${lead.ref}`,
    `Name: ${d.name}`, `Mobile: ${d.phone}`, `City: ${d.city}`,
    `Kitchen: ${d.type} | ${dimStr(d)} ft | ${sel.layoutName}`,
    `Style: ${(db.prepare('SELECT name FROM styles WHERE id=?').get(s.id) || {}).name || '-'} | Upper: ${s.upperName || '-'} | Lower: ${s.lowerName || '-'} | ${s.finish || ''}`,
    `Package: ${{ labour: 'Labour only', material_labour: 'Material + Labour', turnkey: 'Complete Turnkey' }[calc.package]}`,
    keyMats.length ? `Key materials: ${keyMats.join(', ')}` : '',
    d.budget ? `My budget: ${inr(d.budget)}` : '',
    `Estimated cost: ${inr(calc.total)} (indicative)`,
    imgs.length ? `AI design: ${baseUrl}${imgs[0].url}` : '',
    sel.notes ? `Notes: ${sel.notes}` : ''
  ].filter(Boolean);
  return lines.join('\n').slice(0, 1800);
}

app.post('/api/leads', limiter(10, 3600e3), wrap(async (req, res) => {
  const b = req.body || {};
  if (b.confirm !== true) throw new HttpError(400, 'Please confirm that you have reviewed your kitchen design.');
  const sel = normalizeSelection(b);
  const d = sel.details;
  const errs = [];
  if (d.name.length < 2) errs.push('name');
  if (!/^(\+91|91|0)?[6-9]\d{9}$/.test(d.phone.replace(/[\s-]/g, ''))) errs.push('a valid 10-digit Indian mobile number');
  if (d.city.length < 2) errs.push('city');
  if (!sel.layout) errs.push('kitchen layout');
  if (!((d.lengthFt || d.lengthIn) && (d.widthFt || d.widthIn))) errs.push('kitchen length and width');
  if (errs.length) throw new HttpError(400, 'Please provide: ' + errs.join(', ') + '.');

  const calc = priceSelection(sel);
  const gens = (Array.isArray(b.images) ? b.images : []).map(x => (x && x.file) || x).filter(f => typeof f === 'string' && FILE_RE.test(f) && fs.existsSync(path.join(GEN, f))).slice(0, 6)
    .map(f => ({ file: f, url: '/generated/' + f }));
  const files = a => a.map(f => ({ file: f, url: '/uploads/' + f })).filter(x => fs.existsSync(path.join(UP, x.file)));
  const ref = 'KD-' + Date.now().toString(36).toUpperCase().slice(-6) + crypto.randomBytes(1).toString('hex').toUpperCase();
  const data = { selection: sel, calc: { ...calc, matLines: undefined, labLines: undefined }, summary: summaryLines(calc, db.prepare('SELECT * FROM categories').all()),
    images: gens, photos: files(sel.photos), refs: files(sel.refs) };
  const info = db.prepare('INSERT INTO leads(ref,name,phone,city,kitchen_type,budget,total,notes,data) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(ref, d.name, d.phone, d.city, d.type, d.budget || 0, calc.total, sel.notes, JSON.stringify(data));
  const baseUrl = (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const text = waText({ ref }, sel, calc, baseUrl, gens);
  const wa = String(getSettings().whatsapp_number || '917082465338').replace(/\D/g, '');
  res.json({ id: info.lastInsertRowid, ref, total: calc.total, whatsappUrl: `https://wa.me/${wa}?text=${encodeURIComponent(text)}` });
}));

/* ---------- admin auth ---------- */
const SECRET_FILE = path.join(DATA_DIR, '.session_secret');
let SECRET = process.env.SESSION_SECRET;
if (!SECRET) { if (!fs.existsSync(SECRET_FILE)) fs.writeFileSync(SECRET_FILE, crypto.randomBytes(32).toString('hex'), { mode: 0o600 }); SECRET = fs.readFileSync(SECRET_FILE, 'utf8'); }
const sign = s => crypto.createHmac('sha256', SECRET).update(s).digest('hex');
const safeEq = (a, b) => { const A = Buffer.from(String(a)), B = Buffer.from(String(b)); return A.length === B.length && crypto.timingSafeEqual(A, B); };
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(x => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
const isAdmin = req => {
  const t = cookies(req).kd_admin; if (!t) return false;
  const [exp, sig] = t.split('.'); return !!sig && Number(exp) > Date.now() && safeEq(sig, sign(exp));
};
const requireAdmin = (req, res, next) => isAdmin(req) ? next() : res.status(401).json({ error: 'Please sign in.' });

app.post('/api/admin/login', limiter(10, 15 * 60e3), (req, res) => {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) return res.status(503).json({ error: 'ADMIN_PASSWORD is not set on the server.' });
  if (!safeEq(sign(String((req.body || {}).password || '')), sign(pw))) return res.status(401).json({ error: 'Incorrect password.' });
  const exp = String(Date.now() + 12 * 3600e3);
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `kd_admin=${exp}.${sign(exp)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${12 * 3600}${secure}`);
  res.json({ ok: true });
});
app.post('/api/admin/logout', (req, res) => { res.setHeader('Set-Cookie', 'kd_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'); res.json({ ok: true }); });
app.get('/api/admin/me', (req, res) => res.json({ admin: isAdmin(req) }));

/* ---------- admin CRUD ---------- */
const ENT = {
  categories: { table: 'categories', cols: ['grp', 'name', 'sort'], num: ['sort'] },
  materials: { table: 'materials', cols: ['category_id', 'name', 'description', 'recommend', 'brands', 'colors', 'sizes', 'finishes', 'price', 'unit', 'basis', 'def_qty', 'head', 'image', 'available', 'has_apply', 'sort'],
    num: ['category_id', 'price', 'def_qty', 'available', 'has_apply', 'sort'] },
  labour: { table: 'labour', cols: ['name', 'description', 'unit', 'rate', 'basis', 'def_qty', 'kind', 'available', 'sort'], num: ['rate', 'def_qty', 'available', 'sort'] },
  layouts: { table: 'layouts', cols: ['code', 'name', 'description', 'image', 'available', 'sort'], num: ['available', 'sort'] },
  styles: { table: 'styles', cols: ['name', 'description', 'image', 'available', 'sort'], num: ['available', 'sort'] }
};
function pickRow(ent, body, partial) {
  const row = {};
  for (const c of ent.cols) {
    if (body[c] === undefined) { if (partial) continue; else continue; }
    if (ent.num.includes(c)) { const v = Number(body[c]); if (!Number.isFinite(v)) throw new HttpError(400, `${c} must be a number.`); row[c] = v; }
    else row[c] = clean(body[c], c === 'description' ? 600 : 300);
  }
  if (row.image && !/^\/uploads\/[a-f0-9]{24}\.(png|jpg|webp)$/.test(row.image)) row.image = '';
  return row;
}
app.use('/api/admin', (req, res, next) => (req.path === '/login' || req.path === '/logout' || req.path === '/me') ? next() : requireAdmin(req, res, next));

app.get('/api/admin/settings', (req, res) => res.json(getSettings()));
app.put('/api/admin/settings', (req, res) => {
  const up = db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  db.transaction(() => { for (const [k, v] of Object.entries(req.body || {})) if (/^[a-z_]{2,40}$/.test(k)) up.run(k, clean(v, 600)); })();
  res.json(getSettings());
});
app.post('/api/admin/upload', upload.single('image'), wrap((req, res) => res.json(saveUpload(req))));

app.post('/api/admin/ai-test', wrap(async (req, res) => {
  const cfg = geminiConfig();
  const out = await callGemini([{ text: 'Generate a simple photo of a white modular kitchen cabinet with a wooden countertop.' }]);
  res.json({ ok: true, provider: cfg.provider, model: out.model, bytes: out.buffer.length });
}));

/* Leads */
app.get('/api/admin/leads', (req, res) => {
  res.json(db.prepare('SELECT id,ref,created_at,name,phone,city,kitchen_type,budget,total,status FROM leads ORDER BY id DESC LIMIT 1000').all());
});
const leadOr404 = id => { const l = db.prepare('SELECT * FROM leads WHERE id=?').get(Number(id)); if (!l) throw new HttpError(404, 'Enquiry not found.'); l.data = JSON.parse(l.data || '{}'); return l; };
app.get('/api/admin/leads/export.csv', (req, res) => {
  const esc = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const head = ['Ref', 'Date', 'Name', 'Phone', 'City', 'Kitchen Type', 'Dimensions', 'Layout', 'Budget', 'Estimated Total', 'Package', 'Status', 'Materials', 'Labour', 'Notes', 'Design Images'];
  const rows = db.prepare('SELECT * FROM leads ORDER BY id DESC').all().map(l => {
    const dt = JSON.parse(l.data || '{}'), sel = dt.selection || {}, sm = dt.summary || { materials: [], labour: [] };
    const base = (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    return [l.ref, l.created_at, l.name, l.phone, l.city, l.kitchen_type, sel.details ? dimStr(sel.details) : '', sel.layoutName, l.budget, l.total, (dt.calc || {}).package, l.status,
      sm.materials.map(m => `${m.name}${m.brand ? ' [' + m.brand + ']' : ''} x${m.qty} ${m.unit}`).join('; '),
      sm.labour.map(m => `${m.name} x${m.qty} ${m.unit}`).join('; '), l.notes, (dt.images || []).map(i => base + i.url).join(' ')];
  });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="kitchen-leads.csv"');
  res.send('\ufeff' + [head, ...rows].map(r => r.map(esc).join(',')).join('\r\n'));
});
app.get('/api/admin/leads/:id', (req, res) => res.json(leadOr404(req.params.id)));
app.get('/api/admin/leads/:id/requirements.txt', (req, res) => {
  const l = leadOr404(req.params.id), s = l.data.selection || {}, c = l.data.calc || {}, sm = l.data.summary || { materials: [], labour: [] };
  const t = [`KITCHEN REQUIREMENTS – ${l.ref}`, `Date: ${l.created_at}`, '', `Customer: ${l.name}`, `Mobile: ${l.phone}`, `City: ${l.city}`, `Type: ${l.kitchen_type}`,
    `Dimensions: ${s.details ? dimStr(s.details) : '-'} ft`, `Layout: ${s.layoutName}`, `Colours: Upper ${s.style && s.style.upperName} / Lower ${s.style && s.style.lowerName} / ${s.style && s.style.finish}`,
    `Handle: ${s.style && s.style.handle}`, `Customer budget: ${inr(l.budget)}`, '', 'MATERIALS',
    ...sm.materials.map(m => `- ${m.name}${m.brand ? ' [' + m.brand + ']' : ''}${m.model ? ' ' + m.model : ''}${m.color ? ', ' + m.color : ''}${m.size ? ', ' + m.size : ''}: ${m.qty} ${m.unit} x ${inr(m.price)} = ${inr(m.total)}`),
    '', 'LABOUR', ...sm.labour.map(m => `- ${m.name}: ${m.qty} ${m.unit} x ${inr(m.rate)} = ${inr(m.total)}`), '',
    `Material: ${inr(c.materialTotal)}`, `Labour: ${inr(c.labour)}`, `Transport / installation / other: ${inr(c.additional)}`, `GST (${c.gstPct}%): ${inr(c.gst)}`, `GRAND TOTAL (indicative): ${inr(c.total)}`, '',
    `Notes: ${l.notes || '-'}`].join('\n');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${l.ref}-requirements.txt"`);
  res.send(t);
});
app.patch('/api/admin/leads/:id', (req, res) => {
  const l = leadOr404(req.params.id);
  const status = ['new', 'contacted', 'quoted', 'won', 'lost'].includes(req.body.status) ? req.body.status : l.status;
  db.prepare('UPDATE leads SET status=?, admin_notes=? WHERE id=?').run(status, clean(req.body.admin_notes ?? l.admin_notes, 1000), l.id);
  res.json({ ok: true });
});
app.delete('/api/admin/leads/:id', (req, res) => { db.prepare('DELETE FROM leads WHERE id=?').run(Number(req.params.id)); res.json({ ok: true }); });

/* Generic entities */
app.get('/api/admin/:entity', (req, res, next) => {
  const ent = ENT[req.params.entity]; if (!ent) return next();
  res.json(db.prepare(`SELECT * FROM ${ent.table} ORDER BY ${ent.table === 'categories' ? 'grp,' : ''}sort,id`).all());
});
app.post('/api/admin/:entity', (req, res, next) => {
  const ent = ENT[req.params.entity]; if (!ent) return next();
  const row = pickRow(ent, req.body || {}, false);
  if (!row.name && ent.cols.includes('name')) throw new HttpError(400, 'Name is required.');
  const keys = Object.keys(row);
  const info = db.prepare(`INSERT INTO ${ent.table}(${keys.join(',')}) VALUES(${keys.map(k => '@' + k).join(',')})`).run(row);
  res.json({ id: info.lastInsertRowid });
});
app.put('/api/admin/:entity/:id', (req, res, next) => {
  const ent = ENT[req.params.entity]; if (!ent) return next();
  const row = pickRow(ent, req.body || {}, true); const keys = Object.keys(row);
  if (!keys.length) throw new HttpError(400, 'Nothing to update.');
  row.id = Number(req.params.id);
  db.prepare(`UPDATE ${ent.table} SET ${keys.map(k => `${k}=@${k}`).join(',')} WHERE id=@id`).run(row);
  res.json({ ok: true });
});
app.delete('/api/admin/:entity/:id', (req, res, next) => {
  const ent = ENT[req.params.entity]; if (!ent) return next();
  const id = Number(req.params.id);
  if (ent.table === 'categories' && db.prepare('SELECT COUNT(*) c FROM materials WHERE category_id=?').get(id).c) throw new HttpError(400, 'Delete or move the materials in this category first.');
  db.prepare(`DELETE FROM ${ent.table} WHERE id=?`).run(id);
  res.json({ ok: true });
});

/* ---------- errors ---------- */
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
app.use((err, req, res, next) => {   // eslint-disable-line
  if (err instanceof multer.MulterError) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Image is too large (max 6 MB).' : 'Upload failed.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large.' });
  if (!(err instanceof HttpError)) console.error(err);
  res.status(err.status || 500).json({ error: err instanceof HttpError ? err.message : 'Something went wrong. Please try again.' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`AI Kitchen Designer running on http://localhost:${PORT}`);
    console.log(`  Admin: http://localhost:${PORT}/admin.html ${process.env.ADMIN_PASSWORD ? '' : '(ADMIN_PASSWORD not set – admin login disabled)'}`);
    console.log(`  AI:    ${process.env.GEMINI_API_KEY ? 'Gemini key loaded' : 'GEMINI_API_KEY missing – image generation disabled'}`);
  });
}
module.exports = app;
