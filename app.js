/* ═══════════════════════════════════════════════════
   ClickUp Team Dashboard — Chart.js + Table Logic
   ═══════════════════════════════════════════════════ */

const COLORS = {
    cyan: '#00e5ff', green: '#00e676', amber: '#ffab00',
    red: '#ff5252', purple: '#b388ff', blue: '#448aff',
    pink: '#ff4081', teal: '#1de9b6', grey: '#8888aa',
    orange: '#ff6d00', lime: '#c6ff00', indigo: '#536dfe',
};
const PALETTE = [COLORS.cyan, COLORS.green, COLORS.amber, COLORS.red, COLORS.purple, COLORS.blue, COLORS.pink, COLORS.teal, COLORS.orange, COLORS.lime, COLORS.indigo, COLORS.grey];
const STATUS_COLORS = {
    'to do': COLORS.amber, 'in progress': COLORS.green, 'reported': COLORS.red,
    'closed': COLORS.purple, 'backlog': COLORS.grey, 'complete': COLORS.teal,
    'completed': COLORS.teal, 'shaping': COLORS.blue, 'de-prioritized': '#555',
};
const TYPE_COLORS = { bug: COLORS.red, improvement: COLORS.cyan, investigate: COLORS.amber, feature: COLORS.green, other: COLORS.grey };
const AVATAR_COLORS = [COLORS.cyan, COLORS.purple, COLORS.green, COLORS.amber, COLORS.pink, COLORS.blue, COLORS.teal, COLORS.red, COLORS.orange, COLORS.lime, COLORS.indigo, '#7c4dff', '#E91E63'];

let DATA = null;
let sortCol = 'age_days';
let sortDir = 'asc';

// ── Data Loading ──────────────────────────────────
async function loadData() {
    const resp = await fetch('clickup_data.json');
    DATA = await resp.json();
    render();
}

function alpha(hex, a) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${a})`;
}

// ── Render All ────────────────────────────────────
function render() {
    renderKPIs();
    renderStatusChart();
    renderWorkloadChart();
    renderTypesChart();
    renderModulesChart();
    renderTable();
    populateFilters();

    // Updated timestamp
    const d = new Date(DATA.captured_at);
    document.getElementById('lastUpdated').textContent =
        `Updated: ${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

// ── KPI Cards ─────────────────────────────────────
function renderKPIs() {
    const s = DATA.summary;
    animateValue('kpiOpenVal', s.total_open);
    animateValue('kpiProgressVal', s.in_progress);
    animateValue('kpiTodoVal', s.todo_reported);
    animateValue('kpiClosedVal', s.closed_recent);
}

function animateValue(id, val) {
    const el = document.getElementById(id);
    let current = 0;
    const step = Math.max(1, Math.ceil(val / 30));
    const interval = setInterval(() => {
        current += step;
        if (current >= val) { current = val; clearInterval(interval); }
        el.textContent = current;
    }, 25);
}

// ── Status Donut ──────────────────────────────────
function renderStatusChart() {
    const ctx = document.getElementById('chartStatus').getContext('2d');
    // Only show open statuses in the donut
    const openStatuses = {};
    for (const t of DATA.tasks) {
        openStatuses[t.status] = (openStatuses[t.status] || 0) + 1;
    }
    const labels = Object.keys(openStatuses);
    const values = Object.values(openStatuses);
    const colors = labels.map(l => STATUS_COLORS[l] || COLORS.grey);

    new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels.map(l => l.charAt(0).toUpperCase() + l.slice(1)),
            datasets: [{
                data: values,
                backgroundColor: colors.map(c => alpha(c, 0.7)),
                borderColor: colors,
                borderWidth: 2,
                hoverOffset: 8,
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            cutout: '60%',
            plugins: {
                legend: { position: 'right', labels: { color: '#bbb', font: { size: 12 }, padding: 12 } }
            }
        }
    });
}

// ── Workload Horizontal Bar ───────────────────────
function renderWorkloadChart() {
    const ctx = document.getElementById('chartWorkload').getContext('2d');
    // Sort by count descending and take top 10
    const entries = Object.entries(DATA.workload).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const labels = entries.map(e => e[0].split(' ')[0]); // First name only
    const values = entries.map(e => e[1]);
    const colors = entries.map((_, i) => PALETTE[i % PALETTE.length]);

    new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: colors.map(c => alpha(c, 0.6)),
                borderColor: colors,
                borderWidth: 1.5,
                borderRadius: 6,
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            indexAxis: 'y',
            plugins: { legend: { display: false } },
            scales: {
                x: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#888' } },
                y: { grid: { display: false }, ticks: { color: '#ccc', font: { size: 12 } } }
            }
        }
    });
}

// ── Task Types Bar ────────────────────────────────
function renderTypesChart() {
    const ctx = document.getElementById('chartTypes').getContext('2d');
    const entries = Object.entries(DATA.type_counts).sort((a, b) => b[1] - a[1]);
    const labels = entries.map(e => e[0].charAt(0).toUpperCase() + e[0].slice(1));
    const values = entries.map(e => e[1]);
    const colors = entries.map(e => TYPE_COLORS[e[0]] || COLORS.grey);

    new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: colors.map(c => alpha(c, 0.6)),
                borderColor: colors,
                borderWidth: 1.5,
                borderRadius: 6,
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false }, ticks: { color: '#ccc', font: { size: 12 } } },
                y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#888' } }
            }
        }
    });
}

// ── Module Breakdown Bar ──────────────────────────
function renderModulesChart() {
    const ctx = document.getElementById('chartModules').getContext('2d');
    const entries = Object.entries(DATA.module_counts).sort((a, b) => b[1] - a[1]).slice(0, 12);
    const labels = entries.map(e => e[0]);
    const values = entries.map(e => e[1]);
    const colors = entries.map((_, i) => PALETTE[i % PALETTE.length]);

    new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: colors.map(c => alpha(c, 0.55)),
                borderColor: colors,
                borderWidth: 1.5,
                borderRadius: 6,
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false }, ticks: { color: '#ccc', font: { size: 11 }, maxRotation: 45 } },
                y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#888' } }
            }
        }
    });
}

// ── Task Table ────────────────────────────────────
function getStatusClass(s) {
    const map = { 'to do': 'to-do', 'in progress': 'in-progress', 'reported': 'reported', 'backlog': 'backlog', 'closed': 'closed' };
    return map[s] || 'default';
}

function getTypeClass(t) {
    if (['bug', 'improvement', 'investigate', 'feature'].includes(t)) return t;
    return 'other';
}

function renderTable() {
    const body = document.getElementById('taskBody');
    const search = (document.getElementById('searchInput').value || '').toLowerCase();
    const statusFilter = document.getElementById('filterStatus').value;
    const typeFilter = document.getElementById('filterType').value;

    let tasks = [...DATA.tasks];

    // Filter
    if (search) tasks = tasks.filter(t => t.name.toLowerCase().includes(search));
    if (statusFilter !== 'all') tasks = tasks.filter(t => t.status === statusFilter);
    if (typeFilter !== 'all') tasks = tasks.filter(t => t.type === typeFilter);

    // Sort
    tasks.sort((a, b) => {
        let av = a[sortCol], bv = b[sortCol];
        if (typeof av === 'string') av = av.toLowerCase();
        if (typeof bv === 'string') bv = bv.toLowerCase();
        const cmp = av < bv ? -1 : av > bv ? 1 : 0;
        return sortDir === 'asc' ? cmp : -cmp;
    });

    body.innerHTML = tasks.map(t => {
        const assigneeHTML = t.assignees.map((a, i) =>
            `<span class="assignee-avatar" style="background:${alpha(AVATAR_COLORS[i % AVATAR_COLORS.length], 0.25)};color:${AVATAR_COLORS[i % AVATAR_COLORS.length]}" title="${a.name}">${a.initials}</span>`
        ).join('');

        return `<tr>
            <td><a href="${t.url}" target="_blank" title="${t.name}">${truncate(t.name, 65)}</a></td>
            <td><span class="status-pill ${getStatusClass(t.status)}">${t.status}</span></td>
            <td><span class="type-pill ${getTypeClass(t.type)}">${t.type}</span></td>
            <td><span class="module-pill">${t.module}</span></td>
            <td><div class="assignee-group">${assigneeHTML || '<span style="color:#666">—</span>'}</div></td>
            <td style="white-space:nowrap;color:${t.age_days > 30 ? COLORS.red : t.age_days > 14 ? COLORS.amber : '#aaa'}">${t.age_days}d</td>
        </tr>`;
    }).join('');

    document.getElementById('taskCount').textContent = `Showing ${tasks.length} of ${DATA.tasks.length} tasks`;
}

function truncate(str, len) {
    return str.length > len ? str.slice(0, len) + '…' : str;
}

function populateFilters() {
    const statuses = [...new Set(DATA.tasks.map(t => t.status))].sort();
    const types = [...new Set(DATA.tasks.map(t => t.type))].sort();

    const statusSel = document.getElementById('filterStatus');
    statuses.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s; opt.textContent = s.charAt(0).toUpperCase() + s.slice(1);
        statusSel.appendChild(opt);
    });

    const typeSel = document.getElementById('filterType');
    types.forEach(t => {
        const opt = document.createElement('option');
        opt.value = t; opt.textContent = t.charAt(0).toUpperCase() + t.slice(1);
        typeSel.appendChild(opt);
    });
}

// ── Sort + Filter Handlers ────────────────────────
document.querySelectorAll('th.sortable').forEach(th => {
    th.addEventListener('click', () => {
        const col = th.dataset.sort;
        if (sortCol === col) { sortDir = sortDir === 'asc' ? 'desc' : 'asc'; }
        else { sortCol = col; sortDir = 'asc'; }
        document.querySelectorAll('th').forEach(h => h.classList.remove('sort-asc', 'sort-desc'));
        th.classList.add(sortDir === 'asc' ? 'sort-asc' : 'sort-desc');
        renderTable();
    });
});

document.getElementById('searchInput').addEventListener('input', renderTable);
document.getElementById('filterStatus').addEventListener('change', renderTable);
document.getElementById('filterType').addEventListener('change', renderTable);

// ── Init ──────────────────────────────────────────
loadData();
