const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET;
if (!ADMIN_PASSWORD || !SESSION_SECRET) {
  console.error('Set ADMIN_PASSWORD and SESSION_SECRET environment variables.');
  process.exit(1);
}
const DATA_DIR = process.env.DATA_DIR || (process.env.RENDER ? '/data' : path.join(__dirname, 'data'));
fs.mkdirSync(DATA_DIR, { recursive: true });
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const DEFAULT_STATE = { points: 0, pending: false, lastResult: null, spun: false };
function readState() {
  try { return { ...DEFAULT_STATE, ...JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) }; }
  catch { return { ...DEFAULT_STATE }; }
}
let state = readState();
function saveState() { fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2)); }
app.use(express.json({ limit: '30kb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

function sign(value) { return crypto.createHmac('sha256', SESSION_SECRET).update(value).digest('hex'); }
function isAdmin(req) {
  const raw = req.cookies.vws_admin || '';
  const [value, signature] = raw.split('.');
  const expected = sign('admin');
  return value === 'admin' && typeof signature === 'string' && signature.length === expected.length && crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}
function adminOnly(req, res, next) { if (!isAdmin(req)) return res.status(401).json({ error: 'ابتدا وارد پنل مدیریت شو.' }); next(); }

app.get('/api/state', (req, res) => res.json({ points: state.points, pending: state.pending, spun: state.spun, lastResult: state.lastResult }));
app.post('/api/kiss-request', (req, res) => {
  if (state.pending) return res.status(409).json({ error: 'امتیازت هنوز در انتظار تأییده.' });
  if (state.points >= 100 || state.spun) return res.status(409).json({ error: 'این مرحله قبلاً باز شده.' });
  state.pending = true; saveState();
  res.json({ ok: true, pending: true });
});
app.post('/api/admin/login', (req, res) => {
  const password = String(req.body?.password || '');
  const a = Buffer.from(password), b = Buffer.from(ADMIN_PASSWORD);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(403).json({ error: 'رمز عبور درست نیست.' });
  const value = 'admin';
  res.cookie('vws_admin', `${value}.${sign(value)}`, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', maxAge: 8 *  60 * 60 * 1000 });
  res.json({ ok: true });
});
app.post('/api/admin/logout', adminOnly, (req, res) => { res.clearCookie('vws_admin'); res.json({ ok: true }); });
app.get('/api/admin/state', adminOnly, (req, res) => res.json(state));
app.post('/api/admin/approve', adminOnly, (req, res) => {
  if (!state.pending) return res.status(409).json({ error: 'درخواستی برای تأیید وجود ندارد.' });
  state.points += 100; state.pending = false; saveState(); res.json(state);
});
app.post('/api/admin/reject', adminOnly, (req, res) => {
  if (!state.pending) return res.status(409).json({ error: 'درخواستی برای رد کردن وجود ندارد.' });
  state.pending = false; saveState(); res.json(state);
});
app.post('/api/spin', (req, res) => {
  if (state.points < 100) return res.status(403).json({ error: 'برای باز شدن گردونه، ۱۰۰ امتیاز عشق لازمه.' });
  if (state.spun) return res.status(409).json({ error: 'گردونه‌ی این ماهگرد قبلاً چرخیده.' });
  const prizes = ['کیف', 'ساعت', 'کفش', 'لباس'];
  const index = crypto.randomInt(0, prizes.length);
  state.points -= 100; state.spun = true; state.lastResult = prizes[index]; saveState();
  res.json({ result: state.lastResult, points: state.points, spun: true });
});
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.listen(PORT, () => console.log(`Anniversary site listening on ${PORT}`));
