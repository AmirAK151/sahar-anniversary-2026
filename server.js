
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

const DATA_DIR = process.env.DATA_DIR || path.join('/tmp', 'sahar-data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const STATE_FILE = path.join(DATA_DIR, 'states.json');

const DEFAULT_STATE = {
  points: 0,
  pending: false,
  lastResult: null,
  spun: false
};

function readStates() {
  try {
    const data = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch {}
  return {};
}

const states = readStates();

function saveStates() {
  fs.writeFileSync(STATE_FILE, JSON.stringify(states, null, 2));
}

function getDeviceId(req) {
  const id = String(req.get('X-Device-Id') || '');
  if (!/^[a-zA-Z0-9_-]{16,80}$/.test(id)) return null;
  return id;
}

function getState(id) {
  if (!states[id]) states[id] = { ...DEFAULT_STATE };
  return states[id];
}

app.use(express.json({ limit: '30kb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

function sign(value) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(value).digest('hex');
}

function isAdmin(req) {
  const raw = req.cookies.vws_admin || '';
  const [value, signature] = raw.split('.');
  const expected = sign('admin');

  return value === 'admin' &&
    typeof signature === 'string' &&
    signature.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

function adminOnly(req, res, next) {
  if (!isAdmin(req)) {
    return res.status(401).json({ error: 'ابتدا وارد پنل مدیریت شو.' });
  }
  next();
}

app.get('/api/state', (req, res) => {
  const id = getDeviceId(req);
  if (!id) return res.status(400).json({ error: 'شناسه دستگاه معتبر نیست.' });
  res.json(getState(id));
});

app.post('/api/kiss-request', (req, res) => {
  const id = getDeviceId(req);
  if (!id) return res.status(400).json({ error: 'شناسه دستگاه معتبر نیست.' });

  const state = getState(id);

  if (state.pending) {
    return res.status(409).json({ error: 'امتیازت هنوز در انتظار تأییده.' });
  }

  if (state.points >= 100 || state.spun) {
    return res.status(409).json({ error: 'این مرحله قبلاً باز شده.' });
  }

  state.pending = true;
  saveStates();
  res.json({ ok: true, pending: true });
});

app.post('/api/admin/login', (req, res) => {
  const password = String(req.body?.password || '');
  const a = Buffer.from(password);
  const b = Buffer.from(ADMIN_PASSWORD);

  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({ error: 'رمز عبور درست نیست.' });
  }

  const value = 'admin';
  res.cookie('vws_admin', `${value}.${sign(value)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 8 * 60 * 60 * 1000
  });

  res.json({ ok: true });
});

app.post('/api/admin/logout', adminOnly, (req, res) => {
  res.clearCookie('vws_admin');
  res.json({ ok: true });
});

app.get('/api/admin/state', adminOnly, (req, res) => {
  const devices = Object.entries(states).map(([id, state]) => ({
    deviceId: id,
    points: state.points,
    pending: state.pending,
    spun: state.spun,
    lastResult: state.lastResult
  }));

  res.json({ devices });
});

app.post('/api/admin/approve', adminOnly, (req, res) => {
  const id = String(req.body?.deviceId || '');

  if (!states[id] || !states[id].pending) {
    return res.status(409).json({ error: 'درخواستی برای این دستگاه وجود ندارد.' });
  }

  states[id].points += 100;
  states[id].pending = false;
  saveStates();
  res.json({ ok: true, deviceId: id, points: states[id].points });
});

app.post('/api/admin/reject', adminOnly, (req, res) => {
  const id = String(req.body?.deviceId || '');

  if (!states[id] || !states[id].pending) {
    return res.status(409).json({ error: 'درخواستی برای این دستگاه وجود ندارد.' });
  }

  states[id].pending = false;
  saveStates();
  res.json({ ok: true });
});

app.post('/api/spin', (req, res) => {
  const id = getDeviceId(req);
  if (!id) return res.status(400).json({ error: 'شناسه دستگاه معتبر نیست.' });

  const state = getState(id);

  if (state.points < 100) {
    return res.status(403).json({ error: 'برای باز شدن گردونه، ۱۰۰ امتیاز عشق لازمه.' });
  }

  if (state.spun) {
    return res.status(409).json({ error: 'گردونه‌ی این ماهگرد قبلاً چرخیده.' });
  }

  const prizes = ['کیف', 'ساعت', 'کفش', 'لباس'];
  const index = crypto.randomInt(0, prizes.length);

  state.points -= 100;
  state.spun = true;
  state.lastResult = prizes[index];

  saveStates();
  res.json({ result: state.lastResult, points: state.points, spun: true });
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Anniversary site listening on ${PORT}`);
});
