// JewelJothi Internal CRM — Modals, Eisenhower Task Inspector, Company Detail & Admin Forms

window.JJModals = {
  closeModal() {
    const root = document.getElementById('modal-root');
    if (root) root.innerHTML = '';
  },

  esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  // 1. Dashboard Top Stat Card Filtered List Modal
  openStatCardModal(statKey) {
    const d = window.JJApp.state.data;
    if (!d) return;
    const stats = d.dashboard.stats;
    const cfgMap = {
      activeClients: { title: 'Active Clients', type: 'companies', items: stats.activeClients.items },
      activeProjects: { title: 'Active Projects', type: 'projects', items: stats.activeProjects.items },
      tasksDueToday: { title: 'Tasks Due Today', type: 'tasks', items: stats.tasksDueToday.items },
      overdueTasks: { title: 'Overdue Tasks (Immediate Attention)', type: 'tasks', items: stats.overdueTasks.items },
      completedThisMonth: { title: 'Completed Tasks This Month', type: 'tasks', items: stats.completedThisMonth.items },
      pendingWork: { title: 'All Pending Work', type: 'tasks', items: stats.pendingWork.items }
    };
    const cfg = cfgMap[statKey];
    if (!cfg) return;

    let rowsHtml = '';
    if (cfg.type === 'companies') {
      rowsHtml = cfg.items.map(c => `
        <tr>
          <td><strong>${this.esc(c.name)}</strong><div style="color:#64748B;">${this.esc(c.category)}</div></td>
          <td>${this.esc(c.location)}</td>
          <td>${this.esc(c.package.package_name)}</td>
          <td><strong>${c.work_summary.completed} / ${c.work_summary.target}</strong> (${c.work_summary.overall_pct}%)</td>
          <td><button class="btn btn-sm btn-primary" onclick="window.JJModals.openCompanyDetailModal(${c.id})">Open Company</button></td>
        </tr>
      `).join('');
    } else if (cfg.type === 'projects') {
      rowsHtml = cfg.items.map(p => `
        <tr>
          <td><strong>${this.esc(p.name)}</strong><div style="color:#64748B;">${this.esc(p.company_name)}</div></td>
          <td><span class="status-pill violet">${this.esc(p.service_type)}</span></td>
          <td>${this.esc(p.deadline)}</td>
          <td><strong>${p.delivered_count} / ${p.required_count}</strong> (${p.progress_pct}%)</td>
          <td>${window.JJApp.renderStatusBadge(p.status)}</td>
          <td><button class="btn btn-sm btn-secondary" onclick="window.JJModals.openProjectModal(${p.id})">Update</button></td>
        </tr>
      `).join('');
    } else {
      rowsHtml = cfg.items.map(t => `
        <tr>
          <td><strong>${this.esc(t.title)}</strong><div style="color:#64748B;">${this.esc(t.company_name)}</div></td>
          <td>${this.esc(t.assignee_name)}</td>
          <td>${this.esc(t.due_date)} ${t.is_overdue ? `<span class="status-pill red">⚠ Overdue</span>` : ''}</td>
          <td>${window.JJApp.renderQuadrantBadge(t.quadrant)}</td>
          <td>${window.JJApp.renderStatusBadge(t.status)}</td>
          <td><button class="btn btn-sm btn-secondary" onclick="window.JJModals.openTaskModal(${t.id})">Open Task</button></td>
        </tr>
      `).join('');
    }

    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this)window.JJModals.closeModal()">
        <div class="modal-box" style="max-width:920px;">
          <div class="modal-header">
            <div>
              <div class="card-title">${this.esc(cfg.title)} (${cfg.items.length})</div>
              <div class="card-subtitle">Real database records matching this dashboard metric</div>
            </div>
            <button class="btn btn-sm btn-secondary" onclick="window.JJModals.closeModal()">✕ Close</button>
          </div>
          <div class="modal-body" style="padding:0;">
            <div class="table-scroll">
              <table class="data-table">
                <tbody>
                  ${rowsHtml || `<tr><td style="padding:24px;text-align:center;color:#64748B;">No data yet.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" onclick="window.JJModals.closeModal()">Done</button>
          </div>
        </div>
      </div>
    `;
  },

  // 2. Add / Edit Eisenhower Task Modal (with Comments, @Mentions & Delete Confirmation)
  openTaskModal(taskId = 0, defaultQuadrant = 'do_now') {
    const d = window.JJApp.state.data;
    const task = taskId ? d.tasks.find(t => t.id === taskId) : null;
    const isAdmin = d.currentUser.role_slug === 'admin';
    const canEdit = !task || task.can_edit;

    const compOpts = d.companies.map(c =>
      `<option value="${c.id}" ${task && task.company_id === c.id ? 'selected' : ''}>${this.esc(c.name)}</option>`
    ).join('');
    const projOpts = `<option value="0">— General Company Deliverable —</option>` + d.projects.map(p =>
      `<option value="${p.id}" ${task && task.project_id === p.id ? 'selected' : ''}>${this.esc(p.name)} (${this.esc(p.company_name)})</option>`
    ).join('');
    const userOpts = d.users.filter(u => u.active).map(u =>
      `<option value="${u.id}" ${(task ? task.assignee_id : d.currentUser.id) === u.id ? 'selected' : ''}>${this.esc(u.name)} (${this.esc(u.role_name)})</option>`
    ).join('');

    const quadrants = [
      { id: 'do_now', label: '🔥 Important + Urgent (Do Now)' },
      { id: 'schedule', label: '📅 Important + Not Urgent (Schedule)' },
      { id: 'delegate', label: '🤝 Not Important + Urgent (Delegate)' },
      { id: 'later', label: '🗂 Not Important + Not Urgent (Later)' },
      { id: 'done', label: '✓ Done (Completed)' }
    ];
    const quadOpts = quadrants.map(q =>
      `<option value="${q.id}" ${(task ? task.quadrant : defaultQuadrant) === q.id ? 'selected' : ''}>${q.label}</option>`
    ).join('');

    const commentsHtml = task ? (task.comments || []).map(cm => `
      <div style="padding:10px 12px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;">
        <div style="display:flex;justify-content:space-between;">
          <strong>${this.esc(cm.user_name)}</strong>
          <span style="color:#64748B;">${this.esc(cm.created_at.slice(0, 16).replace('T', ' '))}</span>
        </div>
        <div style="margin-top:4px;color:#1E293B;">${this.esc(cm.body)}</div>
      </div>
    `).join('') : '';

    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this)window.JJModals.closeModal()">
        <div class="modal-box" style="max-width:780px;">
          <div class="modal-header">
            <div>
              <div class="card-title">${task ? `Edit Task: ${this.esc(task.title)}` : '+ Add New Eisenhower Task'}</div>
              <div class="card-subtitle">
                ${canEdit ? 'Changes save immediately and sync in real-time to all team members.' : '🔒 View-Only: Only Admin or the assigned team member can edit this task.'}
              </div>
            </div>
            <button class="btn btn-sm btn-secondary" onclick="window.JJModals.closeModal()">✕ Close</button>
          </div>
          <form onsubmit="window.JJModals.submitTaskForm(event, ${task ? task.id : 0})">
            <div class="modal-body">
              <div class="form-grid">
                <div class="form-field full">
                  <label>Task Title *</label>
                  <input type="text" name="title" class="input-control" value="${this.esc(task?.title || '')}" ${canEdit ? 'required' : 'disabled'} placeholder="e.g. Edit Diwali Antique Choker Reel" />
                </div>
                <div class="form-field">
                  <label>Client Company *</label>
                  <select name="company_id" class="select-control" ${canEdit ? '' : 'disabled'}>${compOpts}</select>
                </div>
                <div class="form-field">
                  <label>Linked Project</label>
                  <select name="project_id" class="select-control" ${canEdit ? '' : 'disabled'}>${projOpts}</select>
                </div>
                <div class="form-field">
                  <label>Eisenhower Priority Quadrant *</label>
                  <select name="quadrant" class="select-control" ${canEdit ? '' : 'disabled'}>${quadOpts}</select>
                </div>
                <div class="form-field">
                  <label>Assignee *</label>
                  <select name="assignee_id" class="select-control" ${canEdit && isAdmin || !task ? '' : 'disabled'}>${userOpts}</select>
                </div>
                <div class="form-field">
                  <label>Due Date *</label>
                  <input type="date" name="due_date" class="input-control" value="${this.esc(task?.due_date || d.serverDate)}" ${canEdit ? 'required' : 'disabled'} />
                </div>
                <div class="form-field">
                  <label>Status</label>
                  <select name="status" class="select-control" ${canEdit ? '' : 'disabled'}>
                    ${['Not Started', 'In Progress', 'Waiting for Client', 'Review', 'Done'].map(s =>
                      `<option value="${s}" ${(task?.status || 'In Progress') === s ? 'selected' : ''}>${s}</option>`
                    ).join('')}
                  </select>
                </div>
                <div class="form-field">
                  <label>Client Approval Status</label>
                  <select name="approval_status" class="select-control" ${canEdit ? '' : 'disabled'}>
                    ${['Pending', 'Approved', 'Revision'].map(a =>
                      `<option value="${a}" ${(task?.approval_status || 'Pending') === a ? 'selected' : ''}>${a} ${task && a === 'Revision' ? `(Revisions: ${task.revision_count})` : ''}</option>`
                    ).join('')}
                  </select>
                </div>
                <div class="form-field">
                  <label>Recurring Schedule</label>
                  <select name="recurring_rule" class="select-control" ${canEdit ? '' : 'disabled'}>
                    ${['None', 'Daily', 'Weekly', 'Monthly'].map(r =>
                      `<option value="${r}" ${(task?.recurring_rule || 'None') === r ? 'selected' : ''}>${r}</option>`
                    ).join('')}
                  </select>
                </div>
                <div class="form-field full">
                  <label>Google Drive / Deliverable Link</label>
                  <input type="url" name="drive_link" class="input-control" value="${this.esc(task?.drive_link || '')}" placeholder="https://drive.google.com/..." ${canEdit ? '' : 'disabled'} />
                </div>
                <div class="form-field full">
                  <label>Description / Brief</label>
                  <input type="text" name="description" class="input-control" value="${this.esc(task?.description || '')}" placeholder="Notes, instructions, or client feedback..." ${canEdit ? '' : 'disabled'} />
                </div>
              </div>

              ${task ? `
                <div style="border-top:1px solid #E2E8F0;padding-top:12px;margin-top:4px;">
                  <label style="font-weight:800;display:block;margin-bottom:8px;">💬 Comments & @Mentions (Type @Name to notify a colleague)</label>
                  <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:10px;max-height:180px;overflow-y:auto;">
                    ${commentsHtml || `<div style="color:#64748B;">No comments yet.</div>`}
                  </div>
                  <div style="display:flex;gap:8px;">
                    <input type="text" id="new-comment-input" class="input-control" style="flex:1;" placeholder="Write a comment... e.g. @Rahul Sundaram please check audio" />
                    <button type="button" class="btn btn-secondary" onclick="window.JJModals.postTaskComment(${task.id})">Post Comment</button>
                  </div>
                </div>
              ` : ''}
            </div>
            <div class="modal-footer" style="justify-content:space-between;">
              <div>
                ${task && canEdit ? `
                  <button type="button" class="btn btn-danger-outline" onclick="window.JJModals.confirmDeleteTask(${task.id})">🗑 Delete Task</button>
                ` : ''}
              </div>
              <div style="display:flex;gap:8px;">
                <button type="button" class="btn btn-secondary" onclick="window.JJModals.closeModal()">Close</button>
                ${canEdit ? `<button type="submit" class="btn btn-primary">${task ? 'Save Changes' : 'Create Task'}</button>` : ''}
              </div>
            </div>
          </form>
        </div>
      </div>
    `;
  },

  async submitTaskForm(e, taskId) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    const url = taskId ? `/api/tasks/${taskId}` : '/api/tasks';
    const method = taskId ? 'PATCH' : 'POST';
    const res = await window.JJApp.apiCall(url, method, body, taskId ? 'Task saved' : 'Task created');
    if (res && res.ok) this.closeModal();
  },

  async postTaskComment(taskId) {
    const input = document.getElementById('new-comment-input');
    if (!input || !input.value.trim()) return;
    const res = await window.JJApp.apiCall(`/api/tasks/${taskId}/comments`, 'POST', { body: input.value.trim() }, 'Comment posted');
    if (res && res.ok) this.openTaskModal(taskId);
  },

  async confirmDeleteTask(taskId) {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this)window.JJModals.closeModal()">
        <div class="modal-box" style="max-width:440px;">
          <div class="modal-header">
            <div class="card-title">Confirm Task Deletion</div>
          </div>
          <div class="modal-body">
            <p>Are you sure you want to permanently delete this task? This action will be recorded in the activity log.</p>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" onclick="window.JJModals.openTaskModal(${taskId})">Cancel</button>
            <button class="btn btn-danger-outline" onclick="window.JJModals.executeDeleteTask(${taskId})">Yes, Delete Task</button>
          </div>
        </div>
      </div>
    `;
  },

  async executeDeleteTask(taskId) {
    const res = await window.JJApp.apiCall(`/api/tasks/${taskId}`, 'DELETE', null, 'Task deleted');
    if (res && res.ok) this.closeModal();
  },

  // 0. Admin Password Verification Modal (Password: JJT)
  openAdminPasswordModal(errorMsg = '') {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this)window.JJModals.closeModal()">
        <div class="modal-box" style="max-width:440px;">
          <div class="modal-header">
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="font-size:1.4rem;">🛡</span>
              <div>
                <div class="card-title">Admin Password Required</div>
                <div class="card-subtitle">Enter the Admin password to open the Admin Panel</div>
              </div>
            </div>
            <button type="button" class="btn btn-sm btn-secondary" onclick="window.JJModals.closeModal()">✕ Close</button>
          </div>
          <form onsubmit="window.JJModals.submitAdminPassword(event)">
            <div class="modal-body">
              ${errorMsg ? `
                <div style="padding:12px 14px;background:#FEF2F2;border:1px solid #FECACA;border-radius:10px;color:#B91C1C;font-weight:700;">
                  ⚠ ${this.esc(errorMsg)}
                </div>
              ` : ''}
              <div class="form-field">
                <label>Admin Password *</label>
                <input
                  type="password"
                  id="admin-password-input"
                  name="password"
                  class="input-control"
                  placeholder="Enter Admin password"
                  autocomplete="off"
                  required
                  autofocus
                />
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" onclick="window.JJModals.closeModal()">Cancel</button>
              <button type="submit" class="btn btn-primary">Unlock Admin</button>
            </div>
          </form>
        </div>
      </div>
    `;
    setTimeout(() => {
      const inp = document.getElementById('admin-password-input');
      if (inp) inp.focus();
    }, 30);
  },

  async submitAdminPassword(e) {
    e.preventDefault();
    const inp = document.getElementById('admin-password-input');
    const pwd = (inp?.value || '').trim();
    try {
      const res = await fetch('/api/admin/verify-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${window.JJApp.state.token}`
        },
        body: JSON.stringify({ password: pwd })
      });
      if (res.ok && pwd === 'JJT') {
        this.closeModal();
        window.JJApp.state.adminUnlocked = true;
        window.JJApp.state.activeNav = 'admin';
        window.JJApp.render();
        window.JJApp.showToast('Admin unlocked', 'success');
      } else {
        window.JJApp.showToast('Incorrect password', 'error');
        this.openAdminPasswordModal('Incorrect password');
      }
    } catch {
      if (pwd === 'JJT') {
        this.closeModal();
        window.JJApp.state.adminUnlocked = true;
        window.JJApp.state.activeNav = 'admin';
        window.JJApp.render();
      } else {
        window.JJApp.showToast('Incorrect password', 'error');
        this.openAdminPasswordModal('Incorrect password');
      }
    }
  },

  // 3. Company Detail Modal (Package vs Completed, Projects, Tasks, Daily Posting Checklist & Auto-Reminder)
  openCompanyDetailModal(companyId) {
    const d = window.JJApp.state.data;
    const comp = d.companies.find(c => c.id === companyId);
    if (!comp) return;
    const isAdmin = d.currentUser.role_slug === 'admin';
    const compProjects = d.projects.filter(p => p.company_id === companyId);
    const compTasks = d.tasks.filter(t => t.company_id === companyId);
    const compPosts = d.dailyPosts.filter(dp => dp.company_id === companyId);

    const reminderMsg = `Hello ${comp.name} team, gentle reminder from JewelJothi Technologies: we are currently waiting on "${comp.waiting_on_client || 'pending brand assets / approval'}" to proceed with your scheduled deliverables. Please share at your earliest convenience!`;

    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this)window.JJModals.closeModal()">
        <div class="modal-box" style="max-width:1000px;">
          <div class="modal-header">
            <div style="display:flex;align-items:center;gap:12px;">
              ${window.JJApp.renderCompanyLogoThumb(comp, 44)}
              <div>
                <div class="card-title">${this.esc(comp.name)}</div>
                <div class="card-subtitle">
                  ${comp.category || comp.location
                    ? `${this.esc(comp.category || 'Client')} ${comp.location ? `• ${this.esc(comp.location)}` : ''} • Status: <strong>${this.esc(comp.status)}</strong>`
                    : `Status: <strong>${this.esc(comp.status)}</strong>`
                  }
                </div>
              </div>
            </div>
            <div style="display:flex;gap:8px;">
              <button class="btn btn-sm btn-primary" onclick="window.JJModals.openEditCompanyModal(${comp.id})">✏ Edit Company & Package</button>
              <button class="btn btn-sm btn-secondary" onclick="window.JJModals.closeModal()">✕ Close</button>
            </div>
          </div>
          <div class="modal-body">
            ${comp.contact_person || comp.phone || comp.email ? `
              <!-- Admin-Only Contact & Credentials Box -->
              <div style="padding:12px 14px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;">
                <div><strong>Contact Person:</strong> ${this.esc(comp.contact_person || '—')}</div>
                <div><strong>Phone:</strong> ${this.esc(comp.phone || '—')}</div>
                <div><strong>Email:</strong> ${this.esc(comp.email || '—')}</div>
                ${comp.credentials ? `<div><strong>Credentials:</strong> <span style="font-family:monospace;">${this.esc(comp.credentials)}</span></div>` : ''}
              </div>
            ` : ''}

            <!-- Auto-Reminder Box when waiting on client -->
            ${comp.waiting_on_client ? `
              <div style="padding:12px 14px;background:#FFFBEB;border:1px solid #FDE68A;border-radius:12px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
                <div>
                  <strong style="color:#92400E;">⏳ Waiting on Client Input:</strong>
                  <div style="color:#78350F;">${this.esc(comp.waiting_on_client)}</div>
                </div>
                <button type="button" class="btn btn-sm btn-secondary" onclick="navigator.clipboard.writeText('${this.esc(reminderMsg)}');window.JJApp.showToast('WhatsApp reminder copied to clipboard!','success')">
                  📲 Copy WhatsApp Reminder Text
                </button>
              </div>
            ` : ''}

            <!-- Package vs Completed Per Item -->
            <div>
              <h3 style="font-weight:800;margin-bottom:8px;">📦 Monthly Package vs Completed ${comp.package.package_name ? `(${this.esc(comp.package.package_name)})` : ''}</h3>
              ${comp.package.items.length > 0 ? `
                <div class="table-scroll">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>Deliverable Item</th>
                        <th>Progress (Completed of Target)</th>
                        <th>Visual Bar</th>
                        <th>Client Approval Status</th>
                        <th>Update Completed</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${comp.package.items.map(it => `
                        <tr>
                          <td><strong>${this.esc(it.label)}</strong></td>
                          <td><strong>${it.completed_count} of ${it.target_count}</strong> (${it.pct}%)</td>
                          <td style="min-width:140px;">
                            <div class="progress-track"><div class="progress-fill ${it.pct >= 100 ? 'green' : ''}" style="width:${Math.min(100, it.pct)}%;"></div></div>
                          </td>
                          <td>
                            <span class="status-pill ${it.approval_status === 'Approved' ? 'green' : it.approval_status === 'Revision' ? 'red' : 'yellow'}">
                              ${this.esc(it.approval_status)} ${it.revision_count > 0 ? `(Rev ${it.revision_count})` : ''}
                            </span>
                          </td>
                          <td>
                            <div style="display:flex;gap:6px;align-items:center;">
                              <button class="btn btn-sm btn-secondary" title="Mark +1 deliverable completed" onclick="window.JJModals.updatePkgItem(${it.id}, ${Math.min(it.target_count, it.completed_count + 1)}, ${comp.id})">+1 Done</button>
                              <button class="btn btn-sm btn-danger-outline" style="min-height:36px;padding:4px 8px;font-weight:700;" title="Undo (-1 completed)" ${it.completed_count <= 0 ? 'disabled style="opacity:0.4;cursor:not-allowed;min-height:36px;padding:4px 8px;"' : ''} onclick="if(${it.completed_count}>0)window.JJModals.updatePkgItem(${it.id}, ${Math.max(0, it.completed_count - 1)}, ${comp.id})">↶ Undo</button>
                              <select class="select-control" style="min-height:36px;padding:4px 8px;" onchange="window.JJModals.updatePkgApproval(${it.id}, this.value, ${comp.id})">
                                ${['Pending', 'Approved', 'Revision'].map(st => `<option value="${st}" ${it.approval_status === st ? 'selected' : ''}>${st}</option>`).join('')}
                              </select>
                            </div>
                          </td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              ` : `<div style="color:#64748B;">No monthly package targets set yet. Click "Edit Company & Package" above to set targets.</div>`}
            </div>

            <!-- Company Projects & Tasks Summary -->
            <div class="two-col-grid">
              <div>
                <h4 style="font-weight:800;margin-bottom:6px;">Projects (${compProjects.length})</h4>
                ${compProjects.map(p => `
                  <div style="padding:8px 10px;border:1px solid #E2E8F0;border-radius:8px;margin-bottom:6px;">
                    <strong>${this.esc(p.name)}</strong> — ${p.delivered_count}/${p.required_count} (${p.progress_pct}%) • ${this.esc(p.status)}
                  </div>
                `).join('') || `<div style="color:#64748B;">No projects yet.</div>`}
              </div>
              <div>
                <h4 style="font-weight:800;margin-bottom:6px;">Tasks (${compTasks.length})</h4>
                ${compTasks.map(t => `
                  <div style="padding:8px 10px;border:1px solid #E2E8F0;border-radius:8px;margin-bottom:6px;">
                    <strong>${this.esc(t.title)}</strong> — ${this.esc(t.assignee_name)} • ${this.esc(t.status)}
                  </div>
                `).join('') || `<div style="color:#64748B;">No tasks yet.</div>`}
              </div>
            </div>
          </div>
          <div class="modal-footer" style="justify-content:space-between;">
            <div>
              <button class="btn btn-danger-outline" onclick="window.JJModals.openDeleteCompanyPasswordModal(${comp.id})">🗑 Delete Company (Confirm Password)</button>
            </div>
            <button class="btn btn-primary" onclick="window.JJModals.closeModal()">Done</button>
          </div>
        </div>
      </div>
    `;
  },

  openEditCompanyModal(companyId) {
    const d = window.JJApp.state.data;
    const comp = d.companies.find(c => c.id === companyId);
    if (!comp) return;
    const getTarget = type => comp.package.items.find(i => i.item_type === type)?.target_count || 0;
    const userOpts = selectedId => `<option value="">Unassigned</option>` + d.users.filter(u => u.active).map(u =>
      `<option value="${u.id}" ${u.id === selectedId ? 'selected' : ''}>${this.esc(u.name)} (${this.esc(u.role_name)})</option>`
    ).join('');

    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this)window.JJModals.closeModal()">
        <div class="modal-box" style="max-width:820px;">
          <div class="modal-header">
            <div style="display:flex;align-items:center;gap:12px;">
              ${window.JJApp.renderCompanyLogoThumb(comp, 40)}
              <div>
                <div class="card-title">Edit ${this.esc(comp.name)}</div>
                <div class="card-subtitle">Update company details, assigned team, and monthly deliverable package targets</div>
              </div>
            </div>
            <button class="btn btn-sm btn-secondary" onclick="window.JJModals.openCompanyDetailModal(${comp.id})">← Back</button>
          </div>
          <form onsubmit="window.JJModals.submitEditCompany(event, ${comp.id})">
            <div class="modal-body">
              <div class="form-grid">
                <div class="form-field">
                  <label>Client / Business Name *</label>
                  <input type="text" name="name" class="input-control" value="${this.esc(comp.name)}" required />
                </div>
                <div class="form-field">
                  <label>Update Logo (Optional)</label>
                  <input type="file" accept="image/*" class="input-control" style="padding:6px;" onchange="window.JJModals.handleLogoFileSelect(event)" />
                  <input type="hidden" name="logo_url" id="new-company-logo-url" value="${this.esc(comp.logo_url || '')}" />
                </div>
                <div class="form-field">
                  <label>Business Category</label>
                  <input type="text" name="category" class="input-control" value="${this.esc(comp.category || '')}" placeholder="e.g. Jewellery Showroom" />
                </div>
                <div class="form-field">
                  <label>Contact Person</label>
                  <input type="text" name="contact_person" class="input-control" value="${this.esc(comp.contact_person === '🔒 Admin Only' ? '' : (comp.contact_person || ''))}" />
                </div>
                <div class="form-field">
                  <label>Phone Number</label>
                  <input type="text" name="phone" class="input-control" value="${this.esc(comp.phone === '🔒 Admin Only' ? '' : (comp.phone || ''))}" />
                </div>
                <div class="form-field">
                  <label>Email</label>
                  <input type="email" name="email" class="input-control" value="${this.esc(comp.email === '🔒 Admin Only' ? '' : (comp.email || ''))}" />
                </div>
                <div class="form-field">
                  <label>Location & Status</label>
                  <div style="display:flex;gap:8px;">
                    <input type="text" name="location" class="input-control" value="${this.esc(comp.location || '')}" placeholder="City / Location" />
                    <select name="status" class="select-control">
                      ${['Active', 'Lead', 'Paused', 'Completed'].map(s => `<option value="${s}" ${comp.status === s ? 'selected' : ''}>${s}</option>`).join('')}
                    </select>
                  </div>
                </div>
                <div class="form-field"><label>Video Editor</label><select name="video_editor_id" class="select-control">${userOpts(comp.video_editor_id)}</select></div>
                <div class="form-field"><label>Script Writer</label><select name="script_writer_id" class="select-control">${userOpts(comp.script_writer_id)}</select></div>
                <div class="form-field"><label>Web Developer</label><select name="web_developer_id" class="select-control">${userOpts(comp.web_developer_id)}</select></div>
                <div class="form-field"><label>Digital Marketer</label><select name="digital_marketer_id" class="select-control">${userOpts(comp.digital_marketer_id)}</select></div>
                <div class="form-field"><label>Video Generator</label><select name="video_generator_id" class="select-control">${userOpts(comp.video_generator_id)}</select></div>
                <div class="form-field"><label>Client Relationship Handler</label><select name="crh_id" class="select-control">${userOpts(comp.crh_id)}</select></div>

                <div class="form-field full" style="border-top:1px solid #E2E8F0;padding-top:10px;">
                  <label style="color:#5B21B6;">📦 Monthly Package Targets</label>
                </div>
                <div class="form-field">
                  <label>Package Name</label>
                  <input type="text" name="package_name" class="input-control" value="${this.esc(comp.package.package_name === 'Custom Package' ? '' : (comp.package.package_name || ''))}" placeholder="e.g. Monthly Retainer" />
                </div>
                <div class="form-field">
                  <label>Reels / Videos / Posters Targets</label>
                  <div style="display:flex;gap:6px;">
                    <input type="number" name="target_reels" class="input-control" value="${getTarget('reels')}" min="0" title="Reels" placeholder="Reels" />
                    <input type="number" name="target_videos" class="input-control" value="${getTarget('videos')}" min="0" title="Videos" placeholder="Videos" />
                    <input type="number" name="target_posters" class="input-control" value="${getTarget('posters')}" min="0" title="Posters" placeholder="Posters" />
                  </div>
                </div>
                <div class="form-field full">
                  <label>Posts / Website Pages / SEO / Ads Targets</label>
                  <div style="display:flex;gap:6px;">
                    <input type="number" name="target_posts" class="input-control" value="${getTarget('posts')}" min="0" title="Social Posts" placeholder="Posts" />
                    <input type="number" name="target_website" class="input-control" value="${getTarget('website_pages')}" min="0" title="Website Pages" placeholder="Web Pages" />
                    <input type="number" name="target_seo" class="input-control" value="${getTarget('seo_tasks')}" min="0" title="SEO Tasks" placeholder="SEO" />
                    <input type="number" name="target_ads" class="input-control" value="${getTarget('ads')}" min="0" title="Ads" placeholder="Ads" />
                  </div>
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" onclick="window.JJModals.openCompanyDetailModal(${comp.id})">Cancel</button>
              <button type="submit" class="btn btn-primary">Save Changes</button>
            </div>
          </form>
        </div>
      </div>
    `;
  },

  async submitEditCompany(e, compId) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    const res = await window.JJApp.apiCall(`/api/companies/${compId}`, 'PATCH', body, 'Company updated');
    if (res && res.ok) this.openCompanyDetailModal(compId);
  },

  async updatePkgItem(itemId, completedCount, compId) {
    await window.JJApp.apiCall(`/api/package-items/${itemId}`, 'PATCH', { completed_count: completedCount }, 'Package count updated');
    this.openCompanyDetailModal(compId);
  },

  async updatePkgApproval(itemId, approvalStatus, compId) {
    await window.JJApp.apiCall(`/api/package-items/${itemId}`, 'PATCH', { approval_status: approvalStatus }, 'Approval status updated');
    this.openCompanyDetailModal(compId);
  },

  async markPostDone(postId, compId) {
    const link = document.getElementById(`proof-post-${postId}`)?.value || '';
    const res = await window.JJApp.apiCall(`/api/daily-posts/${postId}`, 'PATCH', { status: 'Posted', live_link: link }, 'Post verified & marked live');
    if (res && res.ok) this.openCompanyDetailModal(compId);
  },

  openDeleteCompanyPasswordModal(compId, errorMsg = '') {
    const d = window.JJApp.state.data;
    const comp = d.companies.find(c => c.id === compId);
    if (!comp) return;

    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this)window.JJModals.closeModal()">
        <div class="modal-box" style="max-width:460px;">
          <div class="modal-header">
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="font-size:1.4rem;">🗑</span>
              <div>
                <div class="card-title">Delete Company (Admin Only)</div>
                <div class="card-subtitle">Confirm Admin password to permanently delete <strong>${this.esc(comp.name)}</strong></div>
              </div>
            </div>
            <button type="button" class="btn btn-sm btn-secondary" onclick="window.JJModals.closeModal()">✕ Close</button>
          </div>
          <form onsubmit="window.JJModals.submitDeleteCompanyPassword(event, ${comp.id})">
            <div class="modal-body">
              ${errorMsg ? `
                <div style="padding:12px 14px;background:#FEF2F2;border:1px solid #FECACA;border-radius:10px;color:#B91C1C;font-weight:700;">
                  ⚠ ${this.esc(errorMsg)}
                </div>
              ` : ''}
              <p style="color:#475569;margin:0;">
                Deleting <strong>${this.esc(comp.name)}</strong> will permanently remove its company profile, monthly packages, projects, and tasks.
              </p>
              <div class="form-field" style="margin-top:8px;">
                <label>🔒 Confirm Admin Password *</label>
                <input
                  type="password"
                  id="delete-company-pwd-input"
                  name="admin_password"
                  class="input-control"
                  placeholder="Enter Admin password to confirm deletion"
                  autocomplete="off"
                  required
                  autofocus
                />
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" onclick="window.JJModals.closeModal()">Cancel</button>
              <button type="submit" class="btn btn-danger-outline" style="background:#DC2626;color:#FFF;border-color:#DC2626;">Confirm & Delete Company</button>
            </div>
          </form>
        </div>
      </div>
    `;
    setTimeout(() => {
      const inp = document.getElementById('delete-company-pwd-input');
      if (inp) inp.focus();
    }, 30);
  },

  async submitDeleteCompanyPassword(e, compId) {
    e.preventDefault();
    const pwd = (document.getElementById('delete-company-pwd-input')?.value || '').trim();
    const res = await window.JJApp.apiCall(`/api/companies/${compId}`, 'DELETE', { admin_password: pwd }, 'Company deleted');
    if (res && res.ok) {
      this.closeModal();
    } else {
      this.openDeleteCompanyPasswordModal(compId, 'Incorrect Admin password. Please try again.');
    }
  },

  openDeleteEmployeePasswordModal(userId, errorMsg = '') {
    const d = window.JJApp.state.data;
    const emp = d.users.find(u => u.id === userId);
    if (!emp) return;

    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this)window.JJModals.closeModal()">
        <div class="modal-box" style="max-width:460px;">
          <div class="modal-header">
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="font-size:1.4rem;">👤</span>
              <div>
                <div class="card-title">Delete Employee (Admin Only)</div>
                <div class="card-subtitle">Confirm Admin password to remove <strong>${this.esc(emp.name)}</strong></div>
              </div>
            </div>
            <button type="button" class="btn btn-sm btn-secondary" onclick="window.JJModals.closeModal()">✕ Close</button>
          </div>
          <form onsubmit="window.JJModals.submitDeleteEmployeePassword(event, ${emp.id})">
            <div class="modal-body">
              ${errorMsg ? `
                <div style="padding:12px 14px;background:#FEF2F2;border:1px solid #FECACA;border-radius:10px;color:#B91C1C;font-weight:700;">
                  ⚠ ${this.esc(errorMsg)}
                </div>
              ` : ''}
              <p style="color:#475569;margin:0;">
                Deleting <strong>${this.esc(emp.name)}</strong> (${this.esc(emp.country_code)} ${this.esc(emp.mobile)}) will permanently revoke their login access and unassign them from companies.
              </p>
              <div class="form-field" style="margin-top:8px;">
                <label>🔒 Confirm Admin Password *</label>
                <input
                  type="password"
                  id="delete-employee-pwd-input"
                  name="admin_password"
                  class="input-control"
                  placeholder="Enter Admin password to confirm deletion"
                  autocomplete="off"
                  required
                  autofocus
                />
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" onclick="window.JJModals.closeModal()">Cancel</button>
              <button type="submit" class="btn btn-danger-outline" style="background:#DC2626;color:#FFF;border-color:#DC2626;">Confirm & Delete Employee</button>
            </div>
          </form>
        </div>
      </div>
    `;
    setTimeout(() => {
      const inp = document.getElementById('delete-employee-pwd-input');
      if (inp) inp.focus();
    }, 30);
  },

  async submitDeleteEmployeePassword(e, userId) {
    e.preventDefault();
    const pwd = (document.getElementById('delete-employee-pwd-input')?.value || '').trim();
    const res = await window.JJApp.apiCall(`/api/admin/users/${userId}`, 'DELETE', { admin_password: pwd }, 'Employee deleted');
    if (res && res.ok) {
      this.closeModal();
    } else {
      this.openDeleteEmployeePasswordModal(userId, 'Incorrect Admin password. Please try again.');
    }
  },

  // Modal displaying newly generated or reset temporary password for Admin to share
  openPasswordGeneratedModal(name, mobile, tempPassword, title = 'Employee Password Generated') {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this)window.JJModals.closeModal()">
        <div class="modal-box" style="max-width:480px;">
          <div class="modal-header">
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="font-size:1.5rem;">🔑</span>
              <div>
                <div class="card-title">${this.esc(title)}</div>
                <div class="card-subtitle">Share this temporary password securely with the employee</div>
              </div>
            </div>
            <button type="button" class="btn btn-sm btn-secondary" onclick="window.JJModals.closeModal()">✕ Close</button>
          </div>
          <div class="modal-body">
            <div style="padding:14px;background:#FAF5FF;border:1px solid #DDD6FE;border-radius:12px;margin-bottom:14px;">
              <div style="color:#4C1D95;font-weight:700;font-size:0.95rem;margin-bottom:4px;">👤 ${this.esc(name)}</div>
              <div style="color:#6D28D9;font-weight:600;font-size:0.9rem;">📱 Mobile: ${this.esc(mobile)}</div>
            </div>

            <div class="form-field">
              <label style="font-weight:700;color:#1E293B;">Generated Password:</label>
              <div style="display:flex;gap:8px;align-items:center;">
                <input
                  type="text"
                  id="generated-temp-pwd-input"
                  class="input-control"
                  style="font-family:monospace;font-size:1.25rem;font-weight:800;color:#7C3AED;background:#F8FAFC;letter-spacing:1px;"
                  value="${this.esc(tempPassword)}"
                  readonly
                />
                <button
                  type="button"
                  class="btn btn-primary"
                  style="min-width:90px;"
                  onclick="navigator.clipboard.writeText('${this.esc(tempPassword)}');window.JJApp.showToast('Password copied to clipboard!', 'success');"
                >
                  📋 Copy
                </button>
              </div>
            </div>

            <div style="margin-top:14px;padding:10px 12px;background:#F1F5F9;border-radius:8px;color:#475569;font-size:0.85rem;line-height:1.4;">
              💡 <strong>Instructions:</strong> The employee can now sign in using their registered mobile number (<code>${this.esc(mobile)}</code>) and this password. On their first login, they will be prompted to set their permanent password.
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-primary" onclick="window.JJModals.closeModal()">Done & Close</button>
          </div>
        </div>
      </div>
    `;
  },

  // Admin Modal to Reset an Employee Password
  openResetEmployeePasswordModal(userId, errorMsg = '') {
    const d = window.JJApp.state.data;
    const emp = d?.users?.find(u => u.id === userId);
    if (!emp) return;

    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this)window.JJModals.closeModal()">
        <div class="modal-box" style="max-width:480px;">
          <div class="modal-header">
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="font-size:1.4rem;">🔑</span>
              <div>
                <div class="card-title">Reset Employee Password</div>
                <div class="card-subtitle">Set a new password or auto-generate one for <strong>${this.esc(emp.name)}</strong></div>
              </div>
            </div>
            <button type="button" class="btn btn-sm btn-secondary" onclick="window.JJModals.closeModal()">✕ Close</button>
          </div>
          <form onsubmit="window.JJModals.submitResetEmployeePassword(event, ${emp.id})">
            <div class="modal-body">
              ${errorMsg ? `
                <div style="padding:12px 14px;background:#FEF2F2;border:1px solid #FECACA;border-radius:10px;color:#B91C1C;font-weight:700;">
                  ⚠ ${this.esc(errorMsg)}
                </div>
              ` : ''}

              <div style="padding:10px 12px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;margin-bottom:12px;">
                <strong>Employee:</strong> ${this.esc(emp.name)} (${this.esc(emp.role_name)})<br/>
                <strong>Mobile:</strong> ${this.esc(emp.country_code)} ${this.esc(emp.mobile)}
              </div>

              <div class="form-field">
                <label>Custom New Password (leave empty to auto-generate)</label>
                <input
                  type="text"
                  name="new_password"
                  class="input-control"
                  placeholder="e.g. JJT@Secret2026 (Optional)"
                />
              </div>

              <div class="form-field" style="margin-top:10px;">
                <label>🔒 Confirm Admin Password *</label>
                <input
                  type="password"
                  name="admin_password"
                  class="input-control"
                  placeholder="Enter Admin password to confirm"
                  autocomplete="off"
                  required
                />
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" onclick="window.JJModals.closeModal()">Cancel</button>
              <button type="submit" class="btn btn-primary">Generate / Reset Password</button>
            </div>
          </form>
        </div>
      </div>
    `;
  },

  async submitResetEmployeePassword(e, userId) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    const res = await window.JJApp.apiCall(`/api/admin/users/${userId}/reset-password`, 'POST', body);
    if (res && res.ok) {
      this.closeModal();
      this.openPasswordGeneratedModal(res.name, res.mobile, res.tempPassword, 'Password Reset Successfully');
    } else {
      this.openResetEmployeePasswordModal(userId, 'Incorrect Admin password or reset failed.');
    }
  },

  // Modal prompting employee on first login to change temporary password
  openFirstTimePasswordChangeModal() {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box" style="max-width:440px;">
          <div class="modal-header">
            <div>
              <div class="card-title">🔐 Set Your Permanent Password</div>
              <div class="card-subtitle">You are logged in with a temporary password. Please set your permanent password to continue.</div>
            </div>
          </div>
          <form onsubmit="window.JJModals.submitFirstTimePasswordChange(event)">
            <div class="modal-body">
              <div id="first-time-pwd-err" style="display:none;padding:10px 12px;background:#FEF2F2;border:1px solid #FECACA;border-radius:8px;color:#B91C1C;font-weight:700;margin-bottom:12px;"></div>

              <div class="form-field">
                <label style="font-weight:700;">New Permanent Password *</label>
                <input
                  type="password"
                  id="new-permanent-pwd"
                  name="new_password"
                  class="input-control"
                  placeholder="At least 6 characters"
                  minlength="6"
                  required
                />
              </div>

              <div class="form-field" style="margin-top:10px;">
                <label style="font-weight:700;">Confirm New Password *</label>
                <input
                  type="password"
                  id="confirm-permanent-pwd"
                  class="input-control"
                  placeholder="Re-enter your new password"
                  minlength="6"
                  required
                />
              </div>
            </div>
            <div class="modal-footer" style="justify-content:flex-end;">
              <button type="submit" class="btn btn-primary" style="width:100%;">Save Permanent Password</button>
            </div>
          </form>
        </div>
      </div>
    `;
  },

  async submitFirstTimePasswordChange(e) {
    e.preventDefault();
    const p1 = document.getElementById('new-permanent-pwd')?.value || '';
    const p2 = document.getElementById('confirm-permanent-pwd')?.value || '';
    const errBox = document.getElementById('first-time-pwd-err');

    if (p1.length < 6) {
      if (errBox) {
        errBox.textContent = 'Password must be at least 6 characters long.';
        errBox.style.display = 'block';
      }
      return;
    }
    if (p1 !== p2) {
      if (errBox) {
        errBox.textContent = 'Passwords do not match. Please verify.';
        errBox.style.display = 'block';
      }
      return;
    }

    const res = await window.JJApp.apiCall('/api/auth/change-password', 'POST', { new_password: p1 }, 'Password updated successfully');
    if (res && res.ok) {
      this.closeModal();
    }
  },

  // Modal for Forgot Password / Request Admin Reset
  openForgotPasswordModal() {
    const root = document.getElementById('modal-root');
    const mobile = window.JJApp.state.mobileInput || '';
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this)window.JJModals.closeModal()">
        <div class="modal-box" style="max-width:440px;">
          <div class="modal-header">
            <div>
              <div class="card-title">🔑 Forgot Password?</div>
              <div class="card-subtitle">Contact Admin to reset your password</div>
            </div>
            <button type="button" class="btn btn-sm btn-secondary" onclick="window.JJModals.closeModal()">✕ Close</button>
          </div>
          <form onsubmit="window.JJModals.submitForgotPassword(event)">
            <div class="modal-body">
              <p style="color:#475569;margin-bottom:14px;line-height:1.5;">
                For agency security, OTP logins have been replaced with individual passwords. If you forgot your password, enter your registered mobile number below to alert the Admin, or ask the Admin directly to reset it in the Admin Dashboard.
              </p>
              <div class="form-field">
                <label style="font-weight:700;">Registered 10-Digit Mobile Number *</label>
                <input
                  type="tel"
                  id="forgot-mobile-input"
                  name="mobile"
                  class="input-control"
                  placeholder="Enter your 10-digit mobile"
                  value="${this.esc(mobile)}"
                  maxlength="10"
                  required
                />
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" onclick="window.JJModals.closeModal()">Cancel</button>
              <button type="submit" class="btn btn-primary">Send Reset Request</button>
            </div>
          </form>
        </div>
      </div>
    `;
  },

  async submitForgotPassword(e) {
    e.preventDefault();
    const mobile = (document.getElementById('forgot-mobile-input')?.value || '').trim();
    if (!mobile) return;
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile })
      });
      const json = await res.json();
      this.closeModal();
      window.JJApp.state.loginSuccessMsg = json.message || 'Password reset requested. Please contact Admin.';
      window.JJApp.render();
    } catch {
      this.closeModal();
      window.JJApp.state.loginSuccessMsg = 'Please contact the Admin to reset your password.';
      window.JJApp.render();
    }
  },

  // 4. Create New Company & Custom Monthly Package Modal (Password Confirmation)
  openNewCompanyModal() {
    const d = window.JJApp.state.data;
    const userOpts = () => `<option value="">Unassigned</option>` + d.users.filter(u => u.active).map(u =>
      `<option value="${u.id}">${this.esc(u.name)} (${this.esc(u.role_name)})</option>`
    ).join('');

    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this)window.JJModals.closeModal()">
        <div class="modal-box" style="max-width:820px;">
          <div class="modal-header">
            <div>
              <div class="card-title">+ Add New Client Company & Custom Package (Admin Only)</div>
              <div class="card-subtitle">Configure client profile, service owners, monthly deliverable targets, and confirm with Admin password</div>
            </div>
            <button class="btn btn-sm btn-secondary" onclick="window.JJModals.closeModal()">✕ Close</button>
          </div>
          <form onsubmit="window.JJModals.submitNewCompany(event)">
            <div class="modal-body">
              <div class="form-grid">
                <div class="form-field">
                  <label>Client / Business Name *</label>
                  <input type="text" name="name" class="input-control" required placeholder="Enter company name" />
                </div>
                <div class="form-field">
                  <label>Client Logo Upload</label>
                  <div style="display:flex;gap:6px;align-items:center;">
                    <input type="file" accept="image/*" class="input-control" style="padding:6px;" onchange="window.JJModals.handleLogoFileSelect(event)" />
                    <input type="hidden" name="logo_url" id="new-company-logo-url" value="" />
                  </div>
                </div>
                <div class="form-field">
                  <label>Business Category</label>
                  <input type="text" name="category" class="input-control" placeholder="Category (optional)" />
                </div>
                <div class="form-field">
                  <label>Contact Person (Admin-Only)</label>
                  <input type="text" name="contact_person" class="input-control" placeholder="Contact name" />
                </div>
                <div class="form-field">
                  <label>Phone Number (Admin-Only)</label>
                  <input type="text" name="phone" class="input-control" placeholder="Phone number" />
                </div>
                <div class="form-field">
                  <label>Email (Admin-Only)</label>
                  <input type="email" name="email" class="input-control" placeholder="Email address" />
                </div>
                <div class="form-field">
                  <label>Location & Status</label>
                  <div style="display:flex;gap:8px;">
                    <input type="text" name="location" class="input-control" placeholder="Location" />
                    <select name="status" class="select-control">
                      <option value="Active">Active</option>
                      <option value="Lead">Lead</option>
                      <option value="Paused">Paused</option>
                      <option value="Completed">Completed</option>
                    </select>
                  </div>
                </div>

                <!-- Assigned Team (One Owner Per Service) -->
                <div class="form-field"><label>Video Editor</label><select name="video_editor_id" class="select-control">${userOpts()}</select></div>
                <div class="form-field"><label>Script Writer</label><select name="script_writer_id" class="select-control">${userOpts()}</select></div>
                <div class="form-field"><label>Web Developer</label><select name="web_developer_id" class="select-control">${userOpts()}</select></div>
                <div class="form-field"><label>Digital Marketer</label><select name="digital_marketer_id" class="select-control">${userOpts()}</select></div>
                <div class="form-field"><label>Video Generator</label><select name="video_generator_id" class="select-control">${userOpts()}</select></div>
                <div class="form-field"><label>Client Relationship Handler</label><select name="crh_id" class="select-control">${userOpts()}</select></div>

                <!-- Custom Monthly Package Targets -->
                <div class="form-field full" style="border-top:1px solid #E2E8F0;padding-top:10px;">
                  <label style="color:#5B21B6;">📦 Custom Monthly Package Targets (Set per client, no fixed template)</label>
                </div>
                <div class="form-field">
                  <label>Package Name</label>
                  <input type="text" name="package_name" class="input-control" placeholder="Package name (optional)" />
                </div>
                <div class="form-field">
                  <label>Reels / Videos / Posters Targets</label>
                  <div style="display:flex;gap:6px;">
                    <input type="number" name="target_reels" class="input-control" value="0" min="0" title="Reels" placeholder="Reels" />
                    <input type="number" name="target_videos" class="input-control" value="0" min="0" title="Videos" placeholder="Videos" />
                    <input type="number" name="target_posters" class="input-control" value="0" min="0" title="Posters" placeholder="Posters" />
                  </div>
                </div>
                <div class="form-field">
                  <label>Posts / Website Pages / SEO / Ads Targets</label>
                  <div style="display:flex;gap:6px;">
                    <input type="number" name="target_posts" class="input-control" value="0" min="0" title="Social Posts" />
                    <input type="number" name="target_website" class="input-control" value="0" min="0" title="Website Pages" />
                    <input type="number" name="target_seo" class="input-control" value="0" min="0" title="SEO Tasks" />
                    <input type="number" name="target_ads" class="input-control" value="0" min="0" title="Ads" />
                  </div>
                </div>
                <div class="form-field">
                  <label>Custom "Other" Deliverable (Label & Count)</label>
                  <div style="display:flex;gap:6px;">
                    <input type="text" name="custom_other_label" class="input-control" placeholder="Custom label" />
                    <input type="number" name="target_other" class="input-control" value="0" min="0" style="width:90px;" />
                  </div>
                </div>

                <!-- Admin Password Confirmation Box -->
                <div class="form-field full" style="margin-top:8px;padding:12px 14px;background:#FAF5FF;border:1px solid #DDD6FE;border-radius:10px;">
                  <label style="color:#5B21B6;font-weight:800;">🔒 Confirm Admin Password to Add Company *</label>
                  <input
                    type="password"
                    name="admin_password"
                    class="input-control"
                    placeholder="Enter Admin password to confirm adding this company"
                    autocomplete="off"
                    required
                    style="margin-top:6px;"
                  />
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" onclick="window.JJModals.closeModal()">Cancel</button>
              <button type="submit" class="btn btn-primary">Confirm Password & Create Company</button>
            </div>
          </form>
        </div>
      </div>
    `;
  },

  handleLogoFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const hidden = document.getElementById('new-company-logo-url');
      if (hidden) hidden.value = reader.result || '';
    };
    reader.readAsDataURL(file);
  },

  async submitNewCompany(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    const res = await window.JJApp.apiCall('/api/companies', 'POST', body, 'Company & custom package created');
    if (res && res.ok) this.closeModal();
  },

  // 5. Add / Update Project Modal
  openProjectModal(projId = 0) {
    const d = window.JJApp.state.data;
    const proj = projId ? d.projects.find(p => p.id === projId) : null;
    const isAdmin = d.currentUser.role_slug === 'admin';

    const compOpts = d.companies.map(c =>
      `<option value="${c.id}" ${proj && proj.company_id === c.id ? 'selected' : ''}>${this.esc(c.name)}</option>`
    ).join('');
    const userOpts = d.users.filter(u => u.active).map(u =>
      `<option value="${u.id}" ${(proj ? proj.lead_assignee_id : d.currentUser.id) === u.id ? 'selected' : ''}>${this.esc(u.name)} (${this.esc(u.role_name)})</option>`
    ).join('');

    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this)window.JJModals.closeModal()">
        <div class="modal-box">
          <div class="modal-header">
            <div>
              <div class="card-title">${proj ? `Update Project: ${this.esc(proj.name)}` : '+ Create New Project'}</div>
              <div class="card-subtitle">Progress bar is calculated from real delivered vs required items (never auto-completed)</div>
            </div>
            <button class="btn btn-sm btn-secondary" onclick="window.JJModals.closeModal()">✕ Close</button>
          </div>
          <form onsubmit="window.JJModals.submitProjectForm(event, ${proj ? proj.id : 0})">
            <div class="modal-body">
              <div class="form-grid">
                <div class="form-field full">
                  <label>Project Name *</label>
                  <input type="text" name="name" class="input-control" value="${this.esc(proj?.name || '')}" required placeholder="e.g. Diwali Bridal Reels Batch" />
                </div>
                <div class="form-field">
                  <label>Company *</label>
                  <select name="company_id" class="select-control" ${proj ? 'disabled' : ''}>${compOpts}</select>
                </div>
                <div class="form-field">
                  <label>Service Type *</label>
                  <select name="service_type" class="select-control">
                    ${['Reels', 'Videos', 'Website', 'SEO', 'Posters', 'Ads', 'Other'].map(s =>
                      `<option value="${s}" ${(proj?.service_type || 'Reels') === s ? 'selected' : ''}>${s}</option>`
                    ).join('')}
                  </select>
                </div>
                <div class="form-field">
                  <label>Items Required *</label>
                  <input type="number" name="required_count" class="input-control" value="${proj ? proj.required_count : 8}" min="1" required />
                </div>
                <div class="form-field">
                  <label>Items Delivered So Far *</label>
                  <input type="number" name="delivered_count" class="input-control" value="${proj ? proj.delivered_count : 0}" min="0" required />
                </div>
                <div class="form-field">
                  <label>Status</label>
                  <select name="status" class="select-control">
                    ${['Not Started', 'In Progress', 'Waiting for Client', 'Review', 'Completed'].map(s =>
                      `<option value="${s}" ${(proj?.status || 'In Progress') === s ? 'selected' : ''}>${s}</option>`
                    ).join('')}
                  </select>
                </div>
                <div class="form-field">
                  <label>Deadline *</label>
                  <input type="date" name="deadline" class="input-control" value="${this.esc(proj?.deadline || d.serverDate)}" required />
                </div>
                <div class="form-field">
                  <label>Lead Assignee</label>
                  <select name="lead_assignee_id" class="select-control">${userOpts}</select>
                </div>
                <div class="form-field">
                  <label>Client Approval Status</label>
                  <select name="approval_status" class="select-control">
                    ${['Pending', 'Approved', 'Revision'].map(a =>
                      `<option value="${a}" ${(proj?.approval_status || 'Pending') === a ? 'selected' : ''}>${a}</option>`
                    ).join('')}
                  </select>
                </div>
                <div class="form-field full">
                  <label>Waiting on Client Reason (for Auto-Reminder)</label>
                  <input type="text" name="waiting_reason" class="input-control" value="${this.esc(proj?.waiting_reason || '')}" placeholder="e.g. Waiting for client logo / approval" />
                </div>
              </div>
            </div>
            <div class="modal-footer" style="justify-content:space-between;">
              <div>
                ${proj && isAdmin ? `<button type="button" class="btn btn-danger-outline" onclick="window.JJModals.deleteProject(${proj.id})">🗑 Delete Project</button>` : ''}
              </div>
              <div style="display:flex;gap:8px;">
                <button type="button" class="btn btn-secondary" onclick="window.JJModals.closeModal()">Cancel</button>
                <button type="submit" class="btn btn-primary">${proj ? 'Save Project' : 'Create Project'}</button>
              </div>
            </div>
          </form>
        </div>
      </div>
    `;
  },

  async submitProjectForm(e, projId) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    const url = projId ? `/api/projects/${projId}` : '/api/projects';
    const method = projId ? 'PATCH' : 'POST';
    const res = await window.JJApp.apiCall(url, method, body, projId ? 'Project updated' : 'Project created');
    if (res && res.ok) this.closeModal();
  },

  async deleteProject(projId) {
    const res = await window.JJApp.apiCall(`/api/projects/${projId}`, 'DELETE', null, 'Project deleted');
    if (res && res.ok) this.closeModal();
  },

  // 6. Add New Lead Modal
  openNewLeadModal() {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" onclick="if(event.target===this)window.JJModals.closeModal()">
        <div class="modal-box">
          <div class="modal-header">
            <div>
              <div class="card-title">+ Add New Prospect Lead</div>
              <div class="card-subtitle">Lead Pipeline: Lead → Contacted → Meeting → Proposal → Converted</div>
            </div>
            <button class="btn btn-sm btn-secondary" onclick="window.JJModals.closeModal()">✕ Close</button>
          </div>
          <form onsubmit="window.JJModals.submitNewLead(event)">
            <div class="modal-body">
              <div class="form-grid">
                <div class="form-field"><label>Business Name *</label><input type="text" name="business_name" class="input-control" required /></div>
                <div class="form-field"><label>Category</label><input type="text" name="category" class="input-control" placeholder="Category" /></div>
                <div class="form-field"><label>Contact Person *</label><input type="text" name="contact_person" class="input-control" required /></div>
                <div class="form-field"><label>Phone Number *</label><input type="text" name="phone" class="input-control" required /></div>
                <div class="form-field"><label>Interested Services</label><input type="text" name="interested_services" class="input-control" placeholder="Services" /></div>
                <div class="form-field"><label>Est. Monthly Budget (₹)</label><input type="number" name="estimated_budget" class="input-control" value="0" /></div>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" onclick="window.JJModals.closeModal()">Cancel</button>
              <button type="submit" class="btn btn-primary">Add Lead</button>
            </div>
          </form>
        </div>
      </div>
    `;
  },

  async submitNewLead(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    const res = await window.JJApp.apiCall('/api/leads', 'POST', body, 'Lead added to pipeline');
    if (res && res.ok) this.closeModal();
  }
};
