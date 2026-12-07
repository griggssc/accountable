// Shared sample data, formatting and charts for the three mockups.
// "Today" is Sunday, Dec 6, 2026, so the last 12 months are Jan to Dec 2026.

const TODAY = new Date(2026, 11, 6);
const DAY = 86400000;
const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const daysFromToday = date => Math.round((date - TODAY) / DAY);
const sum = (list, f) => list.reduce((t, x) => t + f(x), 0);

const STAGES = [
  { key: 'new', name: 'New', p: 10, color: '#06D6A0', tint: '#DAF9F1', ink: '#073B4C' },
  { key: 'qualified', name: 'Qualified', p: 25, color: '#FFC145', tint: '#FFF6E3', ink: '#073B4C' },
  { key: 'proposal', name: 'Proposal', p: 50, color: '#F78C6B', tint: '#FEEEE9', ink: '#073B4C' },
  { key: 'negotiation', name: 'Negotiation', p: 75, color: '#118AB2', tint: '#DBEDF3', ink: '#FFFFFF' },
  { key: 'won', name: 'Won', p: 100, color: '#073B4C', tint: '#DAE2E4', ink: '#FFFFFF' },
  { key: 'lost', name: 'Lost', p: 0, color: '#CDD8DB', tint: '#EAEFF0', ink: '#073B4C' },
];
const STAGE = Object.fromEntries(STAGES.map(s => [s.key, s]));
const OPEN_STAGES = ['new', 'qualified', 'proposal', 'negotiation'];
const stageIndex = key => STAGES.findIndex(s => s.key === key);

const OPEN_DEALS = [
  ['Fleet tracking pilot', 'Tidewater Freight', 'new', 18000, '2027-02-12'],
  ['Clinic scheduling suite', 'Larkspur Clinics', 'new', 32000, '2027-03-03'],
  ['Site safety app', 'Quarry Hill Builders', 'new', 19000, '2026-12-02'],
  ['Warehouse scanners', 'Westvale Supply', 'new', 14500, '2027-01-29'],
  ['Student portal', 'Oakmont Academy', 'new', 27000, '2027-03-20'],
  ['Payroll integration', 'Mapleton Foods', 'new', 21500, '2027-02-05'],
  ['Branch kiosks', 'Silverleaf Insurance', 'new', 36000, '2027-04-10'],
  ['Data warehouse audit', 'Bluefin Analytics', 'new', 18000, '2027-01-15'],
  ['POS upgrade, 12 stores', 'Copperline Retail', 'qualified', 48000, '2027-01-22'],
  ['Patient intake forms', 'Redwood Dental Group', 'qualified', 16500, '2026-11-28'],
  ['Annual support renewal', 'Kestrel Software', 'qualified', 22500, '2026-12-18'],
  ['Inventory forecasting', 'Alder Manufacturing', 'qualified', 39000, '2027-02-14'],
  ['Route planning', 'Harbor & Pine Logistics', 'qualified', 33000, '2027-01-30'],
  ['Claims dashboard', 'Silverleaf Insurance', 'qualified', 29500, '2027-02-26'],
  ['Lab equipment tracking', 'Brightwater Health', 'qualified', 26000, '2027-03-12'],
  ['ERP connector', 'Ironbridge Engineering', 'proposal', 54000, '2027-01-08'],
  ['Dock scheduling', 'Tidewater Freight', 'proposal', 24000, '2026-11-30'],
  ['Multi-site licenses', 'Fieldstone Education', 'proposal', 41000, '2026-12-20'],
  ['Cold chain sensors', 'Mapleton Foods', 'proposal', 37500, '2027-01-16'],
  ['Contract renewal 2027', 'Clearpath Software', 'proposal', 28000, '2026-12-15'],
  ['Telehealth rollout', 'Brightwater Health', 'proposal', 46500, '2027-02-02'],
  ['Store analytics', 'Copperline Retail', 'proposal', 37000, '2027-01-25'],
  ['Fraud alerts', 'Northgate Finance', 'negotiation', 45000, '2026-12-12'],
  ['Plant floor tablets', 'Alder Manufacturing', 'negotiation', 62000, '2026-12-19'],
  ['Campus Wi-Fi survey', 'Oakmont Academy', 'negotiation', 18000, '2026-12-04'],
  ['Builder portal', 'Summit Ridge Construction', 'negotiation', 31500, '2026-12-23'],
  ['Records migration', 'Larkspur Clinics', 'negotiation', 35000, '2027-01-05'],
  ['Fleet maintenance', 'Harbor & Pine Logistics', 'negotiation', 39500, '2027-01-11'],
].map(([name, org, stage, value, close]) => ({ name, org, stage, value, close: day(close), probability: STAGE[stage].p }));

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WON_PLAN = [[42000, 2], [38500, 2], [51000, 3], [47500, 2], [58000, 3], [63500, 3], [55000, 2], [71000, 3], [68500, 3], [79000, 4], [86500, 4], [24000, 1]];
const LOST_PLAN = [[18000, 1], [12500, 1], [22000, 1], [0, 0], [15500, 1], [26000, 1], [9500, 1], [0, 0], [31000, 1], [14000, 1], [37500, 2], [0, 0]];

const WON_NAMES = [
  ['Support plan 2026', 'Kestrel Software'], ['Handheld scanners', 'Westvale Supply'], ['Billing module', 'Redwood Dental Group'],
  ['Grade book', 'Fieldstone Education'], ['Quality checks', 'Alder Manufacturing'], ['Loyalty program', 'Copperline Retail'],
  ['Risk reports', 'Northgate Finance'], ['Site cameras', 'Summit Ridge Construction'], ['Shift planner', 'Brightwater Health'],
  ['Recipe costing', 'Mapleton Foods'], ['Bid tracker', 'Quarry Hill Builders'], ['Policy portal', 'Silverleaf Insurance'],
  ['Data pipeline', 'Bluefin Analytics'], ['CAD licenses', 'Ironbridge Engineering'], ['Booking system', 'Larkspur Clinics'],
  ['Yard management', 'Harbor & Pine Logistics'], ['Parent app', 'Oakmont Academy'], ['Expense tracking', 'Clearpath Software'],
  ['Label printers', 'Westvale Supply'], ['Audit trail', 'Northgate Finance'], ['Equipment rental', 'Summit Ridge Construction'],
  ['Customer portal', 'Copperline Retail'], ['Training seats', 'Kestrel Software'], ['Supplier portal', 'Mapleton Foods'],
  ['Imaging archive', 'Brightwater Health'], ['Maintenance plan', 'Alder Manufacturing'], ['Recall reminders', 'Redwood Dental Group'],
  ['Library system', 'Fieldstone Education'], ['Tablet rollout', 'Larkspur Clinics'], ['Analytics seats', 'Bluefin Analytics'],
  ['Freight tracking', 'Harbor & Pine Logistics'], ['Driver app', 'Tidewater Freight'],
];
const LOST_NAMES = [
  ['Office move', 'Harbor & Pine Logistics'], ['Kiosk refresh', 'Copperline Retail'], ['Call center seats', 'Silverleaf Insurance'],
  ['Fleet cameras', 'Tidewater Freight'], ['Lab software', 'Brightwater Health'], ['Exam scheduling', 'Fieldstone Education'],
  ['Warehouse robots', 'Westvale Supply'], ['Treasury reports', 'Northgate Finance'], ['Crew timesheets', 'Quarry Hill Builders'],
  ['Vendor audit', 'Mapleton Foods'],
];
const SPLITS = { 1: [1], 2: [0.58, 0.42], 3: [0.45, 0.33, 0.22], 4: [0.34, 0.28, 0.22, 0.16] };

/** Turn a monthly plan of [value, count] into closed deals, newest first. */
function closedDeals(plan, names, stage) {
  const deals = [];
  let k = 0;
  plan.forEach(([total, count], month) => {
    let left = total;
    SPLITS[count]?.forEach((share, i) => {
      const value = i === count - 1 ? left : Math.round(total * share / 500) * 500;
      left -= value;
      const date = month === 11 ? 3 : Math.min(27, 5 + i * 7);
      const [name, org] = names[k++];
      deals.push({ name, org, stage, value, close: new Date(2026, month, date), probability: STAGE[stage].p });
    });
  });
  return deals.reverse();
}
const WON_DEALS = closedDeals(WON_PLAN, WON_NAMES, 'won');
const LOST_DEALS = closedDeals(LOST_PLAN, LOST_NAMES, 'lost');
const ALL_DEALS = [...OPEN_DEALS, ...WON_DEALS, ...LOST_DEALS];

const isLate = deal => OPEN_STAGES.includes(deal.stage) && deal.close < TODAY;
const expectedOf = deals => Math.round(sum(deals, x => x.value * x.probability / 100));

const FIG = {
  openValue: sum(OPEN_DEALS, x => x.value),
  openCount: OPEN_DEALS.length,
  expected: expectedOf(OPEN_DEALS),
  wonThisMonth: WON_PLAN[11][0],
  wonThisMonthCount: WON_PLAN[11][1],
  winRate: Math.round(100 * WON_DEALS.length / (WON_DEALS.length + LOST_DEALS.length)),
  wonYear: sum(WON_DEALS, x => x.value),
};

const REVENUE = MONTHS.map((label, i) => ({ label, value: WON_PLAN[i][0], count: WON_PLAN[i][1] }));
const WON_LOST = MONTHS.map((label, i) => ({ label, won: WON_PLAN[i][1], lost: LOST_PLAN[i][1] }));

const BY_STAGE = STAGES.map(s => {
  const deals = ALL_DEALS.filter(x => x.stage === s.key);
  return { ...s, deals, count: deals.length, value: sum(deals, x => x.value), expected: expectedOf(deals) };
});

const FUNNEL = STAGES.slice(0, 5).map((s, i) => {
  const deals = [...OPEN_DEALS, ...WON_DEALS].filter(x => stageIndex(x.stage) >= i);
  return { ...s, count: deals.length, value: sum(deals, x => x.value) };
});

const FOLLOW_UPS = [
  ['call', 'Confirm budget for the 2027 rollout', 'Site safety app', '2026-11-30'],
  ['email', 'Send revised quote with volume pricing', 'Dock scheduling', '2026-12-01'],
  ['call', 'Check in after the demo', 'Chloe Martin', '2026-12-03'],
  ['note', 'Get the signed order form', 'Campus Wi-Fi survey', '2026-12-04'],
  ['email', 'Share the security questionnaire', 'Elena Sokolova', '2026-12-05'],
  ['call', 'Walk through the contract changes', 'Fraud alerts', '2026-12-06'],
  ['email', 'Send the onboarding plan', 'Plant floor tablets', '2026-12-07'],
  ['call', 'Introduce the support team', 'Sam Whitaker', '2026-12-08'],
  ['email', 'Follow up on the proposal', 'Multi-site licenses', '2026-12-09'],
  ['call', 'Agree the start date', 'Builder portal', '2026-12-10'],
  ['note', 'Prepare pricing options', 'Contract renewal 2027', '2026-12-11'],
  ['email', 'Book the site visit', 'Victor Hale', '2026-12-11'],
  ['call', 'Review the pilot results', 'Fleet tracking pilot', '2026-12-12'],
].map(([type, text, record, date]) => ({ type, text, record, date: day(date) }));
const OVERDUE = FOLLOW_UPS.filter(f => f.date < TODAY);
const DUE_SOON = FOLLOW_UPS.filter(f => f.date >= TODAY);

const RECENT = [
  { type: 'stage', record: 'Fraud alerts', from: 'proposal', to: 'negotiation', date: '2026-12-06' },
  { type: 'call', record: 'Elena Sokolova', text: 'Talked through the contract changes', date: '2026-12-06' },
  { type: 'email', record: 'Lena Fischer', text: 'Sent the store list for the POS upgrade', date: '2026-12-05' },
  { type: 'note', record: 'ERP connector', text: 'Legal review starts next week', date: '2026-12-04' },
  { type: 'stage', record: 'Driver app', from: 'negotiation', to: 'won', date: '2026-12-03' },
  { type: 'call', record: 'Ravi Menon', text: 'Agreed tablet mounts and delivery dates', date: '2026-12-03' },
  { type: 'stage', record: 'Telehealth rollout', from: 'qualified', to: 'proposal', date: '2026-12-02' },
  { type: 'email', record: 'Isabel Cruz', text: 'Sent two case studies from other clinics', date: '2026-12-02' },
  { type: 'stage', record: 'Records migration', from: 'proposal', to: 'negotiation', date: '2026-11-30' },
  { type: 'note', record: 'Builder portal', text: 'Asked for three references', date: '2026-11-30' },
].map(r => ({ ...r, date: day(r.date) }));

// Formatting

const money = n => '$' + Math.round(n).toLocaleString('en-US');
const moneyShort = n => {
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
  return '$' + n;
};
const longDate = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const cardDate = d => d.getFullYear() === TODAY.getFullYear()
  ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  : longDate(d);
const todayLong = TODAY.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

/** "3 days overdue", "Due today", "Due tomorrow" or "Due Thu, Dec 10". */
function dueLabel(date) {
  const n = daysFromToday(date);
  if (n < 0) return `${-n} day${n === -1 ? '' : 's'} overdue`;
  if (n === 0) return 'Due today';
  if (n === 1) return 'Due tomorrow';
  return 'Due ' + date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/** "Today", "Yesterday" or "Dec 3". */
function recentDate(date) {
  const n = daysFromToday(date);
  if (n === 0) return 'Today';
  if (n === -1) return 'Yesterday';
  return cardDate(date);
}

const recentText = r => r.type === 'stage'
  ? `Moved from <b class="st st-${r.from}">${STAGE[r.from].name}</b> to <b class="st st-${r.to}">${STAGE[r.to].name}</b>`
  : r.text;

const TYPE_NAME = { note: 'Note', call: 'Call', email: 'Email', stage: 'Stage change' };

// Icons, after Lucide (24 x 24, 2px stroke)

const ICON_PATHS = {
  dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  organizations: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
  contacts: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  deals: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
  pipeline: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 7v7"/><path d="M12 7v4"/><path d="M16 7v9"/>',
  call: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  email: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  note: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  stage: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
};
const icon = (name, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name]}</svg>`;

const NAV = [['dashboard', 'Dashboard'], ['organizations', 'Organizations'], ['contacts', 'Contacts'], ['deals', 'Deals'], ['pipeline', 'Pipeline']];
const navHtml = active => NAV.map(([key, label]) =>
  `<a class="${key === active ? 'on' : ''}">${icon(key)}<span>${label}</span></a>`).join('');

// Charts

/** A round step and top for an axis that starts at 0. */
function niceScale(max, ticks = 4) {
  const raw = max / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
  return { step, top: Math.ceil(max / step) * step };
}

/** A bar's path with 4px rounded ends away from the baseline. */
function barPath(x, y, w, h, r = 4) {
  r = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/** Revenue won as a line, with the month in progress dashed. */
function lineChart(el, { data, color = '#06D6A0', fill = true, height = 240, labels = [10, 11] }) {
  const W = el.clientWidth, H = height, m = { t: 26, r: 18, b: 28, l: 50 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const { step, top } = niceScale(Math.max(...data.map(p => p.value)));
  const x = i => m.l + i * iw / (data.length - 1);
  const y = v => m.t + ih - v / top * ih;
  const id = 'g' + Math.random().toString(36).slice(2, 8);
  let s = `<svg width="${W}" height="${H}" class="chart">`;
  s += `<defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity="0.22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>`;
  for (let v = 0; v <= top; v += step) {
    s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" class="grid"/>`;
    s += `<text x="${m.l - 10}" y="${y(v) + 4}" class="axis" text-anchor="end">${moneyShort(v)}</text>`;
  }
  data.forEach((p, i) => { s += `<text x="${x(i)}" y="${H - 6}" class="axis" text-anchor="middle">${p.label}</text>`; });
  const pts = data.map((p, i) => [x(i), y(p.value)]);
  const line = list => 'M' + list.map(p => p.map(v => v.toFixed(1)).join(',')).join('L');
  if (fill) s += `<path d="${line(pts)}L${x(data.length - 1)},${y(0)}L${x(0)},${y(0)}Z" fill="url(#${id})"/>`;
  s += `<path d="${line(pts.slice(0, -1))}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>`;
  s += `<path d="${line(pts.slice(-2))}" fill="none" stroke="${color}" stroke-width="2.5" stroke-dasharray="4 5"/>`;
  pts.forEach(([px, py], i) => {
    const p = data[i];
    const tip = `${p.label} 2026${i === data.length - 1 ? ', to date' : ''}: ${money(p.value)} from ${p.count} deal${p.count === 1 ? '' : 's'}`;
    s += `<circle cx="${px}" cy="${py}" r="4.5" fill="${color}" stroke="#fff" stroke-width="2"/>`;
    s += `<circle cx="${px}" cy="${py}" r="16" fill="transparent" data-tip="${tip}"/>`;
  });
  labels.forEach(i => {
    const last = i === data.length - 1;
    const text = money(data[i].value) + (last ? ' to date' : '');
    s += last
      ? `<text x="${x(i) - 12}" y="${y(data[i].value) + 4}" class="dlabel" text-anchor="end">${text}</text>`
      : `<text x="${x(i)}" y="${y(data[i].value) - 12}" class="dlabel" text-anchor="middle">${text}</text>`;
  });
  el.innerHTML = s + '</svg>';
}

/** Deals won and lost per month, side by side. */
function wonLostBars(el, { data, height = 220, won = '#06D6A0', lost = '#F78C6B' }) {
  const W = el.clientWidth, H = height, m = { t: 14, r: 10, b: 28, l: 34 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const top = Math.max(...data.map(p => Math.max(p.won, p.lost)));
  const y = v => m.t + ih - v / top * ih;
  const gw = iw / data.length, bw = Math.min(14, (gw - 10) / 2);
  let s = `<svg width="${W}" height="${H}" class="chart">`;
  for (let v = 0; v <= top; v += 1) {
    s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" class="grid"/>`;
    s += `<text x="${m.l - 10}" y="${y(v) + 4}" class="axis" text-anchor="end">${v}</text>`;
  }
  data.forEach((p, i) => {
    const cx = m.l + gw * i + gw / 2;
    s += `<text x="${cx}" y="${H - 6}" class="axis" text-anchor="middle">${p.label}</text>`;
    if (p.won) s += `<path d="${barPath(cx - bw - 1, y(p.won), bw, y(0) - y(p.won))}" fill="${won}"/>`;
    if (p.lost) s += `<path d="${barPath(cx + 1, y(p.lost), bw, y(0) - y(p.lost))}" fill="${lost}"/>`;
    s += `<rect x="${cx - gw / 2}" y="${m.t}" width="${gw}" height="${ih}" fill="transparent" data-tip="${p.label} 2026: ${p.won} won, ${p.lost} lost"/>`;
  });
  el.innerHTML = s + '</svg>';
}

/** A small line of revenue won, for a figure tile. */
function sparkline(el, values, color = '#06D6A0') {
  const W = el.clientWidth, H = el.clientHeight, max = Math.max(...values);
  const x = i => 3 + i * (W - 6) / (values.length - 1), y = v => H - 3 - v / max * (H - 8);
  const path = (from, to) => 'M' + values.slice(from, to).map((v, i) => `${x(from + i).toFixed(1)},${y(v).toFixed(1)}`).join('L');
  const last = values.length - 1;
  el.innerHTML = `<svg width="${W}" height="${H}">
    <path d="${path(0, last)}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>
    <path d="${path(last - 1)}" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="3 4"/>
    <circle cx="${x(last)}" cy="${y(values[last])}" r="3.5" fill="${color}"/></svg>`;
}

// Hover tooltips for anything with data-tip

window.addEventListener('DOMContentLoaded', () => {
  const tip = document.createElement('div');
  tip.className = 'tip';
  document.body.append(tip);
  document.addEventListener('mousemove', e => {
    const t = e.target.closest('[data-tip]');
    tip.style.display = t ? 'block' : 'none';
    if (t) {
      tip.textContent = t.dataset.tip;
      tip.style.left = e.clientX + 14 + 'px';
      tip.style.top = e.clientY + 14 + 'px';
    }
  });
});
