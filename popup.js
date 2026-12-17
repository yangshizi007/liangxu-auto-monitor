
// Cloudflare会拦扩展后台的直接请求，所以借量序网页标签页同源发请求
async function pageFetch(url, options) {
  const tabs = await chrome.tabs.query({ url: 'https://agy.bykey.ai/*' });
  if (!tabs.length) {
    await chrome.tabs.create({ url: 'https://agy.bykey.ai/' });
    throw new Error('已打开量序网页，先在网页登录并过验证，再回来点一次');
  }
  const results = await chrome.scripting.executeScript({
    target: { tabId: tabs[0].id },
    world: 'MAIN',
    args: [url, options || {}],
    func: async (u, o) => {
      const res = await fetch(u, { ...o, credentials: 'include', cache: 'no-store' });
      return { status: res.status, ok: res.ok, text: await res.text() };
    }
  });
  const r = results && results[0] && results[0].result;
  if (!r) throw new Error('量序网页没有响应，刷新量序页面后再试');
  return { status: r.status, ok: r.ok, text: async () => r.text, json: async () => JSON.parse(r.text) };
}

const $ = id => document.getElementById(id);
const statusEl = $('status'), keyEl = $('barkKey'), tokenEl = $('apiToken'),
      queueEl = $('queueText'), autoEl = $('autoSubmit'), minGapEl = $('minGap'),
      toggleEl = $('toggle'), logEl = $('log');

function parseQueue(text) {
  text = text.trim();
  if (!text) return [];
  let items = [];
  try {
    const parsed = JSON.parse(text);
    items = Array.isArray(parsed) ? parsed : [parsed];
  } catch (e) {
    items = text.split(/\n+/).map(line => line.trim()).filter(Boolean).map(line => JSON.parse(line));
  }
  const seen = new Set();
  return items.filter(a => {
    if (!a || typeof a.email !== 'string' || typeof a.refresh_token !== 'string') return false;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.email) || !a.refresh_token.trim()) return false;
    if (seen.has(a.email)) return false;
    seen.add(a.email);
    return true;
  }).map(a => ({ email: a.email, refresh_token: a.refresh_token.trim() }));
}

async function saveSettings() {
  await chrome.storage.local.set({
    barkKey: keyEl.value.trim(),
    autoSubmit: autoEl.checked,
    minGap: Math.max(1, Number(minGapEl.value) || 1),
    barkEnabled: $('barkEnabled').checked,
    intervalSec: Number($('intervalSec').value) || 5,
    selectedStations: [...document.querySelectorAll('#stations input:checked')].map(el => el.value)
  });
  await chrome.storage.session.set({ apiToken: tokenEl.value.trim() });
}

async function refresh() {
  const s = await chrome.storage.local.get(['barkKey', 'enabled', 'status', 'autoSubmit', 'minGap', 'log', 'barkEnabled', 'intervalSec', 'selectedStations']);
  const ses = await chrome.storage.session.get(['apiToken', 'queue']);
  if (document.activeElement !== keyEl) keyEl.value = s.barkKey || '';
  if (document.activeElement !== tokenEl) tokenEl.value = ses.apiToken || '';
  if (document.activeElement !== autoEl) autoEl.checked = s.autoSubmit === true;
  if (document.activeElement !== minGapEl) minGapEl.value = s.minGap || 1;
  toggleEl.textContent = s.enabled ? '停止监测' : '开始监测';
  if (document.activeElement !== $('barkEnabled')) $('barkEnabled').checked = s.barkEnabled !== false;
  if (document.activeElement !== $('intervalSec')) $('intervalSec').value = String(s.intervalSec || 5);
  const chans = (s.status && s.status.channels) || [];
  const box = $('stations');
  const sig = chans.map(c => c.name).join('|');
  if (box.dataset.sig !== sig) {
    box.dataset.sig = sig;
    box.innerHTML = chans.length ? '' : '<span style="font-size:12px;color:#9aa0a6">开始监测后自动列出全部站点</span>';
    for (const c of chans) {
      const lab = document.createElement('label');
      lab.style.cssText = 'display:flex;align-items:center;gap:6px;margin:0;padding:7px 11px;border:1px solid #e5e6eb;border-radius:999px;font-size:13px;color:#3c4043;cursor:pointer';
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.value = c.name;
      cb.checked = (s.selectedStations || []).includes(c.name);
      cb.style.cssText = 'width:16px;height:16px;accent-color:#e86610;margin:0';
      cb.addEventListener('change', saveSettings);
      lab.append(cb, document.createTextNode(c.name));
      box.append(lab);
    }
  }
  const st = s.status;
  statusEl.textContent = st
    ? st.text + '（' + new Date(st.at).toLocaleTimeString('zh-CN', { hour12: false }) + '）'
    : '还没开始监测';
  statusEl.className = st && st.state === 'open' ? 'open' : st && st.state === 'full' ? 'full' : '';
  const q = ses.queue || [];
  const hist = (await chrome.storage.local.get(['history'])).history || [];
  const records = (await chrome.storage.local.get(['submitRecords'])).submitRecords || [];
  $('stats').textContent = computeStats(hist) + '\n\n' + computeRecords(records);
  logEl.textContent = '队列剩余' + q.length + '个\n' +
    (s.log || []).map(l => new Date(l.at).toLocaleTimeString('zh-CN', { hour12: false }) + ' ' + l.text).join('\n');
}

toggleEl.addEventListener('click', async () => {
  await saveSettings();
  const s = await chrome.storage.local.get(['enabled']);
  await chrome.runtime.sendMessage({ type: s.enabled ? 'stop' : 'start' });
  setTimeout(refresh, 600);
});

$('saveQueue').addEventListener('click', async () => {
  await saveSettings();
  try {
    const queue = parseQueue(queueEl.value);
    await chrome.storage.session.set({ queue });
    queueEl.value = '';
    alert('队列已保存' + queue.length + '个账号，输入框已清空。关浏览器后队列自动清除。');
  } catch (e) {
    alert('JSON格式不对，检查每一行是不是完整的{"email":"...","refresh_token":"..."}');
  }
  refresh();
});

$('getToken').addEventListener('click', async () => {
  const username = $('lxUser').value.trim();
  const password = $('lxPass').value;
  if (!username || !password) { alert('先填量序用户名和密码'); return; }
  $('getToken').textContent = '登录中';
  try {
    const res = await pageFetch('https://agy.bykey.ai/open/v1/auth/token', {
      method: 'POST', credentials: 'include', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const text = await res.text();
    let data = {};
    try { data = JSON.parse(text); } catch {}
    if (!res.ok || !data.access_token) {
      const detail = data.message || data.error || data.detail || text.slice(0, 120) || '无返回内容';
      throw new Error('登录失败，状态码' + res.status + '，服务器返回：' + detail + '。先在网页登录量序确认账号密码和验证状态');
    }
    tokenEl.value = data.access_token;
    const expiresAt = Date.now() + Math.min(3600, Number(data.expires_in) || 3600) * 1000;
    await chrome.storage.session.set({ apiToken: data.access_token, tokenExpiresAt: expiresAt, lxCred: { username, password } });
    alert('Token已获取，自动续期已开。插件会在过期前自动重新登录换新Token，从早到晚不用你管。密码只存在本次Chrome会话，关浏览器自动清除。');
  } catch (e) {
    alert(e.message);
  } finally {
    $('lxPass').value = '';
    $('getToken').textContent = '登录并获取Token';
  }
});

$('test').addEventListener('click', async () => {
  await saveSettings();
  await chrome.runtime.sendMessage({ type: 'testBark' });
});
const clearBtn = $('clearLog');
if (clearBtn) clearBtn.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'clearLog' });
  refresh();
});
[autoEl, minGapEl, $('barkEnabled'), $('intervalSec')].forEach(el => el.addEventListener('change', saveSettings));

refresh();
setInterval(refresh, 2000);



function computeStats(hist) {
  if (!hist.length) return '缺口记录：开始监测后自动记录上次开放时间和缺口大小';
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  let opensToday = 0, prevOpen = false;
  let last = null, cur = null;
  for (const r of hist) {
    const total = r.stations.reduce((a, s) => a + (s.open ? s.gap : 0), 0);
    const isOpen = total > 0;
    if (isOpen && !prevOpen) {
      if (r.at >= dayStart.getTime()) opensToday += 1;
      cur = { start: r.at, maxGap: total, end: null };
    }
    if (isOpen && cur) cur.maxGap = Math.max(cur.maxGap, total);
    if (!isOpen && prevOpen && cur) { cur.end = r.at; last = cur; cur = null; }
    prevOpen = isOpen;
  }
  const perStation = {};
  const prevByStation = {};
  for (const r of hist) {
    if (r.at < dayStart.getTime()) continue;
    for (const s of r.stations) {
      if (s.open && !prevByStation[s.name]) perStation[s.name] = (perStation[s.name] || 0) + 1;
      prevByStation[s.name] = s.open;
    }
  }
  const stationLine = Object.entries(perStation).map(([n, c]) => n + '今日开放' + c + '次').join('，');
  const fmt = t => new Date(t).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  if (cur) return '缺口记录：现在正开放，' + fmt(cur.start) + '开始，最大缺' + cur.maxGap + '个；今日开放' + opensToday + '次' + (stationLine ? '\n' + stationLine : '');
  if (!last) return '缺口记录：还没等到开放；今日开放0次';
  const mins = Math.max(1, Math.round((last.end - last.start) / 60000));
  return '缺口记录：上次开放' + fmt(last.start) + '，缺' + last.maxGap + '个，持续约' + mins + '分钟结束；今日开放' + opensToday + '次' + (stationLine ? '\n' + stationLine : '');
}


function computeRecords(records) {
  if (!records.length) return '上号记录：还没有提交记录';
  const fmt = t => new Date(t).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  const ok = records.filter(r => r.state === 'success').length;
  const lines = records.slice(0, 8).map(r =>
    fmt(r.at) + ' ' + r.email + ' ' + r.channel + ' ' +
    (r.state === 'success' ? '入池成功' : r.state === 'submitted' ? '已提交待确认' : '结果' + r.state));
  return '上号记录 · 成功' + ok + '个\n' + lines.join('\n');
}
