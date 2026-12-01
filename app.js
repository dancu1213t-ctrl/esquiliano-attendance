'use strict';
const $ = (id) => document.getElementById(id),
  cfg = window.ATTENDANCE_CONFIG,
  preview = new URLSearchParams(location.search).has('preview');
let inboxReturn = 'clock';
const icons = {
  portfolio: '<path d="M2 7V4h8l2 3h10v14H2zM2 10h20"/>',
  loop: '<path d="M21 11a9 9 0 0 1-9 9H4l-3 2 1-7a9 9 0 1 1 19-4Z"/><path d="M7 10h10M7 14h6"/>',
  work: '<path d="M3 7h18v14H3zM8 7V3h8v4M3 12h18M10 12v3h4v-3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  history: '<path d="M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l3 2"/>',
  inbox: '<path d="M5 3h14l3 12v6H2v-6L5 3ZM2 15h6l2 3h4l2-3h6"/>',
  profile: '<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',
  admin: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
};
let employeeClient,
  adminClient,
  employee,
  admin,
  activeView = 'clock',
  kind = 'IN',
  scanToken = null,
  scanAt = 0,
  cameraStream,
  scanFrame,
  busy = false,
  toastTimer,
  loginMode = 'employee',
  installEvent,
  profileAccount = 'employee',
  channels = [],
  pendingRequest = null;
let adminAttendanceRequest = null,
  personPhotoDraft = null,
  personPhotoChanged = false;
let scanIntent = null,
  clockMessage = '',
  clockMessageError = false,
  cameraOpening = false,
  cameraGeneration = 0;
let lateRequested = false,
  attendanceLoaded = false,
  attendanceOwnerId = '',
  refreshSequence = 0;
let settings = {
    name: 'Main office',
    latitude: 18.079027361862938,
    longitude: -88.56170339764894,
    radius_m: 100,
    accuracy_m: 50,
    opens: '08:00',
    closes: '16:00',
    grace_minutes: 10,
    timezone: 'America/Belize',
  },
  events = [],
  adminEvents = [],
  people = [],
  notes = [],
  dailyRecords = [],
  adminDailyRecords = [];
const demoId = '00000000-0000-4000-8000-000000000001';
const demoPerson = {
  id: demoId,
  employee_id: 'EMP-001',
  name: 'Danilo Cu',
  job_role: 'Agent',
  role: 'employee',
  active: true,
  photo: null,
};
function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.add('hidden'), 5000);
}
function check(result) {
  if (result.error) throw result.error;
  return result.data;
}
function clientForProfile() {
  return currentProfile()?.id === admin?.id ? adminClient : employeeClient;
}
function currentProfile() {
  return profileAccount === 'admin' && admin ? admin : employee || admin;
}
function fmtTime(value) {
  return new Date(value).toLocaleTimeString('en-US', {
    timeZone: settings.timezone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}
function dayKey(value = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: settings.timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  return ['year', 'month', 'day'].map((k) => parts.find((p) => p.type === k).value).join('-');
}
function initAvatar(id, p) {
  const el = typeof id === 'string' ? $(id) : id;
  el.replaceChildren();
  if (p?.photo && /^data:image\/(jpeg|png|webp);base64,/.test(p.photo)) {
    const img = new Image();
    img.src = p.photo;
    img.alt = p.name;
    el.append(img);
  } else
    el.textContent = (p?.name || 'E')
      .split(/\s+/)
      .slice(0, 2)
      .map((x) => x[0])
      .join('')
      .toUpperCase();
}
function nav() {
  const items = [
    ['clock', 'Clock'],
    ['work', 'Work'],
    ['history', 'History'],
    ['loop', 'Loop'],
    ['portfolio', 'Portfolio'],
    ['profile', 'Profile'],
    ...(admin ? [['admin', 'Admin']] : []),
  ];
  WorkspaceNavigation.render($('desktopNav'), items, activeView, icons, true);
  WorkspaceNavigation.render($('bottomNav'), items, activeView, icons);
}
function show(view) {
  if (['work', 'loop', 'portfolio'].includes(view) && !currentProfile()) {
    actions['account-menu']();
    return;
  }
  if (view === 'admin' && !admin) {
    openLogin('admin');
    return;
  }
  if (
    view === 'subscriptions' &&
    !admin &&
    currentProfile()?.employee_id?.toUpperCase() !== 'DCU-002'
  ) {
    show('clock');
    return;
  }
  if (
    ![
      'clock',
      'work',
      'loop',
      'history',
      'inbox',
      'profile',
      'admin',
      'subscriptions',
      'portfolio',
    ].includes(view)
  )
    view = 'clock';
  if (view !== 'admin' && window.Staff?.personId) window.Staff.close(false);
  if (!preview) {
    const routeUrl = new URL(location.href);
    routeUrl.searchParams.set('view', view);
    if (view !== 'admin') {
      routeUrl.searchParams.delete('person');
      routeUrl.searchParams.delete('week');
    }
    history.replaceState(null, '', routeUrl);
  }
  if (view === 'inbox' && activeView !== 'inbox') inboxReturn = activeView;
  activeView = view;
  $('notificationBell')?.setAttribute('aria-expanded', String(view === 'inbox'));
  document.body.classList.toggle('clock-screen', view === 'clock');
  document.body.classList.toggle('loop-screen', view === 'loop');
  for (const v of [
    'clock',
    'work',
    'loop',
    'history',
    'inbox',
    'profile',
    'admin',
    'subscriptions',
    'portfolio',
  ])
    $(v + 'View').classList.toggle('hidden', v !== view);
  $('pageTitle').textContent = {
    clock: 'Clock',
    work: 'Workspace',
    loop: 'Loop',
    history: 'History',
    inbox: 'Inbox',
    profile: 'Profile',
    admin: 'Administration',
    subscriptions: 'Subscriptions',
    portfolio: 'Company Portfolio',
  }[view];
  const title = $('pageTitle');
  for (const animation of title.getAnimations()) animation.cancel();
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    title.animate(
      [
        { opacity: 0, transform: 'translateX(-18px)' },
        { opacity: 1, transform: 'translateX(0)' },
      ],
      { duration: 340, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
  }
  nav();
  if (view === 'profile') window.ProfileContacts?.sync();
  if (view === 'portfolio') window.Portfolio?.show();
  if (view === 'subscriptions') window.Subscriptions?.show();
  if (view === 'work') window.Workspace?.show();
  if (view === 'loop') window.Loop?.show();
  if (view === 'admin') refreshAdmin().catch((e) => toast(e.message));
  if (view === 'history') refresh().catch((e) => toast(e.message));
  if (view === 'inbox') loadNotes().catch((e) => toast(e.message));
  window.Bobby?.sync();
  window.LoopViewport?.sync();
  tick(true);
}
function renderIdentity() {
  window.ProfileContacts?.sync();
  window.PortfolioContracts?.sync();
  window.Portfolio?.sync();
  window.LoopCalls?.sync();
  window.Music?.sync();
  window.Subscriptions?.sync();
  window.Bobby?.sync();
  window.Workspace?.sessionChanged();
  window.Loop?.sessionChanged();
  const p = currentProfile();
  $('switchProfile').classList.toggle('hidden', !(admin && employee));
  $('switchProfile').textContent =
    p?.id === admin?.id ? 'Switch to worker profile' : 'Switch to admin profile';
  $('profileName').textContent = p?.name || 'Profile';
  $('profileId').textContent = p
    ? [p.employee_id, p.job_role, p.role === 'admin' ? 'Administrator' : null]
        .filter(Boolean)
        .join(' · ')
    : '';
  for (const id of ['headerAvatar', 'profileAvatar', 'accountAvatar']) initAvatar(id, p);
  $('profileSignOut').classList.toggle('hidden', !p);
  $('profileSignIn').classList.toggle('hidden', !!p);
  $('removePhoto').classList.toggle('hidden', !p?.photo);
  document.querySelector('.photo-edit').classList.toggle('disabled', !p);
  $('photoInput').disabled = !p;
  $('accountIdentity').classList.toggle('hidden', !p);
  $('accountProfile').classList.toggle('hidden', !p);
  $('accountName').textContent = p?.name || '';
  $('accountId').textContent = p?.employee_id || '';
  $('workerAccount').firstChild.textContent = employee
    ? 'Worker · ' + employee.name + ' '
    : 'Sign in as worker ';
  $('adminAccount').firstChild.textContent = admin
    ? 'Administrator · ' + admin.name + ' '
    : 'Sign in as Administrator ';
  nav();
  renderClock();
  syncPush().catch(() => {});
}
function localMinutes() {
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: settings.timezone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  return (
    Number(p.find((x) => x.type === 'hour').value) * 60 +
    Number(p.find((x) => x.type === 'minute').value) +
    Number(p.find((x) => x.type === 'second').value) / 60
  );
}
function officeHours() {
  return [settings.opens, settings.closes]
    .map((value) => {
      const [h, m] = value.split(':').map(Number);
      return new Date(Date.UTC(2000, 0, 1, h, m)).toLocaleTimeString('en-US', {
        timeZone: 'UTC',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
    })
    .join(' — ');
}
function syncAttendanceOwner() {
  const id = currentProfile()?.id || '';
  if (id !== attendanceOwnerId) {
    attendanceOwnerId = id;
    events = [];
    dailyRecords = [];
    recordList('historyEvents', []);
    attendanceLoaded = false;
    lateRequested = false;
    pendingRequest = null;
    scanIntent = null;
    clockMessage = '';
    clockMessageError = false;
    $('lateNote').value = '';
  }
}
function remoteAttendance() {
  const p = currentProfile(),
    last = AttendanceState.snapshot(events, p?.id, dayKey()).latest;
  return !!p && (p.wfh_allowed || (last?.action === 'IN' && last.work_mode === 'home'));
}
function renderClock() {
  $('lunchStatus').classList.toggle(
    'hidden',
    !currentProfile() ||
      !WorkHours.paused(Date.now(), settings) ||
      !AttendanceState.snapshot(events, currentProfile()?.id, dayKey()).inside,
  );
  syncAttendanceOwner();
  renderHome();
  const p = currentProfile(),
    state = AttendanceState.snapshot(events, p?.id, dayKey()),
    latest = state.latest;
  const sameDay = latest?.work_date === dayKey();
  setInterfaceText(
    'attendanceStatus',
    !p
      ? ''
      : !attendanceLoaded
        ? 'Checking attendance…'
        : latest
          ? (state.inside ? 'Clocked in' : 'Clocked out') +
            ' · ' +
            (sameDay
              ? fmtTime(latest.happened_at)
              : new Date(latest.happened_at).toLocaleString('en-US', {
                  timeZone: settings.timezone,
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                  hour12: true,
                }))
          : 'Not clocked in',
  );
  $('attendanceStatus').classList.toggle('hidden', !p);
  $('attendanceStatus').classList.toggle('out', !state.inside);
  $('clockToday').classList.toggle('hidden', !p || !attendanceLoaded);
  setInterfaceText('todayClockIn', state.clockIn ? fmtTime(state.clockIn.happened_at) : '—');
  setInterfaceText('todayClockOut', state.clockOut ? fmtTime(state.clockOut.happened_at) : '—');
  $('slideIn').disabled = busy || (!!p && (!attendanceLoaded || state.inside));
  $('slideOut').disabled = busy || (!!p && (!attendanceLoaded || !state.inside));
  const [h, m] = settings.opens.split(':').map(Number),
    late =
      !!p &&
      attendanceLoaded &&
      lateRequested &&
      kind === 'IN' &&
      !state.clockIn &&
      localMinutes() > h * 60 + m + settings.grace_minutes;
  $('lateField').classList.toggle('hidden', !late);
  $('clockFeedback').textContent =
    clockMessage || (scanToken ? 'Office QR verified. Slide to confirm attendance.' : '');
  $('clockFeedback').classList.toggle('error', clockMessageError);
}
function renderHome() {
  const p = currentProfile(),
    hour = Math.floor(localMinutes() / 60);
  $('homeGreeting').classList.toggle('hidden', !p);
  setInterfaceText(
    'homeGreeting',
    p
      ? (hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening') +
          ', ' +
          p.name.trim().split(/\s+/)[0]
      : '',
  );
  setInterfaceText('homeOffice', remoteAttendance() ? 'Work from home' : settings.name);
  setInterfaceText('homeShift', officeHours());
  const note = notes[0];
  $('homeAnnouncement').classList.toggle('hidden', !note);
  setInterfaceText('homeAnnouncementTitle', note?.title || '');
  setInterfaceText('homeAnnouncementBody', note?.body || '');
}
function dailyAsHistory(rows) {
  return rows.map((r) => ({
    ...r,
    action: 'DAILY',
    happened_at: r.work_date + 'T12:00:00-06:00',
    name: people.find((p) => p.id === r.user_id)?.name || currentProfile()?.name,
    employee_id:
      people.find((p) => p.id === r.user_id)?.employee_id || currentProfile()?.employee_id,
  }));
}
function recordList(id, list, adminView = false) {
  list = [...list].sort((a, b) => Date.parse(b.happened_at) - Date.parse(a.happened_at));
  const root = $(id);
  root.replaceChildren();
  if (!list.length) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = 'No records';
    root.append(p);
    return;
  }
  for (const e of list) {
    if (e.action === 'DAILY') {
      const row = document.createElement('div');
      row.className = 'record';
      const main = document.createElement('div');
      main.className = 'record-content';
      const h = document.createElement('h3');
      h.textContent = adminView ? e.name : e.status;
      const note = document.createElement('p');
      note.textContent = [
        adminView ? e.employee_id : null,
        e.work_date,
        adminView ? e.status : null,
        'Manual daily total',
      ]
        .filter(Boolean)
        .join(' · ');
      main.append(h, note);
      const value = document.createElement('strong');
      value.textContent = e.hours + 'h';
      row.append(main, value);
      root.append(row);
      continue;
    }
    const row = document.createElement('div');
    row.className = 'record';
    const mark = document.createElement('div');
    mark.className = 'record-mark' + (e.action === 'OUT' ? ' out' : '');
    mark.textContent = e.action === 'IN' ? '↘' : '↗';
    const content = document.createElement('div');
    content.className = 'record-content';
    const title = document.createElement('h3');
    title.textContent = adminView ? e.name : e.action === 'IN' ? 'Clocked in' : 'Clocked out';
    const meta = document.createElement('p');
    meta.textContent = adminView
      ? e.employee_id +
        ' · ' +
        (e.action === 'IN' ? 'Clocked in' : 'Clocked out') +
        ' · ' +
        new Date(e.happened_at).toLocaleDateString('en-US', {
          timeZone: settings.timezone,
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      : new Date(e.happened_at).toLocaleDateString('en-US', {
          timeZone: settings.timezone,
          month: 'short',
          day: 'numeric',
        });
    content.append(title, meta);
    if (e.work_mode === 'home' || e.entry_source === 'admin') {
      const detail = document.createElement('p');
      detail.textContent = [
        e.work_mode === 'home' ? 'Work from home' : null,
        e.entry_source === 'admin' ? 'Added by administrator' : null,
        e.entry_source === 'admin' ? e.correction_reason : null,
      ]
        .filter(Boolean)
        .join(' · ');
      content.append(detail);
    }
    if (adminView && e.late_note && e.entry_source !== 'admin') {
      const n = document.createElement('p');
      n.textContent = e.late_note;
      content.append(n);
    }
    const right = document.createElement('div');
    right.className = 'record-meta';
    const t = document.createElement('time');
    t.textContent = fmtTime(e.happened_at);
    const timing = document.createElement('span');
    timing.textContent = e.timing;
    timing.className = e.timing === 'Late' ? 'late' : '';
    right.append(t, timing);
    row.append(mark, content, right);
    root.append(row);
  }
}
function setInterfaceText(id, value) {
  const element = $(id),
    text = String(value ?? '');
  if (element.textContent !== text) element.textContent = text;
}
let interfaceMinute = '';
const officeCalendar = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  timeZone: 'America/Belize',
});
function updateChristmasCountdown(now) {
  const parts = officeCalendar.formatToParts(now);
  const { year, month, day } = Object.fromEntries(
    parts.map((part) => [part.type, Number(part.value)]),
  );
  const today = Date.UTC(year, month - 1, day);
  const visible = today >= Date.UTC(year, 10, 10) && today <= Date.UTC(year, 11, 25);
  $('christmasCountdown').classList.toggle('hidden', !visible);
  if (!visible) return;
  const remaining = Math.max(
    0,
    Math.ceil((Date.parse(year + '-12-25T00:00:00-06:00') - now.getTime()) / 1000),
  );
  $('christmasTimer').classList.toggle('hidden', remaining === 0);
  setInterfaceText('christmasCaption', remaining ? 'Till Christmas' : 'Merry Christmas');
  for (const [unit, value] of Object.entries({
    Days: Math.floor(remaining / 86400),
    Hours: Math.floor(remaining / 3600) % 24,
    Mins: Math.floor(remaining / 60) % 60,
    Secs: remaining % 60,
  }))
    setInterfaceText('christmas' + unit, String(value).padStart(2, '0'));
}
function tick(force = false) {
  if (document.hidden) return;
  const now = new Date();
  const minute = Math.floor(now.getTime() / 60000) + '|' + settings.timezone;
  const changed = minute !== interfaceMinute;
  if (force || changed || activeView === 'clock') updateChristmasCountdown(now);
  if (force || changed) {
    interfaceMinute = minute;
    setInterfaceText('clockTime', fmtTime(now));
    setInterfaceText(
      'clockDate',
      now.toLocaleDateString('en-US', {
        timeZone: settings.timezone,
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }),
    );
    setInterfaceText(
      'dayLabel',
      now
        .toLocaleDateString('en-US', {
          timeZone: settings.timezone,
          weekday: 'long',
          month: 'short',
          day: 'numeric',
        })
        .toUpperCase(),
    );
  }
  if (activeView !== 'clock') return;
  const progress = $('officeProgress');
  const elapsed = Math.floor(Math.min(540, Math.max(0, localMinutes() - 480)));
  if (progress.value !== elapsed) {
    progress.value = elapsed;
    progress.parentElement.style.setProperty('--office-fill', (elapsed / progress.max) * 100 + '%');
    progress.parentElement.classList.toggle('is-filling', elapsed > 0 && elapsed < progress.max);
  }
  renderClock();
}
function deviceLabel() {
  const ua = navigator.userAgent,
    os = /iPhone|iPad/.test(ua)
      ? 'iPhone / iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Macintosh|Mac OS/.test(ua)
            ? 'Mac'
            : 'Computer',
    browser = /Edg\//.test(ua)
      ? 'Edge'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'Browser';
  return browser + ' · ' + os;
}
function unsupportedPush() {
  return /iPhone|iPad/.test(navigator.userAgent)
    ? 'Add this app to your Home Screen, open it there, then enable notifications'
    : 'Open this app in Chrome, Edge, Firefox or Safari to enable desktop notifications';
}
function deviceId(p = currentProfile()) {
  if (!p) throw Error('Sign in required');
  const key = 'esquiliano.attendance.device.' + p.id;
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}
async function profile(client) {
  const result = await client.auth.getSession();
  if (result.error) throw result.error;
  const session = result.data.session;
  if (!session) return null;
  const p = check(
    await client.from('att_profiles').select('*').eq('id', session.user.id).maybeSingle(),
  );
  if (!p) throw Error('Your profile could not be loaded. Please try again.');
  if (!p.active) {
    await client.auth.signOut({ scope: 'local' });
    return null;
  }
  return p;
}
function sessionMissing(account) {
  setTimeout(async () => {
    const client = account === 'admin' ? adminClient : employeeClient;
    const latest = await client.auth.getSession();
    if (latest.error || latest.data?.session) return;
    ++refreshSequence;
    if (account === 'admin') admin = null;
    else employee = null;
    syncAttendanceOwner();
    renderIdentity();
    if (
      !currentProfile() &&
      ['loop', 'work', 'admin', 'subscriptions', 'portfolio'].includes(activeView)
    ) {
      show('profile');
      toast('Your session ended. Please sign in again.');
    }
  }, 0);
}
function watchSession(client, account) {
  let generation = 0;
  client.auth.onAuthStateChange((event) => {
    if (!['SIGNED_OUT', 'SIGNED_IN', 'TOKEN_REFRESHED'].includes(event)) return;
    const version = ++generation;
    setTimeout(async () => {
      if (version !== generation) return;
      if (event === 'SIGNED_OUT') {
        ++refreshSequence;
        if (account === 'admin') admin = null;
        else employee = null;
        syncAttendanceOwner();
        renderIdentity();
        if (
          !currentProfile() &&
          ['loop', 'work', 'admin', 'subscriptions', 'portfolio'].includes(activeView)
        ) {
          show('profile');
          toast('Your session ended. Please sign in again.');
        }
        realtime().catch(() => {});
        return;
      }
      try {
        await refresh();
        if (event === 'SIGNED_IN') await realtime();
      } catch {
        if (navigator.onLine) $('connection').textContent = 'Reconnecting';
      }
    }, 0);
  });
}
async function refresh() {
  if (preview) {
    syncAttendanceOwner();
    attendanceLoaded = true;
    renderIdentity();
    recordList('historyEvents', [...events, ...dailyAsHistory(dailyRecords)]);
    await loadNotes();
    if (admin) await refreshAdmin();
    return;
  }
  const sequence = ++refreshSequence;
  const [worker, administrator] = await Promise.all([
    profile(employeeClient),
    profile(adminClient),
  ]);
  if (sequence !== refreshSequence) return;
  employee = worker;
  admin = administrator;
  syncAttendanceOwner();
  const p = currentProfile(),
    c = clientForProfile();
  if (p) {
    const [office, attendance, device, daily] = await Promise.all([
      c.from('att_settings').select('*').eq('id', 1).single(),
      c
        .from('att_events')
        .select('*')
        .eq('user_id', p.id)
        .order('happened_at', { ascending: false })
        .limit(200),
      c.from('att_devices').select('active').eq('id', deviceId(p)).maybeSingle(),
      c
        .from('att_day_records')
        .select('*')
        .eq('user_id', p.id)
        .is('deleted_at', null)
        .order('work_date', { ascending: false }),
    ]);
    const officeData = check(office),
      attendanceData = check(attendance),
      registered = check(device);
    if (sequence !== refreshSequence || p.id !== currentProfile()?.id) return;
    if (registered && !registered.active) {
      await c.auth.signOut({ scope: 'local' });
      if (p.id === admin?.id) admin = null;
      else employee = null;
      syncAttendanceOwner();
      toast('This device was revoked. Sign in again.');
    } else {
      settings = officeData;
      dailyRecords = check(daily);
      events = AttendanceState.snapshot(attendanceData, p.id, dayKey()).records;
      attendanceLoaded = true;
    }
  } else {
    events = [];
    dailyRecords = [];
    attendanceLoaded = false;
  }
  if (!admin) {
    adminEvents = [];
    adminDailyRecords = [];
    people = [];
    $('adminEvents').replaceChildren();
    $('peopleList').replaceChildren();
    if (activeView === 'admin') show('clock');
  }
  renderIdentity();
  recordList('historyEvents', [...events, ...dailyAsHistory(dailyRecords)]);
  await loadNotes();
  if (activeView === 'admin' && admin) await refreshAdmin();
  if (!admin) window.Staff?.close(false);
}
async function loadNotes() {
  const p = currentProfile();
  let loadedNotes;
  if (!p) {
    notes = [];
  } else if (!preview) {
    loadedNotes = check(
      await clientForProfile()
        .from('att_notifications')
        .select('*')
        .eq('user_id', p.id)
        .order('created_at', { ascending: false })
        .limit(80),
    );
    if (p.id !== currentProfile()?.id) return;
    window.LoopSounds?.observe(loadedNotes, p.id);
    notes = loadedNotes;
  }
  $('unreadDot').classList.toggle('hidden', !notes.some((n) => !n.read_at));
  renderHome();
  const root = $('notifications');
  root.replaceChildren();
  if (!notes.length) {
    root.innerHTML = '<p class="empty">You’re all caught up</p>';
    return;
  }
  for (const n of notes) {
    const row = document.createElement('div');
    row.className = 'record';
    const c = document.createElement('div');
    c.className = 'record-content';
    const h = document.createElement('h3');
    h.textContent = n.title;
    const p = document.createElement('p');
    p.textContent = n.body;
    const date = document.createElement('p');
    date.textContent = new Date(n.created_at).toLocaleString('en-US', {
      timeZone: settings.timezone,
      hour12: true,
    });
    c.append(h, p, date);
    row.append(c);
    root.append(row);
  }
}
async function realtime() {
  $('connection').textContent = navigator.onLine ? 'Online' : 'Offline';
  for (const [c, ch] of channels) await c.removeChannel(ch);
  channels = [];
  if (preview) return;
  for (const c of [employeeClient, adminClient]) {
    const {
      data: { session },
    } = await c.auth.getSession();
    if (!session) continue;
    const ch = c
      .channel('attendance-' + crypto.randomUUID())
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'att_notifications',
          filter: 'user_id=eq.' + session.user.id,
        },
        (payload) => {
          if (session.user.id === currentProfile()?.id)
            window.LoopSounds?.receive(payload.new, session.user.id);
          refresh().catch(() => {});
          toast(payload.new.title || 'New notification');
        },
      )
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'att_events' }, () =>
        refresh().catch(() => {}),
      )
      .subscribe((status) => {
        $('connection').textContent = status === 'SUBSCRIBED' ? 'Live' : 'Reconnecting';
      });
    channels.push([c, ch]);
  }
}
function openLogin(mode) {
  $('accountDialog').close();
  loginMode = mode;
  $('loginTitle').textContent = mode === 'admin' ? 'Administrator sign in' : 'Worker sign in';
  $('loginError').textContent = '';
  $('loginId').value = '';
  $('loginCode').value = '';
  $('loginDialog').showModal();
}
$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  if (!preview && !employeeClient) {
    $('loginError').textContent = 'Attendance setup is in progress.';
    return;
  }
  busy = true;
  const b = e.submitter;
  b.disabled = true;
  try {
    if (preview) {
      if (loginMode === 'admin')
        admin = {
          ...demoPerson,
          id: 'demo-admin',
          role: 'admin',
          employee_id: 'ADMIN-001',
          name: 'Administrator',
        };
      else employee = { ...demoPerson };
    } else {
      const c = loginMode === 'admin' ? adminClient : employeeClient;
      const email = $('loginId').value.trim().toLowerCase() + '@attendance.esquiliano.invalid';
      check(await c.auth.signInWithPassword({ email, password: $('loginCode').value }));
      const p = await profile(c);
      if (!p) throw Error('Account inactive');
      if (p.role !== loginMode.replace('employee', 'employee')) {
        await c.auth.signOut({ scope: 'local' });
        throw Error('Use the correct sign-in screen for this account');
      }
      if (loginMode === 'admin') admin = p;
      else employee = p;
      profileAccount = loginMode;
      let id = deviceId(p);
      const d = check(await c.from('att_devices').select('active').eq('id', id).maybeSingle());
      if (d && !d.active) {
        localStorage.removeItem('esquiliano.attendance.device.' + p.id);
        id = deviceId(p);
      }
      check(await c.rpc('att_register_device', { device: id, label: deviceLabel() }));
    }
    $('loginDialog').close();
    $('loginCode').value = '';
    await refresh();
    kind = events[0]?.action === 'IN' ? 'OUT' : 'IN';
    renderClock();
    await realtime();
    if (loginMode === 'employee') {
      profileAccount = 'employee';
      renderIdentity();
      show('clock');
    }
    if (loginMode === 'admin') {
      profileAccount = 'admin';
      renderIdentity();
      show('admin');
      await loadNotes();
    }
    toast('Signed in');
  } catch (err) {
    $('loginError').textContent = err.message || 'Sign in failed';
  } finally {
    busy = false;
    b.disabled = false;
  }
});
function closeCamera() {
  cameraGeneration++;
  cameraOpening = false;
  cancelAnimationFrame(scanFrame);
  cameraStream?.getTracks().forEach((t) => t.stop());
  cameraStream = null;
  $('camera').srcObject = null;
}
function clockFeedback(message, error = false) {
  clockMessage = message;
  clockMessageError = error;
  $('clockFeedback').textContent = message;
  $('clockFeedback').classList.toggle('error', error);
}
function acceptScan(raw, { complete = false } = {}) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    throw Error('Invalid office QR');
  }
  const expected = new URL(cfg.appUrl);
  const allowedOrigins = new Set([
    expected.origin,
    'https://attendance.swiftshopow.com',
    'https://attendance.esquilianoconsulting.com',
  ]);
  if (
    !allowedOrigins.has(u.origin) ||
    !/^\/[a-zA-Z0-9_\-/]*$/.test(u.pathname) ||
    u.searchParams.get('site') !== 'OFFICE_MAIN' ||
    !u.searchParams.get('qr')?.match(/^[0-9a-f-]{36}$/i)
  )
    throw Error('Scan the Esquiliano office QR');
  const p = currentProfile();
  const intent =
    scanIntent ||
    (complete && p && attendanceLoaded
      ? {
          userId: p.id,
          action: AttendanceState.snapshot(events, p.id, dayKey()).inside ? 'OUT' : 'IN',
          startedAt: Date.now(),
        }
      : null);
  scanIntent = null;
  scanToken = u.searchParams.get('qr');
  scanAt = Date.now();
  closeCamera();
  $('scanDialog').close();
  if (intent && intent.userId === currentProfile()?.id && Date.now() - intent.startedAt <= 180000) {
    kind = intent.action;
    clockFeedback('QR verified. Saving clock ' + (kind === 'IN' ? 'in' : 'out') + '…');
    renderClock();
    Promise.resolve()
      .then(() => clock())
      .catch((e) => {
        clockFeedback(e.message || 'Attendance was not saved', true);
        toast(e.message);
      });
  } else {
    clockFeedback('Office QR verified. Slide to confirm attendance.');
    renderClock();
    toast('Office QR scanned');
  }
}
async function decodeImage(source) {
  if (!window.jsQR) throw Error('QR scanner unavailable. Reload while online.');
  const canvas = document.createElement('canvas');
  canvas.width = source.videoWidth || source.width;
  canvas.height = source.videoHeight || source.height;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.drawImage(source, 0, 0);
  const data = c.getImageData(0, 0, canvas.width, canvas.height);
  return window.jsQR(data.data, data.width, data.height, { inversionAttempts: 'dontInvert' })?.data;
}
async function startCamera() {
  if (cameraOpening || cameraStream?.getVideoTracks().some((t) => t.readyState === 'live')) return;
  const generation = ++cameraGeneration;
  cameraOpening = true;
  try {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
      throw Error('Open the HTTPS app to use the camera.');
    $('scanMessage').textContent = 'Opening camera…';
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
      audio: false,
    });
    if (generation !== cameraGeneration) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    cameraStream = stream;
    $('camera').srcObject = cameraStream;
    await $('camera').play();
    $('scanMessage').textContent = 'Position QR inside the frame';
    let last = 0;
    async function frame(now) {
      if (!cameraStream) return;
      if (now - last > 250 && $('camera').readyState >= 2) {
        last = now;
        try {
          const result = await decodeImage($('camera'));
          if (result) {
            acceptScan(result);
            return;
          }
        } catch (e) {
          $('scanMessage').textContent = e.message;
        }
      }
      scanFrame = requestAnimationFrame(frame);
    }
    scanFrame = requestAnimationFrame(frame);
  } catch (e) {
    if (generation === cameraGeneration) {
      $('scanMessage').textContent =
        e.name === 'NotAllowedError'
          ? 'Allow camera access in this site’s browser settings, then tap Open camera.'
          : e.message || 'Camera unavailable. Choose a QR photo.';
    }
  } finally {
    if (generation === cameraGeneration) cameraOpening = false;
  }
}
$('scanDialog').addEventListener('close', () => {
  closeCamera();
  if (scanIntent) {
    scanIntent = null;
    clockFeedback('Scan cancelled. Attendance was not saved.');
    renderClock();
  }
});
$('scanDialog').addEventListener('cancel', () => {
  closeCamera();
  scanIntent = null;
  clockFeedback('Scan cancelled. Attendance was not saved.');
  renderClock();
});
$('qrPhoto').addEventListener('change', async (e) => {
  try {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 12000000) throw Error('Choose an image under 12 MB');
    const image = await createImageBitmap(file);
    const raw = await decodeImage(image);
    image.close();
    if (!raw) throw Error('No QR found. Try a clearer photo.');
    acceptScan(raw);
  } catch (err) {
    $('scanMessage').textContent = err.message;
  } finally {
    e.target.value = '';
  }
});
function locate() {
  return new Promise((resolve, reject) =>
    navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(
          (p) => resolve(p.coords),
          () => reject(Error('Allow precise location and retry')),
          { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
        )
      : reject(Error('Location unavailable')),
  );
}
async function clock() {
  const p = currentProfile();
  if (!p) {
    actions['account-menu']();
    return;
  }
  if (preview) {
    toast('Preview only — attendance was not recorded');
    return;
  }
  if (busy) return;
  if (!attendanceLoaded) {
    await refresh();
    if (!attendanceLoaded) throw Error('Attendance could not load. Refresh and retry');
  }
  const state = AttendanceState.snapshot(events, p.id, dayKey());
  if ((kind === 'IN' && state.inside) || (kind === 'OUT' && !state.inside)) {
    toast(state.inside ? 'Already clocked in' : 'Clock in before clocking out');
    return;
  }
  lateRequested = true;
  renderClock();
  if (!$('lateField').classList.contains('hidden') && $('lateNote').value.trim().length < 5) {
    $('lateNote').focus();
    clockFeedback('Add a late arrival note, then slide to clock in.', true);
    toast('Add a late arrival note');
    return;
  }
  if (!remoteAttendance() && (!scanToken || Date.now() - scanAt > 180000)) {
    scanToken = null;
    scanIntent = { userId: p.id, action: kind, startedAt: Date.now() };
    clockFeedback('Scan the office QR to complete clock ' + (kind === 'IN' ? 'in' : 'out') + '.');
    $('scanDialog').showModal();
    await startCamera();
    return;
  }
  const c = clientForProfile(),
    action = kind,
    qr = scanToken,
    note = $('lateNote').value.trim(),
    device = deviceId(p);
  busy = true;
  clockFeedback(remoteAttendance() ? 'Saving attendance…' : 'Checking location…');
  renderClock();
  try {
    check(await c.rpc('att_register_device', { device, label: deviceLabel() }));
    $('locationStatus').textContent = 'Checking location…';
    const pos = remoteAttendance()
      ? { latitude: null, longitude: null, accuracy: null }
      : await locate();
    if (p.id !== currentProfile()?.id) throw Error('Account changed. Try again');
    $('locationStatus').textContent = remoteAttendance() ? 'Work from home' : 'Location received';
    clockFeedback('Saving clock ' + (action === 'IN' ? 'in' : 'out') + '…');
    const fingerprint = JSON.stringify({ user: p.id, device, qr, note, kind: action });
    if (!pendingRequest || pendingRequest.fingerprint !== fingerprint)
      pendingRequest = { fingerprint, id: crypto.randomUUID() };
    const saved = check(
      await c.rpc('att_clock', {
        request: pendingRequest.id,
        device,
        qr,
        lat: pos.latitude,
        lng: pos.longitude,
        accuracy: pos.accuracy,
        note,
        kind: action,
      }),
    );
    if (p.id === currentProfile()?.id) {
      events = AttendanceState.merge(events, saved, p.id);
      attendanceOwnerId = p.id;
      attendanceLoaded = true;
      recordList('historyEvents', [...events, ...dailyAsHistory(dailyRecords)]);
    }
    pendingRequest = null;
    scanToken = null;
    lateRequested = false;
    $('lateNote').value = '';
    clockFeedback(
      (saved.action === 'IN' ? 'Clocked in' : 'Clocked out') + ' · ' + fmtTime(saved.happened_at),
    );
    toast(clockMessage);
    renderClock();
    c.functions.invoke('attendance-admin', { body: { action: 'dispatch' } }).catch(() => {});
    refresh().catch(() => toast('Attendance saved. Refresh to reload the register.'));
  } catch (e) {
    clockFeedback(e.message || 'Attendance was not saved', true);
    toast(e.message);
  } finally {
    busy = false;
    renderClock();
  }
}
function renderClockedIn(staff) {
  $('metricIn').textContent = staff.length;
  const rows = staff.map((person) => {
    const row = document.createElement('li');
    const name = document.createElement('strong');
    name.textContent = person.name;
    const status = document.createElement('span');
    status.className = 'clocked-in-indicator';
    const toggle = document.createElement('i');
    toggle.setAttribute('aria-hidden', 'true');
    status.append(toggle, document.createTextNode('Clocked in'));
    row.append(name, status);
    return row;
  });
  $('clockedInList').replaceChildren(...rows);
  $('clockedInMessage').textContent = staff.length ? '' : 'No staff are currently clocked in.';
}
$('openClockedIn').addEventListener('click', async () => {
  if (!admin && !preview) return;
  $('clockedInDialog').showModal();
  $('clockedInList').replaceChildren();
  $('clockedInMessage').textContent = 'Checking attendance…';
  try {
    await refreshAdmin();
  } catch (error) {
    $('clockedInMessage').textContent = error.message;
  }
});
async function refreshAdmin() {
  if (!admin) return;
  if (!preview) {
    people = check(await adminClient.from('att_profiles').select('*').order('name'));
    adminDailyRecords = check(
      await adminClient
        .from('att_day_records')
        .select('*')
        .is('deleted_at', null)
        .order('work_date', { ascending: false }),
    );
    adminEvents = check(
      await adminClient
        .from('att_events')
        .select('*')
        .order('happened_at', { ascending: false })
        .limit(500),
    );
    settings = check(await adminClient.from('att_settings').select('*').eq('id', 1).single());
  }
  const today = adminEvents.filter((e) => e.work_date === dayKey()),
    latest = {};
  for (const e of adminEvents) if (!latest[e.user_id]) latest[e.user_id] = e;
  const active = new Set(people.filter((p) => p.active).map((p) => p.id));
  renderClockedIn(people.filter((p) => p.active && latest[p.id]?.action === 'IN'));
  $('metricLate').textContent = new Set(
    today.filter((e) => e.timing === 'Late').map((e) => e.user_id),
  ).size;
  $('metricPeople').textContent = active.size;
  renderAdminEvents();
  renderPeople();
  $('announcementTarget').replaceChildren(new Option('Everyone', ''));
  for (const p of people.filter((x) => x.active))
    $('announcementTarget').add(new Option(p.name, p.id));
  for (const [id, key] of Object.entries({
    officeName: 'name',
    grace: 'grace_minutes',
    latitude: 'latitude',
    longitude: 'longitude',
    radius: 'radius_m',
    accuracy: 'accuracy_m',
    opens: 'opens',
    closes: 'closes',
  }))
    $(id).value = settings[key];
  window.Staff?.onAdminRefresh();
}
function renderAdminEvents() {
  const q = $('registerSearch').value.trim().toLowerCase();
  recordList(
    'adminEvents',
    [...adminEvents, ...dailyAsHistory(adminDailyRecords)].filter((e) =>
      (e.name + ' ' + e.employee_id).toLowerCase().includes(q),
    ),
    true,
  );
}
function renderPeople() {
  const root = $('peopleList'),
    q = $('peopleSearch').value.toLowerCase();
  root.replaceChildren();
  for (const p of people.filter((p) =>
    (p.name + ' ' + p.employee_id + ' ' + (p.job_role || '')).toLowerCase().includes(q),
  )) {
    const row = document.createElement('div');
    row.className = 'record person-row';
    const avatar = document.createElement('div');
    avatar.className = 'avatar person-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    initAvatar(avatar, p);
    const c = document.createElement('div');
    c.className = 'record-content';
    const h = document.createElement('h3');
    h.textContent = p.name;
    const meta = document.createElement('p');
    meta.textContent = [
      p.employee_id,
      p.job_role,
      p.role === 'admin' ? 'Administrator' : null,
      p.wfh_allowed ? 'Work from home' : null,
      p.active ? null : 'Inactive',
    ]
      .filter(Boolean)
      .join(' · ');
    c.append(h, meta);
    const b = document.createElement('button');
    b.className = 'secondary';
    b.textContent = 'Edit';
    b.onclick = () => editPerson(p);
    row.append(avatar, c, b);
    root.append(row);
  }
}
function editPerson(p = null, fromRoute = false) {
  personPhotoDraft = p?.photo || null;
  personPhotoChanged = false;
  initAvatar('personPhotoPreview', p);
  $('personPhotoRemove').classList.toggle('hidden', !personPhotoDraft);
  if (!p) window.Staff?.formHome();
  $('personUid').value = p?.id || '';
  $('personId').value = p?.employee_id || '';
  $('personId').disabled = !!p;
  $('personName').value = p?.name || '';
  window.ProfileContacts?.fillPerson(p?.id);
  $('personRole').value = p?.role || 'employee';
  $('personJobRole').value = p ? p.job_role || '' : 'Agent';
  $('personJobRole').required = !p;
  window.Departments?.load(p?.department || 'General');
  $('personActive').value = String(p?.active ?? true);
  $('personWorkMode').value = p?.wfh_allowed ? 'home' : 'office';
  $('adminAttendanceTools').classList.toggle('hidden', !p);
  $('personCode').value = '';
  $('personCode').required = !p;
  $('codeField').firstChild.textContent = p ? 'New access code (optional)' : 'Access code';
  $('personTitle').textContent = p ? 'Edit person' : 'Add person';
  if (p && window.Staff) {
    window.Staff.open(p, fromRoute);
    return;
  }
  $('personDialog').showModal();
}
async function adminCall(body) {
  if (preview) {
    toast('Preview only — changes were not saved');
    return null;
  }
  const response = await adminClient.functions.invoke('attendance-admin', { body });
  if (response.error) {
    let detail;
    try {
      detail = await response.error.context?.json();
    } catch {}
    throw Error(detail?.error || response.error.message || 'Administrator service unavailable');
  }
  if (response.data?.error) throw Error(response.data.error);
  return response.data;
}
$('personForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  busy = true;
  e.submitter.disabled = true;
  try {
    window.ProfileContacts?.validatePerson();
    const id = $('personUid').value;
    let savedId = id;
    if (!id) {
      const created = await adminCall({
        action: 'create',
        employeeId: $('personId').value,
        name: $('personName').value,
        role: $('personRole').value,
        jobRole: $('personJobRole').value.trim(),
        department: $('personDepartment').value,
        code: $('personCode').value,
      });
      savedId = created?.id;
      if (savedId) {
        $('personUid').value = savedId;
        $('personId').disabled = true;
        $('personCode').value = '';
        $('personCode').required = false;
      }
    } else {
      await adminCall({
        action: 'update',
        id,
        name: $('personName').value,
        role: $('personRole').value,
        jobRole: $('personJobRole').value,
        department: $('personDepartment').value,
        active: $('personActive').value === 'true',
      });
      if ($('personCode').value)
        await adminCall({ action: 'reset-code', id, code: $('personCode').value });
    }
    if (!preview) {
      await window.ProfileContacts?.savePerson(savedId);
      check(
        await adminClient.rpc('att_set_work_mode', {
          person: savedId,
          allow_home: $('personWorkMode').value === 'home',
        }),
      );
      if (personPhotoChanged)
        check(
          await adminClient.rpc('att_admin_photo', {
            person: savedId,
            photo_data: personPhotoDraft,
          }),
        );
      toast('Person saved');
    }
    $('personCode').value = '';
    $('personDialog').close();
    await refreshAdmin();
  } catch (err) {
    toast(err.message);
  } finally {
    busy = false;
    e.submitter.disabled = false;
  }
});
$('announcementForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  e.submitter.disabled = true;
  try {
    await adminCall({
      action: 'announce',
      target: $('announcementTarget').value,
      title: $('announcementTitle').value,
      body: $('announcementBody').value,
    });
    if (!preview) {
      e.target.reset();
      toast('Notification sent');
    }
  } catch (err) {
    toast(err.message);
  } finally {
    e.submitter.disabled = false;
  }
});
$('settingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  e.submitter.disabled = true;
  try {
    if (preview) {
      toast('Preview only — changes were not saved');
      return;
    }
    check(
      await adminClient
        .from('att_settings')
        .update({
          name: $('officeName').value,
          latitude: Number($('latitude').value),
          longitude: Number($('longitude').value),
          radius_m: Number($('radius').value),
          accuracy_m: Number($('accuracy').value),
          opens: $('opens').value,
          closes: $('closes').value,
          grace_minutes: Number($('grace').value),
        })
        .eq('id', 1),
    );
    toast('Settings saved');
    await refreshAdmin();
  } catch (err) {
    toast(err.message);
  } finally {
    e.submitter.disabled = false;
  }
});
function openAttendanceCorrection(action) {
  const person = people.find((p) => p.id === $('personUid').value);
  if (!person) throw Error('Save this person first');
  adminAttendanceRequest = null;
  $('correctionPerson').textContent = person.name + ' · ' + person.employee_id;
  $('correctionUid').value = person.id;
  $('correctionAction').value = action;
  $('correctionMode').value = person.wfh_allowed ? 'home' : 'office';
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: settings.timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date());
  $('correctionTime').value = parts.replace(' ', 'T');
  $('correctionReason').value = '';
  $('correctionError').textContent = '';
  $('personDialog').close();
  $('correctionDialog').showModal();
}
$('correctionForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = e.submitter;
  button.disabled = true;
  try {
    if (preview) throw Error('Preview only — attendance was not saved');
    const input = {
        person: $('correctionUid').value,
        kind: $('correctionAction').value,
        office_time: $('correctionTime').value,
        mode: $('correctionMode').value,
        reason: $('correctionReason').value.trim(),
      },
      fingerprint = JSON.stringify(input);
    if (!adminAttendanceRequest || adminAttendanceRequest.fingerprint !== fingerprint)
      adminAttendanceRequest = { fingerprint, id: crypto.randomUUID() };
    const saved = check(
      await adminClient.rpc('att_admin_clock', { request: adminAttendanceRequest.id, ...input }),
    );
    adminAttendanceRequest = null;
    $('correctionDialog').close();
    toast((saved.action === 'IN' ? 'Clock in' : 'Clock out') + ' recorded');
    adminClient.functions
      .invoke('attendance-admin', { body: { action: 'dispatch' } })
      .catch(() => {});
    await refresh();
    await refreshAdmin();
  } catch (err) {
    $('correctionError').textContent = err.message || 'Attendance was not saved';
  } finally {
    button.disabled = false;
  }
});
async function devices() {
  return window.Staff?.renderAllDevices();
}
window.refreshAttendanceAfterStaffSave = async () => {
  await refresh();
  await refreshAdmin();
};
async function wall(rotate = false) {
  if (!admin) return;
  if (rotate && !confirm('Replace the office QR? Existing printed codes will stop working.'))
    return;
  if (preview) {
    toast('Office QR is available after setup');
    return;
  }
  const token = check(await adminClient.rpc('att_wall', { rotate }));
  const url = new URL(cfg.appUrl);
  url.searchParams.set('site', 'OFFICE_MAIN');
  url.searchParams.set('qr', token);
  if (!window.qrcode) throw Error('QR generator unavailable. Reload while online.');
  const qr = qrcode(0, 'M');
  qr.addData(url.href);
  qr.make();
  const count = qr.getModuleCount(),
    size = 8,
    border = 4,
    canvas = $('wallQr');
  canvas.width = canvas.height = (count + border * 2) * size;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#000';
  for (let r = 0; r < count; r++)
    for (let c = 0; c < count; c++)
      if (qr.isDark(r, c)) context.fillRect((c + border) * size, (r + border) * size, size, size);
  $('wallHours').textContent = officeHours();
  $('wallDialog').showModal();
}
async function photoData(file) {
  if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 10000000)
    throw Error('Choose a JPG, PNG or WebP under 10 MB');
  const img = await createImageBitmap(file);
  const c = document.createElement('canvas');
  c.width = c.height = 240;
  const ctx = c.getContext('2d'),
    size = Math.min(img.width, img.height);
  ctx.drawImage(img, (img.width - size) / 2, (img.height - size) / 2, size, size, 0, 0, 240, 240);
  img.close();
  return c.toDataURL('image/jpeg', 0.8);
}
async function uploadPhoto(file) {
  if (!currentProfile()) throw Error('Sign in first');
  const photo = await photoData(file);
  if (preview) {
    currentProfile().photo = photo;
    renderIdentity();
    return;
  }
  check(await clientForProfile().rpc('att_photo', { photo_data: photo }));
  await refresh();
  toast('Photo updated');
}
$('personPhotoInput').onchange = async (e) => {
  try {
    const photo = await photoData(e.target.files[0]);
    personPhotoDraft = photo;
    personPhotoChanged = true;
    initAvatar('personPhotoPreview', { name: $('personName').value, photo });
    $('personPhotoRemove').classList.remove('hidden');
  } catch (e) {
    toast(e.message);
  } finally {
    e.target.value = '';
  }
};
$('personPhotoRemove').onclick = () => {
  personPhotoDraft = null;
  personPhotoChanged = true;
  initAvatar('personPhotoPreview', { name: $('personName').value });
  $('personPhotoRemove').classList.add('hidden');
};
$('photoInput').onchange = async (e) => {
  try {
    await uploadPhoto(e.target.files[0]);
  } catch (err) {
    toast(err.message);
  } finally {
    e.target.value = '';
  }
};
let pushBusy = false;
function pushKey(id) {
  return 'esquiliano.push.' + id;
}
function pushUI(label, enabled = false) {
  for (const id of ['pushStatus', 'inboxPushStatus']) $(id).textContent = label;
  $('disablePush').classList.toggle('hidden', !enabled);
  $('testPush').classList.remove('hidden');
}
async function pushRegistration() {
  return await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
}
async function syncPush() {
  const p = currentProfile();
  if (!p) {
    pushUI('Sign in to enable');
    return;
  }
  if (
    !('Notification' in window) ||
    !('PushManager' in window) ||
    !('serviceWorker' in navigator)
  ) {
    pushUI(
      /iPhone|iPad/.test(navigator.userAgent) ? 'Add to Home Screen' : 'Use a supported browser',
    );
    return;
  }
  if (Notification.permission === 'denied') {
    pushUI('Blocked in device settings');
    return;
  }
  const reg = await pushTimeout(navigator.serviceWorker.getRegistration(), 'App registration'),
    sub = await pushTimeout(reg?.pushManager.getSubscription(), 'Device status');
  if (p.id !== currentProfile()?.id) return;
  const enabled =
    Notification.permission === 'granted' && !!sub && localStorage.getItem(pushKey(p.id)) === 'on';
  pushUI(enabled ? 'Enabled' : 'Enable →', enabled);
}
function pushFeedback(message, error = false) {
  for (const id of ['pushFeedback', 'profilePushFeedback']) {
    $(id).textContent = message;
    $(id).classList.toggle('error', error);
  }
}
function pushTimeout(promise, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise(
      (_, reject) =>
        (timer = setTimeout(
          () =>
            reject(
              Error(
                label +
                  ' did not respond. Close and reopen the app, then try again. If it continues, open the app in Safari or Chrome.',
              ),
            ),
          20000,
        )),
    ),
  ]).finally(() => clearTimeout(timer));
}
async function pushService(action, input = {}) {
  const response = await pushTimeout(
    clientForProfile().functions.invoke('attendance-admin', { body: { action, ...input } }),
    'Notification service',
  );
  if (response.error) {
    let detail;
    try {
      detail = await response.error.context?.json();
    } catch {}
    throw Error(detail?.error || response.error.message || 'Notification service unavailable');
  }
  if (response.data?.error) throw Error(response.data.error);
  return response.data;
}
async function enablePush() {
  const p = currentProfile(),
    c = clientForProfile();
  if (!p) {
    actions['account-menu']();
    return;
  }
  if (pushBusy) return;
  pushBusy = true;
  try {
    if (preview) throw Error('Enable notifications in the live app');
    if (
      !('Notification' in window) ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window)
    )
      throw Error(unsupportedPush());
    if (Notification.permission === 'denied')
      throw Error(
        'Notifications are blocked. Allow them in your phone or browser settings, then reopen the app',
      );
    if (!cfg.vapidPublicKey) throw Error('Notification service is not configured');
    pushFeedback('Waiting for notification permission…');
    const permission = await Notification.requestPermission();
    if (permission !== 'granted')
      throw Error('Notifications were not allowed. Tap Enable to try again');
    pushFeedback('Activating notifications…');
    await pushTimeout(pushRegistration(), 'App registration');
    const reg = await pushTimeout(navigator.serviceWorker.ready, 'Background activation');
    pushFeedback('Connecting to this device’s notification service…');
    const key = Uint8Array.from(
      atob(cfg.vapidPublicKey.replace(/-/g, '+').replace(/_/g, '/')),
      (c) => c.charCodeAt(0),
    );
    const sub = await pushTimeout(
      (async () =>
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })))(),
      'Device subscription',
    );
    if (p.id !== currentProfile()?.id) throw Error('Account changed. Enable notifications again');
    pushFeedback('Saving this device…');
    check(
      await pushTimeout(
        c.rpc('att_register_device', { device: deviceId(p), label: deviceLabel() }),
        'Device registration',
      ),
    );
    check(
      await pushTimeout(
        c.rpc('att_subscribe', {
          subscription_data: { ...sub.toJSON(), device_id: deviceId(p), label: deviceLabel() },
        }),
        'Saving device',
      ),
    );
    pushFeedback('Checking notification delivery…');
    const status = await pushService('push-status', { endpoint: sub.endpoint });
    if (!status?.pushConfigured)
      throw Error('The notification delivery service needs administrator setup');
    if (!status.registered)
      throw Error('This device was not registered. Enable notifications again');
    if (p.id !== currentProfile()?.id) throw Error('Account changed. Enable notifications again');
    for (const other of [employee, admin])
      if (other && other.id !== p.id) localStorage.removeItem(pushKey(other.id));
    localStorage.setItem(pushKey(p.id), 'on');
    await pushTimeout(syncPush(), 'Device confirmation');
    pushFeedback('Enabled on this device. Tap Test delivery to check.');
    toast('Notifications enabled');
  } catch (err) {
    pushFeedback(err.message || 'Could not enable notifications', true);
    toast(err.message);
    throw err;
  } finally {
    pushBusy = false;
  }
}
async function disablePush() {
  const p = currentProfile();
  if (!p) return;
  const reg = await navigator.serviceWorker.getRegistration(),
    sub = await reg?.pushManager.getSubscription();
  if (sub) check(await clientForProfile().rpc('att_unsubscribe', { endpoint_value: sub.endpoint }));
  localStorage.removeItem(pushKey(p.id));
  await syncPush();
  pushFeedback('Notifications turned off for this account');
  toast('Notifications turned off');
}
async function testPush() {
  if (pushBusy) return;
  if (!currentProfile()) {
    actions['account-menu']();
    return;
  }
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    await enablePush();
    return;
  }
  pushBusy = true;
  try {
    const registration = await pushTimeout(navigator.serviceWorker.ready, 'Background activation'),
      subscription = await pushTimeout(
        registration.pushManager.getSubscription(),
        'Device subscription',
      );
    if (!subscription) throw Error('Enable notifications on this device first');
    pushFeedback('Testing delivery to this device…');
    const status = await pushService('test-push', { endpoint: subscription.endpoint });
    if (!status?.pushConfigured) throw Error('Notification service is not configured');
    if (status.failed)
      throw Error('Push delivery failed. Turn notifications off, enable them again, then retry');
    if (!status.delivered) throw Error('No active device was found. Enable notifications again');
    pushFeedback('Delivered to the notification service. Check this device’s notifications.');
    await loadNotes();
  } catch (err) {
    pushFeedback(err.message || 'Notification test failed', true);
    toast(err.message);
  } finally {
    pushBusy = false;
  }
}
async function logout(which) {
  const leaving = which === 'admin' ? admin : employee,
    leavingClient = which === 'admin' ? adminClient : employeeClient;
  if (leaving && leavingClient) {
    if (leaving.id === currentProfile()?.id) await window.Music?.disconnect();
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      const sub = await reg?.pushManager?.getSubscription();
      if (sub) check(await leavingClient.rpc('att_unsubscribe', { endpoint_value: sub.endpoint }));
    } catch {
      throw Error('Connect to the internet before signing out to disconnect notifications');
    }
    localStorage.removeItem(pushKey(leaving.id));
    await leavingClient.auth.signOut({ scope: 'local' });
  }
  if (which === 'employee') {
    employee = null;
    events = [];
  } else admin = null;
  if (activeView === 'admin' || activeView === 'subscriptions') show('clock');
  await realtime();
  renderIdentity();
  await refresh();
  toast('Signed out');
}
async function exportAttendance(format) {
  if (!admin) return;
  const buttons = [
    ...document.querySelectorAll('[data-action="export"],[data-action="export-xlsx"]'),
  ];
  buttons.forEach((b) => (b.disabled = true));
  try {
    const profiles = preview
      ? people
      : check(await adminClient.from('att_profiles').select('*').order('name'));
    let records = [];
    if (preview) records = adminEvents;
    else {
      for (let offset = 0; ; offset += 1000) {
        const batch = check(
          await adminClient
            .from('att_events')
            .select('*')
            .order('happened_at')
            .order('id')
            .range(offset, offset + 999),
        );
        records.push(...batch);
        if (batch.length < 1000) break;
      }
    }
    let dayRecords = [];
    if (!preview) {
      for (let offset = 0; ; offset += 1000) {
        const batch = check(
          await adminClient
            .from('att_day_records')
            .select('*')
            .is('deleted_at', null)
            .order('work_date')
            .order('id')
            .range(offset, offset + 999),
        );
        dayRecords.push(...batch);
        if (batch.length < 1000) break;
      }
    }
    await TimesheetExport.download(
      { profiles, records, dayRecords, settings, today: dayKey() },
      format,
    );
    toast('Timesheet exported');
  } catch (e) {
    toast(e.message || 'Export failed');
  } finally {
    buttons.forEach((b) => (b.disabled = false));
  }
}
function exportCsv() {
  return exportAttendance('csv');
}
const actions = {
  'toggle-inbox': () => show(activeView === 'inbox' ? inboxReturn : 'inbox'),
  'account-menu': () => {
    $('accountDialog').showModal();
  },
  'account-profile': () => {
    $('accountDialog').close();
    show('profile');
  },
  'worker-account': async () => {
    if (employee) {
      profileAccount = 'employee';
      $('accountDialog').close();
      renderIdentity();
      await refresh();
      show('clock');
    } else openLogin('employee');
  },
  'admin-account': async () => {
    if (admin) {
      profileAccount = 'admin';
      $('accountDialog').close();
      renderIdentity();
      await refresh();
      show('admin');
    } else openLogin('admin');
  },
  'profile-logout': () => logout(currentProfile()?.id === admin?.id ? 'admin' : 'employee'),
  'switch-profile': async () => {
    profileAccount = currentProfile()?.id === admin?.id ? 'employee' : 'admin';
    renderIdentity();
    await refresh();
  },
  'employee-login': () => openLogin('employee'),
  'admin-login': () => openLogin('admin'),
  'employee-logout': () => logout('employee'),
  'admin-logout': () => logout('admin'),
  clock,
  refresh: async () => {
    await refresh();
    toast('Updated');
  },
  'clear-scan': () => {
    scanToken = null;
    renderClock();
  },
  'start-camera': startCamera,
  'expand-camera': () => $('scanDialog').classList.toggle('expanded'),
  'add-person': () => editPerson(),
  'admin-clock-in': () => openAttendanceCorrection('IN'),
  'admin-clock-out': () => openAttendanceCorrection('OUT'),
  devices,
  wall: () => wall(false),
  'rotate-qr': () => wall(true),
  print: () => window.print(),
  export: exportCsv,
  'export-xlsx': () => exportAttendance('xlsx'),
  'enable-push': enablePush,
  'disable-push': disablePush,
  'test-push': testPush,
  install: async () => {
    if (installEvent) {
      await installEvent.prompt();
      installEvent = null;
    } else toast('Use your browser menu → Add to Home Screen');
  },
  'remove-photo': async () => {
    if (!currentProfile()) return;
    if (preview) currentProfile().photo = null;
    else check(await clientForProfile().rpc('att_photo', { photo_data: null }));
    await refresh();
  },
  'read-all': async () => {
    if (preview) notes.forEach((n) => (n.read_at = new Date().toISOString()));
    else if (currentProfile()) check(await clientForProfile().rpc('att_read_notifications'));
    await loadNotes();
  },
};
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  try {
    if (b.dataset.view) show(b.dataset.view);
    else if (b.dataset.close) {
      if (b.dataset.close === 'scanDialog') closeCamera();
      $(b.dataset.close).close();
    } else if (b.dataset.clock) {
      kind = b.dataset.clock;
      pendingRequest = null;
      renderClock();
    } else if (b.dataset.adminTab) {
      if (window.Staff?.personId) window.Staff.close(false);
      for (const t of ['overview', 'people', 'settings'])
        $('admin' + t[0].toUpperCase() + t.slice(1)).classList.toggle(
          'hidden',
          b.dataset.adminTab !== t,
        );
      document
        .querySelectorAll('[data-admin-tab]')
        .forEach((el) => el.classList.toggle('selected', el === b));
      if (b.dataset.adminTab === 'people') devices().catch((e) => toast(e.message));
    } else if (actions[b.dataset.action]) await actions[b.dataset.action]();
  } catch (err) {
    toast(err.message);
  }
});
for (const control of document.querySelectorAll('[data-slide]')) {
  const input = control.querySelector('input');
  let sliding = false;
  const reset = () => {
    control.classList.remove('dragging');
    control.style.setProperty('--progress', '0');
    input.value = '0';
    input.setAttribute(
      'aria-valuetext',
      'Slide right to confirm clock ' + (control.dataset.slide === 'IN' ? 'in' : 'out'),
    );
  };
  input.addEventListener('pointerdown', (e) => {
    if (e.clientX - input.getBoundingClientRect().left > 70) e.preventDefault();
  });
  input.addEventListener('input', () => {
    control.classList.add('dragging');
    control.style.setProperty('--progress', input.value / 100);
    input.setAttribute('aria-valuetext', input.value + ' percent');
  });
  input.addEventListener('change', async () => {
    if (sliding || busy) {
      reset();
      return;
    }
    const confirmed = Number(input.value) >= 95;
    reset();
    if (!confirmed) return;
    sliding = true;
    try {
      if (kind !== control.dataset.slide) pendingRequest = null;
      kind = control.dataset.slide;
      await clock();
    } finally {
      sliding = false;
      reset();
    }
  });
  input.addEventListener('pointercancel', reset);
  input.addEventListener('blur', () => {
    if (!sliding) reset();
  });
}
$('registerSearch').oninput = renderAdminEvents;
$('peopleSearch').oninput = renderPeople;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvent = e;
});
window.addEventListener('online', () => {
  $('connection').textContent = 'Reconnecting';
  refresh()
    .then(() => realtime())
    .catch(() => {});
});
window.addEventListener('offline', () => {
  $('connection').textContent = 'Offline';
  toast('Connect to the internet to record attendance');
});
document.addEventListener('visibilitychange', () => {
  document.body.classList.toggle('is-backgrounded', document.hidden);
  if (!document.hidden) tick(true);
  if (!document.hidden && navigator.onLine) refresh().catch((e) => toast(e.message));
});
async function init() {
  tick();
  setInterval(tick, 1000);
  if (preview) {
    $('previewBadge').classList.remove('hidden');
    employee = { ...demoPerson };
    people = [
      demoPerson,
      {
        id: 'demo-admin',
        name: 'Administrator',
        employee_id: 'ADMIN-001',
        role: 'admin',
        active: true,
      },
    ];
    attendanceOwnerId = demoId;
    events = [
      {
        id: 'demo-event',
        user_id: demoId,
        employee_id: 'EMP-001',
        name: 'Danilo Cu',
        action: 'IN',
        happened_at: new Date().toISOString(),
        work_date: dayKey(),
        timing: 'On time',
        late_note: '',
      },
    ];
    adminEvents = events;
    kind = 'OUT';
    notes = [
      {
        id: 'demo-note',
        title: 'Welcome to Esquiliano',
        body: 'Your attendance account is ready.',
        created_at: new Date().toISOString(),
        read_at: null,
      },
    ];
    $('connection').textContent = 'Preview';
    await refresh();
  } else {
    if (!cfg.publishableKey || !window.supabase) {
      $('banner').textContent = 'Attendance setup is in progress.';
      $('banner').classList.remove('hidden');
      $('connection').textContent = 'Setup required';
      renderIdentity();
      return;
    }
    employeeClient = supabase.createClient(cfg.supabaseUrl, cfg.publishableKey, {
      global: {
        fetch: SessionTransport.create(() => employeeClient, {
          onMissing: () => sessionMissing('employee'),
        }),
      },
      auth: {
        storageKey: 'esquiliano.employee',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
    adminClient = supabase.createClient(cfg.supabaseUrl, cfg.publishableKey, {
      global: {
        fetch: SessionTransport.create(() => adminClient, {
          onMissing: () => sessionMissing('admin'),
        }),
      },
      auth: {
        storageKey: 'esquiliano.admin',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
    watchSession(employeeClient, 'employee');
    watchSession(adminClient, 'admin');
    try {
      employee = await profile(employeeClient);
      admin = await profile(adminClient);
      await refresh();
      await realtime();
    } catch (e) {
      toast(e.message);
    }
    setInterval(() => {
      if (!document.hidden && navigator.onLine) refresh().catch(() => {});
    }, 30000);
  }
  const params = new URLSearchParams(location.search);
  if (params.get('qr')) {
    try {
      acceptScan(location.href, { complete: true });
    } catch (e) {
      toast(e.message);
    }
    history.replaceState(null, '', location.pathname);
  }
  show(params.get('view') || 'clock');
  if ('serviceWorker' in navigator && !preview) {
    navigator.serviceWorker
      .register('sw.js', { updateViaCache: 'none' })
      .then((r) => r.update())
      .catch(() => {});
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data.type === 'open-inbox') show('inbox');
      if (e.data.type === 'open-loop') show('loop');
    });
  }
}
init().catch((e) => toast(e.message));

window.navigateLoop = (view) => show(view);
