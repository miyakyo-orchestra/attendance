/**
 * 宮教オケ 出欠の画面
 *
 * 1つのページの中で、画面（state.view）を切り替える。
 * - auth     … 登録・ログイン・管理用パスワードでのログイン
 * - offer    … 登録やログインのすぐあとに、パスキーを作るよう勧める
 * - home     … 練習日のカレンダーとリスト
 * - roster   … パート別の出欠（下のタブの「一覧」）
 * - profile  … 設定（自分の氏名とパート、パスキー）
 * - admin    … 管理（練習日・団員・パート・記録）
 * - privacy  … プライバシーポリシー（文は privacy.js）。ログインの前でも読める
 * - manual   … パートリーダーと管理者向けの、暗証番号の再設定の手引き（文は manual.js）
 * 画面は render() で state から HTML を作り直して描く。ボタンは data-act、フォームは data-form の名前で、
 * 下の ACTIONS と FORMS の処理につながる。
 * サーバーとは POST /api だけでやりとりする（src/worker.js・src/store.js）。ログインの印は端末の localStorage に置く。
 */
(function () {
  'use strict';

  // ---------------- 決まった値 ----------------
  const TOKEN_KEY = 'attendance.token';
  const VIEW_KEY = 'attendance.homeView'; // 練習日をカレンダーとリストのどちらで見るか（端末ごとに覚える）
  const NUDGE_OFF_KEY = 'attendance.nudgeOff'; // 未回答の合奏の知らせで「月末まで表示しない」を押した団員と日（端末ごとに覚える）
  const WEEKDAYS = '日月火水木金土';
  const ROLE_LABEL = { member: '団員', officer: 'パートリーダー', admin: '管理者' };
  const STATUS_LABEL = { attend: '出席', late: '遅刻', early: '早退', absent: '欠席', none: '未回答' };
  const GROUP_LABEL = { strings: '弦', winds: '管打' };
  // 一覧の絞り込みのセクション。弦は管理画面で弦にしたパート、木管・金管は名前で決める（打楽器などはどれにも入らない）
  const SECTION_LABEL = { strings: '弦', woodwinds: '木管', brass: '金管' };
  const SECTION_PARTS = { woodwinds: ['Fl', 'Ob', 'Cl', 'Fg'], brass: ['Hr', 'Tp', 'Tb', 'Tu'] };
  const KINDS = ['個人・パート', 'パート練習', '分奏', '合奏']; // 練習日の種類の選択肢。ほかは「その他」で書く
  const ADMIN_TABS = [['days', '練習日'], ['members', '団員'], ['parts', 'パート'], ['records', '記録']];

  // アイコン（線で描く。size を渡すと幅と高さも付ける）
  const svg = (body, size) => `<svg viewBox="0 0 24 24"${size ? ` width="${size}" height="${size}"` : ''} fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${body}</svg>`;
  const CALENDAR = '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17"/><path d="M8 3v4"/><path d="M16 3v4"/>';
  const ICON = {
    back: svg('<path d="M15 6l-6 6 6 6"/>'),
    next: svg('<path d="M9 6l6 6-6 6"/>'),
    list: svg(CALENDAR, 22),
    people: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4"/><path d="M18 14.8c2 .8 3.2 2.6 3.5 5.2"/>', 22),
    gear: svg('<path d="M4 7h10"/><path d="M18 7h2"/><circle cx="16" cy="7" r="2"/><path d="M4 17h4"/><path d="M12 17h8"/><circle cx="10" cy="17" r="2"/>', 22),
    down: svg('<path d="M6 9l6 6 6-6"/>', 18),
    copy: svg('<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5V5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>', 20),
    edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>', 20),
    publish: svg('<path d="M12 15V4"/><path d="M7.5 8.5L12 4l4.5 4.5"/><path d="M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14"/>', 20),
    more: svg('<circle cx="12" cy="12" r="9.5"/><circle cx="7.75" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="16.25" cy="12" r="1.1" fill="currentColor" stroke="none"/>', 24),
    trash: svg('<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/>', 20),
    cal: svg(CALENDAR, 20),
    plus: svg('<path d="M12 5v14"/><path d="M5 12h14"/>', 20),
    close: svg('<path d="M6 6l12 12"/><path d="M18 6L6 18"/>', 20),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 20),
    listview: svg('<path d="M9 6.5h11"/><path d="M9 12h11"/><path d="M9 17.5h11"/><circle cx="4.5" cy="6.5" r="1.2"/><circle cx="4.5" cy="12" r="1.2"/><circle cx="4.5" cy="17.5" r="1.2"/>', 22),
    person: svg('<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="10" r="3.2"/><path d="M5.8 18.6c1.3-2.2 3.5-3.4 6.2-3.4s4.9 1.2 6.2 3.4"/>', 26),
    logout: svg('<path d="M14 4h4.5a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5H14"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h10"/>', 20),
    bell: svg('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>', 22),
    eye: svg('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>', 22),
    eyeOff: svg('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/>', 22),
    key: svg('<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3"/><path d="M16.5 6.5l2.5 2.5"/><path d="M14 9l2 2"/>', 20),
  };

  // ---------------- 画面の状態 ----------------
  const app = document.getElementById('app');
  const state = {
    view: 'auth',
    authMode: location.hash === '#admin' ? 'admin' : 'login',
    open: true, // 登録を受け付けているか（合言葉が決まっているか）
    parts: [],
    me: null,
    today: '',
    days: [], // 出欠をとる練習日
    events: [], // 練習日と、出欠をとらない予定（授業・祝日など）の全部。カレンダーに出す
    answers: {},
    homeView: savedHomeView(),
    month: '', // 練習日のカレンダーの月
    calDate: '', // カレンダーで選んでいる日
    showPast: false,
    adminMonth: '', // 管理の練習日で見ている月
    flash: '',
    error: '',
    busy: false,
    roster: null,
    rosterDay: '',
    rosterCache: {}, // 一度読んだ練習日の一覧。日付を押したらまずこれを出し、裏で読み直す
    rosterGroup: 'mine', // はじめは自分のパート。自分のパートがない（管理用パスワードで入った）ときは全体
    rosterReasons: true,
    rosterCal: false,
    rosterMonth: '',
    passkeys: null, // 自分のパスキーの一覧（設定の画面）
    admin: null,
    trashOpen: false, // 消した練習日の一覧を開いているか
    undo: null, // 消した直後の練習日（取り消すボタン用）
    adminTab: 'days', // 管理画面のタブ
    editDay: null,
    nudge: null, // 未回答の合奏を知らせるシートに並べる練習日の id。開いていなければ null
    daySheet: '', // 開いている練習日のシート。add（足す）か edit（直す）
    answerSheet: '', // ホームで開いている、出欠を答えるシートの練習日
    pickMonth: '', // 練習日をまとめて足すカレンダーの月
    picked: [], // 選んだ日付
    draft: {}, // まとめて足す欄に入れかけの種類・時刻・メモ
    draftId: '', // 下書きのシートで開いている下書きの id
    selMembers: [], // 管理画面でまとめて消すために選んだ団員
    tempPin: null, // 暗証番号を再設定したときの仮の番号 { name, pin }。管理の画面を離れたら消す
    unread: 0, // 開いていない連絡の数（下のタブの鈴の数字）
    notices: null, // 連絡の一覧（新しい順）。読んでいなければ null
    canPost: false, // 連絡を書けるか（パートリーダーと管理者）
    noticeId: '', // 開いている連絡
    noticeSheet: '', // 連絡を書くシート。add（書く）か edit（直す）
  };
  function savedHomeView() { try { return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'calendar'; } catch (e) { return 'calendar'; } }

  // ---------------- サーバーとのやりとり ----------------
  let memToken = getToken();
  function getToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function setToken(t) { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch (e) { /* 保存できない端末では、開いている間だけ */ } memToken = t || ''; }

  async function api(action, params) {
    let res;
    try {
      res = await fetch(window.API_URL + '/api', {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json' }, memToken ? { Authorization: 'Bearer ' + memToken } : {}),
        body: JSON.stringify({ action, params: params || {} }),
      });
    } catch (e) {
      return { ok: false, code: 'NETWORK', message: '通信できませんでした。通信環境を確認してください。' };
    }
    const data = await res.json().catch(() => ({ ok: false, code: 'ERROR', message: 'サーバーからの応答を読み込めませんでした。' }));
    if (data.code === 'UNAUTHORIZED') {
      setToken('');
      state.me = null;
      state.rosterCache = {};
      state.view = 'auth';
      state.authMode = 'login';
    }
    return data;
  }
  /** 応答が失敗なら、その言葉を画面に出す。成功なら true */
  function check(r) {
    if (!r.ok) state.error = r.message;
    return r.ok;
  }

  /** サーバーとやりとりする操作を1つずつ行う。終わるまでボタンと欄を押せなくし、終わったら描き直す */
  async function run(fn) {
    if (state.busy) return;
    state.busy = true;
    state.error = '';
    state.tempPin = null;
    setBusy(true);
    try { await fn(); } finally { state.busy = false; render(); }
  }
  function setBusy(on) { app.querySelectorAll('button, input, select, textarea').forEach((el) => { if (on) el.dataset.wasDisabled = el.disabled ? '1' : ''; el.disabled = on || el.dataset.wasDisabled === '1'; }); }

  // ---------------- パスキー ----------------
  const PASSKEY = !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create);
  function fromB64(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  }
  function toB64(buf) {
    let s = '';
    for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  /** パスキーを作って登録する。やめたときは false */
  async function createPasskey() {
    const o = await api('passkeyRegisterOptions');
    if (!check(o)) return false;
    let cred;
    try {
      cred = await navigator.credentials.create({ publicKey: {
        challenge: fromB64(o.challenge),
        rp: o.rp,
        user: { id: new TextEncoder().encode(o.user.id), name: o.user.name, displayName: o.user.displayName },
        pubKeyCredParams: o.algs.map((alg) => ({ type: 'public-key', alg })),
        authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
        excludeCredentials: o.exclude.map((id) => ({ type: 'public-key', id: fromB64(id) })),
        attestation: 'none',
        timeout: 120000,
      } });
    } catch (e) {
      if (e && e.name === 'InvalidStateError') state.error = 'この端末のパスキーはすでに登録されています。';
      else if (!e || e.name !== 'NotAllowedError') state.error = 'パスキーを作成できませんでした。';
      return false;
    }
    const r = await api('passkeyRegister', { clientDataJSON: toB64(cred.response.clientDataJSON), attestationObject: toB64(cred.response.attestationObject) });
    if (!check(r)) return false;
    state.passkeys = r.passkeys;
    return true;
  }
  async function passkeyLogin() {
    const o = await api('passkeyLoginOptions');
    if (!check(o)) return;
    let cred;
    try {
      cred = await navigator.credentials.get({ publicKey: { challenge: fromB64(o.challenge), rpId: o.rpId, userVerification: 'required', timeout: 120000 } });
    } catch (e) {
      if (!e || e.name !== 'NotAllowedError') state.error = 'パスキーでログインできませんでした。';
      return;
    }
    const r = await api('passkeyLogin', {
      id: cred.id,
      clientDataJSON: toB64(cred.response.clientDataJSON),
      authenticatorData: toB64(cred.response.authenticatorData),
      signature: toB64(cred.response.signature),
    });
    if (check(r)) await afterLogin(r);
  }

  // ---------------- i ボタン（説明の吹き出し） ----------------
  // 練習室予約システムと同じ作り。吹き出しは1つだけで、ページの一番外側に置く（枠の中で切れないように）。
  // マウスのある端末: ボタンの上にしばらく止めると、マウスの右下に小さく出る。外れるとすぐ消える。
  // 指の端末: 押すと出て、もう一度押すか、ほかを押すと消える。
  function tip(label, text) {
    return `<button type="button" class="info" aria-label="${esc(label)}" aria-expanded="false" data-tip="${esc(text)}"><svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="6.4" fill="none" stroke="currentColor" stroke-width="1.2"/><circle cx="7" cy="4.1" r="0.9" fill="currentColor"/><rect x="6.35" y="5.9" width="1.3" height="4.6" rx="0.65" fill="currentColor"/></svg></button>`;
  }
  let tipFor = null, tipTimer = 0;
  const tipPop = document.createElement('div');
  tipPop.className = 'tip-pop';
  tipPop.setAttribute('role', 'tooltip');
  tipPop.hidden = true;
  document.body.appendChild(tipPop);
  function showTip(b, x, y) {
    tipFor = b; b.setAttribute('aria-expanded', 'true');
    tipPop.textContent = b.dataset.tip; tipPop.hidden = false;
    const w = tipPop.offsetWidth, h = tipPop.offsetHeight;
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    let left = x + 10, top = y + 18;
    if (left + w > vw - 8) left = Math.max(8, vw - w - 8);
    if (top + h > vh - 8) top = y - h - 10; // 下に入らなければ上に
    tipPop.style.left = `${window.scrollX + left}px`;
    tipPop.style.top = `${window.scrollY + top}px`;
  }
  function closeTip() { clearTimeout(tipTimer); if (tipFor) tipFor.setAttribute('aria-expanded', 'false'); tipFor = null; tipPop.hidden = true; }
  const canHover = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (canHover) {
    document.addEventListener('mouseover', (e) => {
      const b = e.target.closest && e.target.closest('.info');
      if (!b || b === tipFor) return;
      closeTip();
      const { clientX: x, clientY: y } = e;
      tipTimer = setTimeout(() => showTip(b, x, y), 500);
    });
    document.addEventListener('mouseout', (e) => {
      const b = e.target.closest && e.target.closest('.info');
      if (b && !b.contains(e.relatedTarget)) closeTip();
    });
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.info');
    if (!b) { closeTip(); return; }
    e.preventDefault(); e.stopPropagation();
    if (canHover) return; // マウスでは、止めておくだけで出る
    if (tipFor === b) { closeTip(); return; }
    closeTip();
    const r = b.getBoundingClientRect();
    showTip(b, r.left, r.bottom - 10);
  }, true);
  window.addEventListener('scroll', closeTip, { passive: true });
  window.addEventListener('resize', closeTip);
  document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; closeTip(); if (state.daySheet) { keepDraft(); closeSheet(); } if (state.answerSheet) { state.answerSheet = ''; render(); } else if (state.nudge) { state.nudge = null; render(); } });

  // ---------------- 小さな道具 ----------------
  /** CSV をファイルとして保存させる。先頭の印（BOM）があると、Excel でも文字化けしない */
  function download(csv, name) {
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function parseDate(d) { const [y, m, dd] = d.split('-').map(Number); return { y, m, d: dd, wd: new Date(Date.UTC(y, m - 1, dd)).getUTCDay() }; }
  /** 日付を 10/15(木) の形に */
  /** サーバーの記録の日時（ISO の形）の、日本時間での日付 */
  function jstDate(iso) { const t = Date.parse(iso); return isNaN(t) ? String(iso).slice(0, 10) : new Date(t + 9 * 3600000).toISOString().slice(0, 10); }
  function dateLabel(d) { const p = parseDate(d); return `${p.m}/${p.d}(${WEEKDAYS[p.wd]})`; }
  /** 練習の時刻を 13:00〜17:00 の形に（終わりがなければ 13:00〜、どちらもなければ空） */
  function timeLabel(day) { return day.st && day.en ? `${day.st}〜${day.en}` : day.st ? `${day.st}〜` : ''; }
  function metaLabel(day) { return [day.kind, timeLabel(day)].filter(Boolean).join(' '); }
  function monthOf(d) { return d.slice(0, 7); }
  function addMonth(ym, n) { const [y, m] = ym.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); return t.toISOString().slice(0, 7); }
  /** 日付の年度（4月始まり） */
  function fiscalYear(d) { const p = parseDate(d); return p.m >= 4 ? p.y : p.y - 1; }
  /** 月（YYYY-MM）の形。first は1日の曜日（日曜が 0）、count は日数、date(n) はその月の n 日の日付 */
  function monthGrid(ym) {
    const [y, m] = ym.split('-').map(Number);
    return {
      y, m,
      first: new Date(Date.UTC(y, m - 1, 1)).getUTCDay(),
      count: new Date(Date.UTC(y, m, 0)).getUTCDate(),
      date: (n) => `${ym}-${String(n).padStart(2, '0')}`,
    };
  }
  /** 今日以降でいちばん近い練習日（なければ最後の練習日） */
  function nextDay() { return state.days.find((d) => d.date >= state.today) || state.days[state.days.length - 1] || null; }
  /** 練習が終わったか。終わりの時刻があればそれを過ぎたら、なければその日が過ぎたら（日本時間） */
  function isOver(d) {
    if (d.date < state.today) return true;
    if (d.date > state.today || !d.en) return false;
    return d.en <= new Date(Date.now() + 9 * 3600000).toISOString().slice(11, 16);
  }
  function isMember() { return state.me && state.me.id; }
  function isOfficer() { return state.me && ['officer', 'admin'].includes(state.me.role); }
  function isAdmin() { return state.me && state.me.role === 'admin'; }
  function statusOf(dayId) { const a = state.answers[dayId]; return a ? a.status : 'none'; }
  /** 出欠の札の文字。遅刻・早退は時刻も */
  function statusText(a) { return STATUS_LABEL[a.status] + (a.at ? ' ' + a.at : ''); }
  /** 絞り込みのパート。all は全員、mine は自分のパート、strings・woodwinds・brass はそのセクション、winds は管打 */
  function partsOf(group) {
    if (group === 'mine') return state.parts.filter((p) => state.me && p.id === state.me.part);
    if (SECTION_LABEL[group]) return state.parts.filter((p) => sectionOf(p.id) === group);
    return state.parts.filter((p) => !group || group === 'all' || p.group === group); // 登録画面などで使う winds（管打）
  }
  /** パートのセクション（弦・木管・金管）。打楽器などどれにも入らなければ空 */
  function sectionOf(id) {
    const p = state.parts.find((x) => x.id === id);
    if (p && p.group === 'strings') return 'strings';
    return Object.keys(SECTION_PARTS).find((k) => SECTION_PARTS[k].includes(id)) || '';
  }
  /** 予定の色の組。合奏・本番など・それ以外の練習・出欠をとらない予定（plain） */
  function toneOf(d) {
    if (d.noentry) return 'plain';
    if (/合奏/.test(d.kind)) return 'tutti';
    if (/本番|演奏|リハ|ゲネ|GP|コンサート/i.test(d.kind)) return 'stage';
    return 'part';
  }

  // ---------------- 画面の組み立て（共通） ----------------
  const VIEWS = { news: viewNews, notice: viewNotice, auth: viewAuth, offer: viewOffer, home: viewHome, roster: viewRoster, profile: viewProfile, admin: viewAdmin, privacy: viewPrivacy, manual: viewManual };
  const TAB_VIEWS = ['home', 'roster', 'news', 'notice', 'admin', 'profile', 'privacy', 'manual']; // 下のタブを出す画面

  function render() {
    app.classList.toggle('has-tabs', TAB_VIEWS.includes(state.view) && !!state.me);
    closeTip();
    const sheetTop = app.querySelector('.sheet-body') ? app.querySelector('.sheet-body').scrollTop : 0;
    if (app.querySelector('.nudge-sheet')) nudgeTop = sheetTop;
    const wasNudge = !!app.querySelector('.nudge-sheet');
    const hadSheet = !!app.querySelector('.sheet');
    const focused = focusKey(document.activeElement);
    app.innerHTML = (VIEWS[state.view] || viewAuth)();
    if (app.querySelector('.sheet-body')) app.querySelector('.sheet-body').scrollTop = sheetTop; // 日付を選んで描き直しても、シートの中の位置を保つ
    if (app.querySelector('.nudge-sheet') && !wasNudge) app.querySelector('.nudge-sheet .sheet-body').scrollTop = nudgeTop; // 出欠のシートから戻ったら、知らせの元の位置に戻す
    // 時刻の欄は、描いたあとで値を入れる。value に書くと、iPhone の「リセット」がその値に戻すだけで空にならないため
    app.querySelectorAll('input[type="time"][data-value]').forEach((el) => { el.value = el.dataset.value; });
    // カレンダーの札の名前は、収まらないときだけ端を薄れさせる（合奏のように収まる名前は薄れさせない）
    app.querySelectorAll('.mv-name').forEach((el) => { el.classList.toggle('cut', el.scrollWidth > el.clientWidth + 1); });
    const sheet = app.querySelector('.sheet');
    document.body.classList.toggle('sheet-open', !!sheet);
    keepFocus(sheet, hadSheet, focused);
    if (state.view === 'roster') keepChipScroll();
    app.querySelectorAll('.targets').forEach(syncTargets); // 丸の一部だけの印（indeterminate）は描いたあとでしか付けられない
    if (state.busy) setBusy(true);
    syncHistory();
  }
  // キーボードで使う人のために、描き直しても押していたボタンにとどまる。
  // シートを開いたらシートへ移し、後ろの画面は押せないようにする（inert）。閉じたら開いたボタンへ戻す
  let sheetOpener = null;
  function focusKey(el) {
    if (!el || el === document.body || !app.contains(el) || !el.dataset || !el.dataset.act) return null;
    return { act: el.dataset.act, id: el.dataset.id || '', date: el.dataset.date || '', v: el.dataset.v || '', n: el.dataset.n || '' };
  }
  function findKey(k) {
    if (!k) return null;
    return Array.from(app.querySelectorAll('[data-act]')).find((x) => x.dataset.act === k.act && (x.dataset.id || '') === k.id
      && (x.dataset.date || '') === k.date && (x.dataset.v || '') === k.v && (x.dataset.n || '') === k.n) || null;
  }
  function keepFocus(sheet, hadSheet, focused) {
    // シートは main の中にあるので、シートから上へたどり、それぞれの横に並ぶものを押せなくする（描き直すたびに作り直されるので外す必要はない）
    for (let node = sheet; node && node !== app; node = node.parentElement) {
      for (const el of node.parentElement.children) if (el !== node && !el.classList.contains('sheet-back')) el.inert = true;
    }
    let target = null;
    if (sheet && !hadSheet) {
      sheetOpener = focused;
      sheet.tabIndex = -1;
      target = sheet;
    } else if (!sheet && hadSheet) {
      target = findKey(sheetOpener);
      sheetOpener = null;
    } else {
      target = findKey(focused);
    }
    if (target) target.focus({ preventScroll: true });
  }
  // 一覧の日付の帯は、描き直しても横の位置を保つ。日付を選んだら、その日が真ん中に来るまで滑らかに動かす
  let chipScroll = null;
  let chipTarget = null; // 動いている途中の行き先。途中で描き直しても、そこへ向かって動き続ける
  let chipSlide = false;
  const REDUCE_MOTION = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function keepChipScroll() {
    const strip = app.querySelector('.day-chips');
    if (!strip) return;
    const on = strip.querySelector('[aria-pressed="true"]');
    const max = strip.scrollWidth - strip.clientWidth;
    const center = on ? Math.max(0, Math.min(max, on.offsetLeft - strip.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2)) : 0;
    if (chipScroll === null) strip.scrollLeft = center; // はじめて開いたときは、動かさずに真ん中に置く
    else {
      strip.scrollLeft = chipScroll;
      if (chipSlide || chipTarget !== null) {
        chipTarget = center;
        strip.scrollTo({ left: center, behavior: REDUCE_MOTION ? 'auto' : 'smooth' });
      } else if (on) {
        const l = on.offsetLeft - strip.offsetLeft;
        if (l < strip.scrollLeft || l + on.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = center;
      }
    }
    chipSlide = false;
    chipScroll = strip.scrollLeft;
    strip.onscroll = () => {
      chipScroll = strip.scrollLeft;
      if (chipTarget !== null && Math.abs(chipScroll - chipTarget) < 1) chipTarget = null;
    };
    // 指でなぞって止めたときは、行き先を忘れる（描き直しで勝手に戻らないように）
    strip.ontouchstart = () => { chipTarget = null; };
  }
  /** 練習日（管理用パスワードで入ったときは管理。ログインの前ならログイン）に戻る */
  function goHome() {
    state.view = !state.me ? 'auth' : isMember() ? 'home' : 'admin';
    state.error = '';
    state.flash = '';
    render();
    window.scrollTo(0, 0);
    // 下のタブや戻るボタンで来るたびに、練習日と自分の出欠を取り直す（ホーム画面のアプリには再読み込みのボタンがないため）。
    // 取り直すあいだにシートを開いたり文字を打ち始めていたら、描き直して消さないよう見送る
    if (state.me && isMember()) {
      const err = state.error;
      loadHome().then((ok) => {
        if (!ok) { state.error = err; return; } // 電波が悪いときは、開いていた内容のまま黙って出しておく
        const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
        if (state.view === 'home' && !state.busy && !app.querySelector('.sheet') && !typing) render();
      });
    }
  }

  // 出欠の入力・設定・プライバシーポリシーの画面を開いたら、ブラウザの履歴を一つ積む。
  // iPhone で画面の左端から右へなぞる「戻る」や、Android の戻るボタンで練習日に戻れるようにするため
  const SUB_VIEWS = ['profile', 'privacy', 'manual', 'notice'];
  let subPushed = false;
  let ignorePop = false;
  function syncHistory() {
    const sub = SUB_VIEWS.includes(state.view) || (state.view === 'admin' && !!state.daySheet);
    if (sub && !subPushed) { history.pushState({ sub: 1 }, ''); subPushed = true; }
    if (!sub && subPushed) { subPushed = false; ignorePop = true; history.back(); }
  }
  window.addEventListener('popstate', () => {
    if (ignorePop) { ignorePop = false; return; }
    if (!subPushed) return;
    subPushed = false;
    if (state.view === 'admin' && state.daySheet) { keepDraft(); closeSheet(); return; }
    if (state.view === 'manual') { backToAdmin(); return; }
    if (state.view === 'notice') { state.view = 'news'; render(); return; }
    goHome();
  });

  // 下のタブ。練習日・一覧・連絡・管理（パートリーダーと管理者）。連絡の鈴には、開いていない数を赤い丸で出す
  function tabs() {
    if (!state.me) return '';
    const items = [];
    if (isMember()) items.push(['home', '練習日', 'go-home', ICON.list]);
    items.push(['roster', '一覧', 'go-roster', ICON.people]);
    const n = state.unread;
    items.push(['news', n ? `連絡 未読${n}件` : '連絡', 'go-news', ICON.bell + (n ? `<span class="tab-badge" aria-hidden="true">${n > 99 ? '99+' : n}</span>` : '')]);
    if (isOfficer()) items.push(['admin', '管理', 'go-admin', ICON.gear]);
    const current = state.view === 'manual' ? 'admin' : state.view === 'notice' ? 'news' : state.view; // 手引きは管理の、連絡の本文は連絡のタブの中
    return `<nav class="tabs" aria-label="メニュー">${items.map(([v, l, act, icon]) => `<button class="tab-${v}" data-act="${act}" aria-label="${l}"${current === v ? ' aria-current="page"' : ''}>${icon}</button>`).join('')}</nav>`;
  }
  /** 上の帯（iPhone のナビゲーションバーにならう）。左に戻るボタン、真ん中に画面の名前、右に自分のメニュー。
   *  center を渡さず left もなければ、左に団の名前を出す（ログインの前） */
  function top(right, left, center, cls, sub) {
    const l = left || (center ? '' : '<span class="brand">宮教オケ 出欠</span>');
    return `<header class="top${cls ? ' ' + cls : ''}"><div class="top-l">${l}</div><div class="top-c">${center || ''}</div><div class="top-r">${right || ''}</div>${sub ? `<div class="top-sub">${sub}</div>` : ''}</header>`;
  }
  /** ログインのある画面の外枠（上の帯・中身・下のタブ）。o.title は帯の真ん中の名前、o.back は戻るボタン [data-act, 文字]。
   *  o.left・o.right は帯の左と右（自分のメニューの手前）に置くもの、o.cls は帯に足す class。
   *  o.sub は帯の下の段に置くもの（帯と一緒に上に貼りつく） */
  function page(body, o) {
    o = o || {};
    const back = o.back ? `<button class="nav-back" data-act="${o.back[0]}">${ICON.back}<span>${esc(o.back[1])}</span></button>` : '';
    const center = o.title ? `<span class="top-title">${esc(o.title)}</span>` : '';
    return top((o.right || '') + whoMenu(), o.left || back, center || ' ', o.cls, o.sub) + `<main>${body}</main>` + tabs();
  }
  function whoMenu() {
    if (!state.me) return '';
    const label = state.me.part ? `${esc(state.me.name)}（${esc(state.me.part)}）` : esc(state.me.name);
    // 右上は人の形のボタンにし、氏名はメニューの頭に出す。ログアウトは区切って赤で
    return `<details class="who"><summary aria-label="${esc(state.me.name)}のメニュー">${ICON.person}</summary><div class="menu">
      <div class="menu-head">${label}</div>
      ${isMember() ? '<button data-act="go-profile">設定</button>' : ''}
      <button data-act="go-privacy">プライバシーポリシー</button>
      <hr class="menu-sep">
      <button class="danger" data-act="logout">ログアウト${ICON.logout}</button>
    </div></details>`;
  }
  function messages() {
    const t = state.view === 'admin' && state.tempPin;
    // 練習日を消した直後だけ、取り消すボタンを出す（ほかの知らせに替わったら出さない）
    const undo = state.view === 'admin' && state.undo && state.undo.text === state.flash ? state.undo : null;
    return (state.error ? `<div class="error" role="alert">${esc(state.error)}</div>` : '')
      + (state.flash ? `<div class="flash${undo ? ' with-act' : ''}" role="status">${esc(state.flash)}${undo ? `<button class="link" data-act="restore-day" data-id="${esc(undo.id)}">元に戻す</button>` : ''}</div>` : '')
      + (t ? `<div class="flash temp-pin" role="status">${esc(t.name)}さんの仮の暗証番号<b>${esc(t.pin)}</b></div>` : '');
  }
  /** 曜日の並び（日〜土） */
  function weekRow() {
    return `<div class="cal-week" aria-hidden="true">${[...WEEKDAYS].map((w) => `<span>${w}</span>`).join('')}</div>`;
  }
  /** 自分の出欠の札。これからの日でまだ答えていないものは、枠つきの札で目立たせる */
  function myPill(d, isPast) {
    const a = state.answers[d.id] || { status: 'none' };
    return `<span class="pill ${a.status}${!isPast && a.status === 'none' ? ' todo' : ''}">${esc(statusText(a))}</span>`;
  }
  /**
   * 行の右の、今の答えを一つで示すボタン。未回答は空の丸、出席は塗った丸にチェックで、押すたびに出席と未回答が入れ替わる。
   * 遅刻・早退・欠席は札で示し、押すとシートで直す。過ぎた日は札だけ
   */
  function answerButtons(d, isPast) {
    if (isPast) return `<span class="ans">${myPill(d, true)}</span>`;
    const a = state.answers[d.id] || { status: 'none' };
    const date = dateLabel(d.date);
    if (a.status === 'late' || a.status === 'early' || a.status === 'absent') {
      return `<span class="ans"><button class="pill-btn" data-act="open-answer" data-id="${esc(d.id)}" aria-label="${esc(date + 'の出欠を変更')}">${myPill(d, false)}</button></span>`;
    }
    const on = a.status === 'attend';
    return `<span class="ans"><button class="ans-check${on ? ' on' : ''}" data-act="quick-attend" data-id="${esc(d.id)}" aria-pressed="${on}" aria-label="${esc(date + 'に出席')}"><span class="ring">${ICON.check}</span></button></span>`;
  }
  /** 行の本体。団員が押すと出欠を選ぶシートが開く。管理用パスワードで入った人はその日の一覧へ。出欠をとらない予定は押せない */
  function rowOpen(d, body) {
    if (d.noentry) return `<span class="day-open">${body}</span>`;
    return `<button class="day-open" data-act="${isMember() ? 'open-answer' : 'open-day'}" data-id="${esc(d.id)}">${body}</button>`;
  }
  /** 姓と名の欄（姓と名はスペースなしでつないで氏名にする） */
  function nameFields(me) {
    const v = (k) => (me ? ` value="${esc(me[k] || '')}"` : '');
    return `<div class="row"><label class="field">姓<input class="input" name="sei" placeholder="宮教"${v('sei')} autocomplete="family-name" maxlength="15" required></label><label class="field">名<input class="input" name="mei" placeholder="太郎"${v('mei')} autocomplete="given-name" maxlength="15" required></label></div>`;
  }
  function partPicker(selected) {
    const chip = (p) => `<label class="chip"><input type="radio" name="part" value="${esc(p.id)}"${p.id === selected ? ' checked' : ''}><span>${esc(p.id)}</span></label>`;
    return `<fieldset><legend>パート</legend>
      <div class="parts strings">${partsOf('strings').map(chip).join('')}</div>
      <div class="parts winds">${partsOf('winds').map(chip).join('')}</div>
    </fieldset>`;
  }
  // パスキーの説明（i ボタンで開く）
  function passkeyInfo() {
    return tip('パスキーとは', '指紋・顔認証や画面ロックでログインできるようになります。暗証番号でのログインも引き続き使えます。');
  }

  // ---------------- 登録・ログイン ----------------
  function viewAuth() {
    const mode = state.authMode;
    let body;
    if (mode === 'admin') {
      body = `<h1>管理者ログイン</h1>
        <form data-form="admin-login" class="stack">
          <label class="field">管理用パスワード<input class="input" type="password" name="password" autocomplete="current-password" required></label>
          <button class="cta" type="submit">ログイン</button>
        </form>
        <p class="auth-alt"><button class="link" data-act="auth-mode" data-mode="login">団員ログインに戻る</button></p>`;
    } else if (mode === 'register') {
      body = `<h1>新規登録</h1>
        ${!state.open ? '<div class="error">現在、新規登録を受け付けていません。</div>' : ''}
        <form data-form="register" class="stack">
          <label class="field">合言葉<input class="input" type="password" name="passphrase" autocomplete="off" required></label>
          ${nameFields()}
          ${partPicker('')}
          <label class="field">暗証番号<input class="input" type="password" name="pin" inputmode="numeric" pattern="[0-9]{4,8}" minlength="4" maxlength="8" autocomplete="new-password" placeholder="4〜8桁の数字" required></label>
          <button class="cta" type="submit">登録する</button>
        </form>
        <p class="auth-alt">登録済みの方は<button class="link" data-act="auth-mode" data-mode="login">ログイン</button></p>
        <p class="auth-alt small"><button class="link" data-act="go-privacy">プライバシーポリシー</button></p>`;
    } else {
      body = `<h1>ログイン</h1>
        <form data-form="login" class="stack">
          <label class="field">氏名<input class="input" name="name" placeholder="宮教太郎" autocomplete="username" maxlength="30" required></label>
          <label class="field">暗証番号<input class="input" type="password" name="pin" inputmode="numeric" pattern="[0-9]{4,8}" minlength="4" maxlength="8" autocomplete="current-password" placeholder="4〜8桁の数字" required></label>
          <button class="${PASSKEY ? 'ghost wide-btn' : 'cta'}" type="submit">${PASSKEY ? '暗証番号でログイン' : 'ログイン'}</button>
        </form>
        <p class="auth-alt">はじめての方は<button class="link" data-act="auth-mode" data-mode="register">新規登録</button></p>
        <div class="auth-bottom">
          ${PASSKEY ? '<button class="cta" data-act="passkey-login">パスキーでログイン</button>' : ''}
          <p class="auth-alt small"><button class="link" data-act="auth-mode" data-mode="admin">管理者の方</button><button class="link" data-act="go-privacy">プライバシーポリシー</button></p>
        </div>`;
    }
    return top() + `<main class="auth">${messages()}${body}</main>`;
  }

  // 登録やログインのすぐあとに、パスキーを作るよう勧める
  function viewOffer() {
    return top(whoMenu()) + `<main class="offer">
      <div class="offer-head"><h1>パスキーを作成しますか？</h1>${passkeyInfo()}</div>
      ${messages()}
      <button class="cta" data-act="passkey-create">作成する</button>
      <button class="link" data-act="go-home">あとで</button>
    </main>`;
  }

  // ---------------- 練習日（ホーム） ----------------
  function viewHome() {
    maybeNudge();
    const list = state.homeView === 'list';
    const body = list ? dayList() : monthView() + agenda(); // 先に描くと、カレンダーの選ぶ日が決まる
    // カレンダーの下の予定が見えるよう、月の見出しと前後の月・今日のボタンは上の帯に置く。
    // 右のリストのボタンを押すとリスト（押した形）、もう一度押すとカレンダー
    const toggle = `<button class="icon view-toggle" data-act="home-view" data-v="${list ? 'calendar' : 'list'}" aria-pressed="${list}" aria-label="リスト表示">${ICON.listview}</button>`;
    const g = parseDate(state.month + '-01');
    const left = list ? '<h1 class="mv-title">練習日</h1>' : `<h1 class="mv-title"><small>${g.y}年</small>${g.m}月</h1>`;
    const nav = list ? '' : `${state.calDate !== state.today ? '<button class="mv-today" data-act="cal-today">今日</button>' : ''}
        <button class="icon" data-act="month" data-n="-1" aria-label="前の月">${ICON.back}</button>
        <button class="icon" data-act="month" data-n="1" aria-label="次の月">${ICON.next}</button>`;
    return page(`
      ${messages()}
      ${body}
      ${state.answerSheet ? answerSheet() : state.nudge ? nudgeSheet() : ''}
    `, { left, right: nav + toggle, cls: 'home-top' });
  }

  /** 練習日のリスト。次の練習（同じ日に二つあれば両方）を大きく出し、その先は月ごとに区切る */
  function dayList() {
    const upcoming = state.days.filter((d) => d.date >= state.today);
    const past = state.days.filter((d) => d.date < state.today).reverse();
    let html = '';
    if (!upcoming.length) html = '<div class="empty">今後の練習日はありません</div>';
    else {
      const next = upcoming.filter((d) => d.date === upcoming[0].date);
      const rest = upcoming.slice(next.length);
      html = `<div class="card next-day"><span class="next-label">次の練習</span>${next.map((d) => dayRow(d, false)).join('')}</div>`;
      const year = parseDate(state.today).y;
      let cur = '';
      let group = [];
      const flush = () => {
        if (!group.length) return;
        const [y, m] = cur.split('-').map(Number);
        html += `<div class="month-group"><h2 class="month-label">${y !== year ? y + '年' : ''}${m}月</h2><div class="card">${group.map((d) => dayRow(d, false)).join('')}</div></div>`;
        group = [];
      };
      for (const d of rest) {
        if (monthOf(d.date) !== cur) { flush(); cur = monthOf(d.date); }
        group.push(d);
      }
      flush();
    }
    if (past.length) {
      html += `<button class="link center" data-act="toggle-past" aria-expanded="${state.showPast}">過去の練習日</button>`;
      if (state.showPast) html += `<div class="card">${past.map((d) => dayRow(d, true)).join('')}</div>`;
    }
    return html;
  }
  /** 練習日の1行。行を押すと出欠のシート、右の丸で出席（ボタンの入れ子を避けて横に並べる） */
  function dayRow(d, isPast) {
    const body = `<span class="ag-bar ${toneOf(d)}"></span><span class="main"><span class="date">${esc(dateLabel(d.date))}</span><span class="meta">${esc(metaLabel(d))}</span></span>`;
    return `<div class="day${isPast ? ' past' : ''}">${rowOpen(d, body)}${isMember() ? answerButtons(d, isPast) : ''}</div>`;
  }

  /** カレンダーで最初に選ぶ日。今日がその月なら今日、なければその月の最初の予定の日 */
  function defaultCalDate(ym) {
    if (monthOf(state.today) === ym) return state.today;
    const e = state.events.find((d) => monthOf(d.date) === ym);
    return e ? e.date : `${ym}-01`;
  }
  /** 練習日のカレンダー。iPhone のカレンダーのように、日ごとに予定の名前を色つきで並べる */
  function monthView() {
    const ym = state.month;
    const g = monthGrid(ym);
    if (monthOf(state.calDate) !== ym) state.calDate = defaultCalDate(ym);
    const byDate = {};
    for (const d of state.events) if (monthOf(d.date) === ym) (byDate[d.date] = byDate[d.date] || []).push(d);
    const withDot = (d) => !d.noentry && !d.draft && isMember(); // 自分の出欠の点を付けるか
    let cells = '';
    for (let i = 0; i < g.first; i++) cells += '<div class="mv-cell blank"></div>';
    for (let n = 1; n <= g.count; n++) {
      const date = g.date(n);
      const ds = byDate[date] || [];
      const wd = (g.first + n - 1) % 7;
      // 予定は三つまで出し、それより多ければ二つと残りの数を出す
      const shown = ds.length > 3 ? ds.slice(0, 2) : ds;
      const label = `${g.m}月${n}日 ${ds.map((d) => (d.draft ? '下書き ' : '') + (d.kind || '練習') + (withDot(d) ? ' ' + STATUS_LABEL[statusOf(d.id)] : '')).join('、')}`;
      cells += `<button class="mv-cell${date === state.today ? ' today' : ''}${wd === 0 || wd === 6 ? ' holiday' : ''}${date < state.today ? ' past' : ''}" data-act="cal-date" data-date="${date}" aria-pressed="${state.calDate === date}" aria-label="${esc(label)}">
        <span class="mv-num">${n}</span>
        ${shown.map((d) => `<span class="mv-ev ${toneOf(d)}${d.draft ? ' draft' : ''}">${withDot(d) ? `<span class="dot ${statusOf(d.id)}"></span>` : ''}<span class="mv-name">${esc(d.kind || '練習')}</span></span>`).join('')}
        ${ds.length > shown.length ? `<span class="mv-more">他${ds.length - shown.length}件</span>` : ''}
      </button>`;
    }
    return `<div class="mv">
      ${weekRow()}
      <div class="mv-grid">${cells}</div>
      ${isMember() ? `<div class="legend"><span><span class="dot attend"></span>出席</span><span><span class="dot late"></span>遅刻・早退</span><span><span class="dot absent"></span>欠席</span><span><span class="dot"></span>未回答</span></div>` : ''}
    </div>`;
  }
  /** カレンダーの下に、選んだ日の予定を時刻の順に並べる。行を押すと出欠のシート、右の丸で出席 */
  function agenda() {
    const date = state.calDate;
    const ds = state.events.filter((d) => d.date === date);
    const past = date < state.today;
    const rows = ds.map((d) => {
      const time = d.st ? `<span class="ag-time"><b>${esc(d.st)}</b>${d.en ? `<span>${esc(d.en)}</span>` : ''}</span>` : '<span class="ag-time"><span>終日</span></span>';
      const main = `<span class="ag-bar ${toneOf(d)}${d.draft ? ' draft' : ''}"></span><span class="main"><span class="ag-title">${d.draft ? '<span class="badge">下書き</span> ' : ''}${esc(d.kind || '練習')}</span>${d.note ? `<span class="meta">${esc(d.note)}</span>` : ''}</span>`;
      // 下書きの行を押すと、管理の練習日でその下書きを開く
      if (d.draft) return `<button class="ag-row" data-act="home-draft" data-id="${esc(d.draftId)}">${time}${main}</button>`;
      if (d.noentry) return `<div class="ag-row">${time}${main}</div>`;
      return `<div class="ag-row has-pill">${rowOpen(d, time + main)}${isMember() ? answerButtons(d, past) : ''}</div>`;
    }).join('');
    return `<div class="agenda"><h2 class="month-label">${esc(dateLabel(date))}</h2>
      <div class="card">${rows || '<div class="empty">予定はありません</div>'}</div></div>`;
  }

  // ---------------- 未回答の合奏を知らせる ----------------
  // アプリを開いて最初にホームを出したとき、今月と来月の合奏に未回答があれば、下からシートで知らせる。
  // 開くたびに一度だけ。まとめて答える仕組みは置かず、一日ずつ答えてもらう。
  // 「月末まで表示しない」を押すと、その月のあいだは出さない。ただし25日からは、来月の合奏だけを出す
  let nudged = false;
  let nudgeTop = 0; // 知らせのシートの中の位置。出欠のシートから戻ったときに保つ
  function nudgeOffDate() {
    try {
      const [id, date] = String(localStorage.getItem(NUDGE_OFF_KEY) || '').split(':');
      return id === state.me.id ? date || '' : '';
    } catch (e) { return ''; }
  }
  /** 知らせに出す最初の月と最後の月。今月と来月。「月末まで表示しない」を押した月は、25日から来月だけ、25日より前は出さない */
  function nudgeMonths() {
    const ym = monthOf(state.today);
    const next = addMonth(ym, 1);
    const off = nudgeOffDate();
    if (!off || monthOf(off) !== ym) return [ym, next];
    const late = (d) => parseDate(d).d >= 25;
    if (late(state.today) && !late(off)) return [next, next];
    return null;
  }
  function maybeNudge() {
    if (nudged || !isMember() || !state.today) return;
    nudged = true;
    const months = nudgeMonths();
    if (!months) return;
    const ids = state.days.filter((d) => toneOf(d) === 'tutti' && !isOver(d) && statusOf(d.id) === 'none' && monthOf(d.date) >= months[0] && monthOf(d.date) <= months[1]).map((d) => d.id);
    if (ids.length) { state.nudge = ids; nudgeTop = 0; sheetEnter = true; }
  }
  /** 未回答の合奏のシート。答えた行も閉じるまでは残し、答えた様子を見せる */
  function nudgeSheet() {
    const ds = state.nudge.map((id) => state.days.find((d) => d.id === id)).filter(Boolean);
    if (!ds.length) { state.nudge = null; return ''; }
    const left = ds.filter((d) => statusOf(d.id) === 'none').length;
    const enter = sheetEnter;
    sheetEnter = false;
    return `<div class="sheet-back${enter ? ' enter' : ''}" data-act="close-nudge"></div>
      <section class="sheet nudge-sheet${enter ? ' enter' : ''}" role="dialog" aria-modal="true" aria-label="未回答の合奏">
        <span class="grabber" aria-hidden="true"></span>
        <div class="sheet-head">
          <div><h2>未回答の合奏</h2><p class="title-meta">${left ? `残り${left}件` : 'すべて回答しました'}</p></div>
          <button class="icon close-round" data-act="close-nudge" aria-label="閉じる">${ICON.close}</button>
        </div>
        <div class="sheet-body"><div class="card">${ds.map((d) => dayRow(d, false)).join('')}</div></div>
        <div class="sheet-foot"><button class="link" data-act="nudge-off">月末まで表示しない</button></div>
      </section>`;
  }

  // ---------------- 連絡 ----------------
  // 全員が読め、パートリーダーと管理者が書く。開いた連絡は既読になり、下のタブの鈴の数字が減る
  function noticeDate(n) { return dateLabel(jstDate(n.created_at)); }
  /** 対象のパートの表示。全員なら空。セクションのパートがそろっていれば、弦・木管・金管とまとめて書く */
  function noticeTo(n) {
    const rest = (n.parts || []).slice();
    const out = [];
    for (const k of Object.keys(SECTION_LABEL)) {
      const ids = partsOf(k).map((p) => p.id);
      if (ids.length && ids.every((id) => rest.includes(id))) { out.push(SECTION_LABEL[k]); ids.forEach((id) => rest.splice(rest.indexOf(id), 1)); }
    }
    return out.concat(rest).join('・');
  }
  /**
   * 対象を選ぶ欄。上の切り替えで「全員」か「パートを選ぶ」。パートを選ぶときは、弦・木管・金管・その他の行に
   * パートの札を並べ、行の頭の丸を押すとその行のパートをまとめて選ぶ・外す（一部だけなら丸に横線）。
   * 動きは app の change（syncTargets）で、描き直さずに切り替える。サーバーに送るのはパートだけ
   */
  function targetGroups() {
    const groups = Object.keys(SECTION_LABEL).map((k) => [k, SECTION_LABEL[k], partsOf(k)]);
    const other = state.parts.filter((p) => !sectionOf(p.id));
    if (other.length) groups.push(['other', 'その他', other]);
    return groups.filter((g) => g[2].length);
  }
  function noticeTargets(selected) {
    const sel = selected || [];
    const some = sel.length > 0;
    const rows = targetGroups().map(([k, label, ps]) => `<div class="tg-row">
        <label class="tg-sec"><input type="checkbox" name="section" value="${k}" aria-label="${label}をすべて選択"><span class="tg-mark" aria-hidden="true">${ICON.check}</span><span>${label}</span></label>
        <div class="tg-parts">${ps.map((p) => `<label class="tg-chip"><input type="checkbox" name="parts" value="${esc(p.id)}" data-sec="${k}"${sel.includes(p.id) ? ' checked' : ''}><span>${esc(p.id)}</span></label>`).join('')}</div>
      </div>`).join('');
    return `<fieldset class="targets"><legend>宛先</legend>
      <div class="seg tg-scope" role="radiogroup">
        <label><input type="radio" name="scope" value="all"${some ? '' : ' checked'}><span>全員</span></label>
        <label><input type="radio" name="scope" value="parts"${some ? ' checked' : ''}><span>パートを指定</span></label>
      </div>
      <div class="card tg-card"${some ? '' : ' hidden'}>${rows}</div>
      <p class="tg-sum" aria-live="polite"></p>
    </fieldset>`;
  }
  /** 対象の欄の見た目をそろえる。行の頭の丸（全部・一部・なし）と、選んだパートのまとめ */
  function syncTargets(box) {
    const parts = [...box.querySelectorAll('input[name="parts"]')];
    for (const sec of box.querySelectorAll('input[name="section"]')) {
      const ps = parts.filter((x) => x.dataset.sec === sec.value);
      const n = ps.filter((x) => x.checked).length;
      sec.checked = n === ps.length;
      sec.indeterminate = n > 0 && n < ps.length;
    }
    const scope = box.querySelector('input[name="scope"]:checked').value;
    box.querySelector('.tg-card').hidden = scope !== 'parts';
    const chosen = parts.filter((x) => x.checked).map((x) => x.value);
    box.querySelector('.tg-sum').textContent = scope === 'parts' && chosen.length ? `宛先：${noticeTo({ parts: chosen })}` : '';
  }
  function viewNews() {
    const ns = state.notices || [];
    const rows = ns.map((n) => `<button class="news-row${n.read ? '' : ' unread'}" data-act="open-notice" data-id="${esc(n.id)}">
        <span class="news-dot" aria-hidden="true"></span>
        <span class="main"><span class="news-top"><b>${esc(n.title)}</b><small>${esc(noticeDate(n))}</small></span>
        ${noticeTo(n) ? `<span class="news-to">${esc(noticeTo(n))}</span>` : ''}
        ${n.body ? `<span class="news-preview">${esc(n.body)}</span>` : ''}</span>
        <span class="sr">${n.read ? '' : '未読'}</span>
      </button>`).join('');
    const add = state.canPost ? `<button class="icon" data-act="new-notice" aria-label="連絡を作成">${ICON.plus}</button>` : '';
    return page(`
      ${messages()}
      ${state.notices === null ? '' : `<div class="card news">${rows || '<div class="empty">連絡はまだありません</div>'}</div>`}
      ${state.noticeSheet ? noticeSheet() : ''}
    `, { left: '<h1 class="mv-title">連絡</h1>', right: add, cls: 'home-top' });
  }
  function viewNotice() {
    const n = (state.notices || []).find((x) => x.id === state.noticeId);
    if (!n) { state.view = 'news'; return viewNews(); }
    const tools = n.mine ? `<button class="icon" data-act="edit-notice" aria-label="編集">${ICON.edit}</button><button class="icon danger" data-act="del-notice" aria-label="削除">${ICON.trash}</button>` : '';
    return page(`
      <div class="title-block">
        <h1 class="large">${esc(n.title)}</h1>
        <p class="title-meta">${esc(noticeDate(n))}　${esc(n.by)}</p>
        ${noticeTo(n) ? `<p class="title-meta">宛先：${esc(noticeTo(n))}</p>` : ''}
      </div>
      ${messages()}
      ${n.body ? `<div class="card pad notice-body">${esc(n.body)}</div>` : ''}
      ${state.noticeSheet ? noticeSheet() : ''}
    `, { back: ['go-news', '連絡'], right: tools, cls: 'notice-top' });
  }
  /** 連絡を書く・直すシート */
  function noticeSheet() {
    const edit = state.noticeSheet === 'edit';
    const n = edit ? (state.notices || []).find((x) => x.id === state.noticeId) || {} : {};
    const title = edit ? '連絡を編集' : '連絡を作成';
    const enter = sheetEnter;
    sheetEnter = false;
    return `<div class="sheet-back${enter ? ' enter' : ''}" data-act="close-notice"></div>
      <section class="sheet${enter ? ' enter' : ''}" role="dialog" aria-modal="true" aria-label="${title}">
        <span class="grabber" aria-hidden="true"></span>
        <div class="sheet-head">
          <h2>${title}</h2>
          <button class="icon close-round" data-act="close-notice" aria-label="閉じる">${ICON.close}</button>
        </div>
        <div class="sheet-body">${state.error ? `<div class="error" role="alert">${esc(state.error)}</div>` : ''}
          <form data-form="notice" class="stack">
            ${noticeTargets(n.parts)}
            <label class="field">件名<input class="input" name="title" value="${esc(n.title || '')}" maxlength="40" required></label>
            <label class="field">本文<textarea class="textarea" name="body" rows="6" maxlength="2000">${esc(n.body || '')}</textarea></label>
            <button class="cta" type="submit">${edit ? '保存する' : '掲載する'}</button>
          </form>
        </div>
      </section>`;
  }
  async function loadNotices() {
    const r = await api('notices');
    if (!r.ok) { if (r.code !== 'UNAUTHORIZED') state.error = r.message; return; }
    state.notices = r.notices;
    state.unread = r.unread;
    state.canPost = r.canPost;
  }

  // ---------------- 出欠の入力 ----------------
  /** 出欠を答える欄。ホームのシートで使う */
  function answerForm(d, a, past, kinds) {
    const dis = past ? ' disabled' : '';
    return `<form data-form="answer" class="stack">
        <div class="choices${kinds.length === 3 ? ' three' : ''}" role="radiogroup" aria-label="出欠">
          ${kinds.map((k) => `<label class="choice"><input type="radio" name="status" value="${k}"${a.status === k ? ' checked' : ''}${dis}><span class="${k}">${STATUS_LABEL[k]}</span></label>`).join('')}
        </div>
        <div class="at-box"${a.status === 'late' || a.status === 'early' ? '' : ' hidden'}>
          <label class="field" for="at">時刻（任意）</label>
          <input id="at" name="at" class="input" type="time" data-value="${esc(a.at || '')}"${dis}>
        </div>
        <div class="reason-box"${a.status === 'absent' ? '' : ' hidden'}>
          <div class="label-row">
            <label for="reason">欠席理由（任意）</label>
            ${tip('欠席理由の公開範囲', '欠席理由を確認できるのは、本人・所属パートのパートリーダー・管理者だけです。')}
          </div>
          <textarea id="reason" name="reason" class="textarea" rows="4" maxlength="200"${dis}>${esc(a.reason)}</textarea>
        </div>
        ${past ? '' : `<button class="cta" type="submit"${a.status && a.status !== 'attend' ? '' : ' hidden'}>送信する</button>`}
      </form>`;
  }
  /** ホームの上に下から開く、出欠を答えるシート。練習の行を押すと開き、四つから選ぶ。過ぎた日は見るだけ */
  function answerSheet() {
    const d = state.days.find((x) => x.id === state.answerSheet);
    if (!d) return '';
    const a = state.answers[d.id] || { status: '', reason: '' };
    const enter = sheetEnter;
    sheetEnter = false;
    return `<div class="sheet-back${enter ? ' enter' : ''}" data-act="close-answer"></div>
      <section class="sheet ans-sheet${enter ? ' enter' : ''}" role="dialog" aria-modal="true" aria-label="${esc(dateLabel(d.date))}の出欠">
        <span class="grabber" aria-hidden="true"></span>
        <div class="sheet-head">
          <div><h2>${esc(dateLabel(d.date))}</h2><p class="title-meta">${esc(metaLabel(d))}</p>${d.note ? `<p class="title-meta">${esc(d.note)}</p>` : ''}</div>
          <button class="icon close-round" data-act="close-answer" aria-label="閉じる">${ICON.close}</button>
        </div>
        <div class="sheet-body">${state.error ? `<div class="error" role="alert">${esc(state.error)}</div>` : ''}${answerForm(d, a, d.date < state.today, ['attend', 'late', 'early', 'absent'])}</div>
      </section>`;
  }

  // ---------------- パート別の出欠（一覧） ----------------
  // 出席の人は人数だけにまとめ、押すと名前が出る
  function viewRoster() {
    if (!state.days.length) return page('<div class="empty">練習日はまだありません</div>', { title: '一覧' });
    // 上の並びには終わっていない練習日だけを出す。終わった日はカレンダーから選ぶ
    const ahead = state.days.filter((d) => !isOver(d));
    const perDate = {};
    ahead.forEach((d) => { perDate[d.date] = (perDate[d.date] || 0) + 1; });
    const chips = ahead.map((d) => {
      const p = parseDate(d.date);
      // 同じ日に二つ以上あるときは、月と曜日の代わりに開始の時刻（なければ種類）を出して見分ける
      const small = perDate[d.date] > 1 ? (d.st || d.kind || `${p.m}/${WEEKDAYS[p.wd]}`) : `${p.m}/${WEEKDAYS[p.wd]}`;
      return `<button class="day-chip" data-act="roster-day" data-id="${esc(d.id)}" aria-pressed="${d.id === state.rosterDay}" aria-label="${esc(dateLabel(d.date) + ' ' + metaLabel(d))}"><small>${esc(small)}</small><b>${p.d}</b></button>`;
    }).join('');
    const r = state.roster;
    // 日付の並びとカレンダーのボタンは上の帯の下の段に置き、画面を流しても上に残す
    const bar = `<div class="days-bar">
        <div class="day-chips" role="group" aria-label="練習日">${chips}</div>
        <button class="cal-btn" data-act="roster-cal" aria-expanded="${state.rosterCal}" aria-label="カレンダーから選択">${ICON.cal}</button>
      </div>`;
    return page(`
      ${messages()}
      ${state.rosterCal ? rosterCalendar() : ''}
      ${r ? `<div class="roster-body${r.day.id === state.rosterDay ? '' : ' loading'}">${rosterBody(r)}</div>` : ''}
    `, { title: '一覧', sub: bar });
  }
  /** 出欠ごとの人数 */
  function countOf(ms) {
    const c = { attend: 0, late: 0, early: 0, absent: 0, none: 0 };
    ms.forEach((m) => { c[m.status] += 1; });
    return c;
  }
  /** 選んだ練習日の人数・帯・絞り込みと、パートごとの一覧 */
  function rosterBody(r) {
    // 団員には自分のパート（Vn など）・自分のセクション（弦・木管・金管。打楽器はなし）・全体の順に出す。
    // 管理用パスワードで入ったときは三つのセクションと全体
    const filters = [];
    if (isMember()) {
      if (state.parts.some((p) => p.id === state.me.part)) filters.push(['mine', state.me.part]);
      const sec = sectionOf(state.me.part);
      if (sec) filters.push([sec, SECTION_LABEL[sec]]);
    } else {
      Object.keys(SECTION_LABEL).forEach((k) => filters.push([k, SECTION_LABEL[k]]));
    }
    filters.push(['all', '全体']);
    const group = filters.some(([k]) => k === state.rosterGroup) ? state.rosterGroup : 'all';
    const groupParts = partsOf(group).map((p) => p.id);
    const shown = r.members.filter((m) => groupParts.includes(m.part));
    const t = countOf(shown);
    const all = shown.length || 1;
    const showReasons = state.rosterReasons;
    const order = { attend: 0, late: 1, early: 2, absent: 3, none: 4 }; // 出席の人を先に並べる
    const sections = groupParts.map((pid) => {
      const ms = shown.filter((m) => m.part === pid);
      if (!ms.length) return '';
      const c = countOf(ms);
      const bits = ['出席 ' + c.attend];
      if (c.late + c.early) bits.push('遅刻・早退 ' + (c.late + c.early));
      if (c.absent) bits.push('欠席 ' + c.absent);
      if (c.none) bits.push('未回答 ' + c.none);
      const sorted = ms.slice().sort((x, y) => order[x.status] - order[y.status]);
      return `<section class="card"><div class="part-head"><h2>${esc(pid)}</h2><span>${bits.join('  ')}</span></div>
          ${sorted.map((m) => `<div class="person"><div class="person-row"><span>${esc(m.name)}</span><span class="pill ${m.status}">${esc(statusText(m))}</span></div>
            ${showReasons && m.reason ? `<p class="reason">${esc(m.reason)}</p>` : ''}</div>`).join('')}
        </section>`;
    }).join('');
    const groupLabel = Object.fromEntries(filters)[group];
    const part = t.late + t.early;
    return `<section class="card pad">
          <div class="sum-head"><h1>${esc(dateLabel(r.day.date))}</h1><span>${groupLabel} ${shown.length}人</span></div>
          ${metaLabel(r.day) ? `<span class="sum-meta">${esc(metaLabel(r.day))}</span>` : ''}
          <div class="bar" aria-hidden="true"><span class="attend" style="width:${t.attend / all * 100}%"></span><span class="late" style="width:${part / all * 100}%"></span><span class="absent" style="width:${t.absent / all * 100}%"></span></div>
          <div class="counts"><div class="attend"><small><i class="dot attend"></i>出席</small><b>${t.attend}</b></div><div class="late"><small><i class="dot late"></i>遅刻・早退</small><b>${part}</b></div><div class="absent"><small><i class="dot absent"></i>欠席</small><b>${t.absent}</b></div><div><small><i class="dot none"></i>未回答</small><b>${t.none}</b></div></div>
        </section>
        <div class="filter-row">
          <div class="seg" role="group" aria-label="絞り込み">
            ${filters.map(([k, l]) => `<button data-act="roster-group" data-g="${k}" aria-pressed="${group === k}">${l}</button>`).join('')}
          </div>
          ${r.canReadReasons ? `<button class="icon reason-btn" data-act="roster-reasons" aria-pressed="${showReasons}" aria-label="${showReasons ? '欠席理由を非表示' : '欠席理由を表示'}" title="${showReasons ? '欠席理由を非表示' : '欠席理由を表示'}">${showReasons ? ICON.eye : ICON.eyeOff}</button>` : ''}
        </div>
        ${sections || '<div class="empty">団員はまだいません</div>'}`;
  }
  /** 一覧の練習日を選ぶ月のカレンダー。練習のある日だけ押せる。同じ日に二つあるときは、押すたびに次の練習に移る */
  function rosterCalendar() {
    const g = monthGrid(state.rosterMonth);
    const byDate = {};
    for (const d of state.days) if (monthOf(d.date) === state.rosterMonth) (byDate[d.date] = byDate[d.date] || []).push(d);
    let cells = '';
    for (let i = 0; i < g.first; i++) cells += '<div class="cal-cell"></div>';
    for (let n = 1; n <= g.count; n++) {
      const date = g.date(n);
      const ds = byDate[date];
      const today = date === state.today;
      if (ds) {
        // 同じ日に練習が二つ以上あれば、点もその数だけ並べる
        const label = `${g.m}月${n}日${ds.length > 1 ? ` 練習${ds.length}件` : ''}${isMember() ? ' ' + ds.map((d) => STATUS_LABEL[statusOf(d.id)]).join('・') : ''}`;
        const i = ds.findIndex((d) => d.id === state.rosterDay);
        cells += `<div class="cal-cell"><button class="cal-day${today ? ' today' : ''}" data-act="roster-day" data-id="${esc(ds[(i + 1) % ds.length].id)}" aria-label="${esc(label)}" aria-pressed="${i >= 0}">
          <span>${n}</span>${isMember() ? `<span class="dots">${ds.map((d) => `<span class="dot ${statusOf(d.id)}"></span>`).join('')}</span>` : ''}</button></div>`;
      } else {
        cells += `<div class="cal-cell"><span class="cal-num${today ? ' today' : ''}">${n}</span></div>`;
      }
    }
    return `<div class="card cal">
      <div class="cal-head">
        <button class="icon" data-act="month" data-n="-1" aria-label="前の月">${ICON.back}</button>
        <span class="cal-title">${g.y}年${g.m}月</span>
        <button class="icon" data-act="month" data-n="1" aria-label="次の月">${ICON.next}</button>
      </div>
      ${weekRow()}
      <div class="cal-grid">${cells}</div>
    </div>`;
  }

  // ---------------- 設定 ----------------
  function viewProfile() {
    const keys = state.passkeys;
    return page(`
      <h1 class="large">設定</h1>
      ${messages()}
      <section class="card pad">
        <form data-form="profile" class="stack">
          ${nameFields(state.me)}
          ${partPicker(state.me.part)}
          <button class="cta" type="submit">保存する</button>
        </form>
      </section>
      <details class="card pad fold">
        <summary><h2>暗証番号</h2>${ICON.down}</summary>
        <form data-form="pin" class="stack fold-body">
          <label class="field">現在の暗証番号<input class="input" type="password" name="pin" inputmode="numeric" pattern="[0-9]{4,8}" minlength="4" maxlength="8" autocomplete="current-password" required></label>
          <label class="field">新しい暗証番号<input class="input" type="password" name="newPin" inputmode="numeric" pattern="[0-9]{4,8}" minlength="4" maxlength="8" autocomplete="new-password" placeholder="4〜8桁の数字" required></label>
          <button class="ghost wide-btn" type="submit">変更する</button>
        </form>
      </details>
      ${PASSKEY ? `<section class="card">
        <div class="part-head"><div class="label-row"><h2>パスキー</h2>${passkeyInfo()}</div><span>${keys ? keys.length + '件' : ''}</span></div>
        ${keys && keys.length ? keys.map((k) => `<div class="list-row"><div class="main"><b>作成：${esc(dateLabel(jstDate(k.created_at)))}</b><small>${k.last_used ? '最終使用：' + esc(dateLabel(jstDate(k.last_used))) : '未使用'}</small></div>
          <div class="actions"><button class="ghost icon danger" data-act="passkey-delete" data-id="${esc(k.id)}" aria-label="削除" title="削除">${ICON.trash}</button></div></div>`).join('') : ''}
        <div class="pad-box"><button class="ghost wide-btn" data-act="passkey-create">パスキーを作成する</button></div>
      </section>` : ''}
    `, { back: ['go-home', '練習日'] });
  }

  // ---------------- プライバシーポリシー ----------------
  /** privacy.js・manual.js の見出しと段落を、同じ形のカードで並べる。段落が { b, t } なら b を太字の一行にする */
  function docSections(doc) {
    return (doc.sections || []).map((sec) => `<section class="card pad doc"><h2>${esc(sec.h)}</h2>${sec.p.map((t) => (typeof t === 'string' ? `<p>${esc(t)}</p>` : `<p class="point"><strong>${esc(t.b)}</strong>${esc(t.t)}</p>`)).join('')}</section>`).join('');
  }
  function viewPrivacy() {
    const doc = window.PRIVACY || { sections: [] };
    const dates = [`${doc.ENACTED}制定`].concat((doc.REVISED || []).map((d) => `${d}改定`));
    const body = `
      <h1 class="large">プライバシーポリシー</h1>
      <p class="doc-date">${dates.map(esc).join('、')}</p>
      ${docSections(doc)}`;
    return state.me ? page(body, { back: ['go-home', '戻る'] }) : top('', `<button class="nav-back" data-act="go-home">${ICON.back}<span>戻る</span></button>`) + `<main>${body}</main>`;
  }

  // ---------------- 手引き（パートリーダーと管理者） ----------------
  function viewManual() {
    const doc = window.MANUAL || { title: '', sections: [] };
    return page(`
      <h1 class="large">${esc(doc.title)}</h1>
      ${docSections(doc)}`, { back: ['manual-back', '管理'] });
  }
  /** 手引きから、管理の団員のタブに戻る */
  function backToAdmin() {
    state.view = 'admin';
    state.adminTab = 'members';
    render();
    window.scrollTo(0, 0);
  }

  // ---------------- 管理 ----------------
  function viewAdmin() {
    const a = state.admin;
    if (!a) return page('<div class="empty">読み込み中…</div>', { title: '管理' });
    const admin = isAdmin();
    // パートリーダーには練習日と団員（暗証番号の再設定だけ）
    const tabList = admin ? ADMIN_TABS : ADMIN_TABS.filter(([k]) => k === 'days' || k === 'members');
    const tab = tabList.some(([k]) => k === state.adminTab) ? state.adminTab : 'days';
    const body = { days: adminDays, members: adminMembers, parts: adminParts, records: adminRecords }[tab](a);
    return page(`
      ${`<div class="seg" role="group" aria-label="管理メニュー">${tabList.map(([k, l]) => `<button data-act="admin-tab" data-tab="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>`}
      ${state.daySheet ? (state.flash ? `<div class="flash" role="status">${esc(state.flash)}</div>` : '') : messages()}
      ${body}
    `, { title: '管理' });
  }

  // 管理: 練習日（パートリーダーも使える）
  function adminDays(a) {
    // 一月ずつ出し、左右の矢印かなぞりで前後の月に替える。はじめは今月
    const ym = state.adminMonth || monthOf(state.today);
    const [y, m] = ym.split('-').map(Number);
    const up = a.days.filter((d) => d.date >= state.today);
    const days = a.days.filter((d) => monthOf(d.date) === ym);
    // 下書きも同じ月の一覧に日付の順で混ぜ、点線と「下書き」のカードで見分ける
    const drafts = (a.drafts || []).filter((d) => monthOf(d.date) === ym).map((d) => Object.assign({ draft: true }, d));
    const ds = days.concat(drafts).sort((x, y) => (x.date + x.st < y.date + y.st ? -1 : x.date + x.st > y.date + y.st ? 1 : 0));
    const away = ym !== monthOf(state.today);
    const nd = (a.drafts || []).length;
    return `<section class="card">
        <div class="part-head"><h2>練習日</h2><div class="head-end"><span>今後${up.length}件${nd ? ` ・ 下書き${nd}件` : ''}</span><button class="ghost icon" data-act="add-day" aria-label="練習日を追加" title="練習日を追加">${ICON.plus}</button></div></div>
      </section>
      <div class="adm-month">
        <div class="adm-month-head">
          <h2 class="month-label">${y !== parseDate(state.today).y ? y + '年' : ''}${m}月 ${days.length}件${drafts.length ? ` ・ 下書き${drafts.length}件` : ''}</h2>
          ${away ? '<button class="mv-today" data-act="admin-this-month">今月</button>' : ''}
          <button class="icon" data-act="admin-month" data-n="-1" aria-label="前の月">${ICON.back}</button>
          <button class="icon" data-act="admin-month" data-n="1" aria-label="次の月">${ICON.next}</button>
        </div>
        <div class="adm-body">${ds.length ? `<section class="card">${ds.map((d) => (d.draft ? draftRow(d) : adminDayRow(d))).join('')}</section>` : '<div class="empty">この月の練習日はありません</div>'}</div>
      </div>
      ${a.trash && a.trash.length ? `<details class="card fold trash"${state.trashOpen ? ' open' : ''}>
        <summary data-act="toggle-trash"><h2>削除した練習日</h2><span class="count">${a.trash.length}</span>${ICON.down}</summary>
        ${a.trash.map((d) => `<div class="list-row"><span class="ag-bar ${toneOf(d)}"></span><div class="main"><b>${esc(dateLabel(d.date))}</b><small>${esc([metaLabel(d), d.answers ? `回答${d.answers}人` : ''].filter(Boolean).join(' ・ '))}</small></div>
          <div class="actions tight"><button class="ghost" data-act="restore-day" data-id="${esc(d.id)}">復元</button></div></div>`).join('')}
      </details>` : ''}
      ${state.daySheet ? daySheet() : ''}`;
  }
  function adminDayRow(d) {
    return `<div class="list-row${d.date < state.today ? ' past' : ''}"><span class="ag-bar ${toneOf(d)}"></span><div class="main"><b>${esc(dateLabel(d.date))}</b><small>${d.noentry ? '<span class="badge">出欠なし</span> ' : ''}${esc([metaLabel(d), d.note].filter(Boolean).join(' ・ '))}</small></div>
          ${rowMenu(d, [['copy-day', '複製', ICON.copy], ['edit-day', '編集', ICON.edit]], 'delete-day')}</div>`;
  }
  /** 下書きの行。右の三点メニューで公開・編集・削除を1件ずつ */
  function draftRow(d) {
    return `<div class="list-row draft${d.date < state.today ? ' past' : ''}"><span class="ag-bar ${toneOf(d)} draft"></span><div class="main"><b>${esc(dateLabel(d.date))}</b><small><span class="badge">下書き</span> ${d.noentry ? '<span class="badge">出欠なし</span> ' : ''}${esc([metaLabel(d) || '種類未設定', d.note].filter(Boolean).join(' ・ '))}</small></div>
          ${rowMenu(d, [['publish-draft', '公開', ICON.publish], ['open-draft', '編集', ICON.edit]], 'delete-draft')}</div>`;
  }
  /** 行の右の三点ボタンと、押すと開くメニュー。削除は区切って赤で最後に置く */
  function rowMenu(d, items, del) {
    const id = esc(d.id);
    return `<details class="row-menu"><summary aria-label="${esc(dateLabel(d.date))}の操作">${ICON.more}</summary><div class="menu">
      ${items.map(([act, label, icon]) => `<button data-act="${act}" data-id="${id}">${label}${icon}</button>`).join('')}
      <hr class="menu-sep">
      <button class="danger" data-act="${del}" data-id="${id}">削除${ICON.trash}</button>
    </div></details>`;
  }
  /** 練習日を足す・直すシート。一覧の上に重ねて開くので、閉じれば一覧の同じ位置に戻る */
  function daySheet() {
    const e = state.editDay || {};
    const draft = state.daySheet === 'draft';
    const edit = state.daySheet === 'edit' || draft;
    const title = draft ? '下書きを編集' : edit ? '練習日を編集' : '練習日を追加';
    const enter = sheetEnter;
    sheetEnter = false;
    const body = draft ? `<form data-form="draft" class="form-grid">
          <label class="field full">日付<input class="input" type="date" name="date" value="${esc(state.draft.date || '')}" required></label>
          ${dayFields(state.draft)}
          <button class="cta full" type="submit">公開する</button>
          <button class="ghost full" type="button" data-act="update-draft">下書きを保存する</button>
        </form>` : edit ? `<form data-form="day" class="form-grid">
          <label class="field full">日付<input class="input" type="date" name="date" value="${esc(e.date || '')}" required></label>
          ${dayFields(e)}
          <button class="cta full" type="submit">保存する</button>
        </form>` : `${pickCalendar()}
        <form data-form="days" class="form-grid">
          ${dayFields(state.draft)}
          <button class="cta full" type="submit"${state.picked.length ? '' : ' disabled'}>${state.picked.length ? `${state.picked.length}日を追加する` : '日付を選択してください'}</button>
          <button class="ghost full" type="button" data-act="save-draft"${state.picked.length ? '' : ' disabled'}>下書きとして保存する</button>
        </form>`;
    return `<div class="sheet-back${enter ? ' enter' : ''}" data-act="close-sheet"></div>
      <section class="sheet${enter ? ' enter' : ''}" role="dialog" aria-modal="true" aria-label="${title}">
        <span class="grabber" aria-hidden="true"></span>
        <div class="sheet-head">
          <div class="label-row"><h2>${title}</h2>${edit ? '' : tip('日付の選び方', '複数の日付を選択できます。曜日を押すと、その月の該当する曜日をまとめて選択できます。')}</div>
          <div class="head-end">${!edit && state.picked.length ? '<button class="link" data-act="pick-clear">選択を解除</button>' : ''}<button class="icon close-round" data-act="close-sheet" aria-label="閉じる">${ICON.close}</button></div>
        </div>
        <div class="sheet-body">${state.error ? `<div class="error" role="alert">${esc(state.error)}</div>` : ''}${body}</div>
      </section>`;
  }
  let sheetEnter = false; // 開いた直後の1回だけ、下から出てくる動きをつける
  const quickSending = {}; // リストのチェックで、送っている途中の練習日
  function openSheet(kind) { state.daySheet = kind; state.error = ''; state.flash = ''; sheetEnter = true; render(); }
  /** 下書きを1件、下書きのシートで開く。足すシートの入れかけ（state.draft）は取っておき、閉じたら戻す */
  let addDraftKept = null;
  function openDraft(id) {
    const d = ((state.admin && state.admin.drafts) || []).find((x) => x.id === id);
    if (!d) return;
    state.editDay = null;
    state.draftId = d.id;
    addDraftKept = state.draft;
    state.draft = { date: d.date, kind: d.kind, st: d.st, en: d.en, note: d.note, noentry: d.noentry };
    state.adminMonth = monthOf(d.date);
    openSheet('draft');
  }
  function closeSheet() {
    if (state.daySheet === 'draft') { state.draftId = ''; state.draft = addDraftKept || {}; addDraftKept = null; }
    state.daySheet = ''; state.editDay = null; state.error = ''; render();
  }
  /** 下書きのシートの欄の今の値 */
  function draftForm() {
    const f = app.querySelector('form[data-form="draft"]');
    return f ? kindOf(Object.fromEntries(new FormData(f))) : {};
  }
  /** 練習日の種類・時刻・メモの欄 */
  function dayFields(v) {
    // 選択肢にない種類（本番・授業など）は「その他」にして、下の欄に書く
    const other = v.kindSel === 'other' || (!!v.kind && !KINDS.includes(v.kind));
    const sel = other ? 'other' : (v.kind || KINDS[0]);
    return `<label class="field full">種類<select class="select" name="kindSel">${KINDS.map((k) => `<option value="${k}"${sel === k ? ' selected' : ''}>${k}</option>`).join('')}<option value="other"${other ? ' selected' : ''}>その他</option></select></label>
      <label class="field full kind-other"${other ? '' : ' hidden'}>その他の種類<input class="input" name="kindOther" value="${esc(other ? v.kind || '' : '')}" maxlength="20"></label>
      <label class="field">開始時刻<input class="input" type="time" name="st" data-value="${esc(v.st || '')}"></label>
      <label class="field">終了時刻<input class="input" type="time" name="en" data-value="${esc(v.en || '')}"></label>
      <label class="field full">メモ<input class="input" name="note" value="${esc(v.note || '')}" maxlength="100"></label>
      <label class="switch full"><input type="checkbox" name="noentry"${v.noentry && v.noentry !== '0' ? ' checked' : ''}><span>出欠をとらない</span>${tip('出欠をとらない予定', '授業や祝日など、カレンダーに表示するだけの予定として登録します。')}</label>`;
  }
  /** 練習日をまとめて足すときの、日付を何日でも選べるカレンダー */
  function pickCalendar() {
    const g = monthGrid(state.pickMonth);
    const has = new Set(state.admin.days.map((d) => d.date));
    let cells = '';
    for (let i = 0; i < g.first; i++) cells += '<div class="cal-cell"></div>';
    for (let n = 1; n <= g.count; n++) {
      const date = g.date(n);
      const on = state.picked.includes(date);
      const label = `${g.m}月${n}日${has.has(date) ? ' 練習日あり' : ''}`;
      cells += `<div class="cal-cell"><button type="button" class="pick-day${date === state.today ? ' today' : ''}${date < state.today ? ' past' : ''}" data-act="pick-day" data-date="${date}" aria-pressed="${on}" aria-label="${esc(label)}">
        <span>${n}</span><span class="dot${has.has(date) ? ' set' : ' none'}"></span></button></div>`;
    }
    return `<div class="cal pick">
      <div class="cal-head">
        <button class="icon" data-act="pick-month" data-n="-1" aria-label="前の月">${ICON.back}</button>
        <span class="cal-title">${g.y}年${g.m}月</span>
        <button class="icon" data-act="pick-month" data-n="1" aria-label="次の月">${ICON.next}</button>
      </div>
      <div class="cal-week">${[...WEEKDAYS].map((w, i) => `<button type="button" class="pick-wd" data-act="pick-weekday" data-wd="${i}" aria-label="${g.y}年${g.m}月の${w}曜日をまとめて選択">${w}</button>`).join('')}</div>
      <div class="cal-grid">${cells}</div>
    </div>`;
  }
  /** 種類・時刻・メモの入れかけを、描き直しても消えないよう取っておく */
  function keepDraft() {
    const f = app.querySelector('form[data-form="days"]');
    if (f) state.draft = kindOf(Object.fromEntries(new FormData(f)));
    else if (state.daySheet === 'draft') state.draft = draftForm();
  }
  /** 種類の選択（kindSel）と「その他」の欄（kindOther）から、送る種類（kind）を決める */
  function kindOf(f) {
    const r = Object.assign({}, f, { kind: f.kindSel === 'other' ? (f.kindOther || '').trim() : f.kindSel });
    delete r.kindOther;
    return r;
  }
  function togglePicked(dates, on) {
    const set = new Set(state.picked);
    for (const d of dates) { if (on) set.add(d); else set.delete(d); }
    state.picked = [...set].sort();
  }

  // 管理: 団員と合言葉。パートリーダーには団員の暗証番号の再設定だけを出す
  function adminMembers(a) {
    if (!isAdmin()) return officerMembers(a);
    const sel = state.selMembers.filter((id) => a.members.some((m) => m.id === id));
    return `<section class="card">
        <div class="part-head"><h2>団員</h2>${sel.length ? `<button class="ghost danger" data-act="delete-members">${sel.length}人を削除</button>` : `<span>${a.members.length}人</span>`}</div>
      </section>
      ${memberSections(a, (m) => `<div class="list-row">
          <label class="check"><input type="checkbox" data-change="sel-member" value="${esc(m.id)}"${sel.includes(m.id) ? ' checked' : ''}><span class="sr">${esc(m.name)}を選択</span></label>
          <div class="main"><b>${esc(m.name)}</b></div>
          <div class="actions">
            ${resetButton(m)}
            <label class="sr" for="role-${esc(m.id)}">${esc(m.name)}の役割</label>
            <select class="select" id="role-${esc(m.id)}" data-change="role" data-id="${esc(m.id)}">${a.roles.map((r) => `<option value="${r}"${r === m.role ? ' selected' : ''}>${ROLE_LABEL[r]}</option>`).join('')}</select>
          </div></div>`)}
      ${manualLink()}
      <details class="card pad fold"${a.open ? '' : ' open'}>
        <summary><h2>合言葉</h2><span class="badge${a.open ? ' on' : ''}">${a.open ? '設定済み' : '未設定'}</span>${ICON.down}</summary>
        <form data-form="passphrase" class="inline">
          <label class="sr" for="passphrase">新しい合言葉</label>
          <input class="input" id="passphrase" name="passphrase" autocomplete="off" minlength="4" maxlength="64" required>
          <button class="ghost" type="submit">${a.open ? '変更する' : '設定する'}</button>
        </form>
      </details>`;
  }
  function officerMembers(a) {
    return `<section class="card">
        <div class="part-head"><h2>団員</h2><span>${a.members.length}人</span></div>
      </section>
      ${memberSections(a, (m) => `<div class="list-row">
          <div class="main"><b>${esc(m.name)}</b>${m.role !== 'member' ? `<small>${ROLE_LABEL[m.role]}</small>` : ''}</div>
          ${m.role === 'member' ? `<div class="actions tight">${resetButton(m)}</div>` : ''}</div>`)}
      ${manualLink()}`;
  }
  /** 暗証番号の再設定の手引きを開くボタン（団員のタブのいちばん下） */
  function manualLink() {
    return `<button class="link center" data-act="go-manual">${esc((window.MANUAL || {}).title || '')}</button>`;
  }
  /** 暗証番号を仮の番号に再設定するボタン（鍵のアイコン） */
  function resetButton(m) {
    return `<button class="ghost icon" data-act="reset-pin" data-id="${esc(m.id)}" aria-label="${esc(m.name)}の暗証番号を再設定" title="暗証番号を再設定">${ICON.key}</button>`;
  }
  /** 団員をパートの並び順でまとめる。パートの一覧にないパートの人は最後に */
  function memberGroups(a) {
    const order = a.parts.map((p) => p.id);
    const by = {};
    a.members.forEach((m) => { (by[m.part] = by[m.part] || []).push(m); });
    const extra = Object.keys(by).filter((k) => !order.includes(k)).sort();
    return [...order, ...extra].filter((k) => by[k]).map((k) => [k, by[k]]);
  }
  /** 団員をパートごとのカードに分ける。row は1人分の HTML を作る */
  function memberSections(a, row) {
    const groups = memberGroups(a);
    if (!groups.length) return '<div class="empty">団員はまだいません</div>';
    return groups.map(([part, ms]) => `<section class="card">
        <div class="part-head"><h2>${esc(part)}</h2><span>${ms.length}人</span></div>
        ${ms.map(row).join('')}
      </section>`).join('');
  }

  // 管理: パートの足し引き
  function adminParts(a) {
    const used = {};
    a.members.forEach((m) => { used[m.part] = (used[m.part] || 0) + 1; });
    const group = (g) => `<section class="card">
        <div class="part-head"><h2>${GROUP_LABEL[g]}</h2><span>${a.parts.filter((p) => p.group === g).length}</span></div>
        ${a.parts.filter((p) => p.group === g).map((p) => `<div class="list-row"><div class="main"><b>${esc(p.id)}</b><small>${used[p.id] || 0}人</small></div>
          <div class="actions"><button class="ghost icon danger" data-act="part-delete" data-id="${esc(p.id)}"${used[p.id] ? ' disabled' : ''} aria-label="${esc(p.id)}を削除" title="削除">${ICON.trash}</button></div></div>`).join('')}
      </section>`;
    return `${group('strings')}${group('winds')}
      <section class="card pad">
        <div class="section-title"><h2>パートを追加</h2></div>
        <form data-form="part" class="inline">
          <label class="sr" for="part-id">パート名</label>
          <input class="input" id="part-id" name="id" placeholder="Hp" maxlength="8" pattern="[A-Za-z0-9.]{1,8}" required>
          <label class="sr" for="part-group">区分</label>
          <select class="select fit" id="part-group" name="group">${Object.entries(GROUP_LABEL).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
          <button class="ghost" type="submit">追加する</button>
        </form>
      </section>`;
  }

  // 管理: 記録の書き出しと、年度ごとの片付け
  function adminRecords(a) {
    const thisYear = fiscalYear(state.today);
    const years = [...new Set(a.days.map((d) => fiscalYear(d.date)))].filter((y) => y < thisYear).sort((x, y) => y - x);
    return `<section class="card pad">
        <div class="section-title"><h2>記録の書き出し</h2><button class="ghost" data-act="export">CSVを書き出す</button></div>
      </section>
      <section class="card pad">
        <div class="section-title"><h2>年度ごとに削除</h2></div>
        ${years.length ? `<div class="inline">
          <label class="sr" for="year">年度</label>
          <select class="select" id="year">${years.map((y) => `<option value="${y}">${y}年度</option>`).join('')}</select>
          <button class="ghost danger" data-act="delete-year">書き出して削除</button>
        </div>` : '<div class="empty small">終了した年度の練習日はありません</div>'}
      </section>`;
  }

  // ---------------- 読み込み ----------------
  async function loadHome() {
    const r = await api('home');
    if (!r.ok) { if (r.code !== 'UNAUTHORIZED') state.error = r.message; return false; }
    state.me = r.me;
    state.today = r.today;
    // 下書きは日付ごとに予定の形にして、カレンダーにだけ点線で出す（パートリーダーと管理者だけ届く）
    const drafts = (r.drafts || []).map((x) => Object.assign({}, x, { id: `draft-${x.id}`, draftId: x.id, draft: true }));
    state.events = r.days.concat(drafts).sort((a, b) => (a.date + a.st < b.date + b.st ? -1 : a.date + a.st > b.date + b.st ? 1 : 0));
    state.days = r.days.filter((d) => !d.noentry);
    state.answers = r.answers;
    state.parts = r.parts;
    state.unread = r.unread || 0;
    if (!state.month) { const n = nextDay(); state.month = n ? monthOf(n.date) : monthOf(r.today); }
    return true;
  }
  async function loadRoster(dayId) {
    state.rosterDay = dayId;
    const r = await api('roster', { dayId });
    if (r.ok) { state.rosterCache[dayId] = r; state.parts = r.parts; } else if (r.code !== 'UNAUTHORIZED') state.error = r.message;
    // 読んでいるあいだに別の日が押されていたら、その日の表示を上書きしない
    if (state.rosterDay === dayId && r.ok) state.roster = r;
  }
  /** 一覧で日付を選ぶ。押したらすぐ選んだ印を動かし、読んだことのある日はその内容をすぐ出す */
  function pickRosterDay(dayId) {
    state.rosterCal = false;
    state.error = '';
    state.rosterDay = dayId;
    chipSlide = true;
    if (state.rosterCache[dayId]) state.roster = state.rosterCache[dayId];
    render();
    loadRoster(dayId).then(() => { if (!state.busy && (state.view !== 'roster' || state.rosterDay === dayId)) render(); });
  }
  async function loadAdmin() {
    const r = await api('adminData');
    if (r.ok) state.admin = r; else if (r.code !== 'UNAUTHORIZED') state.error = r.message;
    if (!state.pickMonth) state.pickMonth = monthOf(state.today || new Date().toISOString());
  }
  /** 練習日を変えたあとに、管理画面とホームの両方を読み直す */
  function reloadAll() { return Promise.all([loadAdmin(), loadHome()]); }
  async function openRoster() {
    await loadHome(); // 一覧のタブを押すたびに練習日も取り直す（足された日や消された日を出すため）
    const d = state.days.find((x) => x.id === state.rosterDay) || state.days.find((x) => !isOver(x)) || nextDay();
    state.view = 'roster';
    state.flash = '';
    if (d) { state.rosterMonth = monthOf(d.date); await loadRoster(d.id); }
  }
  /** 管理用パスワードで入ったときは、練習日の代わりに管理画面から始める */
  async function openStart() {
    if (isMember()) state.view = 'home';
    else { state.view = 'admin'; await loadAdmin(); }
  }
  async function afterLogin(r) {
    setToken(r.token);
    state.me = r.me;
    state.rosterCache = {};
    state.flash = '';
    nudged = false; // 入り直したら、未回答の合奏をまた知らせる
    await loadHome();
    if (isMember() && PASSKEY && !r.hasPasskey) state.view = 'offer';
    else await openStart();
    if (location.hash) history.replaceState(null, '', location.pathname);
  }
  /** 登録・ログインを送り、通ればログインのあとの画面へ */
  async function signIn(action, f) {
    const r = await api(action, f);
    if (check(r)) await afterLogin(r);
  }

  // ---------------- 操作（ボタン。data-act の名前で呼ぶ） ----------------
  const ACTIONS = {
    'auth-mode': (el) => { state.authMode = el.dataset.mode; state.error = ''; render(); window.scrollTo(0, 0); },
    'passkey-login': () => run(passkeyLogin),
    'logout': () => run(async () => {
      await api('logout');
      setToken('');
      Object.assign(state, { me: null, view: 'auth', authMode: 'login', days: [], answers: {}, roster: null, rosterCache: {}, admin: null, flash: '', nudge: null, notices: null, unread: 0, noticeSheet: '' });
    }),

    // 画面の行き来
    'go-home': goHome,
    'go-roster': () => run(openRoster),
    'go-news': () => {
      // 前に読んだ一覧があれば先に出し、裏で読み直す
      state.view = 'news'; state.flash = ''; state.error = ''; state.noticeSheet = '';
      render(); window.scrollTo(0, 0);
      loadNotices().then(() => { if (state.view === 'news' && !state.busy && !state.noticeSheet) render(); });
    },
    'open-notice': (el) => {
      const n = (state.notices || []).find((x) => x.id === el.dataset.id);
      if (!n) return;
      state.noticeId = n.id; state.view = 'notice'; state.flash = ''; state.error = '';
      // 開いたら既読にする。数字は待たずに減らし、裏で送る
      if (!n.read && isMember()) {
        n.read = true;
        state.unread = Math.max(0, state.unread - 1);
        api('readNotice', { id: n.id }).then((r) => { if (r.ok) { state.unread = r.unread; if (!state.busy && !app.querySelector('.sheet')) render(); } });
      }
      render(); window.scrollTo(0, 0);
    },
    'new-notice': () => { state.noticeSheet = 'add'; state.error = ''; state.flash = ''; sheetEnter = true; render(); },
    'edit-notice': () => { state.noticeSheet = 'edit'; state.error = ''; state.flash = ''; sheetEnter = true; render(); },
    'close-notice': () => { state.noticeSheet = ''; state.error = ''; render(); },
    'del-notice': () => run(async () => {
      const n = (state.notices || []).find((x) => x.id === state.noticeId);
      if (!n || !confirm(`「${n.title}」を削除しますか？`)) return;
      const r = await api('deleteNotice', { id: n.id });
      if (!check(r)) return;
      Object.assign(state, { notices: r.notices, unread: r.unread, view: 'news', flash: '連絡を削除しました' });
    }),
    'go-privacy': () => { state.view = 'privacy'; state.error = ''; state.flash = ''; render(); window.scrollTo(0, 0); },
    'go-manual': () => { state.view = 'manual'; state.flash = ''; state.error = ''; state.tempPin = null; render(); window.scrollTo(0, 0); },
    'manual-back': () => backToAdmin(),
    'go-admin': () => run(async () => { state.view = 'admin'; state.flash = ''; state.editDay = null; state.daySheet = ''; await loadAdmin(); window.scrollTo(0, 0); }),
    'go-profile': () => run(async () => {
      state.view = 'profile'; state.flash = '';
      const r = await api('passkeys');
      state.passkeys = r.ok ? r.passkeys : [];
    }),
    // 管理用パスワードで入った人が練習を押すと、その日の一覧へ（団員は行を押すと出欠のシートが開く）
    'open-day': (el) => {
      state.flash = '';
      state.error = '';
      state.rosterDay = el.dataset.id;
      return run(openRoster);
    },

    // 練習日（ホーム）
    'home-view': (el) => { state.homeView = el.dataset.v; try { localStorage.setItem(VIEW_KEY, el.dataset.v); } catch (e) { /* 残せなくても動く */ } state.flash = ''; render(); },
    // 札を押すと、待たずに出席（または未回答）にしてから裏で送る。失敗したら元に戻す
    'open-answer': (el) => { state.answerSheet = el.dataset.id; state.error = ''; state.flash = ''; sheetEnter = true; render(); },
    'close-answer': () => { state.answerSheet = ''; state.error = ''; render(); },
    'close-nudge': () => { state.nudge = null; render(); },
    'nudge-off': () => {
      try { localStorage.setItem(NUDGE_OFF_KEY, `${state.me.id}:${state.today}`); } catch (e) { /* 残せない端末では、閉じるだけ */ }
      state.nudge = null;
      render();
    },
    'quick-attend': async (el) => {
      const id = el.dataset.id;
      if (quickSending[id]) return; // 送っている途中に押し直しても受けない（2つ送って順番が入れ替わらないように）
      const before = state.answers[id];
      const status = before && before.status === 'attend' ? 'none' : 'attend';
      const mine = status === 'none' ? undefined : { status, reason: '', at: '' };
      if (mine) state.answers[id] = mine; else delete state.answers[id];
      state.flash = ''; state.error = '';
      render();
      quickSending[id] = true;
      let r;
      try { r = await api('answer', { dayId: id, status }); } finally { delete quickSending[id]; }
      if (r.ok) return;
      // 待つあいだにシートで別の答えを送っていたら、そちらを残す
      if (state.answers[id] === mine) { if (before) state.answers[id] = before; else delete state.answers[id]; }
      check(r);
      render();
    },
    'toggle-past': () => { state.showPast = !state.showPast; render(); },
    'admin-month': (el) => { state.adminMonth = addMonth(state.adminMonth || monthOf(state.today), Number(el.dataset.n)); render(); },
    'admin-this-month': () => { state.adminMonth = monthOf(state.today); render(); },
    'cal-date': (el) => { state.calDate = el.dataset.date; render(); },
    'cal-today': () => { state.month = monthOf(state.today); state.calDate = state.today; render(); },
    'month': (el) => {
      const n = Number(el.dataset.n);
      if (state.view === 'roster') state.rosterMonth = addMonth(state.rosterMonth, n); else state.month = addMonth(state.month, n);
      render();
    },

    // 一覧
    'roster-day': (el) => pickRosterDay(el.dataset.id),
    'roster-group': (el) => { state.rosterGroup = el.dataset.g; render(); },
    'roster-reasons': () => { state.rosterReasons = !state.rosterReasons; render(); },
    'roster-cal': () => { state.rosterCal = !state.rosterCal; render(); if (state.rosterCal) window.scrollTo(0, 0); }, // 下へ流していても、開いたカレンダーが見えるように

    // 設定のパスキー
    'passkey-create': () => run(async () => {
      const done = await createPasskey();
      if (!done) return;
      state.flash = 'パスキーを作成しました';
      if (state.view === 'offer') state.view = 'home';
    }),
    'passkey-delete': (el) => {
      if (!confirm('このパスキーを削除しますか？')) return;
      run(async () => {
        const r = await api('passkeyDelete', { id: el.dataset.id });
        if (!check(r)) return;
        state.passkeys = r.passkeys;
        state.flash = 'パスキーを削除しました';
      });
    },

    // 管理
    'admin-tab': (el) => { state.adminTab = el.dataset.tab; state.flash = ''; state.error = ''; state.tempPin = null; state.editDay = null; state.daySheet = ''; render(); },
    'add-day': () => {
      state.editDay = null;
      openSheet('add');
    },
    'home-draft': (el) => run(async () => {
      state.view = 'admin'; state.adminTab = 'days'; state.flash = ''; state.editDay = null;
      await loadAdmin();
      window.scrollTo(0, 0);
      if (state.admin) openDraft(el.dataset.id);
    }),
    'open-draft': (el) => openDraft(el.dataset.id),
    // 足すシートで選んだ日付ごとに、1件ずつ下書きを作る
    'save-draft': () => {
      keepDraft();
      run(async () => {
        const dates = state.picked.slice();
        const r = await api('saveDraft', Object.assign({}, state.draft, { dates }));
        if (!check(r)) return;
        state.admin.drafts = r.drafts;
        await loadHome(); // ホームのカレンダーの下書きも新しくする
        state.flash = `${dates.length}日分を下書きとして保存しました`;
        state.adminMonth = monthOf(dates[0]);
        state.picked = [];
        state.daySheet = '';
        render();
      });
    },
    // 下書きのシートで、内容を直して下書きのまま保存する
    'update-draft': () => {
      const f = draftForm();
      run(async () => {
        const r = await api('saveDraft', Object.assign({}, f, { id: state.draftId }));
        if (!check(r)) { state.draft = f; return; }
        state.admin.drafts = r.drafts;
        await loadHome();
        state.flash = `${dateLabel(f.date)}の下書きを保存しました`;
        state.adminMonth = monthOf(f.date);
        closeSheet();
      });
    },
    'publish-draft': (el) => {
      const d = (state.admin.drafts || []).find((x) => x.id === el.dataset.id);
      if (!d || !confirm(`${dateLabel(d.date)}の下書きを公開しますか？公開すると団員に表示されます。`)) return;
      run(async () => {
        const r = await api('publishDraft', { id: d.id });
        if (!check(r)) return;
        state.flash = `${dateLabel(d.date)}を公開しました`;
        await reloadAll();
      });
    },
    'delete-draft': (el) => {
      const d = (state.admin.drafts || []).find((x) => x.id === el.dataset.id);
      if (!d || !confirm(`${dateLabel(d.date)}の下書きを削除しますか？`)) return;
      run(async () => {
        const r = await api('deleteDraft', { id: d.id });
        if (!check(r)) return;
        state.admin.drafts = r.drafts;
        await loadHome();
        render();
      });
    },
    'edit-day': (el) => { state.editDay = state.admin.days.find((d) => d.id === el.dataset.id) || null; if (state.editDay) openSheet('edit'); },
    'close-sheet': () => { keepDraft(); closeSheet(); },
    'copy-day': (el) => {
      const d = state.admin.days.find((x) => x.id === el.dataset.id);
      if (!d) return;
      state.editDay = null;
      state.draft = { kind: d.kind, st: d.st, en: d.en, note: d.note, noentry: d.noentry };
      state.picked = [];
      openSheet('add');
    },
    'delete-day': (el) => {
      const d = state.admin.days.find((x) => x.id === el.dataset.id);
      if (!d || !confirm(`${dateLabel(d.date)}の練習日と出欠を削除しますか？`)) return;
      run(async () => {
        const r = await api('deleteDay', { id: d.id });
        if (!check(r)) return;
        state.flash = `${dateLabel(d.date)}を削除しました`;
        state.undo = { id: d.id, text: state.flash };
        await reloadAll();
      });
    },
    // 消した練習日の一覧は、はじめは畳んでおく。開け閉めを覚えておき、描き直しても同じ形に保つ
    'toggle-trash': () => { state.trashOpen = !state.trashOpen; render(); },
    'restore-day': (el) => run(async () => {
      const r = await api('restoreDay', { id: el.dataset.id });
      state.undo = null;
      if (!check(r)) return;
      state.flash = `${dateLabel(r.date)}を元に戻しました`;
      await reloadAll();
    }),
    'pick-day': (el) => { keepDraft(); const d = el.dataset.date; togglePicked([d], !state.picked.includes(d)); render(); },
    'pick-weekday': (el) => {
      keepDraft();
      const g = monthGrid(state.pickMonth);
      const dates = [];
      for (let n = 1; n <= g.count; n++) if ((g.first + n - 1) % 7 === Number(el.dataset.wd)) dates.push(g.date(n));
      // 今日より前の日は、まとめて選ぶときには入れない
      const future = dates.filter((d) => d >= state.today);
      const target = future.length ? future : dates;
      togglePicked(target, !target.every((d) => state.picked.includes(d)));
      render();
    },
    'pick-month': (el) => { keepDraft(); state.pickMonth = addMonth(state.pickMonth, Number(el.dataset.n)); render(); },
    'pick-clear': () => { keepDraft(); state.picked = []; render(); },
    'reset-pin': (el) => {
      const m = state.admin.members.find((x) => x.id === el.dataset.id);
      if (!m || !confirm(`${m.name}さんの暗証番号を仮の番号に再設定しますか？出欠記録はそのまま残ります。`)) return;
      run(async () => {
        const r = await api('resetPin', { id: m.id });
        if (!check(r)) return;
        state.flash = '';
        state.tempPin = { name: r.name, pin: r.pin };
      });
    },
    'delete-members': () => {
      const ids = state.selMembers.slice();
      const names = state.admin.members.filter((m) => ids.includes(m.id)).map((m) => m.name);
      if (!ids.length || !confirm(ids.length === 1 ? `${names[0]}さんの登録と出欠記録を削除しますか？` : `選択した${ids.length}人（${names.join('、')}）の登録と出欠記録を削除しますか？`)) return;
      run(async () => {
        const r = await api('deleteMembers', { ids });
        if (!check(r)) return;
        state.selMembers = [];
        state.flash = `${r.deleted}人の登録を削除しました`;
        await loadAdmin();
      });
    },
    'part-delete': (el) => {
      if (!confirm(`パート「${el.dataset.id}」を削除しますか？`)) return;
      run(async () => {
        const r = await api('deletePart', { id: el.dataset.id });
        if (!check(r)) return;
        state.flash = `パート「${el.dataset.id}」を削除しました`;
        state.parts = r.parts;
        await loadAdmin();
      });
    },
    'export': () => run(async () => {
      const r = await api('exportCsv');
      if (!check(r)) return;
      download(r.csv, `出欠_${state.today || 'export'}.csv`);
    }),
    'delete-year': () => {
      const y = Number(app.querySelector('#year').value);
      run(async () => {
        const csv = await api('exportCsv', { year: y });
        if (!check(csv)) return;
        download(csv.csv, `出欠_${y}年度.csv`);
        // 書き出しが済んでから尋ねる
        await new Promise((ok) => setTimeout(ok, 300));
        if (!confirm(`${y}年度の練習日と出欠をすべて削除しますか？書き出したファイルが保存されていることを確認してください。`)) return;
        const r = await api('deleteYear', { year: y });
        if (!check(r)) return;
        state.flash = `${y}年度の練習日（${r.deleted}件）を削除しました`;
        await reloadAll();
      });
    },
  };

  // ---------------- 送信（フォーム。data-form の名前で呼ぶ。f は欄の値） ----------------
  const FORMS = {
    'register': (f) => run(async () => {
      if (!f.part) { state.error = 'パートを選択してください。'; return; }
      await signIn('register', f);
    }),
    'login': (f) => run(() => signIn('login', f)),
    'admin-login': (f) => run(() => signIn('adminLogin', f)),
    'answer': (f) => run(async () => {
      const id = state.answerSheet;
      const d = state.days.find((x) => x.id === id);
      if (!f.status) { state.error = '出欠を選択してください。'; return; }
      const r = await api('answer', { dayId: id, status: f.status, reason: f.reason || '', at: f.at || '' });
      if (!check(r)) return;
      state.answers[id] = r.answer;
      state.flash = `${dateLabel(d.date)}の出欠を送信しました`;
      state.answerSheet = '';
      state.view = 'home';
    }),
    'pin': (f) => run(async () => {
      const r = await api('changePin', f);
      if (!check(r)) return;
      state.flash = '暗証番号を変更しました';
      state.view = 'home';
    }),
    'profile': (f) => run(async () => {
      const r = await api('updateProfile', f);
      if (!check(r)) return;
      state.me = r.me;
      state.flash = '氏名とパートを保存しました';
      state.view = 'home';
    }),
    'notice': (f) => run(async () => {
      const edit = state.noticeSheet === 'edit';
      const parts = f.scope === 'parts' ? [...app.querySelectorAll('form[data-form="notice"] input[name="parts"]:checked')].map((el) => el.value) : [];
      if (f.scope === 'parts' && !parts.length) { state.error = '宛先のパートを選択してください。'; return; }
      const r = await api('saveNotice', { id: edit ? state.noticeId : '', title: f.title, body: f.body, parts });
      if (!check(r)) return;
      Object.assign(state, { notices: r.notices, unread: r.unread, noticeSheet: '', flash: edit ? '保存しました' : '連絡を掲載しました' });
      if (!edit) state.view = 'news';
    }),
    // 下書きのシートの「公開する」。直した内容で練習日にし、下書きを消す
    'draft': (f) => run(async () => {
      const r = await api('publishDraft', Object.assign({}, f, { id: state.draftId }));
      if (!check(r)) { state.draft = f; return; }
      state.flash = `${dateLabel(f.date)}を公開しました`;
      state.adminMonth = monthOf(f.date);
      state.daySheet = 'draft'; closeSheet();
      await reloadAll();
    }),
    'day': (f) => run(async () => {
      const params = Object.assign({ id: state.editDay ? state.editDay.id : '' }, f);
      let r = await api('saveDay', params);
      // 出欠をとらない予定に変えると、その日の出欠は消える。入っていれば確かめてから送り直す
      if (r.code === 'HAS_ANSWERS') {
        if (!confirm(r.message)) return;
        r = await api('saveDay', Object.assign({ dropAnswers: true }, params));
      }
      if (!check(r)) return;
      state.flash = `${dateLabel(f.date)}を保存しました`;
      state.editDay = null;
      state.daySheet = '';
      await reloadAll();
    }),
    'days': (f) => run(async () => {
      const dates = state.picked.slice();
      const r = await api('saveDays', Object.assign({}, f, { dates }));
      if (!check(r)) { state.draft = f; return; }
      state.flash = dates.length === 1 ? `${dateLabel(dates[0])}を追加しました` : `${dateLabel(dates[0])}〜${dateLabel(dates[dates.length - 1])}の${dates.length}日分を追加しました`;
      state.picked = [];
      state.daySheet = '';
      state.draft = f; // 続けて別の月も同じ種類・時刻で足せるよう残す
      await reloadAll();
    }),
    'part': (f) => run(async () => {
      const r = await api('addPart', f);
      if (!check(r)) return;
      state.flash = `パート「${f.id}」を追加しました`;
      state.parts = r.parts;
      await loadAdmin();
    }),
    'passphrase': (f) => run(async () => {
      const wasOpen = !!(state.admin && state.admin.open);
      const r = await api('setPassphrase', f);
      if (!check(r)) return;
      state.flash = wasOpen ? '合言葉を変更しました' : '合言葉を設定しました';
      await loadAdmin();
    }),
  };

  app.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const menu = el.closest('details');
    if (menu) menu.open = false;
    const fn = ACTIONS[el.dataset.act];
    if (fn) { ev.preventDefault(); fn(el); }
  });
  app.addEventListener('submit', (ev) => {
    const form = ev.target.closest('[data-form]');
    if (!form) return;
    ev.preventDefault();
    const fn = FORMS[form.dataset.form];
    const data = Object.fromEntries(new FormData(form));
    if (fn) fn('kindSel' in data ? kindOf(data) : data);
  });
  app.addEventListener('change', (ev) => {
    const el = ev.target;
    // 種類で「その他」を選んだときだけ、種類を書く欄を出す
    if (el.name === 'kindSel') {
      const box = el.form.querySelector('.kind-other');
      box.hidden = el.value !== 'other';
      if (!box.hidden) box.querySelector('input').focus();
      return;
    }
    // 出席は押しただけで送る。遅刻・早退は時刻、欠席は理由の欄を出して送信を待つ
    if (el.name === 'status') {
      const form = el.closest('form');
      if (el.value === 'attend') { form.requestSubmit(); return; }
      app.querySelector('.reason-box').hidden = el.value !== 'absent';
      app.querySelector('.at-box').hidden = el.value !== 'late' && el.value !== 'early';
      const submit = form.querySelector('[type="submit"]');
      if (submit) submit.hidden = false;
    }
    // 連絡の対象。行の頭の丸はその行のパートをまとめて切り替える
    if (el.closest('.targets')) {
      const box = el.closest('.targets');
      if (el.name === 'section') box.querySelectorAll(`input[name="parts"][data-sec="${el.value}"]`).forEach((x) => { x.checked = el.checked; });
      syncTargets(box);
    }
    if (el.dataset.change === 'sel-member') {
      const set = new Set(state.selMembers);
      if (el.checked) set.add(el.value); else set.delete(el.value);
      state.selMembers = [...set];
      render();
    }
    if (el.dataset.change === 'role') {
      run(async () => {
        const r = await api('setRole', { id: el.dataset.id, role: el.value });
        if (check(r)) state.flash = '役割を変更しました';
        await loadAdmin();
        if (state.me && state.me.id === el.dataset.id) await loadHome();
      });
    }
  });
  // カレンダーと管理の練習日は左右になぞって月を替える。なぞるあいだ日付のマスが指についてきて、離すと前後の月のボタンを押したのと同じに動く。
  // 画面の端から始めたなぞりは iPhone の戻る操作に任せ、縦に動かしたときはふつうに縦へ流す
  const SWIPE_CALS = '.mv, .cal, .adm-month';
  const EDGE = 24; // 画面の左右の端からこの幅のなぞりは扱わない
  let swipe = null;
  app.addEventListener('touchstart', (ev) => {
    const cal = ev.target.closest(SWIPE_CALS);
    const t = ev.touches[0];
    swipe = null;
    if (!cal || ev.touches.length > 1 || t.clientX < EDGE || t.clientX > window.innerWidth - EDGE) return;
    swipe = { cal, grid: cal.querySelector('.mv-grid, .cal-grid, .adm-body'), x: t.clientX, y: t.clientY, dx: 0, dir: '' };
  }, { passive: true });
  app.addEventListener('touchmove', (ev) => {
    if (!swipe || !swipe.grid) return;
    const t = ev.touches[0];
    const dx = t.clientX - swipe.x, dy = t.clientY - swipe.y;
    if (!swipe.dir && Math.hypot(dx, dy) > 10) swipe.dir = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (swipe.dir !== 'x') return;
    swipe.dx = dx;
    swipe.grid.style.transition = 'none';
    swipe.grid.style.transform = `translateX(${dx}px)`;
  }, { passive: true });
  function endSwipe() {
    const s = swipe;
    swipe = null;
    if (!s || s.dir !== 'x') return;
    const n = s.dx < 0 ? 1 : -1;
    const btn = Math.abs(s.dx) > 50 && (s.cal.querySelector(`.icon[data-n="${n}"]`) || (s.cal.classList.contains('mv') && app.querySelector(`.top .icon[data-n="${n}"]`))); // ホームのカレンダーの矢印は上の帯にある
    if (!btn) { // 少ししか動かさなかったら元に戻す
      s.grid.style.transition = 'transform .2s ease-out';
      s.grid.style.transform = '';
      return;
    }
    const kind = s.cal.classList.contains('mv') ? '.mv' : s.cal.classList.contains('adm-month') ? '.adm-month' : s.cal.classList.contains('pick') ? '.cal.pick' : '.card.cal';
    btn.click();
    // 描き直した新しい月のマスを、なぞった向きの外側から滑り込ませる
    const grid = app.querySelector(`${kind} .mv-grid, ${kind} .cal-grid, ${kind} .adm-body`);
    if (!grid || REDUCE_MOTION) return;
    grid.style.transition = 'none';
    grid.style.transform = `translateX(${n * 40}%)`;
    grid.style.opacity = '0';
    grid.getBoundingClientRect();
    grid.style.transition = 'transform .22s ease-out, opacity .22s ease-out';
    grid.style.transform = '';
    grid.style.opacity = '';
  }
  app.addEventListener('touchend', endSwipe);
  app.addEventListener('touchcancel', () => { if (swipe && swipe.grid) { swipe.grid.style.transform = ''; } swipe = null; });

  // シートは上の端（つまみと見出し）を下になぞると閉じる。指についてきて、少しだけなら元に戻る
  let pull = null;
  app.addEventListener('touchstart', (ev) => {
    const head = ev.target.closest('.sheet-head, .grabber');
    pull = head && ev.touches.length === 1 ? { sheet: head.closest('.sheet'), y: ev.touches[0].clientY, dy: 0 } : null;
  }, { passive: true });
  app.addEventListener('touchmove', (ev) => {
    if (!pull) return;
    pull.dy = Math.max(0, ev.touches[0].clientY - pull.y);
    pull.sheet.style.transition = 'none';
    pull.sheet.style.transform = `translateY(${pull.dy}px)`;
  }, { passive: true });
  app.addEventListener('touchend', () => {
    const p = pull;
    pull = null;
    if (!p) return;
    p.sheet.style.transition = 'transform .2s ease-out';
    p.sheet.style.transform = '';
    if (p.dy > 80) { const x = p.sheet.querySelector('[data-act^="close-"]'); if (x) x.click(); }
  });

  // メニューの外を押したら閉じる
  document.addEventListener('click', (ev) => {
    app.querySelectorAll('details.who[open], details.row-menu[open]').forEach((m) => { if (!m.contains(ev.target)) m.open = false; });
  });
  // 行のメニューはカードの外まで出せるよう画面に固定して置き、下に入らなければ上に開く
  app.addEventListener('toggle', (ev) => {
    const d = ev.target;
    if (!d.classList || !d.classList.contains('row-menu') || !d.open) return;
    const m = d.querySelector('.menu');
    const r = d.querySelector('summary').getBoundingClientRect();
    m.style.right = `${document.documentElement.clientWidth - r.right}px`;
    m.style.top = `${r.bottom + 4}px`;
    const h = m.offsetHeight;
    const bottom = window.innerHeight - 64; // 下のタブの帯にかからないように
    if (r.bottom + 4 + h > bottom) m.style.top = `${Math.max(8, r.top - 4 - h)}px`;
  }, true);
  window.addEventListener('scroll', () => {
    app.querySelectorAll('details.row-menu[open]').forEach((m) => { m.open = false; });
  }, { passive: true });
  window.addEventListener('hashchange', () => {
    if (location.hash === '#admin' && state.view === 'auth') { state.authMode = 'admin'; render(); }
  });

  // ---------------- はじめ ----------------
  (async function boot() {
    app.innerHTML = top() + '<main></main>';
    const info = await api('info');
    if (info.ok) { state.parts = info.parts; state.open = info.open; }
    if (memToken && await loadHome()) await openStart();
    if (location.hash === '#privacy') state.view = 'privacy'; // URL の末尾に #privacy を付けると、プライバシーポリシーを開く
    render();
  })();
})();
