// JewelJothi Technologies — Internal CRM (Mobile + Password Auth, Eisenhower Matrix, Real-Time SSE Sync & Charts)

window.JJApp = {
  state: {
    token: '',
    // Login Screen State
    countryCode: '+91',
    mobileInput: '',
    passwordInput: '',
    showPassword: false,
    rememberMe: false,
    loginError: '',
    loginSuccessMsg: '',
    demoUsers: [],
    // First-Time Password Change Modal State
    mustChangePassword: false,
    // App State
    loading: false,
    realtimeConnected: false,
    activeNav: 'dashboard', // 'dashboard' | 'task' | 'companies' | 'projects' | 'report' | 'admin'
    adminUnlocked: false,
    globalSearch: '',
    notifOpen: false,
    // Dashboard Filters
    dashClientFilter: 0,
    dashPersonFilter: 0,
    dashServiceFilter: '',
    // Task (Eisenhower Matrix) Filters & Mobile Tab
    taskScope: 'all', // 'all' | 'mine'
    taskClientFilter: 0,
    taskPersonFilter: 0,
    mobileQuadrantTab: 'do_now',
    draggedTaskId: 0,
    // Projects View Mode & Filters
    projectViewMode: 'card', // 'card' | 'list'
    projectClientFilter: 0,
    projectServiceFilter: '',
    projectStatusFilter: '',
    // Report Filters
    reportType: 'package_vs_achievement',
    reportCompanyId: 0,
    // Admin Activity Filter
    activitySearch: '',
    data: null
  },

  sseSource: null,

  async init() {
    // Check Remember Me / stored credentials
    const savedMobile = localStorage.getItem('jj_remember_mobile');
    if (savedMobile) {
      this.state.mobileInput = savedMobile;
      this.state.rememberMe = true;
    }
    const token = localStorage.getItem('jj_session_token');
    if (token) {
      this.state.token = token;
      try {
        await this.loadBootstrap();
        this.connectRealtimeStream();
        return;
      } catch {
        this.logout();
      }
    }
    await this.fetchDemoAllowedNumbers();
    this.render();
  },

  async fetchDemoAllowedNumbers() {
    try {
      const res = await fetch('/api/auth/allowed-demo-list');
      if (res.ok) {
        const json = await res.json();
        this.state.demoUsers = json.users || [];
      }
    } catch {}
  },

  connectRealtimeStream() {
    if (this.sseSource) {
      this.sseSource.close();
    }
    if (/\.(vercel\.app|netlify\.app|pages\.dev|github\.io)$/i.test(window.location.hostname)) {
      this.state.realtimeConnected = true;
      this.render();
      return;
    }
    const es = new EventSource('/api/realtime/stream');
    this.sseSource = es;

    es.onopen = () => {
      this.state.realtimeConnected = true;
      this.render();
    };

    es.onerror = () => {
      this.state.realtimeConnected = false;
      this.render();
    };

    es.onmessage = async evt => {
      try {
        const payload = JSON.parse(evt.data);
        if (payload.type === 'connected') {
          this.state.realtimeConnected = true;
          this.render();
          return;
        }
        // If Admin deactivated or deleted this user's number, log out immediately!
        if ((payload.type === 'user_deactivated' || payload.type === 'user_deleted') && this.state.data && payload.targetUserId === this.state.data.currentUser.id) {
          this.logout('Your mobile number was deactivated or removed by the Admin.');
          return;
        }
        // Refresh real-time data and show toast if triggered by another user/session
        if (this.state.token) {
          await this.loadBootstrap(true);
          if (payload.toastMessage) {
            this.showToast(`⚡ ${payload.toastMessage}`, 'info');
          }
        }
      } catch {}
    };
  },

  async loginWithPassword(e) {
    if (e) e.preventDefault();
    this.state.loginError = '';
    this.state.loginSuccessMsg = '';
    const mobile = String(this.state.mobileInput || '').trim();
    const password = String(this.state.passwordInput || '').trim();

    if (!mobile) {
      this.state.loginError = 'Please enter your registered 10-digit mobile number.';
      this.render();
      return;
    }
    if (!password) {
      this.state.loginError = 'Please enter your account password.';
      this.render();
      return;
    }

    try {
      this.state.loading = true;
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          country_code: this.state.countryCode,
          mobile,
          password
        })
      });
      const json = await res.json();
      this.state.loading = false;

      if (!res.ok) {
        this.state.loginError = json.error || 'Incorrect mobile number or password.';
        this.render();
        return;
      }

      this.state.token = json.token;
      localStorage.setItem('jj_session_token', json.token);

      if (this.state.rememberMe) {
        localStorage.setItem('jj_remember_mobile', mobile);
      } else {
        localStorage.removeItem('jj_remember_mobile');
      }

      this.state.passwordInput = '';
      this.state.loginError = '';

      await this.loadBootstrap();
      this.connectRealtimeStream();
      this.showToast(`Welcome back, ${json.user.name} (${json.user.role_name})!`, 'success');

      // Check if user must change their temporary password
      if (json.mustChangePassword) {
        window.JJModals.openFirstTimePasswordChangeModal();
      }
    } catch (err) {
      this.state.loading = false;
      this.state.loginError = err.message || 'Login failed. Please check network connection.';
      this.render();
    }
  },

  async handleForgotPassword(e) {
    if (e) e.preventDefault();
    window.JJModals.openForgotPasswordModal();
  },

  logout(reasonMsg = '') {
    this.state.token = '';
    this.state.data = null;
    this.state.passwordInput = '';
    this.state.loginError = reasonMsg || '';
    localStorage.removeItem('jj_session_token');
    if (this.sseSource) {
      this.sseSource.close();
      this.sseSource = null;
    }
    this.fetchDemoAllowedNumbers();
    this.render();
  },

  async loadBootstrap(silent = false) {
    if (!this.state.token) return;
    try {
      if (!silent) this.state.loading = true;
      const res = await fetch('/api/bootstrap', {
        headers: { 'Authorization': `Bearer ${this.state.token}` }
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.forceLogout || res.status === 401) {
          this.logout(json.error || 'Session expired. Please sign in again.');
          return;
        }
        throw new Error(json.error || 'Failed to load data');
      }
      this.state.data = json;
      this.state.loading = false;
      this.render();
    } catch (err) {
      this.state.loading = false;
      this.showToast(err.message, 'error');
    }
  },

  async apiCall(url, method = 'GET', body = null, successMsg = '') {
    try {
      const opts = {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.state.token}`
        }
      };
      if (body) opts.body = JSON.stringify(body);
      const res = await fetch(url, opts);
      const json = await res.json();
      if (!res.ok) {
        if (json.forceLogout) {
          this.logout(json.error);
          return null;
        }
        this.showToast(json.error || 'Operation failed', 'error');
        return null;
      }
      if (successMsg) this.showToast(successMsg, 'success');
      await this.loadBootstrap(true);
      return json;
    } catch (err) {
      this.showToast(err.message || 'Network error', 'error');
      return null;
    }
  },

  showToast(msg, type = 'info') {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  },

  esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  // Accessible Status & Quadrant Badges (Colour + Icon + Text)
  renderStatusBadge(status) {
    const map = {
      'Done': { cls: 'green', icon: '✓' },
      'Completed': { cls: 'green', icon: '✓' },
      'Active': { cls: 'green', icon: '●' },
      'Converted': { cls: 'green', icon: '✓' },
      'In Progress': { cls: 'yellow', icon: '⚙' },
      'Review': { cls: 'violet', icon: '👁' },
      'Waiting for Client': { cls: 'yellow', icon: '⏳' },
      'Not Started': { cls: 'grey', icon: '○' },
      'Paused': { cls: 'grey', icon: '⏸' },
      'Overdue': { cls: 'red', icon: '⚠' }
    };
    const cfg = map[status] || { cls: 'blue', icon: '•' };
    return `<span class="status-pill ${cfg.cls}"><span>${cfg.icon}</span><span>${this.esc(status)}</span></span>`;
  },

  renderQuadrantBadge(quadrant) {
    const map = {
      'do_now': { cls: 'red', icon: '🔥', label: 'Do Now (Imp + Urg)' },
      'schedule': { cls: 'violet', icon: '📅', label: 'Schedule (Imp + Not Urg)' },
      'delegate': { cls: 'yellow', icon: '🤝', label: 'Delegate (Not Imp + Urg)' },
      'later': { cls: 'grey', icon: '🗂', label: 'Later (Not Imp + Not Urg)' },
      'done': { cls: 'green', icon: '✓', label: 'Done' }
    };
    const cfg = map[quadrant] || { cls: 'grey', icon: '•', label: quadrant };
    return `<span class="status-pill ${cfg.cls}"><span>${cfg.icon}</span><span>${cfg.label}</span></span>`;
  },

  // ==========================================================================
  // 1. LOGIN PAGE (Mobile Number + Password Login)
  // ==========================================================================
  renderLoginScreen() {
    const s = this.state;
    return `
      <div class="login-screen">
        <div class="login-card">
          <div style="display:flex;align-items:center;gap:14px;">
            <div class="brand-logo" style="width:56px;height:56px;border-radius:14px;box-shadow:0 2px 8px rgba(124,58,237,0.12);">
              <img src="/jjt-logo.png" alt="JJ Technologies Logo" />
            </div>
            <div>
              <h1 style="font-size:1.3rem;font-weight:800;color:#0F172A;line-height:1.2;">JewelJothi Technologies</h1>
              <p style="color:#64748B;font-size:0.9rem;font-weight:600;margin-top:2px;">Employee Login</p>
            </div>
          </div>

          ${s.loginError ? `
            <div style="padding:12px 14px;background:#FEF2F2;border:1px solid #FECACA;border-radius:10px;color:#B91C1C;font-weight:700;">
              ⚠ ${this.esc(s.loginError)}
            </div>
          ` : ''}

          ${s.loginSuccessMsg ? `
            <div style="padding:12px 14px;background:#ECFDF5;border:1px solid #A7F3D0;border-radius:10px;color:#065F46;font-weight:700;">
              ✓ ${this.esc(s.loginSuccessMsg)}
            </div>
          ` : ''}

          <form onsubmit="window.JJApp.loginWithPassword(event)" style="display:flex;flex-direction:column;gap:16px;">
            <!-- Mobile Number -->
            <div class="form-field">
              <label style="font-weight:700;color:#1E293B;">Mobile Number *</label>
              <div style="display:flex;gap:8px;">
                <select class="select-control" style="width:105px;font-weight:700;" onchange="window.JJApp.state.countryCode=this.value">
                  <option value="+91" ${s.countryCode === '+91' ? 'selected' : ''}>🇮🇳 +91</option>
                  <option value="+971" ${s.countryCode === '+971' ? 'selected' : ''}>🇦🇪 +971</option>
                  <option value="+1" ${s.countryCode === '+1' ? 'selected' : ''}>🇺🇸 +1</option>
                  <option value="+65" ${s.countryCode === '+65' ? 'selected' : ''}>🇸🇬 +65</option>
                </select>
                <input
                  type="tel"
                  class="input-control"
                  style="flex:1;font-size:1.05rem;font-weight:700;"
                  placeholder="Enter 10-digit mobile number"
                  maxlength="10"
                  pattern="[0-9]{10}"
                  value="${this.esc(s.mobileInput)}"
                  oninput="window.JJApp.state.mobileInput=this.value.replace(/\\D/g, '')"
                  required
                />
              </div>
              <span style="color:#64748B;margin-top:4px;font-size:0.8rem;">Registered 10-digit mobile number</span>
            </div>

            <!-- Password -->
            <div class="form-field">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <label style="font-weight:700;color:#1E293B;">Password *</label>
                <a href="#" onclick="window.JJApp.handleForgotPassword(event)" style="color:#7C3AED;font-weight:600;text-decoration:none;font-size:0.825rem;">
                  Forgot Password?
                </a>
              </div>
              <div class="password-input-wrapper">
                <input
                  type="${s.showPassword ? 'text' : 'password'}"
                  class="input-control"
                  style="width:100%;font-size:1rem;font-weight:600;"
                  placeholder="Enter your password"
                  value="${this.esc(s.passwordInput)}"
                  oninput="window.JJApp.state.passwordInput=this.value"
                  required
                />
                <button
                  type="button"
                  class="password-toggle-btn"
                  title="${s.showPassword ? 'Hide Password' : 'Show Password'}"
                  onclick="window.JJApp.state.showPassword=!window.JJApp.state.showPassword;window.JJApp.render();"
                >
                  ${s.showPassword ? '🙈' : '👁'}
                </button>
              </div>
            </div>

            <!-- Remember Me -->
            <div style="display:flex;align-items:center;gap:8px;">
              <input
                type="checkbox"
                id="remember-me-chk"
                style="width:16px;height:16px;accent-color:#7C3AED;cursor:pointer;"
                ${s.rememberMe ? 'checked' : ''}
                onchange="window.JJApp.state.rememberMe=this.checked"
              />
              <label for="remember-me-chk" style="color:#475569;font-weight:600;font-size:0.85rem;cursor:pointer;">
                Remember Me
              </label>
            </div>

            <!-- Login Button -->
            <button type="submit" class="btn btn-primary" style="width:100%;font-weight:700;font-size:1rem;padding:12px;">
              ${s.loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          ${s.demoUsers.filter(u => u.active).length > 0 ? `
            <div style="border-top:1px solid #E2E8F0;padding-top:14px;">
              <div style="font-weight:700;color:#4C1D95;margin-bottom:8px;font-size:0.85rem;">
                👥 Quick Login Helper — Select an employee to fill their number:
              </div>
              <div style="display:flex;flex-direction:column;gap:6px;max-height:180px;overflow-y:auto;">
                ${s.demoUsers.filter(u => u.active).map(u => `
                  <button
                    type="button"
                    class="btn btn-sm btn-secondary"
                    style="justify-content:space-between;text-align:left;"
                    onclick="window.JJApp.state.countryCode='${this.esc(u.country_code || '+91')}';window.JJApp.state.mobileInput='${this.esc(u.mobile)}';window.JJApp.state.loginError='';window.JJApp.render();"
                  >
                    <span><strong>${this.esc(u.name)}</strong> (${this.esc(u.role_name)})</span>
                    <span style="font-family:monospace;color:#6D28D9;font-weight:700;">${this.esc(u.mobile)}</span>
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  },

  // ==========================================================================
  // 2. DASHBOARD VIEW (Top 6 Stat Cards, Real SVG Charts, My Work & Deadlines)
  // ==========================================================================
  renderDashboardView() {
    const d = this.state.data;
    const stats = d.dashboard.stats;
    const myTasks = d.tasks.filter(t => t.assignee_id === d.currentUser.id && t.status !== 'Done');

    // Interactive SVG Chart 1: Per-Client Work Done vs Pending (Active Clients Only, Highest Pending First)
    const activeCompanyIds = new Set(
      (d.companies || []).filter(co => !co.status || co.status === 'Active').map(co => co.id)
    );
    const cw = (d.dashboard.clientWorkChart || [])
      .filter(c => activeCompanyIds.size === 0 || activeCompanyIds.has(c.companyId))
      .sort((a, b) => (b.pending + b.inProgress) - (a.pending + a.inProgress));
    const maxClientTotal = Math.max(10, ...cw.map(c => c.total || 1));

    // Interactive SVG Chart 2: Monthly Trend Line Chart (Tasks Completed Per Week)
    const wt = d.dashboard.weeklyTrendChart;
    const maxWeekVal = Math.max(5, ...wt.map(w => w.completed));
    const polyPoints = wt.map((w, idx) => {
      const x = 60 + idx * 130;
      const y = 160 - Math.round((w.completed / maxWeekVal) * 110);
      return `${x},${y}`;
    }).join(' ');

    // Interactive SVG Chart 3: Team Workload Bar Chart (Open Tasks Per Person)
    const tw = d.dashboard.teamWorkloadChart;
    const maxWorkload = Math.max(5, ...tw.map(u => u.openTasks));

    return `
      <!-- Top 6 Clickable Stat Cards -->
      <section aria-label="Dashboard Key Metrics">
        <div class="stat-grid-6">
          <button type="button" class="kpi-card" onclick="window.JJModals.openStatCardModal('activeClients')">
            <div style="display:flex;justify-content:space-between;color:#64748B;font-weight:700;"><span>Active Clients</span><span>🏢</span></div>
            <div class="kpi-value" style="color:#7C3AED;">${stats.activeClients.count}</div>
            <div style="color:#475569;font-weight:600;">Click to view clients →</div>
          </button>

          <button type="button" class="kpi-card" onclick="window.JJModals.openStatCardModal('activeProjects')">
            <div style="display:flex;justify-content:space-between;color:#64748B;font-weight:700;"><span>Active Projects</span><span>📁</span></div>
            <div class="kpi-value">${stats.activeProjects.count}</div>
            <div style="color:#475569;font-weight:600;">In progress & review →</div>
          </button>

          <button type="button" class="kpi-card" onclick="window.JJModals.openStatCardModal('tasksDueToday')">
            <div style="display:flex;justify-content:space-between;color:#64748B;font-weight:700;"><span>Tasks Due Today</span><span>📅</span></div>
            <div class="kpi-value" style="color:#D97706;">${stats.tasksDueToday.count}</div>
            <div style="color:#B45309;font-weight:600;">Due on ${this.esc(d.serverDate)} →</div>
          </button>

          <button type="button" class="kpi-card" onclick="window.JJModals.openStatCardModal('overdueTasks')">
            <div style="display:flex;justify-content:space-between;color:#64748B;font-weight:700;"><span>Overdue Tasks</span><span>❗</span></div>
            <div class="kpi-value" style="color:#DC2626;">${stats.overdueTasks.count}</div>
            <div style="color:#B91C1C;font-weight:600;">⚠ Needs immediate action →</div>
          </button>

          <button type="button" class="kpi-card" onclick="window.JJModals.openStatCardModal('completedThisMonth')">
            <div style="display:flex;justify-content:space-between;color:#64748B;font-weight:700;"><span>Completed This Month</span><span>✓</span></div>
            <div class="kpi-value" style="color:#16A34A;">${stats.completedThisMonth.count}</div>
            <div style="color:#15803D;font-weight:600;">✓ Verified done →</div>
          </button>

          <button type="button" class="kpi-card" onclick="window.JJModals.openStatCardModal('pendingWork')">
            <div style="display:flex;justify-content:space-between;color:#64748B;font-weight:700;"><span>Pending Work</span><span>⏳</span></div>
            <div class="kpi-value">${stats.pendingWork.count}</div>
            <div style="color:#475569;font-weight:600;">Open across agency →</div>
          </button>
        </div>
      </section>

      <!-- "My Work" Employee Quick View (Today / This Week / Overdue) -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">👤 My Work Quick View (${this.esc(d.currentUser.name)} — ${myTasks.length} Open Tasks)</h2>
            <p class="card-subtitle">Your assigned tasks for Today, This Week, and Overdue items</p>
          </div>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-sm btn-secondary" onclick="window.JJApp.state.activeNav='task';window.JJApp.state.taskScope='mine';window.JJApp.render();">Open My Eisenhower Board →</button>
            <button class="btn btn-sm btn-primary" onclick="window.JJModals.openTaskModal(0, 'do_now')">+ Add Task</button>
          </div>
        </div>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Task Title</th>
                <th>Client Company</th>
                <th>Quadrant</th>
                <th>Due Date & Countdown</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${myTasks.map(t => `
                <tr>
                  <td><strong>${this.esc(t.title)}</strong></td>
                  <td>${this.esc(t.company_name)}</td>
                  <td>${this.renderQuadrantBadge(t.quadrant)}</td>
                  <td>
                    <strong>${this.esc(t.due_date)}</strong>
                    ${t.is_overdue
                      ? `<span class="status-pill red">⚠ Overdue (${Math.abs(t.days_left)}d)</span>`
                      : t.days_left === 0
                      ? `<span class="status-pill yellow">⏳ Due Today</span>`
                      : `<span class="status-pill blue">${t.days_left}d left</span>`
                    }
                  </td>
                  <td>${this.renderStatusBadge(t.status)}</td>
                  <td>
                    <div style="display:flex;gap:6px;">
                      <button class="btn btn-sm btn-green" onclick="window.JJApp.apiCall('/api/tasks/${t.id}', 'PATCH', {quadrant:'done', status:'Done'}, 'Task marked Done')">✓ Done</button>
                      <button class="btn btn-sm btn-secondary" onclick="window.JJModals.openTaskModal(${t.id})">Edit</button>
                    </div>
                  </td>
                </tr>
              `).join('') || `<tr><td colspan="6" style="padding:20px;text-align:center;color:#15803D;font-weight:700;">✓ All your assigned tasks are complete!</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>

      <!-- Charts Row 1: Stacked Bar Chart (Per-Client Work Done vs Pending) + Monthly Velocity Area Chart -->
      <div class="two-col-grid">
        <section class="card da-card">
          <div class="card-header">
            <div>
              <h2 class="card-title">📊 Per-Client Work Done vs Pending</h2>
              <p class="card-subtitle">Active clients only • Sorted by highest pending work first</p>
            </div>
            <span class="da-pill-badge"><span class="da-dot" style="background:#00E5FF;"></span> ${cw.length} Active</span>
          </div>
          <div style="padding:16px 18px;">
            <div style="display:flex;gap:14px;margin-bottom:14px;font-size:12px;color:#94A3B8;">
              <span style="display:inline-flex;align-items:center;gap:5px;"><span class="da-dot" style="background:#00E5FF;"></span> Done</span>
              <span style="display:inline-flex;align-items:center;gap:5px;"><span class="da-dot" style="background:#F59E0B;"></span> In Progress</span>
              <span style="display:inline-flex;align-items:center;gap:5px;"><span class="da-dot" style="background:#8B5CF6;"></span> Pending</span>
            </div>
            ${cw.length === 0 ? `<div style="padding:24px;text-align:center;color:#878A99;">No active client data yet</div>` : cw.map(c => {
              const compPct = Math.round((c.completed / maxClientTotal) * 100);
              const progPct = Math.round((c.inProgress / maxClientTotal) * 100);
              const pendPct = Math.round((c.pending / maxClientTotal) * 100);
              const doneRatio = c.total > 0 ? Math.round((c.completed / c.total) * 100) : 0;
              return `
                <div class="da-bar-row" style="border-color:#3B2D66;background:linear-gradient(135deg,#1A162B 0%,#151A28 100%);" onclick="window.JJModals.openCompanyDetailModal(${c.companyId})" title="${this.esc(c.name)} — Done: ${c.completed}, In Progress: ${c.inProgress}, Pending: ${c.pending} (Total: ${c.total})">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                    <strong style="color:#F8FAFC;font-size:13px;">${this.esc(c.name)}</strong>
                    <span style="color:#94A3B8;font-size:12px;font-weight:600;">
                      <span style="color:#00E5FF;">✓ ${c.completed}</span> •
                      <span style="color:#F59E0B;">⚙ ${c.inProgress}</span> •
                      <span style="color:#C084FC;">⏳ ${c.pending}</span>
                      <span style="margin-left:6px;padding:2px 7px;border-radius:6px;background:#121324;color:#00E5FF;border:1px solid #6D28D9;font-size:11px;">${doneRatio}%</span>
                    </span>
                  </div>
                  <div class="da-bar-track" style="background:#231B3D;">
                    <div style="width:${compPct}%;background:linear-gradient(90deg,#00E5FF,#06B6D4);" title="Completed: ${c.completed}"></div>
                    <div style="width:${progPct}%;background:#F59E0B;" title="In Progress: ${c.inProgress}"></div>
                    <div style="width:${pendPct}%;background:linear-gradient(90deg,#7C3AED,#A855F7);" title="Pending: ${c.pending}"></div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </section>

        <section class="card da-card">
          <div class="card-header">
            <div>
              <h2 class="card-title">📈 Velocity Insights (Weekly Trend)</h2>
              <p class="card-subtitle">Deliverables completed per week • ${this.esc(d.currentMonth)}</p>
            </div>
            <span class="da-pill-badge"><span class="da-dot" style="background:#FEB95A;"></span> Peak: ${maxWeekVal}</span>
          </div>
          <div style="padding:18px;display:flex;justify-content:center;">
            <svg viewBox="0 0 500 200" style="width:100%;max-width:500px;height:190px;overflow:visible;">
              <defs>
                <linearGradient id="daVelGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#A9DFD8" stop-opacity="0.45"/>
                  <stop offset="100%" stop-color="#A9DFD8" stop-opacity="0.0"/>
                </linearGradient>
              </defs>
              <line x1="40" y1="160" x2="470" y2="160" stroke="#2C2E3E" stroke-width="2" />
              <line x1="40" y1="105" x2="470" y2="105" stroke="#262837" stroke-width="1" stroke-dasharray="4 4" />
              <line x1="40" y1="50" x2="470" y2="50" stroke="#262837" stroke-width="1" stroke-dasharray="4 4" />
              ${wt.length > 0 ? `<polygon points="60,160 ${polyPoints} ${60 + (wt.length - 1) * 130},160" fill="url(#daVelGrad)" />` : ''}
              <polyline fill="none" stroke="#A9DFD8" stroke-width="3" points="${polyPoints}" />
              ${wt.map((w, idx) => {
                const x = 60 + idx * 130;
                const y = 160 - Math.round((w.completed / maxWeekVal) * 110);
                const isPeak = w.completed === maxWeekVal && maxWeekVal > 0;
                return `
                  <g>
                    <title>${this.esc(w.week)}: ${w.completed} completed</title>
                    ${isPeak ? `<line x1="${x}" y1="${y}" x2="${x}" y2="160" stroke="#FEB95A" stroke-width="1.5" stroke-dasharray="4 3" />` : ''}
                    <circle cx="${x}" cy="${y}" r="6" fill="${isPeak ? '#FEB95A' : '#A9DFD8'}" stroke="#171821" stroke-width="2" />
                    <text x="${x}" y="${y - 12}" text-anchor="middle" font-size="13" font-weight="800" fill="#F8FAFC">${w.completed}</text>
                    <text x="${x}" y="184" text-anchor="middle" font-size="12" font-weight="700" fill="#878A99">${this.esc(w.week)}</text>
                  </g>
                `;
              }).join('')}
            </svg>
          </div>
        </section>
      </div>

      <!-- Charts Row 2: Team Workload Level (Pill Bar Chart) + Upcoming Deadlines Countdown -->
      <div class="two-col-grid">
        <section class="card da-card">
          <div class="card-header">
            <div>
              <h2 class="card-title">👥 Team Level (Open Tasks Per Person)</h2>
              <p class="card-subtitle">Real-time workload vs capacity across active specialists</p>
            </div>
            <span class="da-pill-badge"><span class="da-dot" style="background:#A9DFD8;"></span> ${tw.length} Members</span>
          </div>
          <div style="padding:18px;">
            <svg viewBox="0 0 ${Math.max(300, tw.length * 64)} 150" style="width:100%;height:155px;overflow:visible;">
              ${tw.length === 0 ? `<text x="150" y="75" text-anchor="middle" fill="#878A99" font-size="12">No team data</text>` : tw.map((u, idx) => {
                const x = 24 + idx * 64;
                const openH = Math.max(10, Math.round((u.openTasks / maxWorkload) * 95));
                const capH = 105;
                const barColor = u.overdueTasks > 0 ? '#FEB95A' : '#A9DFD8';
                const shortName = this.esc((u.name || 'User').split(' ')[0].slice(0, 8));
                return `
                  <g>
                    <title>${this.esc(u.name)} (${this.esc(u.role)}): ${u.openTasks} Open, ${u.completedTasks} Done${u.overdueTasks > 0 ? ', ' + u.overdueTasks + ' Overdue' : ''}</title>
                    <rect x="${x}" y="${115 - capH}" width="20" height="${capH}" rx="10" fill="#2B2E3E" />
                    <rect x="${x}" y="${115 - openH}" width="20" height="${openH}" rx="10" fill="${barColor}" />
                    <text x="${x + 10}" y="${115 - openH - 6}" text-anchor="middle" fill="#F8FAFC" font-size="11" font-weight="700">${u.openTasks}</text>
                    <text x="${x + 10}" y="136" text-anchor="middle" fill="#878A99" font-size="11">${shortName}</text>
                  </g>
                `;
              }).join('')}
            </svg>
            <div style="display:flex;justify-content:center;gap:18px;margin-top:8px;padding-top:10px;border-top:1px solid #262837;font-size:12px;color:#94A3B8;">
              <span style="display:inline-flex;align-items:center;gap:6px;"><span class="da-dot" style="background:#A9DFD8;"></span> Open Tasks</span>
              <span style="display:inline-flex;align-items:center;gap:6px;"><span class="da-dot" style="background:#FEB95A;"></span> Has Overdue</span>
              <span style="display:inline-flex;align-items:center;gap:6px;"><span class="da-dot" style="background:#2B2E3E;"></span> Capacity</span>
            </div>
          </div>
        </section>

        <section class="card da-card">
          <div class="card-header">
            <div>
              <h2 class="card-title">⏳ Upcoming Deadlines &amp; Countdown</h2>
              <p class="card-subtitle">Sorted by most urgent deadline first</p>
            </div>
          </div>
          <div class="table-scroll">
            <table class="data-table" style="color:#E2E8F0;">
              <thead>
                <tr style="border-bottom:1px solid #2C2E3E;">
                  <th style="color:#878A99;background:transparent;">Client &amp; Item</th>
                  <th style="color:#878A99;background:transparent;">Owner</th>
                  <th style="color:#878A99;background:transparent;">Deadline</th>
                  <th style="color:#878A99;background:transparent;">Countdown</th>
                </tr>
              </thead>
              <tbody>
                ${d.dashboard.deadlinesList.slice(0, 7).map(item => `
                  <tr>
                    <td>
                      <strong>${this.esc(item.title)}</strong>
                      <div style="color:#64748B;">${this.esc(item.company_name)} • ${this.esc(item.service_type)}</div>
                    </td>
                    <td>${this.esc(item.assignee_name)}</td>
                    <td>${this.esc(item.deadline)}</td>
                    <td>
                      ${item.is_overdue
                        ? `<span class="status-pill red">⚠ Overdue by ${Math.abs(item.days_left)}d</span>`
                        : item.days_left === 0
                        ? `<span class="status-pill yellow">🔥 Due Today</span>`
                        : `<span class="status-pill green">⏱ ${item.days_left} days left</span>`
                      }
                    </td>
                  </tr>
                `).join('') || `<tr><td colspan="4" style="padding:20px;text-align:center;color:#64748B;">No upcoming deadlines.</td></tr>`}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `;
  },

  // ==========================================================================
  // 3. TASK VIEW — EISENHOWER MATRIX BOARD (Drag & Drop + Mobile Swipe Tabs)
  // ==========================================================================
  handleDragStart(e, taskId) {
    this.state.draggedTaskId = Number(taskId);
    e.dataTransfer.setData('text/plain', String(taskId));
  },

  async handleDropQuadrant(e, targetQuadrant) {
    e.preventDefault();
    e.currentTarget.classList.remove('drag-over');
    const taskId = Number(e.dataTransfer.getData('text/plain') || this.state.draggedTaskId);
    if (!taskId) return;
    await this.apiCall(`/api/tasks/${taskId}`, 'PATCH', { quadrant: targetQuadrant }, `Moved task to ${targetQuadrant.replace('_', ' ')}`);
  },

  renderTaskBoardView() {
    const d = this.state.data;
    const s = this.state;
    let tasks = [...d.tasks];

    if (s.taskScope === 'mine') {
      tasks = tasks.filter(t => t.assignee_id === d.currentUser.id);
    }
    if (s.taskClientFilter) {
      tasks = tasks.filter(t => t.company_id === Number(s.taskClientFilter));
    }
    if (s.taskPersonFilter) {
      tasks = tasks.filter(t => t.assignee_id === Number(s.taskPersonFilter));
    }
    if (s.globalSearch.trim()) {
      const q = s.globalSearch.toLowerCase();
      tasks = tasks.filter(t => t.title.toLowerCase().includes(q) || t.company_name.toLowerCase().includes(q));
    }

    const columns = [
      { id: 'do_now', title: '🔥 Important + Urgent', sub: 'Do Now', badgeCls: 'red' },
      { id: 'schedule', title: '📅 Important + Not Urgent', sub: 'Schedule', badgeCls: 'violet' },
      { id: 'delegate', title: '🤝 Not Important + Urgent', sub: 'Delegate', badgeCls: 'yellow' },
      { id: 'later', title: '🗂 Not Important + Not Urgent', sub: 'Later', badgeCls: 'grey' },
      { id: 'done', title: '✓ Done', sub: 'Completed', badgeCls: 'green' }
    ];

    return `
      <section class="card" style="padding:16px 20px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <div>
            <h2 class="card-title">🎯 Task Board — Eisenhower Priority Matrix</h2>
            <p class="card-subtitle">Drag and drop cards between quadrants (or use the "Move to…" menu on mobile). Changes save & sync instantly.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <button type="button" class="btn btn-sm ${s.taskScope === 'all' ? 'btn-primary' : 'btn-secondary'}" onclick="window.JJApp.state.taskScope='all';window.JJApp.render();">All Tasks</button>
            <button type="button" class="btn btn-sm ${s.taskScope === 'mine' ? 'btn-primary' : 'btn-secondary'}" onclick="window.JJApp.state.taskScope='mine';window.JJApp.render();">My Tasks</button>
            <select class="select-control" onchange="window.JJApp.state.taskClientFilter=Number(this.value);window.JJApp.render();">
              <option value="0">All Clients</option>
              ${d.companies.map(c => `<option value="${c.id}" ${c.id === s.taskClientFilter ? 'selected' : ''}>${this.esc(c.name)}</option>`).join('')}
            </select>
            <select class="select-control" onchange="window.JJApp.state.taskPersonFilter=Number(this.value);window.JJApp.render();">
              <option value="0">All People</option>
              ${d.users.filter(u => u.active).map(u => `<option value="${u.id}" ${u.id === s.taskPersonFilter ? 'selected' : ''}>${this.esc(u.name)}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-primary" onclick="window.JJModals.openTaskModal(0, 'do_now')">+ Add Task</button>
          </div>
        </div>
      </section>

      <!-- Mobile Swipeable Quadrant Tabs -->
      <div class="mobile-quadrant-tabs">
        ${columns.map(col => `
          <button type="button" class="btn btn-sm ${s.mobileQuadrantTab === col.id ? 'btn-primary' : 'btn-secondary'}" onclick="window.JJApp.state.mobileQuadrantTab='${col.id}';window.JJApp.render();">
            ${col.sub} (${tasks.filter(t => t.quadrant === col.id).length})
          </button>
        `).join('')}
      </div>

      <!-- 5-Column Drag-and-Drop Matrix -->
      <div class="eisenhower-grid">
        ${columns.map(col => {
          const colTasks = tasks.filter(t => t.quadrant === col.id);
          return `
            <div
              class="quadrant-col"
              ondragover="event.preventDefault();this.classList.add('drag-over')"
              ondragleave="this.classList.remove('drag-over')"
              ondrop="window.JJApp.handleDropQuadrant(event, '${col.id}')"
            >
              <div class="quadrant-header">
                <div>
                  <div>${col.title}</div>
                  <div style="color:#64748B;font-size:0.875rem;font-weight:600;">${col.sub}</div>
                </div>
                <span class="status-pill ${col.badgeCls}">${colTasks.length}</span>
              </div>

              <div class="quadrant-body">
                ${colTasks.map(t => `
                  <div
                    class="task-card ${t.is_overdue ? 'overdue-card' : ''}"
                    draggable="${t.can_edit ? 'true' : 'false'}"
                    ondragstart="window.JJApp.handleDragStart(event, ${t.id})"
                  >
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                      <span class="status-pill violet">${this.esc(t.company_name)}</span>
                      ${t.is_overdue ? `<span class="status-pill red">⚠ Overdue</span>` : ''}
                    </div>

                    <div class="wrap-text" style="font-weight:800;color:#0F172A;cursor:pointer;" onclick="window.JJModals.openTaskModal(${t.id})">
                      ${this.esc(t.title)}
                    </div>

                    <div style="display:flex;justify-content:space-between;align-items:center;color:#64748B;flex-wrap:wrap;gap:4px;">
                      <span>👤 ${this.esc(t.assignee_name)}</span>
                      <span>📅 ${this.esc(t.due_date)}</span>
                    </div>

                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                      <span class="status-pill ${t.approval_status === 'Approved' ? 'green' : t.approval_status === 'Revision' ? 'red' : 'yellow'}">
                        ${this.esc(t.approval_status)} ${t.revision_count > 0 ? `(Rev ${t.revision_count})` : ''}
                      </span>
                      ${t.recurring_rule !== 'None' ? `<span class="status-pill blue">🔁 ${this.esc(t.recurring_rule)}</span>` : ''}
                    </div>

                    <!-- Touch-Friendly "Move to..." Menu + Inspect Button -->
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-top:4px;border-top:1px solid #F1F5F9;padding-top:8px;">
                      <select
                        class="select-control"
                        style="min-height:36px;padding:4px 8px;flex:1 1 110px;min-width:0;"
                        ${t.can_edit ? '' : 'disabled'}
                        onchange="window.JJApp.apiCall('/api/tasks/${t.id}', 'PATCH', {quadrant:this.value}, 'Task moved')"
                      >
                        ${columns.map(c => `<option value="${c.id}" ${c.id === t.quadrant ? 'selected' : ''}>Move: ${c.sub}</option>`).join('')}
                      </select>
                      <button type="button" class="btn btn-sm btn-secondary" onclick="window.JJModals.openTaskModal(${t.id})">
                        💬 ${t.comments.length}
                      </button>
                      ${t.can_edit ? `
                        <button
                          type="button"
                          class="btn btn-sm btn-danger-outline"
                          title="Delete task"
                          onclick="if(confirm('Delete this task?'))window.JJApp.apiCall('/api/tasks/${t.id}', 'DELETE', null, 'Task deleted')"
                        >
                          🗑
                        </button>
                      ` : ''}
                    </div>
                  </div>
                `).join('') || `<div style="padding:20px;text-align:center;color:#94A3B8;">Drop tasks here</div>`}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  renderCompanyLogoThumb(comp) {
    if (comp && comp.logo_url) {
      return `<span class="company-thumb"><img src="${this.esc(comp.logo_url)}" alt="${this.esc(comp.name)}" /></span>`;
    }
    return `<span class="avatar-circle">${this.esc(comp?.code || 'CO')}</span>`;
  },

  // ==========================================================================
  // 4. COMPANIES & LEAD PIPELINE VIEW
  // ==========================================================================
  renderCompaniesView() {
    const d = this.state.data;
    const leadStages = ['Lead', 'Contacted', 'Meeting', 'Proposal', 'Converted'];
    const q = this.state.globalSearch.trim().toLowerCase();
    const companiesList = d.companies.filter(c => !q || c.name.toLowerCase().includes(q) || (c.category || '').toLowerCase().includes(q));
    const configuredPackageCompanies = companiesList.filter(c => c.work_summary.target > 0);

    return `
      <!-- Official JewelJothi Client Logo Showcase Grid (Only Company Logo & Name) -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">🏢 JewelJothi Client Portfolio (${companiesList.length} Clients)</h2>
            <p class="card-subtitle">Click any client logo card to view details. Adding or deleting a company requires confirming the Admin password.</p>
          </div>
          <button type="button" class="btn btn-primary" onclick="window.JJModals.openNewCompanyModal()">+ Add Company & Package (🔒 Password)</button>
        </div>

        <div class="client-logo-grid">
          ${companiesList.map(c => `
            <div
              class="client-logo-card"
              style="position:relative;"
              onclick="window.JJModals.openCompanyDetailModal(${c.id})"
              title="Click to open ${this.esc(c.name)}"
            >
              <button
                type="button"
                class="btn btn-sm btn-danger-outline"
                style="position:absolute;top:8px;right:8px;min-height:28px;padding:2px 8px;font-size:0.75rem;z-index:2;"
                title="Delete ${this.esc(c.name)} (Requires Admin Password)"
                onclick="event.stopPropagation();window.JJModals.openDeleteCompanyPasswordModal(${c.id})"
              >
                🗑
              </button>
              <div class="client-logo-box">
                ${c.logo_url
                  ? `<img src="${this.esc(c.logo_url)}" alt="${this.esc(c.name)} Logo" />`
                  : `<span class="avatar-circle">${this.esc(c.code)}</span>`
                }
              </div>
              <div class="client-logo-name">${this.esc(c.name)}</div>
            </div>
          `).join('')}
        </div>
      </section>

      ${configuredPackageCompanies.length > 0 ? `
        <!-- Detailed Package Progress Per Client (Only shown when packages are configured) -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">📦 Client Packages & Monthly Deliverable Progress</h2>
              <p class="card-subtitle">Custom monthly targets vs completed items per client</p>
            </div>
          </div>
          <div class="three-col-grid" style="padding:18px;">
            ${configuredPackageCompanies.map(c => `
              <div class="card" style="padding:16px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
                <div>
                  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                    <div style="display:flex;gap:10px;align-items:center;">
                      ${this.renderCompanyLogoThumb(c)}
                      <div>
                        <h3 style="font-size:0.95rem;font-weight:800;">${this.esc(c.name)}</h3>
                        ${c.category || c.location ? `<div style="color:#64748B;">${this.esc(c.category)} ${c.location ? `• ${this.esc(c.location)}` : ''}</div>` : ''}
                      </div>
                    </div>
                    ${this.renderStatusBadge(c.status)}
                  </div>

                  <div style="margin-top:12px;display:flex;flex-direction:column;gap:6px;">
                    <div style="font-weight:700;color:#5B21B6;">📦 ${this.esc(c.package.package_name || 'Monthly Package')} (${c.work_summary.overall_pct}%)</div>
                    ${c.package.items.slice(0, 4).map(it => `
                      <div>
                        <div style="display:flex;justify-content:space-between;">
                          <span>${this.esc(it.label)}</span>
                          <strong>${it.completed_count} of ${it.target_count}</strong>
                        </div>
                        <div class="progress-track"><div class="progress-fill ${it.pct >= 100 ? 'green' : ''}" style="width:${Math.min(100, it.pct)}%;"></div></div>
                      </div>
                    `).join('')}
                  </div>
                </div>

                <button type="button" class="btn btn-secondary" style="width:100%;" onclick="window.JJModals.openCompanyDetailModal(${c.id})">
                  Open Company Detail & Checklist →
                </button>
              </div>
            `).join('')}
          </div>
        </section>
      ` : ''}

      <!-- Lead Pipeline for Client Relationship Handler -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">🤝 Lead Pipeline (Client Relationship Handler)</h2>
            <p class="card-subtitle">Stages: Lead → Contacted → Meeting → Proposal → Converted. One click on "Convert to Client" creates the active company!</p>
          </div>
          <button type="button" class="btn btn-primary" onclick="window.JJModals.openNewLeadModal()">+ Add Lead</button>
        </div>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Business Name & Category</th>
                <th>Contact & Phone</th>
                <th>Interested Services & Budget</th>
                <th>Handler</th>
                <th>Pipeline Stage</th>
                <th>One-Click Conversion</th>
              </tr>
            </thead>
            <tbody>
              ${d.leads.map(l => `
                <tr>
                  <td><strong>${this.esc(l.business_name)}</strong><div style="color:#64748B;">${this.esc(l.category)} • ${this.esc(l.location)}</div></td>
                  <td>${this.esc(l.contact_person)}<div style="color:#64748B;">${this.esc(l.phone)}</div></td>
                  <td>${this.esc(l.interested_services)}<div style="color:#15803D;font-weight:700;">₹${Number(l.estimated_budget).toLocaleString()}/mo</div></td>
                  <td>${this.esc(l.handler_name)}</td>
                  <td>
                    <select class="select-control" onchange="window.JJApp.apiCall('/api/leads/${l.id}', 'PATCH', {stage:this.value}, 'Lead stage updated')">
                      ${leadStages.map(st => `<option value="${st}" ${l.stage === st ? 'selected' : ''}>${st}</option>`).join('')}
                    </select>
                  </td>
                  <td>
                    ${l.stage === 'Converted'
                      ? `<span class="status-pill green">✓ Converted to Client</span>`
                      : `<button type="button" class="btn btn-sm btn-green" onclick="window.JJApp.apiCall('/api/leads/${l.id}/convert', 'POST', {}, 'Lead converted into Active Company!')">
                           ✨ Convert to Client
                         </button>`
                    }
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  },

  // ==========================================================================
  // 5. PROJECTS VIEW (Card View & List View Toggle + Calculated Progress Bars)
  // ==========================================================================
  renderProjectsView() {
    const d = this.state.data;
    const s = this.state;
    const compMap = Object.fromEntries(d.companies.map(c => [c.id, c]));
    let list = [...d.projects];

    if (s.projectClientFilter) list = list.filter(p => p.company_id === Number(s.projectClientFilter));
    if (s.projectServiceFilter) list = list.filter(p => p.service_type === s.projectServiceFilter);
    if (s.projectStatusFilter) list = list.filter(p => p.status === s.projectStatusFilter);

    return `
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">📁 Agency Projects (${list.length})</h2>
            <p class="card-subtitle">Calculated progress bars from real delivered vs required items. Never auto-completed.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm ${s.projectViewMode === 'card' ? 'btn-primary' : 'btn-secondary'}" onclick="window.JJApp.state.projectViewMode='card';window.JJApp.render();">🗂 Card View</button>
            <button type="button" class="btn btn-sm ${s.projectViewMode === 'list' ? 'btn-primary' : 'btn-secondary'}" onclick="window.JJApp.state.projectViewMode='list';window.JJApp.render();">📋 List View</button>
            <select class="select-control" onchange="window.JJApp.state.projectClientFilter=Number(this.value);window.JJApp.render();">
              <option value="0">All Clients</option>
              ${d.companies.map(c => `<option value="${c.id}" ${c.id === s.projectClientFilter ? 'selected' : ''}>${this.esc(c.name)}</option>`).join('')}
            </select>
            <select class="select-control" onchange="window.JJApp.state.projectServiceFilter=this.value;window.JJApp.render();">
              <option value="">All Services</option>
              ${['Reels', 'Videos', 'Website', 'SEO', 'Posters', 'Ads'].map(srv => `<option value="${srv}" ${s.projectServiceFilter === srv ? 'selected' : ''}>${srv}</option>`).join('')}
            </select>
            <select class="select-control" onchange="window.JJApp.state.projectStatusFilter=this.value;window.JJApp.render();">
              <option value="">All Statuses</option>
              ${['Not Started', 'In Progress', 'Waiting for Client', 'Review', 'Completed'].map(st => `<option value="${st}" ${s.projectStatusFilter === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-primary" onclick="window.JJModals.openProjectModal(0)">+ New Project</button>
          </div>
        </div>

        ${s.projectViewMode === 'card' ? `
          <div class="three-col-grid" style="padding:18px;">
            ${list.map(p => `
              <div class="card" style="padding:16px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
                <div>
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <span class="status-pill violet">${this.esc(p.service_type)}</span>
                    ${this.renderStatusBadge(p.status)}
                  </div>
                  <div style="display:flex;align-items:center;gap:10px;margin-top:10px;">
                    ${this.renderCompanyLogoThumb(compMap[p.company_id])}
                    <div>
                      <h3 style="font-size:1rem;font-weight:800;">${this.esc(p.name)}</h3>
                      <div style="color:#64748B;">${this.esc(p.company_name)} • Lead: ${this.esc(p.lead_assignee_name)}</div>
                    </div>
                  </div>

                  <div style="margin-top:12px;">
                    <div style="display:flex;justify-content:space-between;">
                      <span>Delivered vs Required</span>
                      <strong>${p.delivered_count} of ${p.required_count} (${p.progress_pct}%)</strong>
                    </div>
                    <div class="progress-track"><div class="progress-fill ${p.progress_pct >= 100 ? 'green' : ''}" style="width:${p.progress_pct}%;"></div></div>
                  </div>

                  <div style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;">
                    <span>📅 Due: <strong>${this.esc(p.deadline)}</strong></span>
                    <span class="status-pill ${p.approval_status === 'Approved' ? 'green' : p.approval_status === 'Revision' ? 'red' : 'yellow'}">
                      ${this.esc(p.approval_status)} ${p.revision_count > 0 ? `(Rev ${p.revision_count})` : ''}
                    </span>
                  </div>
                </div>
                <div style="display:flex;gap:8px;align-items:center;">
                  <button type="button" class="btn btn-secondary" style="flex:1;" onclick="window.JJModals.openProjectModal(${p.id})">Update Delivered Items / Status</button>
                  <button
                    type="button"
                    class="btn btn-danger-outline"
                    title="Delete project"
                    onclick="if(confirm('Delete this project?'))window.JJApp.apiCall('/api/projects/${p.id}', 'DELETE', null, 'Project deleted')"
                  >
                    🗑
                  </button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Project & Client</th>
                  <th>Service</th>
                  <th>Assigned People</th>
                  <th>Deadline</th>
                  <th>Delivered vs Required</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${list.map(p => `
                  <tr>
                    <td>
                      <div style="display:flex;align-items:center;gap:10px;">
                        ${this.renderCompanyLogoThumb(compMap[p.company_id])}
                        <div><strong>${this.esc(p.name)}</strong><div style="color:#64748B;">${this.esc(p.company_name)}</div></div>
                      </div>
                    </td>
                    <td><span class="status-pill violet">${this.esc(p.service_type)}</span></td>
                    <td>${this.esc(p.assignee_names.join(', ') || p.lead_assignee_name)}</td>
                    <td>${this.esc(p.deadline)}</td>
                    <td style="min-width:160px;">
                      <strong>${p.delivered_count} / ${p.required_count} (${p.progress_pct}%)</strong>
                      <div class="progress-track"><div class="progress-fill" style="width:${p.progress_pct}%;"></div></div>
                    </td>
                    <td>${this.renderStatusBadge(p.status)}</td>
                    <td>
                      <div style="display:flex;gap:6px;align-items:center;">
                        <button class="btn btn-sm btn-secondary" onclick="window.JJModals.openProjectModal(${p.id})">Edit</button>
                        <button
                          type="button"
                          class="btn btn-sm btn-danger-outline"
                          title="Delete project"
                          onclick="if(confirm('Delete this project?'))window.JJApp.apiCall('/api/projects/${p.id}', 'DELETE', null, 'Project deleted')"
                        >
                          🗑
                        </button>
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </section>
    `;
  },

  // Client-side Direct Excel / CSV and PDF Exporters
  exportCurrentReportToExcel() {
    const d = this.state.data;
    if (!d) return;
    const rType = this.state.reportType;
    const cId = this.state.reportCompanyId;
    const today = new Date().toISOString().slice(0, 10);

    let headers = [];
    let rows = [];

    if (rType === 'package_vs_achievement' || rType === 'monthly_client_work') {
      headers = ['Company', 'Package Name', 'Deliverable Item', 'Target', 'Completed', 'Approval Status', 'Achievement %'];
      const comps = d.companies.filter(c => !cId || c.id === cId);
      for (const c of comps) {
        for (const it of (c.package?.items || [])) {
          rows.push([c.name, c.package?.package_name || '', it.label, it.target_count, it.completed_count, it.approval_status, `${it.pct}%`]);
        }
      }
    } else if (rType === 'pending_overdue') {
      headers = ['Company', 'Task Title', 'Service', 'Assignee', 'Due Date', 'Status', 'Overdue?'];
      for (const t of d.tasks.filter(x => x.status !== 'Done')) {
        if (cId && t.company_id !== cId) continue;
        rows.push([t.company_name, t.title, t.service_type, t.assignee_name, t.due_date, t.status, t.is_overdue ? 'OVERDUE' : 'On Schedule']);
      }
    } else if (rType === 'project_status') {
      headers = ['Company', 'Project Name', 'Service Type', 'Start Date', 'Deadline', 'Delivered / Required', 'Progress %', 'Status'];
      for (const p of d.projects) {
        if (cId && p.company_id !== cId) continue;
        rows.push([p.company_name, p.name, p.service_type, p.start_date, p.deadline, `${p.delivered_count}/${p.required_count}`, `${p.progress_pct}%`, p.status]);
      }
    } else if (rType === 'lead_conversion') {
      headers = ['Business Name', 'Category', 'Location', 'Interested Services', 'Est. Budget (INR)', 'Stage', 'Handler'];
      for (const l of d.leads) {
        rows.push([l.business_name, l.category, l.location, l.interested_services, l.estimated_budget, l.stage, l.handler_name]);
      }
    } else if (rType === 'employee_performance') {
      headers = ['Employee', 'Role', 'Completed On Time', 'Open Tasks', 'Overdue Tasks'];
      for (const w of (d.dashboard?.teamWorkloadChart || [])) {
        rows.push([w.name, w.role, w.completedTasks, w.openTasks, w.overdueTasks]);
      }
    }

    const escXml = v => String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

    const headerCells = headers.map(h => `<th style="background:#1E293B;color:#FFFFFF;font-weight:bold;border:1px solid #CBD5E1;padding:6px 10px;">${escXml(h)}</th>`).join('');
    const bodyRows = rows.map(r => `<tr>${r.map(v => `<td style="border:1px solid #CBD5E1;padding:5px 8px;">${escXml(v)}</td>`).join('')}</tr>`).join('');

    const excelHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /></head>
<body><table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table></body>
</html>`;

    const blob = new Blob(['\uFEFF' + excelHtml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jeweljothi_${rType}_${today}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    this.showToast('Excel sheet exported successfully!', 'success');
  },

  exportCurrentReportToPdf() {
    const d = this.state.data;
    if (!d) return;
    const rType = this.state.reportType;
    const cId = this.state.reportCompanyId;
    const today = new Date().toISOString().slice(0, 10);

    const typeNames = {
      package_vs_achievement: 'Package vs Achievement Report',
      monthly_client_work: 'Monthly Client Work Summary',
      pending_overdue: 'Pending & Overdue Work Report',
      project_status: 'Project Status & Deliverable Progress Report',
      lead_conversion: 'Lead Pipeline & Conversion Report',
      employee_performance: 'Employee Performance Report'
    };
    const title = typeNames[rType] || 'Agency Report';

    let headers = [];
    let rows = [];

    if (rType === 'package_vs_achievement' || rType === 'monthly_client_work') {
      headers = ['Company', 'Package Name', 'Deliverable Item', 'Target', 'Completed', 'Approval Status', 'Achievement %'];
      const comps = d.companies.filter(c => !cId || c.id === cId);
      for (const c of comps) {
        for (const it of (c.package?.items || [])) {
          rows.push([c.name, c.package?.package_name || '', it.label, it.target_count, it.completed_count, it.approval_status, `${it.pct}%`]);
        }
      }
    } else if (rType === 'pending_overdue') {
      headers = ['Company', 'Task Title', 'Service', 'Assignee', 'Due Date', 'Status', 'Overdue?'];
      for (const t of d.tasks.filter(x => x.status !== 'Done')) {
        if (cId && t.company_id !== cId) continue;
        rows.push([t.company_name, t.title, t.service_type, t.assignee_name, t.due_date, t.status, t.is_overdue ? 'OVERDUE' : 'On Schedule']);
      }
    } else if (rType === 'project_status') {
      headers = ['Company', 'Project Name', 'Service Type', 'Start Date', 'Deadline', 'Delivered / Required', 'Progress %', 'Status'];
      for (const p of d.projects) {
        if (cId && p.company_id !== cId) continue;
        rows.push([p.company_name, p.name, p.service_type, p.start_date, p.deadline, `${p.delivered_count}/${p.required_count}`, `${p.progress_pct}%`, p.status]);
      }
    } else if (rType === 'lead_conversion') {
      headers = ['Business Name', 'Category', 'Location', 'Interested Services', 'Est. Budget (INR)', 'Stage', 'Handler'];
      for (const l of d.leads) {
        rows.push([l.business_name, l.category, l.location, l.interested_services, l.estimated_budget, l.stage, l.handler_name]);
      }
    } else if (rType === 'employee_performance') {
      headers = ['Employee', 'Role', 'Completed On Time', 'Open Tasks', 'Overdue Tasks'];
      for (const w of (d.dashboard?.teamWorkloadChart || [])) {
        rows.push([w.name, w.role, w.completedTasks, w.openTasks, w.overdueTasks]);
      }
    }

    const trs = rows.map(r => `<tr>${r.map(c => `<td>${this.esc(String(c ?? ''))}</td>`).join('')}</tr>`).join('');
    const win = window.open('', '_blank');
    if (!win) {
      this.showToast('Please allow popups to open the PDF print preview.', 'error');
      return;
    }

    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>JewelJothi — ${this.esc(title)}</title>
        <style>
          @page { size: A4 landscape; margin: 16mm; }
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0F172A; margin: 24px; }
          .header { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #7C3AED; padding-bottom: 12px; margin-bottom: 16px; }
          .title { font-size: 1.4rem; font-weight: 800; color: #5B21B6; }
          .meta { font-size: 0.85rem; color: #64748B; margin-top: 4px; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
          th { text-align: left; padding: 10px 12px; background: #F5F3FF; color: #5B21B6; border-bottom: 2px solid #DDD6FE; font-weight: 700; }
          td { padding: 9px 12px; border-bottom: 1px solid #E2E8F0; }
          tr:nth-child(even) { background: #FAFAFA; }
          .actions { margin-bottom: 16px; }
          .btn-print { background: #7C3AED; color: #fff; border: none; padding: 10px 20px; font-size: 14px; font-weight: 700; border-radius: 8px; cursor: pointer; }
          @media print { .actions { display: none; } }
        </style>
      </head>
      <body>
        <div class="actions">
          <button class="btn-print" onclick="window.print()">🖨 Print or Save as PDF</button>
        </div>
        <div class="header">
          <div>
            <div class="title">JewelJothi Technologies — ${this.esc(title)}</div>
            <div class="meta">Generated: ${today} • Official Agency Deliverable Report</div>
          </div>
        </div>
        <table>
          <thead>
            <tr>${headers.map(h => `<th>${this.esc(h)}</th>`).join('')}</tr>
          </thead>
          <tbody>
            ${trs || '<tr><td colspan="10" style="text-align:center;padding:24px;">No records match this filter.</td></tr>'}
          </tbody>
        </table>
      </body>
      </html>
    `);
    win.document.close();
    setTimeout(() => { win.focus(); win.print(); }, 400);
  },

  // ==========================================================================
  // 6. REPORT VIEW (Charts + Tables + CSV/Excel & Client-Ready PDF Export)
  // ==========================================================================
  renderReportView() {
    const d = this.state.data;
    const isAdmin = d.currentUser.role_slug === 'admin';
    const rType = this.state.reportType;
    const cId = this.state.reportCompanyId;

    return `
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">📈 Agency Reports, Charts & Client-Ready Exports</h2>
            <p class="card-subtitle">Client-facing PDF automatically excludes internal comments and employee performance. Employee performance reports are Admin-only.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" onclick="window.JJApp.exportCurrentReportToExcel()">
              📊 Export as Excel
            </button>
            <button type="button" class="btn btn-secondary" onclick="window.JJApp.exportCurrentReportToPdf()">
              📄 Export as PDF
            </button>
          </div>
        </div>
        <div class="modal-body">
          <div class="form-grid">
            <div class="form-field">
              <label>Report Type</label>
              <select class="select-control" onchange="window.JJApp.state.reportType=this.value;window.JJApp.render();">
                <option value="package_vs_achievement" ${rType === 'package_vs_achievement' ? 'selected' : ''}>Package vs Achievement Report</option>
                <option value="monthly_client_work" ${rType === 'monthly_client_work' ? 'selected' : ''}>Monthly Client Work Report</option>
                <option value="pending_overdue" ${rType === 'pending_overdue' ? 'selected' : ''}>Pending & Overdue Work Report</option>
                <option value="project_status" ${rType === 'project_status' ? 'selected' : ''}>Project Status Report</option>
                <option value="lead_conversion" ${rType === 'lead_conversion' ? 'selected' : ''}>Lead Conversion Report</option>
                ${isAdmin ? `<option value="employee_performance" ${rType === 'employee_performance' ? 'selected' : ''}>🔒 Employee Performance Report (Admin Only)</option>` : ''}
              </select>
            </div>
            <div class="form-field">
              <label>Filter by Client Company</label>
              <select class="select-control" onchange="window.JJApp.state.reportCompanyId=Number(this.value);window.JJApp.render();">
                <option value="0">All Companies</option>
                ${d.companies.map(c => `<option value="${c.id}" ${c.id === cId ? 'selected' : ''}>${this.esc(c.name)}</option>`).join('')}
              </select>
            </div>
          </div>
        </div>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Company</th>
                <th>Package Name</th>
                <th>Deliverable Item</th>
                <th>Target</th>
                <th>Completed</th>
                <th>Approval Status</th>
                <th>Achievement %</th>
              </tr>
            </thead>
            <tbody>
              ${d.companies.filter(c => !cId || c.id === cId).flatMap(c => c.package.items.map(it => `
                <tr>
                  <td><strong>${this.esc(c.name)}</strong></td>
                  <td>${this.esc(c.package.package_name)}</td>
                  <td><strong>${this.esc(it.label)}</strong></td>
                  <td>${it.target_count}</td>
                  <td><span class="status-pill green">✓ ${it.completed_count}</span></td>
                  <td>${this.esc(it.approval_status)}</td>
                  <td><strong>${it.pct}%</strong></td>
                </tr>
              `)).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  },

  // ==========================================================================
  // 7. ADMIN PANEL (Password Protected with "JJT", Allowed Users, Roles, Backup)
  // ==========================================================================
  navigateTo(tabId) {
    if (tabId === 'admin') {
      if (!this.state.adminUnlocked) {
        window.JJModals.openAdminPasswordModal();
        return;
      }
      this.state.activeNav = 'admin';
      this.render();
      return;
    }
    this.state.adminUnlocked = false;
    this.state.activeNav = tabId;
    this.render();
  },

  async saveEmployeeRow(userId) {
    const mobileEl = document.getElementById(`emp-mobile-${userId}`);
    const roleEl = document.getElementById(`emp-role-${userId}`);
    const mobile = mobileEl ? mobileEl.value.trim() : '';
    const role_name = roleEl ? roleEl.value.trim() : '';
    if (!mobile || !role_name) {
      this.showToast('Mobile number and role are required.', 'error');
      return;
    }
    const res = await this.apiCall(`/api/admin/users/${userId}`, 'PATCH', { mobile, role_name }, 'Employee updated across CRM');
    if (res && this.state.data && this.state.data.currentUser && this.state.data.currentUser.id === userId) {
      if (localStorage.getItem('jj_remember_mobile')) {
        localStorage.setItem('jj_remember_mobile', mobile.replace(/\D/g, '').slice(-10));
      }
    }
  },

  renderAdminView() {
    const d = this.state.data;
    if (!this.state.adminUnlocked) {
      return `
        <div class="card" style="padding:32px;text-align:center;max-width:460px;margin:40px auto;">
          <div style="font-size:2rem;margin-bottom:8px;">🔒</div>
          <h2 class="card-title">Admin Panel Locked</h2>
          <p class="card-subtitle" style="margin-top:6px;margin-bottom:16px;">Please enter the Admin password to open the Admin section.</p>
          <button type="button" class="btn btn-primary" onclick="window.JJModals.openAdminPasswordModal()">Enter Admin Password</button>
        </div>
      `;
    }

    const q = this.state.activitySearch.trim().toLowerCase();
    const logs = d.activityLog.filter(l => !q || l.user_name.toLowerCase().includes(q) || l.action.toLowerCase().includes(q) || (l.company_name || '').toLowerCase().includes(q));

    return `
      <!-- Companies Management in Admin Panel (Add & Delete Companies with Password Confirmation) -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">🏢 Manage Companies (${d.companies.length}) — Admin Password Protected</h2>
            <p class="card-subtitle">Add new client companies or delete existing companies by confirming the Admin password.</p>
          </div>
          <button type="button" class="btn btn-primary" onclick="window.JJModals.openNewCompanyModal()">+ Add Company (Confirm Password)</button>
        </div>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Company</th>
                <th>Category & Location</th>
                <th>Status</th>
                <th>Monthly Package</th>
                <th>Admin Action</th>
              </tr>
            </thead>
            <tbody>
              ${d.companies.map(c => `
                <tr>
                  <td>
                    <div style="display:flex;align-items:center;gap:10px;">
                      ${this.renderCompanyLogoThumb(c)}
                      <strong>${this.esc(c.name)}</strong>
                    </div>
                  </td>
                  <td>${this.esc(c.category || '—')} ${c.location ? `• ${this.esc(c.location)}` : ''}</td>
                  <td>${this.renderStatusBadge(c.status)}</td>
                  <td>${this.esc(c.package.package_name || 'Custom Package')} (${c.work_summary.completed}/${c.work_summary.target})</td>
                  <td>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                      <button type="button" class="btn btn-sm btn-secondary" onclick="window.JJModals.openEditCompanyModal(${c.id})">✏ Edit</button>
                      <button type="button" class="btn btn-sm btn-danger-outline" onclick="window.JJModals.openDeleteCompanyPasswordModal(${c.id})">🗑 Delete Company</button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <!-- Employees & Allowed Users (Password-Based Auth + Admin Password Confirmation) -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">👥 Employees & Login Accounts (${d.users.length}) — Admin Password Protected</h2>
            <p class="card-subtitle">Admin can add employees (with auto-generated temporary password), edit roles/mobile, reset passwords, or delete employees by confirming Admin password.</p>
          </div>
        </div>
        <div class="modal-body" style="border-bottom:1px solid #E2E8F0;background:#FAF5FF;">
          <datalist id="agency-roles-datalist">
            ${d.roles.map(r => `<option value="${this.esc(r.name)}"></option>`).join('')}
          </datalist>
          <form onsubmit="window.JJApp.submitAddAllowedUser(event)" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;">
            <div class="form-field"><label>Employee Full Name *</label><input type="text" name="name" class="input-control" placeholder="e.g. Kavitha N." required /></div>
            <div class="form-field"><label>Code</label><input type="text" name="country_code" class="input-control" value="+91" style="width:76px;" /></div>
            <div class="form-field"><label>10-Digit Mobile Number *</label><input type="tel" name="mobile" class="input-control" placeholder="9842210009" maxlength="10" required /></div>
            <div class="form-field">
              <label>Role (Type or Select) *</label>
              <input
                type="text"
                name="role_name"
                list="agency-roles-datalist"
                class="input-control"
                placeholder="Type or select role..."
                required
              />
            </div>
            <div class="form-field">
              <label>🔒 Confirm Admin Password *</label>
              <input type="password" name="admin_password" class="input-control" placeholder="Enter Admin password" autocomplete="off" required />
            </div>
            <button type="submit" class="btn btn-primary">+ Add Employee & Generate Password</button>
          </form>
        </div>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Employee Name</th>
                <th>Registered Mobile Number</th>
                <th>Assigned Role</th>
                <th>Login Status</th>
                <th>Admin Actions</th>
              </tr>
            </thead>
            <tbody>
              ${d.users.map(u => `
                <tr>
                  <td><strong>${this.esc(u.name)}</strong></td>
                  <td>
                    <div style="display:flex;align-items:center;gap:6px;">
                      <span style="font-weight:700;color:#64748B;">${this.esc(u.country_code)}</span>
                      <input
                        id="emp-mobile-${u.id}"
                        type="tel"
                        class="input-control"
                        style="width:140px;font-family:monospace;font-weight:700;min-height:36px;padding:4px 8px;"
                        value="${this.esc(u.mobile)}"
                      />
                    </div>
                  </td>
                  <td>
                    <input
                      id="emp-role-${u.id}"
                      type="text"
                      list="agency-roles-datalist"
                      class="input-control"
                      style="min-height:36px;padding:4px 8px;width:190px;"
                      value="${this.esc(u.role_name)}"
                      placeholder="Type or select role..."
                    />
                  </td>
                  <td>
                    <span class="status-pill ${u.active ? 'green' : 'red'}">
                      ${u.active ? '✓ Active' : '✕ Deactivated'}
                    </span>
                  </td>
                  <td>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                      <button
                        type="button"
                        class="btn btn-sm btn-primary"
                        title="Save mobile number and role changes"
                        onclick="window.JJApp.saveEmployeeRow(${u.id})"
                      >
                        💾 Save
                      </button>
                      ${u.id === d.currentUser.id ? `<span style="color:#64748B;font-weight:700;">🛡 Current Admin</span>` : `
                        <button
                          type="button"
                          class="btn btn-sm btn-secondary"
                          style="border-color:#DDD6FE;color:#6D28D9;"
                          title="Generate or reset employee password"
                          onclick="window.JJModals.openResetEmployeePasswordModal(${u.id})"
                        >
                          🔑 Reset Password
                        </button>
                        <button
                          type="button"
                          class="btn btn-sm ${u.active ? 'btn-secondary' : 'btn-green'}"
                          onclick="window.JJApp.apiCall('/api/admin/users/${u.id}', 'PATCH', {active:${u.active ? 'false' : 'true'}}, '${u.active ? 'User deactivated & logged out immediately' : 'User re-activated'}')"
                        >
                          ${u.active ? '⏸ Deactivate' : '✓ Activate'}
                        </button>
                        <button
                          type="button"
                          class="btn btn-sm btn-danger-outline"
                          onclick="window.JJModals.openDeleteEmployeePasswordModal(${u.id})"
                        >
                          🗑 Delete
                        </button>
                      `}
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <!-- Roles Management & Backup/Sample Controls -->
      <div class="two-col-grid">
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">🎭 Manage Agency Roles (${d.roles.length})</h2>
          </div>
          <div class="modal-body">
            <form onsubmit="window.JJApp.submitAddRole(event)" style="display:flex;gap:8px;">
              <input type="text" name="name" class="input-control" style="flex:1;" placeholder="New role name (e.g. Media Buyer)" required />
              <button type="submit" class="btn btn-secondary">+ Add Role</button>
            </form>
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${d.roles.map(r => `
                <div style="padding:10px 12px;border:1px solid #E2E8F0;border-radius:10px;display:flex;justify-content:space-between;align-items:center;">
                  <div><strong>${this.esc(r.name)}</strong><div style="color:#64748B;">${this.esc(r.description)}</div></div>
                  <span class="status-pill ${r.active ? 'green' : 'grey'}">${r.active ? 'Active' : 'Inactive'}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">💾 Database Backup & Sample Data Controls</h2>
          </div>
          <div class="modal-body">
            <p style="color:#475569;">Create an instant SQLite snapshot in <code>./data/backups/</code>, export all records to CSV, or remove/restore sample testing data.</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary" onclick="window.JJApp.apiCall('/api/admin/backup', 'POST', {}, 'Database backup created in ./data/backups/')">
                💾 Backup Database Now
              </button>
              <a href="/api/reports/export?type=package_vs_achievement&format=csv" download class="btn btn-secondary">⬇ Export All Data (CSV)</a>
              <button type="button" class="btn btn-danger-outline" onclick="window.JJApp.apiCall('/api/admin/sample-data', 'POST', {action:'clear'}, 'Cleared sample data')">
                🗑 Clear Sample Data
              </button>
              <button type="button" class="btn btn-secondary" onclick="window.JJApp.apiCall('/api/admin/sample-data', 'POST', {action:'seed'}, 'Restored sample data')">
                ♻ Restore Sample Data
              </button>
            </div>
          </div>
        </section>
      </div>

      <!-- Activity Log -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">📜 Activity Log (Who Did What & When)</h2>
          </div>
          <input
            type="search"
            class="input-control"
            placeholder="Filter activity by user, action, or client..."
            value="${this.esc(this.state.activitySearch)}"
            oninput="window.JJApp.state.activitySearch=this.value;window.JJApp.render();"
          />
        </div>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>User & Role</th>
                <th>Action</th>
                <th>Client / Entity</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              ${logs.map(l => `
                <tr>
                  <td style="color:#64748B;white-space:nowrap;">${this.esc(l.created_at.slice(0, 19).replace('T', ' '))}</td>
                  <td><strong>${this.esc(l.user_name)}</strong> <span style="color:#64748B;">(${this.esc(l.user_role)})</span></td>
                  <td><strong>${this.esc(l.action)}</strong></td>
                  <td>${this.esc(l.company_name || l.entity_type)}</td>
                  <td>${this.esc(l.details)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  },

  async submitAddAllowedUser(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    const res = await this.apiCall('/api/admin/users', 'POST', body);
    if (res && res.ok) {
      e.target.reset();
      // Show the generated temporary password in a secure modal for the Admin to share
      if (res.tempPassword) {
        window.JJModals.openPasswordGeneratedModal(res.name, res.mobile, res.tempPassword, 'Employee Added Successfully');
      } else {
        this.showToast('Employee added successfully', 'success');
      }
    }
  },

  async submitAddRole(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    const res = await this.apiCall('/api/admin/roles', 'POST', body, 'New role created');
    if (res && res.ok) e.target.reset();
  },

  // ==========================================================================
  // MAIN SHELL RENDERER
  // ==========================================================================
  render() {
    const root = document.getElementById('app');
    if (!root) return;

    // 1. Show Login Screen if not authenticated
    if (!this.state.token || !this.state.data) {
      root.innerHTML = this.renderLoginScreen();
      return;
    }

    const d = this.state.data;
    const u = d.currentUser;
    const isAdmin = u.role_slug === 'admin';
    const unreadNotifs = d.notifications.filter(n => !n.is_read).length;

    const navItems = [
      { id: 'dashboard', icon: '📊', label: 'Dashboard' },
      { id: 'task', icon: '🎯', label: 'Task' },
      { id: 'companies', icon: '🏢', label: 'Companies' },
      { id: 'projects', icon: '📁', label: 'Projects' },
      { id: 'report', icon: '📈', label: 'Report' },
      { id: 'admin', icon: '🛡', label: 'Admin' }
    ];

    let contentHtml = '';
    if (this.state.activeNav === 'dashboard') contentHtml = this.renderDashboardView();
    else if (this.state.activeNav === 'task') contentHtml = this.renderTaskBoardView();
    else if (this.state.activeNav === 'companies') contentHtml = this.renderCompaniesView();
    else if (this.state.activeNav === 'projects') contentHtml = this.renderProjectsView();
    else if (this.state.activeNav === 'report') contentHtml = this.renderReportView();
    else if (this.state.activeNav === 'admin') contentHtml = this.renderAdminView();

    root.innerHTML = `
      <div class="app-shell">
        <!-- DESKTOP SIDEBAR -->
        <aside class="sidebar">
          <div class="sidebar-brand">
            <div class="brand-logo">
              <img src="/jjt-logo.png" alt="JJ Technologies Logo" />
            </div>
            <div>
              <div style="font-weight:800;font-size:1.05rem;color:#FFF;">JewelJothi</div>
            </div>
          </div>

          <nav class="sidebar-nav">
            ${navItems.map(item => `
              <button
                type="button"
                class="nav-item ${this.state.activeNav === item.id ? 'active' : ''}"
                onclick="window.JJApp.navigateTo('${item.id}')"
              >
                <span style="display:flex;align-items:center;gap:10px;">
                  <span>${item.icon}</span>
                  <span>${this.esc(item.label)}</span>
                </span>
              </button>
            `).join('')}
          </nav>

          <div class="sidebar-footer">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                <span class="avatar-circle">${this.esc(u.initials)}</span>
                <div style="min-width:0;">
                  <div style="font-weight:700;color:#FFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${this.esc(u.name)}</div>
                  <div style="color:#94A3B8;font-size:0.875rem;">${this.esc(u.role_name)}</div>
                </div>
              </div>
              <button type="button" class="btn btn-sm btn-secondary" onclick="window.JJApp.logout()" title="Sign Out">Logout</button>
            </div>
          </div>
        </aside>

        <!-- MAIN WORKSPACE -->
        <div class="main-area">
          <header class="top-header">
            <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
              <h1 style="font-size:1.2rem;font-weight:800;">
                Welcome, ${this.esc(u.name)} <span style="color:#64748B;font-weight:600;">(${this.esc(u.role_name)})</span>
              </h1>
              <span class="sync-pill ${this.state.realtimeConnected ? '' : 'reconnecting'}">
                ${this.state.realtimeConnected ? '● Online (Realtime Sync)' : '◌ Reconnecting...'}
              </span>
            </div>

            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <input
                type="search"
                class="input-control"
                placeholder="Search tasks, clients, projects..."
                value="${this.esc(this.state.globalSearch)}"
                oninput="window.JJApp.state.globalSearch=this.value;window.JJApp.render();"
              />

              <div style="position:relative;">
                <button
                  type="button"
                  class="btn btn-secondary"
                  onclick="window.JJApp.state.notifOpen=!window.JJApp.state.notifOpen;if(window.JJApp.state.notifOpen)window.JJApp.apiCall('/api/notifications/read-all','POST');window.JJApp.render();"
                >
                  🔔 ${unreadNotifs > 0 ? `<span class="status-pill red">${unreadNotifs}</span>` : ''}
                </button>
                ${this.state.notifOpen ? `
                  <div class="card" style="position:absolute;right:0;top:50px;width:340px;z-index:80;box-shadow:var(--shadow-modal);padding:12px;">
                    <div style="font-weight:800;margin-bottom:8px;">Notifications</div>
                    ${d.notifications.slice(0, 6).map(n => `
                      <div style="padding:8px;border-bottom:1px solid #F1F5F9;">
                        <strong>${this.esc(n.title)}</strong>
                        <div style="color:#475569;">${this.esc(n.message)}</div>
                      </div>
                    `).join('') || `<div style="color:#64748B;">No notifications.</div>`}
                  </div>
                ` : ''}
              </div>

              <button type="button" class="btn btn-primary" onclick="window.JJModals.openTaskModal(0, 'do_now')">+ New Task</button>
              <button type="button" class="btn btn-secondary" onclick="window.JJApp.logout()">Logout</button>
            </div>
          </header>

          <main class="page-content">
            ${contentHtml}
            <footer style="margin-top:32px;padding:18px 24px;background:#FFFFFF;border-top:1px solid #E2E8F0;border-radius:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px;">
              <div style="display:flex;align-items:center;gap:12px;">
                <img src="/jjt-logo.png" alt="JewelJothi Technologies Logo" style="width:36px;height:36px;object-fit:contain;border-radius:8px;" />
                <div>
                  <div style="font-weight:800;font-size:14px;color:#0F172A;letter-spacing:0.6px;line-height:1.1;">JEWELJOTHI</div>
                  <div style="font-size:10px;font-weight:600;color:#64748B;letter-spacing:1.6px;margin-top:2px;">TECHNOLOGIES</div>
                </div>
              </div>
              <div style="text-align:right;">
                <div style="font-size:10px;font-weight:700;color:#94A3B8;letter-spacing:1.5px;text-transform:uppercase;">Developed By</div>
                <div style="font-size:13px;font-weight:700;color:#0F172A;margin-top:2px;">Sarathkumar.K &amp; Vishal R</div>
                <div style="font-size:11px;color:#64748B;margin-top:2px;">&copy; 2026 JewelJothi Technologies.</div>
              </div>
            </footer>
          </main>
        </div>

        <!-- MOBILE BOTTOM TAB BAR -->
        <nav class="mobile-bottom-nav" aria-label="Mobile Navigation">
          ${navItems.map(item => `
            <button
              type="button"
              class="bottom-tab-btn ${this.state.activeNav === item.id ? 'active' : ''}"
              onclick="window.JJApp.navigateTo('${item.id}')"
            >
              <span>${item.icon}</span>
              <span>${this.esc(item.label)}</span>
            </button>
          `).join('')}
        </nav>
      </div>
    `;
  }
};

window.addEventListener('DOMContentLoaded', () => {
  window.JJApp.init();
});
