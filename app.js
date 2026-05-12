/**
 * 每日打卡 - 主应用
 */
const state = {
  currentPage: 'home',
  currentProject: null,
};

// 打卡类型
const CHECK_TYPES = {
  simple: { label: '直接打卡', icon: '✅', desc: '点一下即完成' },
  amount: { label: '填写金额', icon: '💰', desc: '记录数字金额' },
  text: { label: '填写文字', icon: '📝', desc: '记录文字内容' },
};

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

// ===== 初始化 =====
async function initApp() {
  await db.init();
  initTheme();
  setupNav();
  renderPage('home');
}

// ===== 夜间模式 =====
function initTheme() {
  const saved = localStorage.getItem('checkin-theme');
  if (saved) setTheme(saved);
  else if (window.matchMedia('(prefers-color-scheme: dark)').matches) setTheme('dark');
  document.getElementById('btn-theme').addEventListener('click', toggleTheme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  setTheme(current === 'dark' ? 'light' : 'dark');
}

function setTheme(theme) {
  if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
    document.getElementById('btn-theme').textContent = '☀️';
  } else {
    document.documentElement.removeAttribute('data-theme');
    document.getElementById('btn-theme').textContent = '🌙';
  }
  localStorage.setItem('checkin-theme', theme);
}

// ===== 导航 =====
function setupNav() {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.page));
  });
  document.getElementById('btn-back').addEventListener('click', goBack);
}

function navigateTo(page, data) {
  state.currentPage = page;
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.page === page);
  });
  const backBtn = document.getElementById('btn-back');
  if (['project-detail', 'edit-project'].includes(page)) {
    backBtn.classList.remove('hidden');
  } else {
    backBtn.classList.add('hidden');
  }
  renderPage(page, data);
}

function goBack() { navigateTo('home'); }

function setTitle(t) { document.getElementById('header-title').textContent = t; }

function renderPage(page, data) {
  const main = document.getElementById('main-content');
  main.innerHTML = '';
  main.className = 'fade-in';
  switch (page) {
    case 'home': renderHome(main); break;
    case 'checkin': renderCheckin(main); break;
    case 'export': renderExport(main); break;
    case 'project-detail': renderProjectDetail(main, data); break;
    case 'edit-project': renderEditProject(main, data); break;
  }
}

// ===== 总览页 =====
async function renderHome(container) {
  setTitle('每日打卡 ✅');
  const projects = await db.getProjects();

  if (projects.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-emoji">📋</div>
        <div class="empty-text">还没有打卡项目<br>点击下方按钮创建一个吧</div>
      </div>
      <button class="btn btn-primary btn-full" onclick="showCreateProject()">+ 创建打卡项目</button>`;
    return;
  }

  let html = '<div class="stats-row">';
  const today = todayStr();
  let todayDone = 0;
  for (const p of projects) {
    const rec = await db.getRecordByDate(p.id, today);
    if (rec) todayDone++;
  }
  html += `
    <div class="stat-card"><div class="stat-num">${todayDone}/${projects.length}</div><div class="stat-label">今日完成</div></div>
    <div class="stat-card"><div class="stat-num">${projects.length}</div><div class="stat-label">打卡项目</div></div>
  </div>`;

  html += '<h3 style="font-size:14px;color:var(--text-light);margin-bottom:10px;">今日打卡</h3>';

  for (const project of projects) {
    const records = await db.getRecordsByProject(project.id);
    const streak = calcStreak(records);
    const todayRec = records.find(r => r.date === today);

    html += `<div class="card" id="home-card-${project.id}">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <div>
          <div style="font-weight:600;cursor:pointer;" onclick="openProject('${project.id}')">${project.emoji || '📌'} ${escapeHtml(project.name)}</div>
          <div style="font-size:12px;color:var(--text-light);">🔥 连续 ${streak} 天</div>
        </div>
        ${todayRec ? '<span style="color:var(--success);font-size:13px;">已完成 ✓</span>' : ''}
      </div>`;

    if (todayRec) {
      let display = '';
      if (todayRec.type === 'amount') display = `💰 ${todayRec.value}`;
      else if (todayRec.type === 'text') display = `📝 ${escapeHtml(String(todayRec.value || '').slice(0, 30))}`;
      else display = '✅';
      html += `<div style="display:flex;align-items:center;justify-content:space-between;">
        <span style="font-size:13px;color:var(--text-light);">${display}</span>
        <button class="btn btn-sm btn-danger" onclick="undoCheckinHome('${project.id}', '${todayRec.id}')">撤销</button>
      </div>`;
    } else {
      html += renderCheckinAction(project);
    }

    html += '</div>';
  }

  html += '<button class="btn btn-secondary btn-full" onclick="showCreateProject()" style="margin-top:12px;">+ 添加新项目</button>';
  container.innerHTML = html;
}

async function undoCheckinHome(projectId, recordId) {
  if (confirm('确定撤销今天的打卡？')) {
    await db.deleteRecord(recordId);
    renderPage('home');
  }
}

function calcStreak(records) {
  if (records.length === 0) return 0;
  const dates = records.map(r => r.date).sort().reverse();
  let streak = 0;
  let checkDate = new Date();

  for (let i = 0; i < 365; i++) {
    const dateStr = checkDate.toISOString().slice(0, 10);
    if (dates.includes(dateStr)) {
      streak++;
    } else if (i > 0) {
      break;
    }
    checkDate.setDate(checkDate.getDate() - 1);
  }
  return streak;
}

async function openProject(id) {
  state.currentProject = await db.getProject(id);
  navigateTo('project-detail', state.currentProject);
}

// ===== 快速打卡页 =====
async function renderCheckin(container) {
  setTitle('今日打卡 ✅');
  const projects = await db.getProjects();
  const today = todayStr();

  if (projects.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-emoji">📋</div>
        <div class="empty-text">先创建打卡项目吧</div>
      </div>`;
    return;
  }

  let html = `<p style="font-size:13px;color:var(--text-light);margin-bottom:16px;">📅 ${today}</p>`;

  for (const project of projects) {
    const todayRec = await db.getRecordByDate(project.id, today);
    const checked = !!todayRec;

    html += `<div class="card" id="checkin-card-${project.id}">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <div style="font-weight:600;">${project.emoji || '📌'} ${escapeHtml(project.name)}</div>
        ${checked ? '<span style="color:var(--success);font-size:13px;">已完成 ✓</span>' : ''}
      </div>`;

    if (checked) {
      // 已打卡，显示内容
      let display = '';
      if (project.type === 'amount') display = `💰 ${todayRec.value}`;
      else if (project.type === 'text') display = `📝 ${escapeHtml(todayRec.value || '')}`;
      else display = '✅ 已打卡';
      html += `<div style="font-size:14px;color:var(--text-light);">${display}</div>
        <button class="btn btn-sm btn-danger" onclick="undoCheckin('${project.id}', '${todayRec.id}')" style="margin-top:8px;">撤销</button>`;
    } else {
      // 未打卡，显示操作
      html += renderCheckinAction(project);
    }

    html += '</div>';
  }

  container.innerHTML = html;
}

function renderCheckinAction(project) {
  const pid = project.id;
  return `
    <div class="checkin-type-tabs" style="display:flex;gap:6px;margin-bottom:10px;">
      <button class="quick-btn" onclick="switchCheckinType('${pid}','simple')" id="tab-simple-${pid}" style="background:var(--primary-light);border-color:var(--primary);">✅ 打卡</button>
      <button class="quick-btn" onclick="switchCheckinType('${pid}','amount')" id="tab-amount-${pid}">💰 金额</button>
      <button class="quick-btn" onclick="switchCheckinType('${pid}','text')" id="tab-text-${pid}">📝 文字</button>
    </div>
    <div id="checkin-area-${pid}">
      <button class="btn btn-success btn-full" onclick="doCheckinSimple('${pid}')">✅ 完成打卡</button>
    </div>
    <div class="quick-actions" id="quick-actions-${pid}" style="display:none;"></div>`;
}

function switchCheckinType(pid, type) {
  // 更新 tab 样式
  document.getElementById(`tab-simple-${pid}`).style.background = '';
  document.getElementById(`tab-simple-${pid}`).style.borderColor = '';
  document.getElementById(`tab-amount-${pid}`).style.background = '';
  document.getElementById(`tab-amount-${pid}`).style.borderColor = '';
  document.getElementById(`tab-text-${pid}`).style.background = '';
  document.getElementById(`tab-text-${pid}`).style.borderColor = '';
  document.getElementById(`tab-${type}-${pid}`).style.background = 'var(--primary-light)';
  document.getElementById(`tab-${type}-${pid}`).style.borderColor = 'var(--primary)';

  const area = document.getElementById(`checkin-area-${pid}`);
  const quickArea = document.getElementById(`quick-actions-${pid}`);

  if (type === 'simple') {
    area.innerHTML = `<button class="btn btn-success btn-full" onclick="doCheckinSimple('${pid}')">✅ 完成打卡</button>`;
    quickArea.style.display = 'none';
  } else if (type === 'amount') {
    area.innerHTML = `
      <div style="display:flex;gap:8px;align-items:center;">
        <input type="number" class="form-input" id="amount-${pid}" placeholder="输入金额" style="flex:1;">
        <button class="btn btn-success btn-sm" onclick="doCheckinAmount('${pid}')">确认</button>
      </div>`;
    // 加载快捷按钮
    loadQuickActions(pid, type);
  } else if (type === 'text') {
    area.innerHTML = `
      <div style="display:flex;gap:8px;align-items:flex-start;">
        <textarea class="form-textarea" id="text-${pid}" placeholder="输入内容" style="flex:1;min-height:40px;"></textarea>
        <button class="btn btn-success btn-sm" onclick="doCheckinText('${pid}')">确认</button>
      </div>`;
    loadQuickActions(pid, type);
  }
}

async function loadQuickActions(pid, type) {
  const quickArea = document.getElementById(`quick-actions-${pid}`);
  let html = `<button class="quick-btn" onclick="fillSameAsYesterday('${pid}','${type}')">📋 同前一天</button>`;

  // 如果项目有快捷金额
  const project = await db.getProject(pid);
  if (type === 'amount' && project && project.quickAmounts && project.quickAmounts.length > 0) {
    for (const a of project.quickAmounts) {
      html += `<button class="quick-btn" onclick="document.getElementById('amount-${pid}').value='${a}'">${a}</button>`;
    }
  }

  quickArea.innerHTML = html;
  quickArea.style.display = 'flex';
}

async function doCheckinSimple(projectId) {
  await db.saveRecord({ projectId, date: todayStr(), value: true, type: 'simple' });
  refreshCurrentPage();
}

async function doCheckinAmount(projectId) {
  const input = document.getElementById(`amount-${projectId}`);
  const value = input.value.trim();
  if (!value) { input.focus(); return; }
  await db.saveRecord({ projectId, date: todayStr(), value, type: 'amount' });
  refreshCurrentPage();
}

async function doCheckinText(projectId) {
  const input = document.getElementById(`text-${projectId}`);
  const value = input.value.trim();
  if (!value) { input.focus(); return; }
  await db.saveRecord({ projectId, date: todayStr(), value, type: 'text' });
  refreshCurrentPage();
}

function refreshCurrentPage() {
  if (state.currentPage === 'project-detail') {
    renderPage('project-detail', state.currentProject);
  } else if (state.currentPage === 'home') {
    renderPage('home');
  } else {
    renderPage('checkin');
  }
}

async function fillSameAsYesterday(projectId, type) {
  const yesterday = yesterdayStr();
  const rec = await db.getRecordByDate(projectId, yesterday);
  if (rec && rec.value) {
    if (type === 'amount') {
      document.getElementById(`amount-${projectId}`).value = rec.value;
    } else if (type === 'text') {
      document.getElementById(`text-${projectId}`).value = rec.value;
    }
  } else {
    alert('前一天没有记录哦');
  }
}

async function undoCheckin(projectId, recordId) {
  if (confirm('确定撤销今天的打卡？')) {
    await db.deleteRecord(recordId);
    renderPage('checkin');
  }
}

async function undoCheckinAndRefresh(projectId, recordId) {
  if (confirm('确定撤销今天的打卡？')) {
    await db.deleteRecord(recordId);
    refreshCurrentPage();
  }
}

// ===== 项目详情 + 月视图 =====
async function renderProjectDetail(container, project) {
  if (!project) return navigateTo('home');
  setTitle(`${project.emoji || '📌'} ${project.name}`);

  const records = await db.getRecordsByProject(project.id);
  const streak = calcStreak(records);
  const today = todayStr();
  const todayRec = records.find(r => r.date === today);

  // 统计
  let html = `
    <div class="stats-row">
      <div class="stat-card"><div class="stat-num">${streak}</div><div class="stat-label">连续天数</div></div>
      <div class="stat-card"><div class="stat-num">${records.length}</div><div class="stat-label">总打卡</div></div>
      ${project.type === 'amount' ? `<div class="stat-card"><div class="stat-num">${calcTotal(records)}</div><div class="stat-label">总计</div></div>` : ''}
    </div>`;

  // 今日打卡操作区
  html += '<div class="card" style="margin-bottom:16px;">';
  if (todayRec) {
    let display = '';
    if (project.type === 'amount') display = `💰 ${todayRec.value}`;
    else if (project.type === 'text') display = `📝 ${escapeHtml(String(todayRec.value || ''))}`;
    else display = '✅ 已打卡';
    html += `<div style="display:flex;align-items:center;justify-content:space-between;">
      <div><span style="font-weight:600;">今日</span> <span style="color:var(--success);">${display}</span></div>
      <button class="btn btn-sm btn-danger" onclick="undoCheckinAndRefresh('${project.id}', '${todayRec.id}')">撤销</button>
    </div>`;
  } else {
    html += '<div style="font-weight:600;margin-bottom:8px;">今日打卡</div>';
    html += renderCheckinAction(project);
  }
  html += '</div>';

  // 月视图日历
  html += renderCalendar(records, project);

  // 金额类型：每周汇总
  const amountRecords = records.filter(r => r.type === 'amount' && r.value);
  if (amountRecords.length > 0) {
    html += renderWeeklySummary(amountRecords);
  }

  // 最近记录（可点击编辑）
  html += '<h3 style="font-size:14px;color:var(--text-light);margin:16px 0 10px;">历史记录 <span style="font-size:12px;">（点击可编辑）</span></h3>';
  
  // 补打卡按钮
  html += `<button class="btn btn-secondary btn-sm" onclick="showAddPastRecord('${project.id}')" style="margin-bottom:10px;">+ 补打过去的卡</button>`;

  if (records.length === 0) {
    html += '<div class="empty-state"><div class="empty-text">暂无记录</div></div>';
  } else {
    html += '<ul class="checkin-list">';
    for (const rec of records.slice(0, 30)) {
      let display = '';
      if (rec.type === 'amount') display = `💰 ${rec.value}`;
      else if (rec.type === 'text') display = escapeHtml(String(rec.value || '').slice(0, 50));
      else display = '✅';
      html += `
        <li class="checkin-item" onclick="editRecord('${rec.id}')" style="cursor:pointer;">
          <div class="checkin-info">
            <div class="checkin-date">${rec.date}</div>
            <div class="checkin-value">${display}</div>
          </div>
          <span style="font-size:12px;color:var(--text-light);">编辑 ›</span>
        </li>`;
    }
    html += '</ul>';
  }

  // 操作按钮
  html += `
    <div style="display:flex;gap:8px;margin-top:16px;">
      <button class="btn btn-secondary btn-sm" onclick="navigateTo('edit-project', state.currentProject)">编辑项目</button>
      <button class="btn btn-danger btn-sm" onclick="deleteProjectConfirm('${project.id}')">删除项目</button>
    </div>`;

  container.innerHTML = html;
}

function renderCalendar(records, project) {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const firstDay = new Date(year, month, 1).getDay(); // 0=周日
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = now.getDate();
  const todayStr2 = todayStr();

  const recordDates = new Set(records.map(r => r.date));
  const monthStr = `${year}年${month + 1}月`;

  let html = `<div class="calendar">
    <div class="calendar-header">
      <button class="btn-icon" onclick="changeMonth(-1)">◀</button>
      <h3 id="calendar-month" data-year="${year}" data-month="${month}">${monthStr}</h3>
      <button class="btn-icon" onclick="changeMonth(1)">▶</button>
    </div>
    <div class="calendar-grid">
      <div class="day-label">日</div><div class="day-label">一</div><div class="day-label">二</div>
      <div class="day-label">三</div><div class="day-label">四</div><div class="day-label">五</div><div class="day-label">六</div>`;

  // 空白填充
  for (let i = 0; i < firstDay; i++) {
    html += '<div class="day-cell empty"></div>';
  }

  // 日期
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const isToday = dateStr === todayStr2;
    const isChecked = recordDates.has(dateStr);
    const classes = ['day-cell'];
    if (isToday) classes.push('today');
    if (isChecked) classes.push('checked');
    html += `<div class="${classes.join(' ')}">${d}</div>`;
  }

  html += '</div></div>';
  return html;
}

function changeMonth(delta) {
  // 简化版：重新渲染当前月（完整版需要存储当前查看月份）
  // 这里暂时只显示当前月
}

function calcTotal(records) {
  return records.reduce((sum, r) => {
    const n = parseFloat(r.value);
    return sum + (isNaN(n) ? 0 : n);
  }, 0).toFixed(1);
}

function renderWeeklySummary(amountRecords) {
  // 按周分组（周一为一周起始）
  const weeks = {};
  for (const rec of amountRecords) {
    const d = new Date(rec.date);
    const weekStart = getWeekStart(d);
    const key = weekStart.toISOString().slice(0, 10);
    if (!weeks[key]) weeks[key] = { start: weekStart, total: 0, count: 0 };
    const n = parseFloat(rec.value);
    if (!isNaN(n)) {
      weeks[key].total += n;
      weeks[key].count++;
    }
  }

  // 按周排序（最近的在前）
  const sorted = Object.entries(weeks).sort((a, b) => b[0].localeCompare(a[0]));

  let html = `<div class="card" style="margin-top:16px;">
    <h3 style="font-size:14px;margin-bottom:12px;">💰 每周汇总</h3>
    <table style="width:100%;font-size:13px;border-collapse:collapse;">
      <thead>
        <tr style="color:var(--text-light);text-align:left;">
          <th style="padding:6px 4px;">周</th>
          <th style="padding:6px 4px;text-align:right;">次数</th>
          <th style="padding:6px 4px;text-align:right;">合计</th>
        </tr>
      </thead>
      <tbody>`;

  for (const [key, week] of sorted.slice(0, 12)) {
    const weekEnd = new Date(week.start);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const label = `${formatShortDate(week.start)} ~ ${formatShortDate(weekEnd)}`;
    const isCurrentWeek = key === getWeekStart(new Date()).toISOString().slice(0, 10);

    html += `<tr style="${isCurrentWeek ? 'background:var(--primary-light);' : ''}border-bottom:1px solid var(--border);">
      <td style="padding:8px 4px;">${label}${isCurrentWeek ? ' 📍' : ''}</td>
      <td style="padding:8px 4px;text-align:right;">${week.count}次</td>
      <td style="padding:8px 4px;text-align:right;font-weight:600;">${week.total.toFixed(1)}</td>
    </tr>`;
  }

  html += '</tbody></table></div>';
  return html;
}

function getWeekStart(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1); // 周一为起始
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function formatShortDate(date) {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  return `${m}/${d}`;
}

async function deleteProjectConfirm(id) {
  if (confirm('确定删除此项目及所有打卡记录？不可撤销！')) {
    await db.deleteProject(id);
    navigateTo('home');
  }
}

// ===== 编辑历史记录 =====
async function editRecord(recordId) {
  const record = await db.getRecord(recordId);
  if (!record) return;

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };

  let valueInput = '';
  if (record.type === 'amount') {
    valueInput = `<div class="form-group">
      <label class="form-label">金额</label>
      <input type="number" class="form-input" id="edit-value" value="${record.value || ''}">
    </div>`;
  } else if (record.type === 'text') {
    valueInput = `<div class="form-group">
      <label class="form-label">内容</label>
      <textarea class="form-textarea" id="edit-value">${escapeHtml(String(record.value || ''))}</textarea>
    </div>`;
  } else {
    valueInput = `<p style="color:var(--text-light);font-size:14px;">直接打卡类型，无需编辑内容</p>`;
  }

  overlay.innerHTML = `
    <div class="modal">
      <div class="modal-title">编辑记录</div>
      <div class="form-group">
        <label class="form-label">日期</label>
        <input type="date" class="form-input" id="edit-date" value="${record.date}">
      </div>
      <div class="form-group">
        <label class="form-label">打卡方式</label>
        <select class="form-select" id="edit-type">
          <option value="simple" ${record.type === 'simple' ? 'selected' : ''}>✅ 直接打卡</option>
          <option value="amount" ${record.type === 'amount' ? 'selected' : ''}>💰 金额</option>
          <option value="text" ${record.type === 'text' ? 'selected' : ''}>📝 文字</option>
        </select>
      </div>
      <div id="edit-value-area">${valueInput}</div>
      <div class="modal-actions">
        <button class="btn btn-danger btn-sm" onclick="deleteRecordFromModal('${recordId}')">删除</button>
        <button class="btn btn-secondary btn-sm" onclick="this.closest('.modal-overlay').remove()">取消</button>
        <button class="btn btn-primary btn-sm" onclick="saveEditRecord('${recordId}')">保存</button>
      </div>
    </div>`;

  document.body.appendChild(overlay);

  // 监听类型切换更新输入框
  overlay.querySelector('#edit-type').addEventListener('change', (e) => {
    const area = overlay.querySelector('#edit-value-area');
    if (e.target.value === 'amount') {
      area.innerHTML = `<div class="form-group"><label class="form-label">金额</label><input type="number" class="form-input" id="edit-value" value=""></div>`;
    } else if (e.target.value === 'text') {
      area.innerHTML = `<div class="form-group"><label class="form-label">内容</label><textarea class="form-textarea" id="edit-value"></textarea></div>`;
    } else {
      area.innerHTML = `<p style="color:var(--text-light);font-size:14px;">直接打卡类型，无需编辑内容</p>`;
    }
  });
}

async function saveEditRecord(recordId) {
  const record = await db.getRecord(recordId);
  if (!record) return;

  const newDate = document.getElementById('edit-date').value;
  const newType = document.getElementById('edit-type').value;
  const valueEl = document.getElementById('edit-value');
  let newValue = true;

  if (newType === 'amount') {
    newValue = valueEl ? valueEl.value.trim() : '';
  } else if (newType === 'text') {
    newValue = valueEl ? valueEl.value.trim() : '';
  }

  record.date = newDate;
  record.type = newType;
  record.value = newValue;

  await db.saveRecord(record);
  document.querySelector('.modal-overlay').remove();
  refreshCurrentPage();
}

async function deleteRecordFromModal(recordId) {
  if (confirm('确定删除这条记录？')) {
    await db.deleteRecord(recordId);
    document.querySelector('.modal-overlay').remove();
    refreshCurrentPage();
  }
}

// ===== 补打过去的卡 =====
function showAddPastRecord(projectId) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };

  overlay.innerHTML = `
    <div class="modal">
      <div class="modal-title">补打卡</div>
      <div class="form-group">
        <label class="form-label">日期 *</label>
        <input type="date" class="form-input" id="past-date" value="${yesterdayStr()}">
      </div>
      <div class="form-group">
        <label class="form-label">打卡方式</label>
        <select class="form-select" id="past-type">
          <option value="simple">✅ 直接打卡</option>
          <option value="amount">💰 金额</option>
          <option value="text">📝 文字</option>
        </select>
      </div>
      <div id="past-value-area"></div>
      <div class="modal-actions">
        <button class="btn btn-secondary btn-sm" onclick="this.closest('.modal-overlay').remove()">取消</button>
        <button class="btn btn-primary btn-sm" onclick="savePastRecord('${projectId}')">保存</button>
      </div>
    </div>`;

  document.body.appendChild(overlay);

  overlay.querySelector('#past-type').addEventListener('change', (e) => {
    const area = overlay.querySelector('#past-value-area');
    if (e.target.value === 'amount') {
      area.innerHTML = `<div class="form-group"><label class="form-label">金额</label><input type="number" class="form-input" id="past-value"></div>`;
    } else if (e.target.value === 'text') {
      area.innerHTML = `<div class="form-group"><label class="form-label">内容</label><textarea class="form-textarea" id="past-value"></textarea></div>`;
    } else {
      area.innerHTML = '';
    }
  });
}

async function savePastRecord(projectId) {
  const date = document.getElementById('past-date').value;
  const type = document.getElementById('past-type').value;
  const valueEl = document.getElementById('past-value');

  if (!date) { alert('请选择日期'); return; }

  // 检查是否已有该日期的记录
  const existing = await db.getRecordByDate(projectId, date);
  if (existing) {
    if (!confirm('该日期已有记录，要覆盖吗？')) return;
    await db.deleteRecord(existing.id);
  }

  let value = true;
  if (type === 'amount') value = valueEl ? valueEl.value.trim() : '';
  else if (type === 'text') value = valueEl ? valueEl.value.trim() : '';

  await db.saveRecord({ projectId, date, value, type });
  document.querySelector('.modal-overlay').remove();
  refreshCurrentPage();
}

// ===== 创建/编辑项目 =====
function showCreateProject() {
  const main = document.getElementById('main-content');
  main.innerHTML = `
    <div class="card">
      <h3 style="margin-bottom:16px;">创建打卡项目</h3>
      <form onsubmit="saveNewProject(event)">
        <div class="form-group">
          <label class="form-label">项目名称 *</label>
          <input type="text" class="form-input" name="name" required placeholder="如：每日运动">
        </div>
        <div class="form-group">
          <label class="form-label">图标 (emoji)</label>
          <input type="text" class="form-input" name="emoji" value="📌" placeholder="选一个 emoji">
        </div>
        <div class="form-group">
          <label class="form-label">默认打卡方式（每次打卡时仍可切换）</label>
          <select class="form-select" name="type">
            <option value="simple">✅ 直接打卡</option>
            <option value="amount">💰 填写金额</option>
            <option value="text">📝 填写文字</option>
          </select>
        </div>
        <div class="form-group" id="quick-amounts-group" style="display:none;">
          <label class="form-label">快捷金额（逗号分隔，方便一键填充）</label>
          <input type="text" class="form-input" name="quickAmounts" placeholder="如：10,20,50,100">
        </div>
        <button type="submit" class="btn btn-primary btn-full">创建项目</button>
      </form>
    </div>`;

  main.querySelector('[name="type"]').addEventListener('change', (e) => {
    document.getElementById('quick-amounts-group').style.display =
      e.target.value === 'amount' ? '' : 'none';
  });
}

async function saveNewProject(e) {
  e.preventDefault();
  const form = e.target;
  const formData = new FormData(form);
  const projects = await db.getProjects();

  const project = {
    name: formData.get('name'),
    emoji: formData.get('emoji') || '📌',
    type: formData.get('type'),
    quickAmounts: formData.get('quickAmounts') ? formData.get('quickAmounts').split(',').map(s => s.trim()).filter(Boolean) : [],
    order: projects.length,
  };

  await db.saveProject(project);
  navigateTo('home');
}

function renderEditProject(container, project) {
  if (!project) return navigateTo('home');
  setTitle('编辑项目');

  container.innerHTML = `
    <div class="card">
      <form onsubmit="updateProject(event)">
        <div class="form-group">
          <label class="form-label">项目名称</label>
          <input type="text" class="form-input" name="name" value="${escapeHtml(project.name)}" required>
        </div>
        <div class="form-group">
          <label class="form-label">图标 (emoji)</label>
          <input type="text" class="form-input" name="emoji" value="${project.emoji || '📌'}">
        </div>
        <div class="form-group">
          <label class="form-label">打卡类型</label>
          <select class="form-select" name="type">
            <option value="simple" ${project.type === 'simple' ? 'selected' : ''}>✅ 直接打卡</option>
            <option value="amount" ${project.type === 'amount' ? 'selected' : ''}>💰 填写金额</option>
            <option value="text" ${project.type === 'text' ? 'selected' : ''}>📝 填写文字</option>
          </select>
        </div>
        <div class="form-group" ${project.type === 'amount' ? '' : 'style="display:none;"'} id="edit-quick-amounts">
          <label class="form-label">快捷金额（逗号分隔）</label>
          <input type="text" class="form-input" name="quickAmounts" value="${(project.quickAmounts || []).join(',')}">
        </div>
        <button type="submit" class="btn btn-primary btn-full">保存修改</button>
      </form>
    </div>`;

  container.querySelector('[name="type"]').addEventListener('change', (e) => {
    document.getElementById('edit-quick-amounts').style.display =
      e.target.value === 'amount' ? '' : 'none';
  });
}

async function updateProject(e) {
  e.preventDefault();
  const form = e.target;
  const formData = new FormData(form);
  const project = state.currentProject;

  project.name = formData.get('name');
  project.emoji = formData.get('emoji') || '📌';
  project.type = formData.get('type');
  project.quickAmounts = formData.get('quickAmounts') ? formData.get('quickAmounts').split(',').map(s => s.trim()).filter(Boolean) : [];

  await db.saveProject(project);
  navigateTo('project-detail', project);
}

// ===== 备份页 =====
function renderExport(container) {
  setTitle('数据备份 📤');
  container.innerHTML = `
    <div class="card">
      <h3 style="margin-bottom:12px;">导出 CSV</h3>
      <p style="font-size:13px;color:var(--text-light);margin-bottom:16px;">导出所有打卡记录，Excel 可打开</p>
      <button class="btn btn-primary btn-full" onclick="exportCSV()">导出 CSV 📥</button>
    </div>
    <div class="card">
      <h3 style="margin-bottom:12px;">完整备份 (JSON)</h3>
      <p style="font-size:13px;color:var(--text-light);margin-bottom:16px;">备份所有项目和记录，可用于恢复</p>
      <button class="btn btn-secondary btn-full" onclick="exportJSON()">导出 JSON</button>
    </div>
    <div class="card">
      <h3 style="margin-bottom:12px;">恢复数据</h3>
      <p style="font-size:13px;color:var(--text-light);margin-bottom:16px;">从 JSON 备份文件恢复</p>
      <input type="file" id="import-file" accept=".json" style="margin-bottom:8px;">
      <button class="btn btn-secondary btn-full" onclick="importJSON()">导入 JSON</button>
    </div>`;
}

async function exportCSV() {
  const projects = await db.getProjects();
  const records = await db.getAllRecords();

  if (records.length === 0) { alert('没有记录可导出'); return; }

  let csv = '\uFEFF'; // BOM
  csv += '"项目","类型","日期","内容"\n';

  for (const rec of records) {
    const project = projects.find(p => p.id === rec.projectId);
    const name = project ? project.name : '未知';
    const type = project ? (CHECK_TYPES[project.type] || {}).label || '' : '';
    const value = String(rec.value || '').replace(/"/g, '""');
    csv += `"${name}","${type}","${rec.date}","${value}"\n`;
  }

  download(csv, `打卡记录_${todayStr()}.csv`, 'text/csv;charset=utf-8');
}

async function exportJSON() {
  const projects = await db.getProjects();
  const records = await db.getAllRecords();
  const data = { projects, records, exportDate: new Date().toISOString() };
  download(JSON.stringify(data, null, 2), `打卡备份_${todayStr()}.json`, 'application/json');
}

async function importJSON() {
  const file = document.getElementById('import-file').files[0];
  if (!file) { alert('请选择文件'); return; }
  const text = await file.text();
  try {
    const data = JSON.parse(text);
    if (!data.projects || !data.records) { alert('文件格式不正确'); return; }
    if (!confirm(`将导入 ${data.projects.length} 个项目和 ${data.records.length} 条记录，确定？`)) return;
    for (const p of data.projects) await db.saveProject(p);
    for (const r of data.records) await db.saveRecord(r);
    alert('导入成功！');
    navigateTo('home');
  } catch (e) { alert('导入失败：' + e.message); }
}

function download(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ===== 工具 =====
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ===== 启动 =====
document.addEventListener('DOMContentLoaded', initApp);
