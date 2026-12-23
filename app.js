// SalesRelay UI Controller, Auto-Fill Parser, Step-by-Step Runner & 4-DB Hub
// Agents are modularized in ./agents/:
//   parentAgent.js, child1MarketAnalyst.js, child2WorkDistributor.js, child3ProgressTracker.js

const DB_KEYS = {
  employees: 'salesrelay_db_employees_v2',
  customers: 'salesrelay_db_customers_v2',
  sales: 'salesrelay_db_sales_v2',
  leads: 'salesrelay_db_leads_v2',
};

const DEFAULT_DBS = {
  employees: [
    { name: 'Maya Chen', role: 'Enterprise AE', region: 'North America', skills: 'Enterprise, Renewals', baseLoad: 84, quotaPct: 91, stalledDeals: 2, status: 'Near capacity' },
    { name: 'Liam Patel', role: 'Mid-Market AE', region: 'Europe (EMEA)', skills: 'SaaS, Outbound', baseLoad: 55, quotaPct: 78, stalledDeals: 0, status: 'On track' },
    { name: 'Priya Nair', role: 'Solutions Lead', region: 'APAC', skills: 'Technical Demos, AI', baseLoad: 46, quotaPct: 86, stalledDeals: 1, status: 'Available' },
    { name: 'Noah Brooks', role: 'Growth SDR', region: 'North America', skills: 'Follow-ups, Prospecting', baseLoad: 38, quotaPct: 74, stalledDeals: 0, status: 'High bandwidth' },
  ],
  customers: [
    { name: 'Apex Health', segment: 'Enterprise', region: 'North America', healthScore: 48, arr: 120000, churnRisk: 'High', owner: 'Maya Chen' },
    { name: 'FinCore Asia', segment: 'Mid-Market', region: 'APAC', healthScore: 86, arr: 64000, churnRisk: 'Low', owner: 'Priya Nair' },
    { name: 'EuroRetail Group', segment: 'Enterprise', region: 'Europe (EMEA)', healthScore: 54, arr: 95000, churnRisk: 'Critical', owner: 'Liam Patel' },
    { name: 'CloudScale Inc', segment: 'Growth', region: 'North America', healthScore: 79, arr: 42000, churnRisk: 'Medium', owner: 'Noah Brooks' },
  ],
  sales: [
    { rep: 'Maya Chen', period: 'Q4', dealsClosed: 14, revenue: 252000, winRate: 29, avgCycleDays: 38 },
    { rep: 'Liam Patel', period: 'Q4', dealsClosed: 11, revenue: 154000, winRate: 24, avgCycleDays: 29 },
    { rep: 'Priya Nair', period: 'Q4', dealsClosed: 13, revenue: 210000, winRate: 31, avgCycleDays: 33 },
    { rep: 'Noah Brooks', period: 'Q4', dealsClosed: 9, revenue: 98000, winRate: 19, avgCycleDays: 21 },
  ],
  leads: [
    { leadName: 'Dr. S. Rao', company: 'MedTech Labs', region: 'APAC', stage: 'Proposal', dealValue: 24000, priority: 'High', stalledReason: 'Pricing objection' },
    { leadName: 'K. Vance', company: 'Vance Logistics', region: 'North America', stage: 'Discovery', dealValue: 18000, priority: 'High', stalledReason: 'Slow follow-up' },
    { leadName: 'M. Weber', company: 'Berlin FinTech', region: 'Europe (EMEA)', stage: 'Demo', dealValue: 15000, priority: 'Standard', stalledReason: 'None' },
    { leadName: 'J. Ortiz', company: 'Latam Cloud', region: 'Global', stage: 'Negotiation', dealValue: 32000, priority: 'High', stalledReason: 'Security review' },
    { leadName: 'A. Lin', company: 'Pacific Retail', region: 'APAC', stage: 'Qualified', dealValue: 12000, priority: 'Standard', stalledReason: 'Competitor quote' },
  ],
};

const SCENARIOS = {
  quarterly_crisis: {
    text: 'Quarterly sales target crisis in North America: we have 90 leads with $18,000 average deal value, 40% high priority, and a 25% conversion target. Maya is overloaded with 2 stalled deals.',
    pattern: 'iterative',
    region: 'North America',
  },
  market_expansion: {
    text: 'New market expansion into APAC for Enterprise AI: 120 leads at $22,000 avg deal value, 35% high priority, 20% conversion target. Analyze opportunities and allocate resources.',
    pattern: 'parallel',
    region: 'APAC',
  },
  employee_overload: {
    text: 'Employee overload crisis in Global team: 75 leads, $15,000 avg deal value, 50% high priority, 22% conversion target. Maya is overloaded; rebalance work based on availability and expertise.',
    pattern: 'hierarchical',
    region: 'Global',
  },
  customer_churn: {
    text: 'Customer churn alert across Europe (EMEA) and North America: 40 renewal leads, $28,000 avg deal value, 70% high priority, 35% conversion target. Generate urgent follow-ups for at-risk accounts.',
    pattern: 'event',
    region: 'Europe (EMEA)',
  },
  lead_conversion: {
    text: 'Lead conversion emergency in APAC: 110 leads, $16,000 avg deal value, 45% high priority, 28% conversion target. Investigate why leads are not converting and suggest funnel improvements.',
    pattern: 'consensus',
    region: 'APAC',
  },
};

const state = {
  apiKey: (window.SALESRELAY_CONFIG?.GROQ_API_KEY || '').trim(),
  isRunning: false,
  messages: [],
  activeDb: 'employees',
  stepResolver: null,
  dbs: {
    employees: loadDb('employees'),
    customers: loadDb('customers'),
    sales: loadDb('sales'),
    leads: loadDb('leads'),
  },
};

const el = {
  directiveInput: document.getElementById('directiveInput'),
  patternSelect: document.getElementById('patternSelect'),
  leadsInput: document.getElementById('leadsInput'),
  dealValueInput: document.getElementById('dealValueInput'),
  highPriorityInput: document.getElementById('highPriorityInput'),
  conversionInput: document.getElementById('conversionInput'),
  regionSelect: document.getElementById('regionSelect'),
  customRegionInput: document.getElementById('customRegionInput'),
  addRegionBtn: document.getElementById('addRegionBtn'),
  speedSelect: document.getElementById('speedSelect'),
  runBtn: document.getElementById('runBtn'),
  continueBtn: document.getElementById('continueBtn'),
  resetBtn: document.getElementById('resetBtn'),
  dbSummaryText: document.getElementById('dbSummaryText'),
  jumpToDbBtn: document.getElementById('jumpToDbBtn'),
  phaseIndicator: document.getElementById('phaseIndicator'),
  msgCount: document.getElementById('msgCount'),
  assignedCount: document.getElementById('assignedCount'),
  messageLog: document.getElementById('messageLog'),
  assignedWorksContainer: document.getElementById('assignedWorksContainer'),
  runMeta: document.getElementById('runMeta'),
  synthesisText: document.getElementById('synthesisText'),
  patternBadge: document.getElementById('patternBadge'),
  outChild1: document.getElementById('out-child1'),
  outChild2: document.getElementById('out-child2'),
  outChild3: document.getElementById('out-child3'),
  dbFileInput: document.getElementById('dbFileInput'),
  downloadDbCsvBtn: document.getElementById('downloadDbCsvBtn'),
  resetDbBtn: document.getElementById('resetDbBtn'),
  dbStatusMsg: document.getElementById('dbStatusMsg'),
  dbTableWrap: document.getElementById('dbTableWrap'),
  engineDot: document.getElementById('engineDot'),
  engineLabel: document.getElementById('engineLabel'),
};

function loadDb(key) {
  try {
    const raw = localStorage.getItem(DB_KEYS[key]);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (_) {
    // ignore
  }
  return DEFAULT_DBS[key].map((r) => ({ ...r }));
}

function saveDb(key, rows, isCustom = true) {
  state.dbs[key] = rows;
  if (isCustom) {
    localStorage.setItem(DB_KEYS[key], JSON.stringify(rows));
  } else {
    localStorage.removeItem(DB_KEYS[key]);
  }
  updateDbSummary();
  if (state.activeDb === key) renderDbTable(key);
}

function updateDbSummary() {
  el.dbSummaryText.textContent = `${state.dbs.employees.length} Emp • ${state.dbs.customers.length} Cust • ${state.dbs.sales.length} Sales • ${state.dbs.leads.length} Leads`;
}

function init() {
  if (state.apiKey) {
    el.engineDot.classList.add('live');
    el.engineLabel.textContent = 'Live Groq AI';
  }
  updateDbSummary();
  renderDbTable(state.activeDb);
  autoFillMetricsFromText(el.directiveInput.value);
  bindEvents();
}

function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tabName));
  document.querySelectorAll('.tab-content').forEach((c) => c.classList.toggle('active', c.id === `tab-${tabName}`));
}

function bindEvents() {
  el.directiveInput.addEventListener('input', () => autoFillMetricsFromText(el.directiveInput.value));

  document.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const sc = SCENARIOS[chip.dataset.preset];
      if (!sc) return;
      el.directiveInput.value = sc.text;
      el.patternSelect.value = sc.pattern;
      ensureRegionOption(sc.region);
      el.regionSelect.value = sc.region;
      autoFillMetricsFromText(sc.text);
    });
  });

  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });

  el.jumpToDbBtn.addEventListener('click', () => switchTab('databases'));

  el.addRegionBtn.addEventListener('click', () => {
    const val = el.customRegionInput.value.trim();
    if (!val) return;
    ensureRegionOption(val);
    el.regionSelect.value = val;
    el.customRegionInput.value = '';
  });

  document.querySelectorAll('.db-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.db-pill').forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      state.activeDb = pill.dataset.db;
      el.dbStatusMsg.textContent = '';
      renderDbTable(state.activeDb);
    });
  });

  el.dbFileInput.addEventListener('change', handleDbUpload);
  el.downloadDbCsvBtn.addEventListener('click', () => downloadSampleCsv(state.activeDb));
  el.resetDbBtn.addEventListener('click', () => {
    saveDb(state.activeDb, DEFAULT_DBS[state.activeDb].map((r) => ({ ...r })), false);
    el.dbStatusMsg.textContent = `Reset ${state.activeDb} database to default records.`;
  });

  el.continueBtn.addEventListener('click', () => {
    if (state.stepResolver) {
      const res = state.stepResolver;
      state.stepResolver = null;
      el.continueBtn.classList.add('hidden');
      res();
    }
  });

  el.resetBtn.addEventListener('click', resetUI);
  el.runBtn.addEventListener('click', runOrchestration);
}

function ensureRegionOption(regionName) {
  const exists = Array.from(el.regionSelect.options).some((o) => o.value.toLowerCase() === regionName.toLowerCase());
  if (!exists) {
    const opt = document.createElement('option');
    opt.value = regionName;
    opt.textContent = regionName;
    el.regionSelect.appendChild(opt);
  }
}

// Auto-fill Leads, Avg Deal Value, High Priority %, Conversion Target %, and Region from text
function autoFillMetricsFromText(text) {
  const leadsMatch = text.match(/(\d+)\s*(?:new\s*)?(?:leads|accounts|prospects)/i);
  if (leadsMatch) el.leadsInput.value = leadsMatch[1];

  const dealMatch = text.match(/\$([\d,]+)/);
  if (dealMatch) el.dealValueInput.value = dealMatch[1].replace(/,/g, '');

  const hpMatch = text.match(/(\d+)\s*%\s*high[\s-]*priority/i);
  if (hpMatch) el.highPriorityInput.value = hpMatch[1];

  const convMatch = text.match(/(\d+)\s*%\s*conversion/i);
  if (convMatch) el.conversionInput.value = convMatch[1];

  if (/north america/i.test(text)) el.regionSelect.value = 'North America';
  else if (/emea|europe/i.test(text)) el.regionSelect.value = 'Europe (EMEA)';
  else if (/apac|asia/i.test(text)) el.regionSelect.value = 'APAC';
  else if (/global/i.test(text)) el.regionSelect.value = 'Global';
}

function parseCsvText(csvText) {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const splitRow = (line) => {
    const cells = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (ch === ',' && !inQuotes) {
        cells.push(cur.trim());
        cur = '';
      } else cur += ch;
    }
    cells.push(cur.trim());
    return cells;
  };
  const headers = splitRow(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = splitRow(line);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    return obj;
  });
}

function normalizeDbRows(dbKey, rows) {
  const get = (row, keys) => {
    const rKeys = Object.keys(row);
    for (const k of keys) {
      const match = rKeys.find((rk) => rk.toLowerCase().replace(/[^a-z0-9]/g, '') === k);
      if (match && String(row[match]).trim() !== '') return String(row[match]).trim();
    }
    return '';
  };

  if (dbKey === 'employees') {
    return rows.map((r) => {
      const name = get(r, ['name', 'employeename', 'rep']);
      if (!name) return null;
      return {
        name,
        role: get(r, ['role', 'title']) || 'Sales Rep',
        region: get(r, ['region', 'territory']) || 'Global',
        skills: get(r, ['skills', 'skill']) || 'General Sales',
        baseLoad: parseInt(get(r, ['load', 'baseload', 'currentload', 'capacity']), 10) || 50,
        quotaPct: parseInt(get(r, ['quota', 'quotapct']), 10) || 80,
        stalledDeals: parseInt(get(r, ['stalleddeals', 'stalled']), 10) || 0,
        status: get(r, ['status', 'availability']) || 'Available',
      };
    }).filter(Boolean);
  }
  if (dbKey === 'customers') {
    return rows.map((r) => {
      const name = get(r, ['name', 'customer', 'account']);
      if (!name) return null;
      return {
        name,
        segment: get(r, ['segment', 'tier']) || 'Mid-Market',
        region: get(r, ['region', 'territory']) || 'Global',
        healthScore: parseInt(get(r, ['healthscore', 'health']), 10) || 70,
        arr: parseInt(get(r, ['arr', 'revenue', 'value']), 10) || 50000,
        churnRisk: get(r, ['churnrisk', 'risk']) || 'Medium',
        owner: get(r, ['owner', 'rep']) || 'Unassigned',
      };
    }).filter(Boolean);
  }
  if (dbKey === 'sales') {
    return rows.map((r) => {
      const rep = get(r, ['rep', 'name', 'employee']);
      if (!rep) return null;
      return {
        rep,
        period: get(r, ['period', 'quarter']) || 'Q4',
        dealsClosed: parseInt(get(r, ['dealsclosed', 'deals']), 10) || 5,
        revenue: parseInt(get(r, ['revenue', 'amount']), 10) || 80000,
        winRate: parseInt(get(r, ['winrate', 'conversion']), 10) || 22,
        avgCycleDays: parseInt(get(r, ['avgcycledays', 'cycle']), 10) || 30,
      };
    }).filter(Boolean);
  }
  return rows.map((r) => {
    const leadName = get(r, ['leadname', 'name', 'contact']);
    if (!leadName) return null;
    return {
      leadName,
      company: get(r, ['company', 'account']) || 'Prospect Co',
      region: get(r, ['region', 'territory']) || 'Global',
      stage: get(r, ['stage', 'status']) || 'Qualified',
      dealValue: parseInt(get(r, ['dealvalue', 'value']), 10) || 15000,
      priority: get(r, ['priority']) || 'Standard',
      stalledReason: get(r, ['stalledreason', 'reason']) || 'None',
    };
  }).filter(Boolean);
}

async function handleDbUpload(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    let rows = [];
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext === 'csv') rows = parseCsvText(await file.text());
    else if (typeof XLSX !== 'undefined') {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
    }
    const normalized = normalizeDbRows(state.activeDb, rows);
    if (!normalized.length) {
      el.dbStatusMsg.textContent = `No valid rows found for ${state.activeDb} DB.`;
      return;
    }
    saveDb(state.activeDb, normalized, true);
    el.dbStatusMsg.textContent = `Updated ${state.activeDb} DB with ${normalized.length} rows from "${file.name}".`;
  } catch (err) {
    el.dbStatusMsg.textContent = `Upload error: ${err.message}`;
  } finally {
    e.target.value = '';
  }
}

function downloadSampleCsv(dbKey) {
  const rows = DEFAULT_DBS[dbKey];
  const headers = Object.keys(rows[0]);
  const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => `"${String(r[h]).replace(/"/g, '""')}"`).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${dbKey}_sample.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function renderDbTable(dbKey) {
  const rows = state.dbs[dbKey] || [];
  if (!rows.length) {
    el.dbTableWrap.innerHTML = '<p class="muted" style="padding:12px;">No records.</p>';
    return;
  }
  const cols = Object.keys(rows[0]);
  el.dbTableWrap.innerHTML = `
    <table>
      <thead><tr>${cols.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead>
      <tbody>
        ${rows.map((r) => `<tr>${cols.map((c) => `<td>${escapeHtml(r[c])}</td>`).join('')}</tr>`).join('')}
      </tbody>
    </table>
  `;
}

function resetUI() {
  if (state.isRunning) return;
  state.messages = [];
  el.msgCount.textContent = '0';
  el.assignedCount.textContent = '0';
  el.messageLog.innerHTML = '<p class="muted">No messages exchanged yet.</p>';
  el.assignedWorksContainer.innerHTML = '<p class="muted">Run an orchestration to view detailed work assignments per employee.</p>';
  el.phaseIndicator.textContent = 'Ready';
  el.patternBadge.textContent = 'Awaiting Run';
  el.runMeta.textContent = 'Ready';
  el.synthesisText.textContent = 'Enter your project requirements on the left and click Run Orchestration.';
  el.synthesisText.classList.add('muted');
  el.outChild1.innerHTML = 'No analysis yet.';
  el.outChild2.innerHTML = 'No assignments yet.';
  el.outChild3.innerHTML = 'No tracking report yet.';
  [el.outChild1, el.outChild2, el.outChild3].forEach((n) => n.classList.add('muted'));
  setNodeState('parent', 'idle', 'Waiting for directive to decompose & delegate.');
  setNodeState('child1', 'idle', 'Analyzes market opportunities, churn & conversion blockers.');
  setNodeState('child2', 'idle', 'Assigns leads, follow-ups & rebalances rep capacity.');
  setNodeState('child3', 'idle', 'Audits rep updates, SLA risks, churn & pipeline health.');
}

function setNodeState(nodeKey, status, taskText) {
  const node = document.getElementById(`node-${nodeKey}`);
  const badge = document.getElementById(`status-${nodeKey}`);
  const task = document.getElementById(`task-${nodeKey}`);
  node.classList.remove('working', 'done', 'flagged');
  badge.className = 'status-badge';
  const map = {
    idle: ['Idle', 'status-idle'],
    working: ['Working...', 'status-working'],
    done: ['Completed', 'status-done'],
    flagged: ['Conflict Flagged', 'status-flagged'],
  };
  const [label, cls] = map[status] || map.idle;
  badge.textContent = label;
  badge.classList.add(cls);
  if (status !== 'idle') node.classList.add(status);
  if (taskText) task.textContent = taskText;
}

function logMessage(from, to, type, payload, tagClass = '') {
  const ts = new Date().toLocaleTimeString();
  state.messages.push({ ts, from, to, type, payload, tagClass });
  el.msgCount.textContent = String(state.messages.length);
  if (state.messages.length === 1) el.messageLog.innerHTML = '';
  const entry = document.createElement('div');
  entry.className = `msg-entry ${tagClass}`;
  entry.innerHTML = `
    <div class="msg-meta">
      <span><strong>${escapeHtml(from)}</strong> → <strong>${escapeHtml(to)}</strong> [${escapeHtml(type)}]</span>
      <span>${ts}</span>
    </div>
    <div>${escapeHtml(payload)}</div>
  `;
  el.messageLog.appendChild(entry);
  el.messageLog.scrollTop = el.messageLog.scrollHeight;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

async function pauseOrDelay(ms, stepLabel) {
  if (el.speedSelect.value === 'step') {
    el.phaseIndicator.textContent = `Paused: ${stepLabel}`;
    el.continueBtn.classList.remove('hidden');
    await new Promise((resolve) => {
      state.stepResolver = resolve;
    });
    return;
  }
  const mult = parseFloat(el.speedSelect.value) || 1;
  await new Promise((r) => setTimeout(r, ms * mult));
}

async function animatePacket(lineId, packetId, reverse = false) {
  const path = document.getElementById(lineId);
  const dot = document.getElementById(packetId);
  if (!path || !dot) return;
  path.classList.add('active');
  dot.style.opacity = '1';
  const len = path.getTotalLength();
  const steps = 18;
  const mult = el.speedSelect.value === 'step' ? 0.6 : parseFloat(el.speedSelect.value) || 1;
  for (let i = 0; i <= steps; i++) {
    const pt = path.getPointAtLength(len * (reverse ? 1 - i / steps : i / steps));
    dot.setAttribute('cx', pt.x);
    dot.setAttribute('cy', pt.y);
    await new Promise((r) => setTimeout(r, (360 * mult) / steps));
  }
  dot.style.opacity = '0';
  path.classList.remove('active');
}

async function runOrchestration() {
  if (state.isRunning) return;
  const text = el.directiveInput.value.trim();
  if (!text) return;

  const { ParentSalesManager, MarketTrendAnalyst, WorkDistributor, ProgressTracker } = window.SalesRelayAgents;

  resetUI();
  state.isRunning = true;
  el.runBtn.disabled = true;

  const metrics = {
    leads: Math.max(1, parseInt(el.leadsInput.value, 10) || 90),
    dealValue: Math.max(100, parseInt(el.dealValueInput.value, 10) || 18000),
    highPriorityPct: Math.min(100, Math.max(0, parseInt(el.highPriorityInput.value, 10) || 40)),
    conversionTarget: Math.min(100, Math.max(1, parseInt(el.conversionInput.value, 10) || 25)),
    region: el.regionSelect.value,
  };
  const pattern = el.patternSelect.value;
  const ctx = ParentSalesManager.decomposeDirective(text, metrics, state.dbs.employees);

  const patternLabels = {
    parallel: 'Parallel Fan-Out → Fan-In',
    sequential: 'Sequential Pipeline',
    iterative: 'Iterative Feedback Loop',
    hierarchical: 'Hierarchical Delegation',
    conditional: 'Conditional Routing',
    consensus: 'Consensus-Based',
    event: 'Event-Driven',
  };
  el.patternBadge.textContent = patternLabels[pattern];
  el.runMeta.textContent = `${patternLabels[pattern]} • $${(metrics.leads * metrics.dealValue).toLocaleString()} pipeline`;

  // Phase 1
  el.phaseIndicator.textContent = 'Phase 1: Parent Decomposing Goal';
  setNodeState('parent', 'working', `Decomposing "${ctx.scenarioType}" (${metrics.leads} leads @ $${metrics.dealValue.toLocaleString()})...`);
  logMessage('Human', ParentSalesManager.name, 'DIRECTIVE', text);
  await pauseOrDelay(600, 'Click Continue to dispatch Child Agents');

  let marketRes, distRes, trackRes;

  if (pattern === 'sequential') {
    el.phaseIndicator.textContent = 'Phase 2: Sequential Pipeline (Child 1 → 2 → 3)';
    setNodeState('child1', 'working', 'Analyzing market & funnel...');
    await animatePacket('line-1', 'packet-1');
    marketRes = MarketTrendAnalyst.analyze(ctx, state.dbs);
    await animatePacket('line-1', 'packet-1', true);
    setNodeState('child1', 'done', marketRes.summary);
    renderChild1(marketRes);
    logMessage(MarketTrendAnalyst.name, 'Parent', 'REPORT', marketRes.bullets.join(' | '), 'c1');
    await pauseOrDelay(450, 'Click Continue for Child 2 (Work Distributor)');

    setNodeState('child2', 'working', 'Distributing work using Child 1 insights...');
    await animatePacket('line-2', 'packet-2');
    distRes = WorkDistributor.distribute(ctx, state.dbs, false);
    await animatePacket('line-2', 'packet-2', true);
    setNodeState('child2', 'done', distRes.summary);
    renderChild2(distRes);
    logMessage(WorkDistributor.name, 'Parent', 'REPORT', distRes.summary, 'c2');
    await pauseOrDelay(450, 'Click Continue for Child 3 (Progress Tracker)');

    setNodeState('child3', 'working', 'Tracking capacity, churn & stalled leads...');
    await animatePacket('line-3', 'packet-3');
    trackRes = ProgressTracker.track(ctx, distRes.allocations, state.dbs);
    await animatePacket('line-3', 'packet-3', true);
    setNodeState('child3', trackRes.conflictDetected ? 'flagged' : 'done', trackRes.summary);
    renderChild3(trackRes);
    logMessage(ProgressTracker.name, 'Parent', trackRes.conflictDetected ? 'ALERT' : 'REPORT', trackRes.alerts.join(' | '), 'c3');
  } else if (pattern === 'hierarchical') {
    el.phaseIndicator.textContent = 'Phase 2: Hierarchical (Parent → Child 2 Lead → Child 1 & 3)';
    setNodeState('child2', 'working', 'Acting as Sub-Coordinator for resource & territory plan...');
    logMessage('Parent', WorkDistributor.name, 'DELEGATE_LEAD', 'Coordinate Child 1 & Child 3 before finalizing assignments.', 'c2');
    await animatePacket('line-2', 'packet-2');
    await pauseOrDelay(450, 'Click Continue for Child 2 to query Child 1 & 3');

    setNodeState('child1', 'working', 'Providing market sizing to Sub-Coordinator...');
    setNodeState('child3', 'working', 'Providing capacity & SLA limits to Sub-Coordinator...');
    await Promise.all([animatePacket('line-1', 'packet-1'), animatePacket('line-3', 'packet-3')]);
    marketRes = MarketTrendAnalyst.analyze(ctx, state.dbs);
    distRes = WorkDistributor.distribute(ctx, state.dbs, true);
    trackRes = ProgressTracker.track(ctx, distRes.allocations, state.dbs);
    await Promise.all([animatePacket('line-1', 'packet-1', true), animatePacket('line-3', 'packet-3', true), animatePacket('line-2', 'packet-2', true)]);
    setNodeState('child1', 'done', marketRes.summary);
    setNodeState('child2', 'done', distRes.summary);
    setNodeState('child3', trackRes.conflictDetected ? 'flagged' : 'done', trackRes.summary);
    renderChild1(marketRes);
    renderChild2(distRes);
    renderChild3(trackRes);
    logMessage(WorkDistributor.name, 'Parent', 'HIERARCHICAL_REPORT', `${distRes.summary} | ${trackRes.summary}`, 'c2');
  } else if (pattern === 'conditional') {
    el.phaseIndicator.textContent = 'Phase 2: Conditional Routing (Rule-Based)';
    const needMarket = ctx.scenarioType === 'expansion' || ctx.scenarioType === 'conversion' || ctx.hasPriceCut;
    logMessage('Parent', 'Router', 'CONDITION_CHECK', `Scenario=${ctx.scenarioType} → Routing to ${needMarket ? 'All 3 Children' : 'Child 2 & Child 3 (skipping Market Analyst)'}.`);
    await pauseOrDelay(450, 'Click Continue to execute routed children');

    if (needMarket) {
      setNodeState('child1', 'working', 'Triggered by market/conversion condition...');
      await animatePacket('line-1', 'packet-1');
      marketRes = MarketTrendAnalyst.analyze(ctx, state.dbs);
      setNodeState('child1', 'done', marketRes.summary);
    } else {
      marketRes = { summary: 'Skipped by conditional router.', bullets: ['Conditional Router bypassed Child 1 (no market shift detected).'], score: 0.85 };
      setNodeState('child1', 'idle', 'Bypassed by conditional rule.');
    }
    setNodeState('child2', 'working', 'Distributing conditional workload...');
    setNodeState('child3', 'working', 'Checking SLA thresholds...');
    await Promise.all([animatePacket('line-2', 'packet-2'), animatePacket('line-3', 'packet-3')]);
    distRes = WorkDistributor.distribute(ctx, state.dbs, false);
    trackRes = ProgressTracker.track(ctx, distRes.allocations, state.dbs);
    setNodeState('child2', 'done', distRes.summary);
    setNodeState('child3', trackRes.conflictDetected ? 'flagged' : 'done', trackRes.summary);
    renderChild1(marketRes);
    renderChild2(distRes);
    renderChild3(trackRes);
  } else {
    // Parallel, Iterative, Consensus, Event-Driven
    const modeTitle = pattern === 'event' ? 'Event Trigger Fired' : pattern === 'consensus' ? 'Consensus Voting' : 'Parallel Fan-Out';
    el.phaseIndicator.textContent = `Phase 2: ${modeTitle} (All 3 Children)`;
    setNodeState('child1', 'working', 'Analyzing market, churn & conversion signals...');
    setNodeState('child2', 'working', 'Calculating optimal rep allocations...');
    setNodeState('child3', 'working', 'Auditing capacity, churn & stalled deals...');
    await Promise.all([animatePacket('line-1', 'packet-1'), animatePacket('line-2', 'packet-2'), animatePacket('line-3', 'packet-3')]);

    marketRes = MarketTrendAnalyst.analyze(ctx, state.dbs);
    distRes = WorkDistributor.distribute(ctx, state.dbs, pattern === 'event');
    trackRes = ProgressTracker.track(ctx, distRes.allocations, state.dbs);

    await Promise.all([animatePacket('line-1', 'packet-1', true), animatePacket('line-2', 'packet-2', true), animatePacket('line-3', 'packet-3', true)]);
    setNodeState('child1', 'done', marketRes.summary);
    setNodeState('child2', 'done', distRes.summary);
    setNodeState('child3', trackRes.conflictDetected ? 'flagged' : 'done', trackRes.summary);
    renderChild1(marketRes);
    renderChild2(distRes);
    renderChild3(trackRes);

    logMessage(MarketTrendAnalyst.name, 'Parent', pattern === 'consensus' ? 'VOTE' : 'REPORT', `${marketRes.bullets[0]} (confidence ${Math.round(marketRes.score * 100)}%)`, 'c1');
    logMessage(WorkDistributor.name, 'Parent', pattern === 'consensus' ? 'VOTE' : 'REPORT', `${distRes.summary} (confidence ${Math.round(distRes.score * 100)}%)`, 'c2');
    logMessage(ProgressTracker.name, 'Parent', trackRes.conflictDetected ? 'ALERT' : 'REPORT', trackRes.alerts.join(' | '), 'c3');

    if ((pattern === 'iterative' || pattern === 'event') && trackRes.conflictDetected) {
      await pauseOrDelay(500, 'Click Continue for Phase 3 (Rebalance Feedback Loop)');
      el.phaseIndicator.textContent = 'Phase 3: Feedback Loop (Rebalancing)';
      setNodeState('parent', 'flagged', 'Conflict flagged! Commanding Child 2 to rebalance...');
      logMessage('Parent', WorkDistributor.name, 'REBALANCE_CMD', 'Reallocate leads away from overloaded reps.', 'c2');
      await animatePacket('line-2', 'packet-2');
      distRes = WorkDistributor.distribute(ctx, state.dbs, true);
      trackRes = ProgressTracker.track(ctx, distRes.allocations, state.dbs);
      await animatePacket('line-2', 'packet-2', true);
      setNodeState('child2', 'done', distRes.summary);
      setNodeState('child3', trackRes.conflictDetected ? 'flagged' : 'done', 'Re-verified after rebalance.');
      renderChild2(distRes);
      renderChild3(trackRes);
      logMessage(WorkDistributor.name, 'Parent', 'REBALANCED', distRes.summary, 'c2');
    }
  }

  await pauseOrDelay(450, 'Click Continue for Final Parent Synthesis');

  el.phaseIndicator.textContent = 'Final Phase: Parent Synthesizing Plan';
  let synthesis = ParentSalesManager.synthesizePlan(ctx, pattern, marketRes, distRes, trackRes);
  const liveParent = await ParentSalesManager.callGroq(
    state.apiKey,
    ParentSalesManager.name,
    `Synthesize an executive action plan for ${pattern} orchestration.`,
    ctx,
    (role, msg) => logMessage(role, ParentSalesManager.name, 'API_FALLBACK', `Using built-in engine (${msg}).`)
  );
  if (liveParent) synthesis = liveParent;

  el.synthesisText.textContent = synthesis;
  el.synthesisText.classList.remove('muted');
  logMessage(ParentSalesManager.name, 'Human', 'FINAL_PLAN', synthesis);

  renderAssignedWorksTab(distRes.allocations);

  setNodeState('parent', 'done', 'Orchestration complete. Check Overview & Assigned Works tabs.');
  el.phaseIndicator.textContent = 'Completed';
  state.isRunning = false;
  el.runBtn.disabled = false;
}

function renderChild1(res) {
  el.outChild1.classList.remove('muted');
  el.outChild1.innerHTML = `<ul>${res.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`;
}

function renderChild2(res) {
  el.outChild2.classList.remove('muted');
  el.outChild2.innerHTML = `<ul>${res.allocations.map((a) => `<li><strong>${escapeHtml(a.name)}</strong>: ${a.assigned} leads (${a.newLoad}% load)</li>`).join('')}</ul>`;
}

function renderChild3(res) {
  el.outChild3.classList.remove('muted');
  el.outChild3.innerHTML = `<ul>${res.alerts.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ul>`;
}

function renderAssignedWorksTab(allocations) {
  el.assignedCount.textContent = String(allocations.length);
  el.assignedWorksContainer.innerHTML = allocations
    .map((a) => {
      const color = a.newLoad >= 85 ? '#fb7185' : a.newLoad >= 65 ? '#fbbf24' : '#34d399';
      return `
        <div class="work-card">
          <div class="work-card-top">
            <span>${escapeHtml(a.name)}</span>
            <span class="badge">${a.assigned} leads</span>
          </div>
          <div class="work-meta">${escapeHtml(a.role)} • ${escapeHtml(a.region)}</div>
          <div class="work-meta">High Priority: <strong>${a.highPriority}</strong> • Standard: <strong>${a.standard}</strong> • Est. Value: <strong>$${a.estValue.toLocaleString()}</strong></div>
          <div style="font-size:0.78rem; color:#f4f4f6;">${escapeHtml(a.task)}</div>
          <div class="work-meta">Projected Load: ${a.newLoad}%</div>
          <div class="cap-bar"><div class="cap-fill" style="width:${Math.min(a.newLoad, 100)}%; background:${color}"></div></div>
        </div>
      `;
    })
    .join('');
}

init();
