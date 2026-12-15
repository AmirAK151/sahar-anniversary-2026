
const $ = (id) => document.getElementById(id);

function getDeviceId() {
  let id = localStorage.getItem('sahar_device_id');

  if (!id) {
    id = crypto.randomUUID().replaceAll('-', '');
    localStorage.setItem('sahar_device_id', id);
  }

  return id;
}

const DEVICE_ID = getDeviceId();

let state = {
  points: 0,
  pending: false,
  spun: false,
  lastResult: null
};

const fa = (n) => new Intl.NumberFormat('fa-IR').format(n);

async function api(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'X-Device-Id': DEVICE_ID,
    ...(options.headers || {})
  };

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || 'مشکلی پیش اومد. دوباره تلاش کن.');
  }

  return data;
}

function render() {
  $('points').textContent = fa(state.points);
  $('progress').style.width = `${Math.min(100, state.points)}%`;

  $('progress-label').textContent = state.spun
    ? 'گردونه‌ی این ماهگرد چرخیده.'
    : state.pending
      ? 'امتیازت در انتظار تأییده.'
      : state.points >= 100
        ? 'گردونه آماده‌ی چرخیدنه!'
        : `از ${fa(100)} امتیاز تا باز شدن گردونه`;

  $('spin').disabled = state.pending || state.spun;

  $('spin').textContent = state.spun
    ? 'گردونه چرخیده'
    : 'چرخوندن گردونه';

  $('wheel-note').textContent = state.pending
    ? 'چه بوسه‌ی قشنگی! حالا باید منتظر تأیید امتیازت بمونی...'
    : state.spun
      ? 'انتخاب این ماهگرد ثبت شد.'
      : state.points >= 100
        ? 'همه‌چیز آماده‌ست؛ شانس با توئه.'
        : 'برای شروع، باید ۱۰۰ امتیاز عشق جمع بشه.';

  if (state.lastResult) {
    $('wheel-result').textContent =
      `انتخاب گردونه: ${state.lastResult}؛ حالا با هم برای خریدش برنامه‌ریزی کنین.`;
  }
}

async function refresh() {
  try {
    state = await api('/api/state');
    render();
  } catch (e) {
    console.error(e);
  }
}

$('spin').addEventListener('click', async () => {
  if (state.points < 100) {
    $('kiss-modal').hidden = false;
    return;
  }

  if (state.spun || state.pending) return;

  $('spin').disabled = true;
  $('wheel-result').textContent = 'گردونه در حال چرخیدنه...';

  try {
    const result = await api('/api/spin', {
      method: 'POST',
      body: '{}'
    });

    const map = {
      'کیف': 0,
      'ساعت': 1,
      'کفش': 2,
      'لباس': 3
    };

    const target = 360 * 6 + (360 - map[result.result] * 90 - 45);

    $('wheel').style.transform = `rotate(${target}deg)`;

    state = await api('/api/state');

    setTimeout(() => {
      $('wheel-result').textContent =
        `نتیجه: ${result.result} ♥ حالا با هم برای خریدش برنامه‌ریزی کنین.`;
      render();
    }, 4550);

  } catch (e) {
    $('wheel-result').textContent = e.message;
    $('spin').disabled = false;
  }
});

$('kiss-done').addEventListener('click', async () => {
  $('kiss-done').disabled = true;

  try {
    await api('/api/kiss-request', {
      method: 'POST',
      body: '{}'
    });

    $('kiss-modal').hidden = true;
    state = await api('/api/state');
    render();

  } catch (e) {
    alert(e.message);
  } finally {
    $('kiss-done').disabled = false;
  }
});

$('close-modal').addEventListener('click', () => {
  $('kiss-modal').hidden = true;
});

$('kiss-modal').addEventListener('click', (e) => {
  if (e.target === $('kiss-modal')) {
    $('kiss-modal').hidden = true;
  }
});

$('open-letter').addEventListener('click', () => {
  const letter = $('letter');
  letter.hidden = !letter.hidden;

  $('open-letter').textContent = letter.hidden
    ? 'باز کردن نامه'
    : 'بستن نامه';
});

refresh();
