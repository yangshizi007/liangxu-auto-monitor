
// Cloudflare会拦扩展后台的直接请求，所以借量序网页标签页同源发请求
async function pageFetch(url, options) {
  const tabs = await chrome.tabs.query({ url: 'https://agy.bykey.ai/*' });
  if (!tabs.length) {
    throw new Error('login');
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

const CHANNELS_URL = 'https://agy.bykey.ai/api/intake/options';
const OPEN_BASE = 'https://agy.bykey.ai/open/v1';
let running = false;
let timer = null;
let lastOpen = new Set();
let lastNotifyAt = 0;
let submitting = false;
let failStreak = 0;
let backoffUntil = 0;

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function emailHash(email) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email.toLowerCase()));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
const mask = email => {
  const [a, b] = String(email || '').split('@');
  return (a ? a.slice(0, 3) + '***' : '***') + (b ? '@' + b : '');
};

async function local() {
  return chrome.storage.local.get(['barkKey', 'enabled', 'autoSubmit', 'minGap', 'log', 'intervalSec', 'barkEnabled', 'selectedStations']);
}
async function session() {
  return chrome.storage.session.get(['apiToken', 'queue', 'done']);
}
async function setStatus(status) { await chrome.storage.local.set({ status }); }
async function addLog(text) {
  const { log = [] } = await local();
  log.unshift({ at: Date.now(), text });
  await chrome.storage.local.set({ log: log.slice(0, 100) });
}

async function bark(title, body) {
  const { barkKey, barkEnabled } = await local();
  if (barkEnabled === false) return;
  if (!barkKey) return;
  try {
    await fetch('https://api.day.app/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ device_key: barkKey, title, body, level: 'critical', volume: 10, sound: 'alarm', call: 1, group: 'AGY' })
    });
  } catch (e) {}
}
function desktop(title, body) {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=',
    title, message: body, priority: 2
  });
}
async function alertAll(title, body) {
  desktop(title, body);
  try { chrome.tts.speak(title, { lang: 'zh-CN', rate: 1.1, volume: 1 }); } catch (e) {}
  await bark(title, body);
}

async function fetchChannels() {
  const res = await pageFetch(CHANNELS_URL, {
    method: 'GET', credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' }
  });
  if (res.status === 401 || res.status === 403) throw new Error('login');
  if (!res.ok) throw new Error('http' + res.status);
  const body = await res.json();
  return (body.channels || []).map(c => ({
    key: c.channelKey, name: c.channelName,
    gap: typeof c.gap === 'number' ? c.gap : 0,
    open: c.accepting === true && c.canCreate === true && c.gap > 0 &&
          (c.inflight === undefined || (c.inflight && c.inflight.remaining > 0))
  }));
}

async function api(path, token, payload) {
  const res = await pageFetch(OPEN_BASE + path, {
    method: payload ? 'POST' : 'GET',
    credentials: 'omit', cache: 'no-store',
    headers: { Accept: 'application/json', Authorization: 'Bearer ' + token,
               ...(payload ? { 'Content-Type': 'application/json' } : {}) },
    body: payload ? JSON.stringify(payload) : undefined
  });
  if (!res.ok) throw new Error('api' + res.status);
  return res.json();
}

async function fetchBatches(token) {
  const data = await api('/intake/options', token);
  const batches = [];
  for (const t of (data.templates || [])) {
    if (!Array.isArray(t.credentialTypes) || !t.credentialTypes.includes('AGY_REFRESH_TOKEN')) continue;
    for (const b of (t.batches || [])) {
      batches.push({
        templateKey: t.templateKey, templateRevision: t.templateRevision, batchId: b.batchId,
        channelKey: b.channelKey || t.channelKey || '', channelName: b.channelName || t.channelName || '',
        label: (t.name || t.templateKey) + ' · ' + (b.name || b.code || b.batchId)
      });
    }
  }
  return { canCreate: data.quota?.canCreate === true, batches };
}

function matchBatch(channel, batches) {
  const exact = batches.filter(b =>
    (b.channelKey && b.channelKey === channel.key) ||
    (b.channelName && b.channelName === channel.name));
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return null;
  const loose = batches.filter(b => !b.channelKey && !b.channelName);
  return loose.length === 1 ? loose[0] : null;
}

const SUCCESS = ['success', 'succeeded', 'complete', 'completed', 'done', 'in_pool', 'pooled'];
const FAILURE = ['failed', 'failure', 'rejected', 'error', 'cancelled', 'canceled', 'invalid'];

async function submitOne(channel, account) {
  const { apiToken } = await session();
  if (!apiToken || !account) return;
  let batchesInfo;
  try { batchesInfo = await fetchBatches(apiToken); }
  catch (e) { await addLog('读取批次失败：' + e.message + '，已暂停自动提交'); await chrome.storage.local.set({ autoSubmit: false }); return; }
  if (!batchesInfo.canCreate) { await addLog('平台显示暂无录入额度，等待中'); return; }
  const batch = matchBatch(channel, batchesInfo.batches);
  if (!batch) {
    await addLog(channel.name + '找不到唯一匹配批次，已暂停自动提交，请核对批次');
    await chrome.storage.local.set({ autoSubmit: false });
    await alertAll('自动上号暂停', channel.name + '找不到唯一匹配批次，请打开插件核对');
    return;
  }
  const submittedHashes = (await chrome.storage.local.get(['submittedHashes'])).submittedHashes || [];
  if (submittedHashes.includes(await emailHash(account.email))) return;
  const pending = (await chrome.storage.session.get(['pendingSubmit'])).pendingSubmit;
  if (pending && pending.email === account.email) {
    await addLog(mask(account.email) + '已有未确认的提交记录，先核对工作台，已暂停避免重复提交');
    await chrome.storage.local.set({ autoSubmit: false });
    return;
  }
  const clientSubmissionId = 'lx-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  await chrome.storage.session.set({ pendingSubmit: { email: account.email, clientSubmissionId, at: Date.now() } });
  let job;
  try {
    job = await api('/intake/jobs', apiToken, {
      email: account.email, templateKey: batch.templateKey, templateRevision: batch.templateRevision,
      batchId: batch.batchId, clientSubmissionId,
      credentialType: 'AGY_REFRESH_TOKEN',
      antigravityAccount: { email: account.email, refresh_token: account.refresh_token }
    });
  } catch (e) {
    await addLog(mask(account.email) + '提交请求失败：' + e.message + '，未自动重试，已暂停');
    await chrome.storage.local.set({ autoSubmit: false });
    await alertAll('自动上号暂停', mask(account.email) + '提交失败，请核对工作台记录，避免重复提交');
    return;
  }
  const item = job.item || job;
  const jobId = item.jobId;
  // 平台已受理就算提交成功，立刻提交下一个；入池结果后台慢慢查，不挡队列
  const doneHashes = (await chrome.storage.local.get(['submittedHashes'])).submittedHashes || [];
  const h = await emailHash(account.email);
  if (!doneHashes.includes(h)) doneHashes.push(h);
  await chrome.storage.local.set({ submittedHashes: doneHashes.slice(-1000) });
  const s2 = await session();
  const q = (s2.queue || []).filter(a => a.email !== account.email);
  await chrome.storage.session.set({ queue: q });
  await chrome.storage.session.remove('pendingSubmit');
  await addLog(mask(account.email) + '已提交到' + channel.name + '，平台已受理，队列还剩' + q.length + '个');
  const rec = (await chrome.storage.local.get(['submitRecords'])).submitRecords || [];
  rec.unshift({ email: mask(account.email), channel: channel.name, at: Date.now(), state: 'submitted', jobId });
  await chrome.storage.local.set({ submitRecords: rec.slice(0, 200) });
  trackJob(apiToken, jobId, account.email).catch(() => {});
}

async function trackJob(apiToken, jobId, email) {
  let state = '';
  for (let i = 0; i < 120 && !SUCCESS.includes(state) && !FAILURE.includes(state); i++) {
    await sleep(5000);
    try {
      const r = await api('/intake/jobs/' + jobId, apiToken);
      const it = r.item || r;
      state = String(it.state || '').toLowerCase();
      if (it.verificationUrl) { state = 'verify'; break; }
    } catch (e) { break; }
  }
  const rec2 = (await chrome.storage.local.get(['submitRecords'])).submitRecords || [];
  const hit = rec2.find(r => r.jobId === jobId && r.state === 'submitted') ||
              rec2.find(r => r.email === mask(email) && r.state === 'submitted');
  if (hit) { hit.state = SUCCESS.includes(state) ? 'success' : state || 'unknown'; hit.doneAt = Date.now(); }
  await chrome.storage.local.set({ submitRecords: rec2 });
  if (SUCCESS.includes(state)) {
    await addLog(mask(email) + '入池成功');
    await alertAll('上号成功', mask(email) + '已入池');
  } else if (FAILURE.includes(state)) {
    // 只有平台明确说失败才解除去重；还在处理中、待验证、查不到结果都不解除，防止重复提交
    const hashes = (await chrome.storage.local.get(['submittedHashes'])).submittedHashes || [];
    const hh = await emailHash(email);
    await chrome.storage.local.set({ submittedHashes: hashes.filter(x => x !== hh) });
    await addLog(mask(email) + '入池明确失败（' + state + '），已解除去重，可重新提交');
    await alertAll('入池失败', mask(email) + '平台明确返回失败，可以重新提交');
  } else {
    await addLog(mask(email) + '入池结果还没定（' + (state || '查不到') + '），不解除去重，先去工作台核对，不要重复提交');
    await alertAll('入池待核对', mask(email) + '结果还没定，请去工作台核对，不要重复提交');
  }
}

async function renewTokenIfNeeded() {
  const ses = await chrome.storage.session.get(['apiToken', 'tokenExpiresAt', 'lxCred']);
  if (!ses.lxCred) return;
  if (ses.apiToken && ses.tokenExpiresAt && ses.tokenExpiresAt - Date.now() > 5 * 60 * 1000) return;
  try {
    const res = await pageFetch(OPEN_BASE + '/auth/token', {
      method: 'POST', credentials: 'include', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(ses.lxCred)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.access_token) throw new Error('renew' + res.status);
    const expiresAt = Date.now() + Math.min(3600, Number(data.expires_in) || 3600) * 1000;
    await chrome.storage.session.set({ apiToken: data.access_token, tokenExpiresAt: expiresAt });
    await addLog('Token已自动续期');
  } catch (e) {
    await addLog('Token自动续期失败：' + e.message + '，请打开插件重新登录');
    await alertAll('Token续期失败', '自动上号通行证换新失败，请打开插件重新点登录并获取Token');
  }
}

async function recordHistory(channels) {
  const { history = [] } = await chrome.storage.local.get(['history']);
  const now = Date.now();
  const lastRec = history[history.length - 1];
  const stations = channels.map(c => ({ name: c.name, gap: c.gap, open: c.open }));
  // 只在开放的站点组合变化时新增一条；组合不变时只更新最后观测时间和各站最大缺口
  const sig = s => s.filter(x => x.open).map(x => x.name).sort().join('|');
  if (lastRec && sig(lastRec.stations) === sig(stations) &&
      lastRec.stations.length === stations.length) {
    lastRec.lastSeen = now;
    for (const s of stations) {
      const old = lastRec.stations.find(x => x.name === s.name);
      if (old) old.gap = Math.max(old.gap || 0, s.gap || 0);
    }
  } else {
    history.push({ at: now, lastSeen: now, stations });
  }
  const cutoff = now - 7 * 24 * 3600 * 1000;
  await chrome.storage.local.set({ history: history.filter(h => (h.lastSeen || h.at) >= cutoff) });
}

async function check() {
  if (Date.now() < backoffUntil) return;
  await renewTokenIfNeeded();
  const now = Date.now();
  const settings = await local();
  const minGap = Math.max(1, Number(settings.minGap) || 1);
  let channels;
  try { channels = await fetchChannels(); }
  catch (e) {
    failStreak += 1;
    const waitSec = Math.min(300, 5 * Math.pow(2, Math.min(failStreak, 6)));
    backoffUntil = Date.now() + waitSec * 1000;
    await setStatus({ at: now, state: 'error', channels: [],
      text: e.message === 'login' ? '量序未登录或登录过期，先在Chrome里登录量序工作台'
        : '查询失败（' + e.message + '），' + waitSec + '秒后重试，连续失败' + failStreak + '次' });
    if (failStreak === 5) {
      await addLog('连续查询失败5次，请检查网络和量序登录状态');
      await alertAll('监测异常', '量序缺口连续查询失败5次，请检查电脑网络和量序登录状态');
    }
    return;
  }
  failStreak = 0;
  await recordHistory(channels);
  const selected = Array.isArray(settings.selectedStations) ? settings.selectedStations : [];
  const open = channels.filter(c => c.open && c.gap >= minGap &&
    (!selected.length || selected.includes(c.name)));
  const total = open.reduce((a, c) => a + c.gap, 0);
  const { queue = [] } = await session();
  await setStatus({ at: now, state: open.length ? 'open' : 'full', channels,
    text: (open.length ? '开放：' + open.map(c => c.name + '缺' + c.gap + '个').join('、') : '缺口已满') +
          '；队列' + queue.length + '个' + (settings.autoSubmit ? '；自动上号开' : '；自动上号关') });

  const newly = open.filter(c => !lastOpen.has(c.name));
  if (newly.length || (open.length && now - lastNotifyAt >= 5 * 60 * 1000)) {
    lastNotifyAt = now;
    const detail = open.map(c => c.name + '缺' + c.gap + '个').join('、');
    await alertAll('现在可以上号了', '量序缺口开放：' + detail + '，总缺口' + total + '个' +
      (settings.autoSubmit && queue.length ? '，正在自动提交队列第一个' : '，赶紧上号'));
  }
  lastOpen = new Set(open.map(c => c.name));

  if (settings.autoSubmit && open.length && queue.length && !submitting) {
    submitting = true;
    // 一次上一个，提示完成自动下一个；每个提交前重查开关和最新缺口，关了或满了立刻停
    (async () => {
      for (const account of queue) {
        const cur = await local();
        if (!cur.enabled || !cur.autoSubmit) {
          await addLog('已停止自动提交，剩余账号留在队列');
          break;
        }
        let fresh;
        try { fresh = await fetchChannels(); } catch (e) { break; }
        const sel = Array.isArray(cur.selectedStations) ? cur.selectedStations : [];
        const minG = Math.max(1, Number(cur.minGap) || 1);
        // 勾了几个站就看几个站，第一个站满了自动换下一个还开着的站
        const ch = fresh.find(c => c.open && c.gap >= minG && (!sel.length || sel.includes(c.name)));
        if (!ch) {
          await addLog('勾选的站点缺口已满，停止上号，剩余账号留在队列等下次开放');
          break;
        }
        await submitOne(ch, account).catch(() => {});
      }
    })().finally(() => { submitting = false; });
  }
}

async function loop() {
  if (!running) return;
  await check();
  const { intervalSec } = await local();
  const sec = [3, 5, 10, 15, 30, 60].includes(Number(intervalSec)) ? Number(intervalSec) : 5;
  timer = setTimeout(loop, sec * 1000);
}
function start() {
  if (running) return;
  running = true; lastOpen = new Set(); lastNotifyAt = 0;
  chrome.alarms.create('keepalive', { periodInMinutes: 0.5 });
  loop();
}
function stop() {
  running = false;
  if (timer) clearTimeout(timer);
  chrome.alarms.clear('keepalive');
}

chrome.alarms.onAlarm.addListener(async () => {
  const { enabled } = await local();
  if (enabled && !running) start();
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    if (msg.type === 'start') { await chrome.storage.local.set({ enabled: true }); start(); }
    if (msg.type === 'stop') { await chrome.storage.local.set({ enabled: false }); stop(); await setStatus({ at: Date.now(), state: 'off', text: '监测已停止', channels: [] }); }
    if (msg.type === 'testBark') await bark('现在可以上号了', '这是测试，收到说明手机提醒是通的');
    if (msg.type === 'clearLog') await chrome.storage.local.set({ log: [] });
    sendResponse({ ok: true });
  })();
  return true;
});

chrome.runtime.onStartup.addListener(async () => { if ((await local()).enabled) start(); });
chrome.runtime.onInstalled.addListener(async () => { if ((await local()).enabled) start(); });
