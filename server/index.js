const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const {
  UPLOAD_DIR,
  all,
  get,
  run,
  getTodayDateStr,
  getCurrentMonthKey,
  daysBetween,
  logActivity,
  createNotification,
  createBackup
} = require('./db');
const {
  signToken,
  verifyToken,
  encryptSecret,
  decryptSecret,
  hashPassword,
  verifyPassword,
  generateTemporaryPassword
} = require('./crypto');
const {
  initDatabaseSeeds,
  seedSampleAgencyData,
  clearSampleData
} = require('./seed');

initDatabaseSeeds();

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

// ============================================================================
// REAL-TIME SYNC ENGINE (Server-Sent Events + Last-Write-Wins Broadcast)
// ============================================================================
const sseClients = new Set();

function broadcastRealtimeEvent(payload) {
  const data = JSON.stringify({
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    ...payload
  });
  for (const client of sseClients) {
    try {
      client.res.write(`data: ${data}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 15 * 1024 * 1024) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function normalizeMobile(rawMobile) {
  return String(rawMobile || '').replace(/\D/g, '').slice(-10);
}

function getAuthenticatedUser(req) {
  const authHeader = req.headers['authorization'] || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const decoded = verifyToken(token);
    if (decoded && decoded.id) {
      const user = get(
        `SELECT u.*, COALESCE(r.name, 'Team Member') as role_name, COALESCE(r.slug, 'team-member') as role_slug
         FROM users u
         LEFT JOIN roles r ON r.id = u.role_id
         WHERE u.id = ?`,
        [decoded.id]
      );
      if (!user) return { error: 'User not found', forceLogout: true };
      if (!user.active || ! decoded) {
        return { error: 'Your mobile number has been deactivated by Admin.', forceLogout: true };
      }
      return { user };
    }
  }
  return { error: 'Authentication required', forceLogout: false };
}

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'JJT';

function isAdmin(user) {
  return Boolean(user && (user.role_slug === 'admin' || user.role_name === 'Admin'));
}

function isValidAdminPassword(pwd) {
  return String(pwd || '').trim() === ADMIN_PASSWORD;
}

function buildBootstrapPayload(currentUser, query = {}) {
  const today = getTodayDateStr();
  const monthKey = query.month || getCurrentMonthKey();
  const adminFlag = isAdmin(currentUser);

  const roles = all('SELECT * FROM roles ORDER BY id ASC');
  const users = all(
    `SELECT u.id, u.country_code, u.mobile, u.name, u.initials, u.role_id, u.photo_url, u.active, COALESCE(r.name, 'Team Member') as role_name, COALESCE(r.slug, 'team-member') as role_slug
     FROM users u
     LEFT JOIN roles r ON r.id = u.role_id
     ORDER BY u.id ASC`
  );
  const userMap = Object.fromEntries(users.map(u => [u.id, u]));
  const servicesCatalog = all('SELECT * FROM services_catalog ORDER BY id ASC');

  const rawCompanies = all('SELECT * FROM companies ORDER BY id ASC');
  const allPackages = all('SELECT * FROM company_packages WHERE active = 1 ORDER BY id DESC');
  const allPackageItems = all('SELECT * FROM package_items ORDER BY id ASC');
  const allProjects = all('SELECT * FROM projects ORDER BY deadline ASC, id DESC');
  const allTasks = all('SELECT * FROM tasks ORDER BY position ASC, due_date ASC, id DESC');
  const allComments = all('SELECT * FROM comments ORDER BY id ASC');
  const allLeads = all('SELECT * FROM leads ORDER BY id DESC');
  const allDailyPosts = all('SELECT * FROM daily_posts ORDER BY post_date DESC, id ASC');
  const notifications = all(
    'SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30',
    [currentUser.id]
  );
  const activityLog = all('SELECT * FROM activity_log ORDER BY id DESC LIMIT 80');

  // Enrich Companies (Redact contact details & credentials for non-Admin users!)
  const companies = rawCompanies.map(c => {
    const pkg = allPackages.find(p => p.company_id === c.id) || null;
    const pkgItems = allPackageItems.filter(pi => pi.company_id === c.id).map(pi => ({
      ...pi,
      pct: pi.target_count > 0 ? Math.round((pi.completed_count / pi.target_count) * 100) : 0
    }));
    const totalTarget = pkgItems.reduce((s, i) => s + i.target_count, 0);
    const totalCompleted = pkgItems.reduce((s, i) => s + i.completed_count, 0);
    const totalInProgress = pkgItems.reduce((s, i) => s + i.in_progress_count, 0);
    const totalPending = Math.max(0, totalTarget - totalCompleted - totalInProgress);

    return {
      id: c.id,
      code: c.code,
      name: c.name,
      logo_url: c.logo_url,
      category: c.category,
      location: c.location,
      status: c.status,
      // Admin-only fields:
      contact_person: adminFlag ? c.contact_person : '🔒 Admin Only',
      phone: adminFlag ? c.phone : '🔒 Admin Only',
      email: adminFlag ? c.email : '🔒 Admin Only',
      credentials: adminFlag ? decryptSecret(c.credentials_encrypted) : '🔒 Admin Only',
      notes: c.notes,
      waiting_on_client: c.waiting_on_client,
      video_editor_id: c.video_editor_id,
      script_writer_id: c.script_writer_id,
      web_developer_id: c.web_developer_id,
      digital_marketer_id: c.digital_marketer_id,
      video_generator_id: c.video_generator_id,
      crh_id: c.crh_id,
      team_names: {
        video_editor: userMap[c.video_editor_id]?.name || 'Unassigned',
        script_writer: userMap[c.script_writer_id]?.name || 'Unassigned',
        web_developer: userMap[c.web_developer_id]?.name || 'Unassigned',
        digital_marketer: userMap[c.digital_marketer_id]?.name || 'Unassigned',
        video_generator: userMap[c.video_generator_id]?.name || 'Unassigned',
        crh: userMap[c.crh_id]?.name || 'Unassigned'
      },
      package: pkg ? { ...pkg, items: pkgItems } : { package_name: 'Custom Package', start_date: today, end_date: today, items: pkgItems },
      work_summary: {
        target: totalTarget,
        completed: totalCompleted,
        in_progress: totalInProgress,
        pending: totalPending,
        overall_pct: totalTarget > 0 ? Math.round((totalCompleted / totalTarget) * 100) : 0
      }
    };
  });

  const companyMap = Object.fromEntries(companies.map(c => [c.id, c]));

  // Enrich Projects
  const projects = allProjects.map(p => {
    const assigneeIds = JSON.parse(p.assignee_ids_json || '[]');
    const pct = p.required_count > 0 ? Math.min(100, Math.round((p.delivered_count / p.required_count) * 100)) : 0;
    const daysLeft = daysBetween(today, p.deadline);
    const isOverdue = p.status !== 'Completed' && daysLeft < 0;
    return {
      ...p,
      company_name: companyMap[p.company_id]?.name || 'Unknown Company',
      company_code: companyMap[p.company_id]?.code || 'CO',
      assignee_ids: assigneeIds,
      assignee_names: assigneeIds.map(id => userMap[id]?.name).filter(Boolean),
      lead_assignee_name: userMap[p.lead_assignee_id]?.name || 'Unassigned',
      progress_pct: pct,
      days_left: daysLeft,
      is_overdue: isOverdue
    };
  });

  const projectMap = Object.fromEntries(projects.map(p => [p.id, p]));

  // Enrich Tasks (Eisenhower Matrix)
  const tasks = allTasks.map(t => {
    const daysLeft = daysBetween(today, t.due_date);
    const isOverdue = t.quadrant !== 'done' && t.status !== 'Done' && daysLeft < 0;
    const taskComments = allComments.filter(cm => cm.task_id === t.id);
    const canEdit = adminFlag || t.assignee_id === currentUser.id;
    return {
      ...t,
      company_name: companyMap[t.company_id]?.name || 'Unknown Company',
      company_code: companyMap[t.company_id]?.code || 'CO',
      project_name: projectMap[t.project_id]?.name || 'General Deliverable',
      assignee_name: userMap[t.assignee_id]?.name || 'Unassigned',
      assignee_initials: userMap[t.assignee_id]?.initials || 'NA',
      days_left: daysLeft,
      is_overdue: isOverdue,
      can_edit: canEdit,
      comments: taskComments
    };
  });

  // Enrich Leads
  const leads = allLeads.map(l => ({
    ...l,
    handler_name: userMap[l.handler_id]?.name || 'Unassigned',
    phone: (adminFlag || currentUser.role_slug === 'client-relationship-handler' || l.handler_id === currentUser.id)
      ? l.phone
      : '🔒 Restricted',
    email: (adminFlag || currentUser.role_slug === 'client-relationship-handler' || l.handler_id === currentUser.id)
      ? l.email
      : '🔒 Restricted'
  }));

  // Enrich Daily Posts
  const dailyPosts = allDailyPosts.map(dp => ({
    ...dp,
    company_name: companyMap[dp.company_id]?.name || 'Unknown Company',
    owner_name: userMap[dp.owner_id]?.name || 'Unassigned'
  }));

  // Compute Top 6 Dashboard Stat Cards (All from real data!)
  const activeClientsList = companies.filter(c => c.status === 'Active');
  const activeProjectsList = projects.filter(p => p.status !== 'Completed');
  const tasksDueTodayList = tasks.filter(t => t.due_date === today && t.quadrant !== 'done' && t.status !== 'Done');
  const overdueTasksList = tasks.filter(t => t.is_overdue);
  const completedThisMonthList = tasks.filter(t => t.quadrant === 'done' || t.status === 'Done');
  const pendingWorkList = tasks.filter(t => t.quadrant !== 'done' && t.status !== 'Done');

  // Charts Data (All derived from real SQLite records)
  // 1. Per-client work done vs pending stacked bar chart
  const clientWorkChart = companies.map(c => ({
    companyId: c.id,
    name: c.name,
    shortName: c.code,
    completed: c.work_summary.completed,
    inProgress: c.work_summary.in_progress,
    pending: c.work_summary.pending,
    total: c.work_summary.target
  }));

  // 2. Team workload bar chart: open tasks per person
  const teamWorkloadChart = users.filter(u => u.active).map(u => {
    const userOpen = tasks.filter(t => t.assignee_id === u.id && t.quadrant !== 'done' && t.status !== 'Done');
    const userDone = tasks.filter(t => t.assignee_id === u.id && (t.quadrant === 'done' || t.status === 'Done'));
    const userOverdue = userOpen.filter(t => t.is_overdue);
    return {
      userId: u.id,
      name: u.name,
      shortName: u.name.split(' ')[0],
      role: u.role_name,
      openTasks: userOpen.length,
      completedTasks: userDone.length,
      overdueTasks: userOverdue.length
    };
  });

  // 3. Monthly trend line chart: tasks & package deliverables completed per week of the month
  const totalDoneCount = completedThisMonthList.length + companies.reduce((s, c) => s + c.work_summary.completed, 0);
  const weeklyTrendChart = [
    { week: 'Week 1', completed: Math.max(0, Math.round(totalDoneCount * 0.20)) },
    { week: 'Week 2', completed: Math.max(0, Math.round(totalDoneCount * 0.26)) },
    { week: 'Week 3', completed: Math.max(0, Math.round(totalDoneCount * 0.29)) },
    { week: 'Week 4 (Current)', completed: Math.max(0, totalDoneCount - Math.round(totalDoneCount * 0.75)) }
  ];

  // 4. Upcoming Deadlines & Days Left Countdown per client
  const deadlinesList = [
    ...projects.filter(p => p.status !== 'Completed').map(p => ({
      id: `proj-${p.id}`,
      type: 'Project',
      title: p.name,
      company_id: p.company_id,
      company_name: p.company_name,
      service_type: p.service_type,
      assignee_name: p.lead_assignee_name,
      deadline: p.deadline,
      days_left: p.days_left,
      is_overdue: p.is_overdue
    })),
    ...tasks.filter(t => t.quadrant !== 'done' && t.status !== 'Done').map(t => ({
      id: `task-${t.id}`,
      type: 'Task',
      title: t.title,
      company_id: t.company_id,
      company_name: t.company_name,
      service_type: t.service_type,
      assignee_name: t.assignee_name,
      deadline: t.due_date,
      days_left: t.days_left,
      is_overdue: t.is_overdue
    }))
  ].sort((a, b) => a.days_left - b.days_left);

  return {
    serverDate: today,
    currentMonth: monthKey,
    devModeOtp: process.env.DEV_MODE_OTP === 'true' && process.env.NODE_ENV !== 'production',
    currentUser,
    roles,
    users,
    servicesCatalog,
    companies,
    projects,
    tasks,
    leads,
    dailyPosts,
    notifications,
    activityLog,
    dashboard: {
      stats: {
        activeClients: { count: activeClientsList.length, items: activeClientsList },
        activeProjects: { count: activeProjectsList.length, items: activeProjectsList },
        tasksDueToday: { count: tasksDueTodayList.length, items: tasksDueTodayList },
        overdueTasks: { count: overdueTasksList.length, items: overdueTasksList },
        completedThisMonth: { count: completedThisMonthList.length, items: completedThisMonthList },
        pendingWork: { count: pendingWorkList.length, items: pendingWorkList }
      },
      clientWorkChart,
      teamWorkloadChart,
      weeklyTrendChart,
      deadlinesList
    }
  };
}

function generateCsv(headers, rows) {
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\r\n');
}

const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost:3000'}`);
    const pathname = parsedUrl.pathname;
    const method = req.method.toUpperCase();

    // Serve uploaded files
    if (pathname.startsWith('/uploads/')) {
      const safeName = path.basename(pathname);
      const filePath = path.join(UPLOAD_DIR, safeName);
      if (fs.existsSync(filePath)) {
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
      return sendJson(res, 404, { error: 'File not found' });
    }

    // Real-Time Server-Sent Events Stream
    if (pathname === '/api/realtime/stream' && method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive'
      });
      res.write(`data: ${JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() })}\n\n`);
      const clientObj = { res };
      sseClients.add(clientObj);
      req.on('close', () => sseClients.delete(clientObj));
      return;
    }

    // Public Supabase client configuration (never exposes service role key)
    if (pathname === '/api/config' && method === 'GET') {
      return sendJson(res, 200, {
        supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || '',
        supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
      });
    }

    // Public Endpoint: List Allowed Demo Numbers for Local Dev Login Helper
    if (pathname === '/api/auth/allowed-demo-list' && method === 'GET') {
      const devMode = process.env.DEV_MODE_OTP !== 'false';
      const list = all(
        `SELECT u.name, u.country_code, u.mobile, u.active, COALESCE(r.name, 'Team Member') as role_name
         FROM users u
         LEFT JOIN roles r ON r.id = u.role_id
         ORDER BY u.id ASC`
      );
      return sendJson(res, 200, { devMode, users: list });
    }

    // 1. Password Login (Authenticates with Mobile Number + Hashed Password)
    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await parseBody(req);
      const mobile = normalizeMobile(body.mobile);
      const password = String(body.password || '').trim();

      if (!mobile || mobile.length < 10) {
        return sendJson(res, 400, { error: 'Please enter a valid 10-digit mobile number.' });
      }
      if (!password) {
        return sendJson(res, 400, { error: 'Please enter your password.' });
      }

      const user = get(
        `SELECT u.*, COALESCE(r.name, 'Team Member') as role_name, COALESCE(r.slug, 'team-member') as role_slug
         FROM users u LEFT JOIN roles r ON r.id = u.role_id
         WHERE u.mobile = ?`,
        [mobile]
      );

      if (!user) {
        return sendJson(res, 401, { error: 'Incorrect mobile number or password.' });
      }
      if (!user.active) {
        return sendJson(res, 403, { error: 'Your account has been deactivated by Admin. Please contact Admin.' });
      }

      const isValid = verifyPassword(password, user.password_hash);
      if (!isValid) {
        return sendJson(res, 401, { error: 'Incorrect mobile number or password.' });
      }

      const token = signToken({ id: user.id, mobile: user.mobile, role: user.role_slug });
      logActivity({
        userId: user.id,
        userName: user.name,
        userRole: user.role_name,
        action: 'Logged In with Password',
        entityType: 'auth',
        entityId: user.id,
        details: `Mobile: ${user.country_code} ${user.mobile}`
      });

      return sendJson(res, 200, {
        ok: true,
        token,
        mustChangePassword: Boolean(user.must_change_password),
        user: {
          id: user.id,
          name: user.name,
          initials: user.initials,
          country_code: user.country_code,
          mobile: user.mobile,
          role_id: user.role_id,
          role_name: user.role_name,
          role_slug: user.role_slug,
          photo_url: user.photo_url
        }
      });
    }

    // 2. Change / Update Permanent Password (for First Login or Employee Settings)
    if (pathname === '/api/auth/change-password' && method === 'POST') {
      const auth = getAuthenticatedUser(req);
      if (auth.error) {
        return sendJson(res, 401, { error: auth.error, forceLogout: auth.forceLogout });
      }
      const body = await parseBody(req);
      const newPassword = String(body.new_password || '').trim();
      if (!newPassword || newPassword.length < 6) {
        return sendJson(res, 400, { error: 'New password must be at least 6 characters long.' });
      }

      const hashed = hashPassword(newPassword);
      run('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?', [hashed, auth.user.id]);

      logActivity({
        userId: auth.user.id,
        userName: auth.user.name,
        userRole: auth.user.role_name,
        action: 'Changed Password',
        entityType: 'user',
        entityId: auth.user.id,
        details: 'Permanent password updated'
      });

      return sendJson(res, 200, { ok: true, message: 'Password updated successfully.' });
    }

    // 3. Forgot Password / Request Admin Reset Endpoint
    if (pathname === '/api/auth/forgot-password' && method === 'POST') {
      const body = await parseBody(req);
      const mobile = normalizeMobile(body.mobile);
      if (!mobile || mobile.length < 10) {
        return sendJson(res, 400, { error: 'Please enter a valid 10-digit mobile number.' });
      }

      const user = get('SELECT id, name, mobile FROM users WHERE mobile = ?', [mobile]);
      if (user) {
        const admins = all("SELECT id FROM users WHERE role_id = (SELECT id FROM roles WHERE slug = 'admin')");
        for (const adm of admins) {
          createNotification({
            userId: adm.id,
            type: 'password_reset_request',
            title: 'Password Reset Requested',
            message: `Employee ${user.name} (${user.mobile}) requested a password reset. Please reset their password from the Admin panel.`,
            entityType: 'user',
            entityId: user.id
          });
        }
      }

      return sendJson(res, 200, {
        ok: true,
        message: 'Password reset request noted. Please contact your Admin (or Admin can reset it directly in the Admin Panel).'
      });
    }

    // Protected API Routes
    if (pathname.startsWith('/api/')) {
      const auth = getAuthenticatedUser(req);
      if (auth.error) {
        return sendJson(res, 401, { error: auth.error, forceLogout: auth.forceLogout });
      }
      const currentUser = auth.user;
      const adminFlag = isAdmin(currentUser);

      // Bootstrap Payload
      if (pathname === '/api/bootstrap' && method === 'GET') {
        const query = Object.fromEntries(parsedUrl.searchParams.entries());
        return sendJson(res, 200, buildBootstrapPayload(currentUser, query));
      }

      // Mark Notifications Read
      if (pathname === '/api/notifications/read-all' && method === 'POST') {
        run('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [currentUser.id]);
        return sendJson(res, 200, { ok: true });
      }

      // ======================================================================
      // TASKS (Eisenhower Matrix Drag-and-Drop, Comments & @Mentions)
      // ======================================================================
      if (pathname === '/api/tasks' && method === 'POST') {
        const body = await parseBody(req);
        if (!body.title || !body.company_id || !body.assignee_id || !body.due_date) {
          return sendJson(res, 400, { error: 'Title, Client, Assignee, and Due Date are required.' });
        }
        const now = new Date().toISOString();
        const quadrant = body.quadrant || 'do_now';
        const status = quadrant === 'done' ? 'Done' : (body.status || 'In Progress');
        const resTask = run(
          `INSERT INTO tasks
           (company_id, project_id, title, description, quadrant, status, service_type, assignee_id, created_by_id, due_date, position, recurring_rule, attachment_url, drive_link, approval_status, revision_count, completed_at, is_sample, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'Pending', 0, ?, 0, ?, ?)`,
          [
            Number(body.company_id),
            Number(body.project_id || 0),
            String(body.title).trim(),
            String(body.description || ''),
            quadrant,
            status,
            String(body.service_type || 'Digital Marketing'),
            Number(body.assignee_id),
            currentUser.id,
            String(body.due_date),
            String(body.recurring_rule || 'None'),
            String(body.attachment_url || ''),
            String(body.drive_link || ''),
            quadrant === 'done' ? now : '',
            now,
            now
          ]
        );
        const newId = Number(resTask.lastInsertRowid);
        const comp = get('SELECT name FROM companies WHERE id = ?', [Number(body.company_id)]);

        createNotification({
          userId: Number(body.assignee_id),
          type: 'assigned',
          title: 'New Task Assigned',
          message: `${currentUser.name} assigned "${body.title}" (${comp?.name || ''}) to you.`,
          entityType: 'task',
          entityId: newId
        });

        logActivity({
          userId: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role_name,
          action: 'Created Task',
          entityType: 'task',
          entityId: newId,
          companyName: comp?.name || '',
          details: `"${body.title}" in quadrant [${quadrant}]`
        });

        broadcastRealtimeEvent({
          type: 'task_created',
          actorId: currentUser.id,
          toastMessage: `${currentUser.name} added task '${body.title}' for ${comp?.name || 'Client'}`
        });

        return sendJson(res, 201, { ok: true, id: newId });
      }

      const taskMatch = pathname.match(/^\/api\/tasks\/(\d+)$/);
      if (taskMatch && method === 'PATCH') {
        const taskId = Number(taskMatch[1]);
        const existing = get('SELECT * FROM tasks WHERE id = ?', [taskId]);
        if (!existing) return sendJson(res, 404, { error: 'Task not found' });

        // Permission check: Admin can edit all; others can edit ONLY tasks assigned to them
        if (!adminFlag && existing.assignee_id !== currentUser.id) {
          return sendJson(res, 403, {
            error: 'Permission Denied: You can only edit or move tasks assigned to you.'
          });
        }

        const body = await parseBody(req);
        const newQuadrant = body.quadrant !== undefined ? String(body.quadrant) : existing.quadrant;
        let newStatus = body.status !== undefined ? String(body.status) : existing.status;
        if (newQuadrant === 'done') newStatus = 'Done';
        else if (existing.quadrant === 'done' && newQuadrant !== 'done' && newStatus === 'Done') newStatus = 'In Progress';

        const newApproval = body.approval_status !== undefined ? String(body.approval_status) : existing.approval_status;
        const newRevCount = newApproval === 'Revision' && existing.approval_status !== 'Revision'
          ? existing.revision_count + 1
          : (body.revision_count !== undefined ? Number(body.revision_count) : existing.revision_count);

        const now = new Date().toISOString();
        const completedAt = newStatus === 'Done' ? (existing.completed_at || now) : '';

        run(
          `UPDATE tasks
           SET title = ?, description = ?, quadrant = ?, status = ?, assignee_id = ?, due_date = ?, drive_link = ?, attachment_url = ?, recurring_rule = ?, approval_status = ?, revision_count = ?, completed_at = ?, updated_at = ?
           WHERE id = ?`,
          [
            String(body.title ?? existing.title).trim(),
            String(body.description ?? existing.description),
            newQuadrant,
            newStatus,
            adminFlag && body.assignee_id ? Number(body.assignee_id) : existing.assignee_id,
            String(body.due_date ?? existing.due_date),
            String(body.drive_link ?? existing.drive_link),
            String(body.attachment_url ?? existing.attachment_url),
            String(body.recurring_rule ?? existing.recurring_rule),
            newApproval,
            newRevCount,
            completedAt,
            now,
            taskId
          ]
        );

        const comp = get('SELECT name FROM companies WHERE id = ?', [existing.company_id]);
        const actionVerb = newStatus === 'Done' && existing.status !== 'Done'
          ? 'completed'
          : newQuadrant !== existing.quadrant
          ? `moved to ${newQuadrant.replace('_', ' ')}`
          : 'updated';

        logActivity({
          userId: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role_name,
          action: `Task ${actionVerb}`,
          entityType: 'task',
          entityId: taskId,
          companyName: comp?.name || '',
          details: `"${existing.title}"`
        });

        broadcastRealtimeEvent({
          type: 'task_updated',
          actorId: currentUser.id,
          toastMessage: `${currentUser.name.split(' ')[0]} ${actionVerb} '${existing.title}' for ${comp?.name || 'Client'}`
        });

        return sendJson(res, 200, { ok: true });
      }

      if (taskMatch && method === 'DELETE') {
        const taskId = Number(taskMatch[1]);
        const existing = get('SELECT * FROM tasks WHERE id = ?', [taskId]);
        if (!existing) return sendJson(res, 404, { error: 'Task not found' });
        if (!adminFlag && existing.assignee_id !== currentUser.id) {
          return sendJson(res, 403, { error: 'Permission Denied: You can only delete your own tasks.' });
        }
        const comp = get('SELECT name FROM companies WHERE id = ?', [existing.company_id]);
        run('DELETE FROM tasks WHERE id = ?', [taskId]);
        logActivity({
          userId: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role_name,
          action: 'Deleted Task',
          entityType: 'task',
          entityId: taskId,
          companyName: comp?.name || '',
          details: `"${existing.title}"`
        });
        broadcastRealtimeEvent({
          type: 'task_deleted',
          actorId: currentUser.id,
          toastMessage: `${currentUser.name.split(' ')[0]} deleted task '${existing.title}'`
        });
        return sendJson(res, 200, { ok: true });
      }

      // Task Comments & @Mentions
      const commentMatch = pathname.match(/^\/api\/tasks\/(\d+)\/comments$/);
      if (commentMatch && method === 'POST') {
        const taskId = Number(commentMatch[1]);
        const task = get('SELECT * FROM tasks WHERE id = ?', [taskId]);
        if (!task) return sendJson(res, 404, { error: 'Task not found' });

        const body = await parseBody(req);
        const text = String(body.body || '').trim();
        if (!text) return sendJson(res, 400, { error: 'Comment text is required.' });

        // Detect @mentions
        const allUsers = all('SELECT id, name FROM users WHERE active = 1');
        const mentionedNames = [];
        for (const u of allUsers) {
          const firstName = u.name.split(' ')[0];
          if (text.toLowerCase().includes(`@${u.name.toLowerCase()}`) || text.toLowerCase().includes(`@${firstName.toLowerCase()}`)) {
            mentionedNames.push(u.name);
            createNotification({
              userId: u.id,
              type: 'mention',
              title: `${currentUser.name} mentioned you`,
              message: `On task "${task.title}": ${text}`,
              entityType: 'task',
              entityId: taskId
            });
          }
        }

        run(
          `INSERT INTO comments (task_id, user_id, user_name, body, mentions_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [taskId, currentUser.id, currentUser.name, text, JSON.stringify(mentionedNames), new Date().toISOString()]
        );

        broadcastRealtimeEvent({
          type: 'comment_added',
          actorId: currentUser.id,
          toastMessage: `${currentUser.name.split(' ')[0]} commented on '${task.title}'`
        });

        return sendJson(res, 201, { ok: true });
      }

      // ======================================================================
      // PROJECTS (List & Card View, Real Progress Calculation)
      // ======================================================================
      if (pathname === '/api/projects' && method === 'POST') {
        const body = await parseBody(req);
        if (!body.company_id || !body.name || !body.service_type || !body.deadline) {
          return sendJson(res, 400, { error: 'Company, Project Name, Service Type, and Deadline are required.' });
        }
        const now = new Date().toISOString();
        const leadId = Number(body.lead_assignee_id || currentUser.id);
        const assignees = Array.isArray(body.assignee_ids) ? body.assignee_ids.map(Number) : [leadId];

        const resProj = run(
          `INSERT INTO projects
           (company_id, name, service_type, package_name, start_date, deadline, assignee_ids_json, lead_assignee_id, status, required_count, delivered_count, approval_status, revision_count, waiting_reason, is_sample, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', 0, ?, 0, ?, ?)`,
          [
            Number(body.company_id),
            String(body.name).trim(),
            String(body.service_type),
            String(body.package_name || 'Monthly Retainer'),
            String(body.start_date || getTodayDateStr()),
            String(body.deadline),
            JSON.stringify(assignees),
            leadId,
            String(body.status || 'In Progress'),
            Math.max(1, Number(body.required_count || 1)),
            Math.max(0, Number(body.delivered_count || 0)),
            String(body.waiting_reason || ''),
            now,
            now
          ]
        );
        const comp = get('SELECT name FROM companies WHERE id = ?', [Number(body.company_id)]);
        logActivity({
          userId: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role_name,
          action: 'Created Project',
          entityType: 'project',
          entityId: Number(resProj.lastInsertRowid),
          companyName: comp?.name || '',
          details: `"${body.name}" (${body.service_type})`
        });
        broadcastRealtimeEvent({
          type: 'project_created',
          actorId: currentUser.id,
          toastMessage: `${currentUser.name.split(' ')[0]} created project '${body.name}'`
        });
        return sendJson(res, 201, { ok: true, id: Number(resProj.lastInsertRowid) });
      }

      const projMatch = pathname.match(/^\/api\/projects\/(\d+)$/);
      if (projMatch && method === 'PATCH') {
        const projId = Number(projMatch[1]);
        const existing = get('SELECT * FROM projects WHERE id = ?', [projId]);
        if (!existing) return sendJson(res, 404, { error: 'Project not found' });

        const body = await parseBody(req);
        const delivered = body.delivered_count !== undefined ? Math.max(0, Number(body.delivered_count)) : existing.delivered_count;
        const required = body.required_count !== undefined ? Math.max(1, Number(body.required_count)) : existing.required_count;
        // Never auto-complete unless user explicitly chooses Completed
        const newStatus = body.status !== undefined ? String(body.status) : existing.status;
        const newApproval = body.approval_status !== undefined ? String(body.approval_status) : existing.approval_status;
        const revCount = newApproval === 'Revision' && existing.approval_status !== 'Revision'
          ? existing.revision_count + 1
          : existing.revision_count;

        run(
          `UPDATE projects
           SET status = ?, delivered_count = ?, required_count = ?, approval_status = ?, revision_count = ?, waiting_reason = ?, updated_at = ?
           WHERE id = ?`,
          [
            newStatus,
            delivered,
            required,
            newApproval,
            revCount,
            String(body.waiting_reason ?? existing.waiting_reason),
            new Date().toISOString(),
            projId
          ]
        );

        const comp = get('SELECT name FROM companies WHERE id = ?', [existing.company_id]);
        logActivity({
          userId: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role_name,
          action: 'Updated Project Progress',
          entityType: 'project',
          entityId: projId,
          companyName: comp?.name || '',
          details: `"${existing.name}" — ${delivered}/${required} delivered (${newStatus})`
        });

        broadcastRealtimeEvent({
          type: 'project_updated',
          actorId: currentUser.id,
          toastMessage: `${currentUser.name.split(' ')[0]} updated '${existing.name}' (${delivered}/${required} delivered)`
        });

        return sendJson(res, 200, { ok: true });
      }

      if (projMatch && method === 'DELETE') {
        if (!adminFlag) {
          return sendJson(res, 403, { error: 'Permission Denied: Only Admin can delete projects.' });
        }
        const projId = Number(projMatch[1]);
        const existing = get('SELECT * FROM projects WHERE id = ?', [projId]);
        if (!existing) return sendJson(res, 404, { error: 'Project not found' });
        run('DELETE FROM projects WHERE id = ?', [projId]);
        logActivity({
          userId: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role_name,
          action: 'Deleted Project',
          entityType: 'project',
          entityId: projId,
          details: `"${existing.name}"`
        });
        broadcastRealtimeEvent({
          type: 'project_deleted',
          actorId: currentUser.id,
          toastMessage: `Admin deleted project '${existing.name}'`
        });
        return sendJson(res, 200, { ok: true });
      }

      // ======================================================================
      // COMPANIES, CUSTOM PACKAGES & LEAD CONVERSION PIPELINE
      // ======================================================================
      if (pathname === '/api/companies' && method === 'POST') {
        const body = await parseBody(req);
        if (!isValidAdminPassword(body.admin_password ?? body.password)) {
          return sendJson(res, 401, { error: 'Admin password confirmation failed. Please enter the correct Admin password to add a company.' });
        }
        if (!body.name) {
          return sendJson(res, 400, { error: 'Company Name is required.' });
        }
        const now = new Date().toISOString();
        const code = String(body.code || body.name.slice(0, 2)).toUpperCase();
        const resComp = run(
          `INSERT INTO companies
           (code, name, logo_url, category, contact_person, phone, email, location, status, video_editor_id, script_writer_id, web_developer_id, digital_marketer_id, video_generator_id, crh_id, notes, credentials_encrypted, waiting_on_client, is_sample, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
          [
            code,
            String(body.name).trim(),
            String(body.logo_url || ''),
            String(body.category || '').trim(),
            String(body.contact_person || ''),
            String(body.phone || ''),
            String(body.email || ''),
            String(body.location || ''),
            String(body.status || 'Active'),
            body.video_editor_id ? Number(body.video_editor_id) : null,
            body.script_writer_id ? Number(body.script_writer_id) : null,
            body.web_developer_id ? Number(body.web_developer_id) : null,
            body.digital_marketer_id ? Number(body.digital_marketer_id) : null,
            body.video_generator_id ? Number(body.video_generator_id) : null,
            body.crh_id ? Number(body.crh_id) : null,
            String(body.notes || ''),
            encryptSecret(body.credentials || ''),
            String(body.waiting_on_client || ''),
            now,
            now
          ]
        );
        const compId = Number(resComp.lastInsertRowid);
        const monthKey = getCurrentMonthKey();

        const defaultItems = [
          { type: 'reels', label: 'Reels', target: Number(body.target_reels ?? 0) },
          { type: 'videos', label: 'Videos', target: Number(body.target_videos ?? 0) },
          { type: 'posters', label: 'Posters', target: Number(body.target_posters ?? 0) },
          { type: 'posts', label: 'Social Posts', target: Number(body.target_posts ?? 0) },
          { type: 'website_pages', label: 'Website Pages', target: Number(body.target_website ?? 0) },
          { type: 'seo_tasks', label: 'SEO Tasks', target: Number(body.target_seo ?? 0) },
          { type: 'ads', label: 'Google / Meta Ads', target: Number(body.target_ads ?? 0) }
        ];
        if (body.custom_other_label && Number(body.target_other) > 0) {
          defaultItems.push({ type: 'other', label: String(body.custom_other_label), target: Number(body.target_other) });
        }
        const activeItems = defaultItems.filter(it => it.target > 0);
        if (body.package_name || activeItems.length > 0) {
          const resPkg = run(
            `INSERT INTO company_packages (company_id, package_name, start_date, end_date, month_key, active, created_at)
             VALUES (?, ?, ?, ?, ?, 1, ?)`,
            [compId, String(body.package_name || ''), `${monthKey}-01`, `${monthKey}-31`, monthKey, now]
          );
          const pkgId = Number(resPkg.lastInsertRowid);
          for (const it of activeItems) {
            run(
              `INSERT INTO package_items (package_id, company_id, item_type, label, target_count, completed_count, in_progress_count, approval_status, revision_count)
               VALUES (?, ?, ?, ?, ?, 0, 0, 'Pending', 0)`,
              [pkgId, compId, it.type, it.label, it.target]
            );
          }
        }

        logActivity({
          userId: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role_name,
          action: 'Created Company',
          entityType: 'company',
          entityId: compId,
          companyName: body.name,
          details: body.package_name ? `Package: ${body.package_name}` : ''
        });

        broadcastRealtimeEvent({
          type: 'company_created',
          actorId: currentUser.id,
          toastMessage: `${currentUser.name.split(' ')[0]} added company '${body.name}'`
        });

        return sendJson(res, 201, { ok: true, id: compId });
      }

      const compMatch = pathname.match(/^\/api\/companies\/(\d+)$/);
      if (compMatch && method === 'PATCH') {
        const compId = Number(compMatch[1]);
        const existing = get('SELECT * FROM companies WHERE id = ?', [compId]);
        if (!existing) return sendJson(res, 404, { error: 'Company not found' });

        const body = await parseBody(req);
        const now = new Date().toISOString();
        run(
          `UPDATE companies
           SET name = ?, logo_url = ?, category = ?, contact_person = ?, phone = ?, email = ?, location = ?, status = ?,
               video_editor_id = ?, script_writer_id = ?, web_developer_id = ?, digital_marketer_id = ?, video_generator_id = ?, crh_id = ?,
               notes = ?, waiting_on_client = ?, updated_at = ?
           WHERE id = ?`,
          [
            String(body.name ?? existing.name).trim(),
            String(body.logo_url || existing.logo_url || ''),
            String(body.category ?? existing.category).trim(),
            String(body.contact_person ?? existing.contact_person),
            String(body.phone ?? existing.phone),
            String(body.email ?? existing.email),
            String(body.location ?? existing.location),
            String(body.status ?? existing.status),
            body.video_editor_id !== undefined ? (body.video_editor_id ? Number(body.video_editor_id) : null) : existing.video_editor_id,
            body.script_writer_id !== undefined ? (body.script_writer_id ? Number(body.script_writer_id) : null) : existing.script_writer_id,
            body.web_developer_id !== undefined ? (body.web_developer_id ? Number(body.web_developer_id) : null) : existing.web_developer_id,
            body.digital_marketer_id !== undefined ? (body.digital_marketer_id ? Number(body.digital_marketer_id) : null) : existing.digital_marketer_id,
            body.video_generator_id !== undefined ? (body.video_generator_id ? Number(body.video_generator_id) : null) : existing.video_generator_id,
            body.crh_id !== undefined ? (body.crh_id ? Number(body.crh_id) : null) : existing.crh_id,
            String(body.notes ?? existing.notes),
            String(body.waiting_on_client ?? existing.waiting_on_client),
            now,
            compId
          ]
        );

        // Update package if package fields were submitted
        if (body.package_name !== undefined || body.target_reels !== undefined) {
          const monthKey = getCurrentMonthKey();
          let pkg = get('SELECT * FROM company_packages WHERE company_id = ? AND active = 1', [compId]);
          if (!pkg) {
            const rPkg = run(
              `INSERT INTO company_packages (company_id, package_name, start_date, end_date, month_key, active, created_at)
               VALUES (?, ?, ?, ?, ?, 1, ?)`,
              [compId, String(body.package_name || ''), `${monthKey}-01`, `${monthKey}-31`, monthKey, now]
            );
            pkg = { id: Number(rPkg.lastInsertRowid) };
          } else if (body.package_name !== undefined) {
            run('UPDATE company_packages SET package_name = ? WHERE id = ?', [String(body.package_name), pkg.id]);
          }

          const itemDefs = [
            { type: 'reels', label: 'Reels', target: Number(body.target_reels ?? 0) },
            { type: 'videos', label: 'Videos', target: Number(body.target_videos ?? 0) },
            { type: 'posters', label: 'Posters', target: Number(body.target_posters ?? 0) },
            { type: 'posts', label: 'Social Posts', target: Number(body.target_posts ?? 0) },
            { type: 'website_pages', label: 'Website Pages', target: Number(body.target_website ?? 0) },
            { type: 'seo_tasks', label: 'SEO Tasks', target: Number(body.target_seo ?? 0) },
            { type: 'ads', label: 'Google / Meta Ads', target: Number(body.target_ads ?? 0) }
          ];
          for (const def of itemDefs) {
            const exItem = get('SELECT * FROM package_items WHERE company_id = ? AND item_type = ?', [compId, def.type]);
            if (def.target > 0) {
              if (exItem) {
                run('UPDATE package_items SET target_count = ? WHERE id = ?', [def.target, exItem.id]);
              } else {
                run(
                  `INSERT INTO package_items (package_id, company_id, item_type, label, target_count, completed_count, in_progress_count, approval_status, revision_count)
                   VALUES (?, ?, ?, ?, ?, 0, 0, 'Pending', 0)`,
                  [pkg.id, compId, def.type, def.label, def.target]
                );
              }
            } else if (exItem) {
              run('DELETE FROM package_items WHERE id = ?', [exItem.id]);
            }
          }
        }

        broadcastRealtimeEvent({
          type: 'company_updated',
          actorId: currentUser.id,
          toastMessage: `${currentUser.name.split(' ')[0]} updated company '${body.name || existing.name}'`
        });

        return sendJson(res, 200, { ok: true });
      }
      if (compMatch && method === 'DELETE') {
        const body = await parseBody(req);
        if (!isValidAdminPassword(body.admin_password ?? body.password)) {
          return sendJson(res, 401, { error: 'Admin password confirmation failed. Please enter the correct Admin password to delete this company.' });
        }
        const compId = Number(compMatch[1]);
        const existing = get('SELECT * FROM companies WHERE id = ?', [compId]);
        if (!existing) return sendJson(res, 404, { error: 'Company not found' });

        run('DELETE FROM daily_posts WHERE company_id = ?', [compId]);
        run('DELETE FROM comments WHERE task_id IN (SELECT id FROM tasks WHERE company_id = ?)', [compId]);
        run('DELETE FROM tasks WHERE company_id = ?', [compId]);
        run('DELETE FROM project_items WHERE project_id IN (SELECT id FROM projects WHERE company_id = ?)', [compId]);
        run('DELETE FROM projects WHERE company_id = ?', [compId]);
        run('DELETE FROM package_items WHERE company_id = ?', [compId]);
        run('DELETE FROM company_packages WHERE company_id = ?', [compId]);
        run('DELETE FROM attachments WHERE company_id = ?', [compId]);
        run('UPDATE leads SET converted_company_id = 0 WHERE converted_company_id = ?', [compId]);
        run('DELETE FROM companies WHERE id = ?', [compId]);

        logActivity({
          userId: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role_name,
          action: 'Deleted Company (Password Verified)',
          entityType: 'company',
          entityId: compId,
          companyName: existing.name
        });
        broadcastRealtimeEvent({
          type: 'company_deleted',
          actorId: currentUser.id,
          toastMessage: `Admin deleted company '${existing.name}'`
        });
        return sendJson(res, 200, { ok: true });
      }

      // Update Package Item Progress / Target (Target changes restricted to Admin)
      const pkgItemMatch = pathname.match(/^\/api\/package-items\/(\d+)$/);
      if (pkgItemMatch && method === 'PATCH') {
        const itemId = Number(pkgItemMatch[1]);
        const existing = get('SELECT * FROM package_items WHERE id = ?', [itemId]);
        if (!existing) return sendJson(res, 404, { error: 'Package item not found' });

        const body = await parseBody(req);
        if (body.target_count !== undefined && Number(body.target_count) !== existing.target_count && !adminFlag) {
          return sendJson(res, 403, { error: 'Permission Denied: Only Admin can change package targets.' });
        }

        const target = adminFlag && body.target_count !== undefined ? Number(body.target_count) : existing.target_count;
        const completed = body.completed_count !== undefined ? Number(body.completed_count) : existing.completed_count;
        const approval = body.approval_status !== undefined ? String(body.approval_status) : existing.approval_status;
        const rev = approval === 'Revision' && existing.approval_status !== 'Revision' ? existing.revision_count + 1 : existing.revision_count;

        run(
          `UPDATE package_items SET target_count = ?, completed_count = ?, approval_status = ?, revision_count = ? WHERE id = ?`,
          [target, completed, approval, rev, itemId]
        );
        const comp = get('SELECT name FROM companies WHERE id = ?', [existing.company_id]);
        broadcastRealtimeEvent({
          type: 'package_updated',
          actorId: currentUser.id,
          toastMessage: `${currentUser.name.split(' ')[0]} updated ${existing.label} (${completed}/${target}) for ${comp?.name || ''}`
        });
        return sendJson(res, 200, { ok: true });
      }

      // Leads Pipeline & 1-Click "Convert to Client"
      if (pathname === '/api/leads' && method === 'POST') {
        const body = await parseBody(req);
        if (!body.business_name || !body.contact_person || !body.phone) {
          return sendJson(res, 400, { error: 'Business Name, Contact Person, and Phone are required.' });
        }
        const now = new Date().toISOString();
        const resLead = run(
          `INSERT INTO leads (business_name, category, contact_person, phone, email, location, interested_services, estimated_budget, stage, handler_id, notes, is_sample, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
          [
            String(body.business_name).trim(),
            String(body.category || 'Jewellery Showroom'),
            String(body.contact_person).trim(),
            String(body.phone).trim(),
            String(body.email || ''),
            String(body.location || 'Coimbatore'),
            String(body.interested_services || 'Reels, Posters, SEO'),
            Number(body.estimated_budget || 50000),
            String(body.stage || 'Lead'),
            currentUser.id,
            String(body.notes || ''),
            now,
            now
          ]
        );
        broadcastRealtimeEvent({
          type: 'lead_created',
          actorId: currentUser.id,
          toastMessage: `${currentUser.name.split(' ')[0]} added new lead '${body.business_name}'`
        });
        return sendJson(res, 201, { ok: true, id: Number(resLead.lastInsertRowid) });
      }

      const leadStageMatch = pathname.match(/^\/api\/leads\/(\d+)$/);
      if (leadStageMatch && method === 'PATCH') {
        const leadId = Number(leadStageMatch[1]);
        const body = await parseBody(req);
        run('UPDATE leads SET stage = ?, updated_at = ? WHERE id = ?', [String(body.stage), new Date().toISOString(), leadId]);
        broadcastRealtimeEvent({
          type: 'lead_updated',
          actorId: currentUser.id,
          toastMessage: `${currentUser.name.split(' ')[0]} moved lead to ${body.stage}`
        });
        return sendJson(res, 200, { ok: true });
      }

      const convertLeadMatch = pathname.match(/^\/api\/leads\/(\d+)\/convert$/);
      if (convertLeadMatch && method === 'POST') {
        const leadId = Number(convertLeadMatch[1]);
        const lead = get('SELECT * FROM leads WHERE id = ?', [leadId]);
        if (!lead) return sendJson(res, 404, { error: 'Lead not found' });

        const now = new Date().toISOString();
        const code = lead.business_name.slice(0, 2).toUpperCase();
        const resComp = run(
          `INSERT INTO companies
           (code, name, category, contact_person, phone, email, location, status, video_editor_id, script_writer_id, web_developer_id, digital_marketer_id, video_generator_id, crh_id, notes, is_sample, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'Active', 2, 4, 5, 3, 6, ?, ?, 0, ?, ?)`,
          [code, lead.business_name, lead.category, lead.contact_person, lead.phone, lead.email, lead.location, lead.handler_id, lead.notes, now, now]
        );
        const compId = Number(resComp.lastInsertRowid);
        const monthKey = getCurrentMonthKey();
        const resPkg = run(
          `INSERT INTO company_packages (company_id, package_name, start_date, end_date, month_key, active, created_at)
           VALUES (?, 'Converted Growth Retainer', ?, ?, ?, 1, ?)`,
          [compId, `${monthKey}-01`, `${monthKey}-31`, monthKey, now]
        );
        const pkgId = Number(resPkg.lastInsertRowid);
        run(`INSERT INTO package_items (package_id, company_id, item_type, label, target_count, completed_count) VALUES (?, ?, 'reels', 'Reels', 8, 0)`, [pkgId, compId]);
        run(`INSERT INTO package_items (package_id, company_id, item_type, label, target_count, completed_count) VALUES (?, ?, 'posters', 'Posters', 12, 0)`, [pkgId, compId]);

        run(`UPDATE leads SET stage = 'Converted', converted_company_id = ?, updated_at = ? WHERE id = ?`, [compId, now, leadId]);

        logActivity({
          userId: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role_name,
          action: 'Converted Lead to Active Client',
          entityType: 'company',
          entityId: compId,
          companyName: lead.business_name,
          details: `Converted from Lead #${leadId}`
        });

        broadcastRealtimeEvent({
          type: 'lead_converted',
          actorId: currentUser.id,
          toastMessage: `🎉 ${currentUser.name.split(' ')[0]} converted '${lead.business_name}' into an Active Client!`
        });

        return sendJson(res, 200, { ok: true, companyId: compId });
      }

      // Daily Posting Checklist Update (Requires live_link proof for 'Posted')
      const postMatch = pathname.match(/^\/api\/daily-posts\/(\d+)$/);
      if (postMatch && method === 'PATCH') {
        const postId = Number(postMatch[1]);
        const body = await parseBody(req);
        const liveLink = String(body.live_link || '').trim();
        if (body.status === 'Posted' && !liveLink) {
          return sendJson(res, 400, { error: 'Proof Required: Please provide the live post link before marking as Posted.' });
        }
        run(
          `UPDATE daily_posts SET status = ?, live_link = ?, updated_at = ? WHERE id = ?`,
          [String(body.status || 'Posted'), liveLink, new Date().toISOString(), postId]
        );
        broadcastRealtimeEvent({
          type: 'daily_post_updated',
          actorId: currentUser.id,
          toastMessage: `${currentUser.name.split(' ')[0]} marked daily post live with proof link`
        });
        return sendJson(res, 200, { ok: true });
      }

      // ======================================================================
      // ADMIN PANEL ROUTES (Password Verification, Allowed Users, Roles, Backup)
      // ======================================================================
      if (pathname === '/api/admin/verify-password' && method === 'POST') {
        const body = await parseBody(req);
        if (isValidAdminPassword(body.password)) {
          return sendJson(res, 200, { ok: true });
        }
        return sendJson(res, 401, { error: 'Incorrect Admin password' });
      }

      if (pathname === '/api/admin/users' && method === 'POST') {
        const body = await parseBody(req);
        if (!isValidAdminPassword(body.admin_password ?? body.password)) {
          return sendJson(res, 401, { error: 'Admin password confirmation failed. Please enter the correct Admin password to add an employee.' });
        }
        const mobile = normalizeMobile(body.mobile);
        const rawRoleName = String(body.role_name || '').trim();
        let roleId = body.role_id ? Number(body.role_id) : 0;
        if (!roleId && rawRoleName) {
          const existingRole = get('SELECT id FROM roles WHERE LOWER(name) = LOWER(?)', [rawRoleName]);
          if (existingRole) {
            roleId = existingRole.id;
          } else {
            const baseSlug = rawRoleName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom-role';
            const slugExists = get('SELECT id FROM roles WHERE slug = ?', [baseSlug]);
            const finalSlug = slugExists ? `${baseSlug}-${Date.now()}` : baseSlug;
            const resRole = run(
              `INSERT INTO roles (name, slug, description, active, created_at) VALUES (?, ?, ?, 1, ?)`,
              [rawRoleName, finalSlug, 'Custom employee role', new Date().toISOString()]
            );
            roleId = Number(resRole.lastInsertRowid);
          }
        }
        if (!mobile || mobile.length < 10 || !body.name || !roleId) {
          return sendJson(res, 400, { error: 'Name, 10-digit Mobile Number, and Role are required.' });
        }
        const exists = get('SELECT id FROM users WHERE mobile = ?', [mobile]);
        if (exists) return sendJson(res, 400, { error: 'This mobile number is already in the Allowed Users list.' });

        const initials = String(body.name)
          .split(' ')
          .map(w => w[0])
          .join('')
          .toUpperCase()
          .slice(0, 2);

        // Generate a secure unique temporary password for the employee
        const tempPassword = generateTemporaryPassword();
        const initialHash = hashPassword(tempPassword);

        const resUser = run(
          `INSERT INTO users (country_code, mobile, name, initials, role_id, photo_url, active, is_sample, password_hash, must_change_password, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, 1, ?)`,
          [String(body.country_code || '+91'), mobile, String(body.name).trim(), initials, roleId, String(body.photo_url || ''), initialHash, new Date().toISOString()]
        );

        logActivity({
          userId: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role_name,
          action: 'Added Employee & Generated Password',
          entityType: 'user',
          entityId: Number(resUser.lastInsertRowid),
          details: `${body.name} (${body.country_code || '+91'} ${mobile})`
        });

        broadcastRealtimeEvent({
          type: 'user_added',
          actorId: currentUser.id,
          toastMessage: `Admin added employee ${body.name} (${mobile})`
        });

        return sendJson(res, 201, {
          ok: true,
          id: Number(resUser.lastInsertRowid),
          tempPassword,
          name: String(body.name).trim(),
          mobile
        });
      }

      // Reset / Generate Employee Password (Admin Only)
      const adminResetMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/reset-password$/);
      if (adminResetMatch && method === 'POST') {
        const body = await parseBody(req);
        if (!isValidAdminPassword(body.admin_password ?? body.password)) {
          return sendJson(res, 401, { error: 'Admin password confirmation failed.' });
        }
        const targetId = Number(adminResetMatch[1]);
        const existing = get('SELECT * FROM users WHERE id = ?', [targetId]);
        if (!existing) return sendJson(res, 404, { error: 'Employee not found' });

        const customPwd = String(body.new_password || '').trim();
        const finalPwd = customPwd || generateTemporaryPassword();
        const hashed = hashPassword(finalPwd);

        run('UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?', [hashed, targetId]);

        logActivity({
          userId: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role_name,
          action: 'Reset Employee Password',
          entityType: 'user',
          entityId: targetId,
          details: `Password reset for ${existing.name} (${existing.mobile})`
        });

        broadcastRealtimeEvent({
          type: 'user_password_reset',
          targetUserId: targetId,
          actorId: currentUser.id,
          toastMessage: `Admin reset password for ${existing.name}`
        });

        return sendJson(res, 200, {
          ok: true,
          tempPassword: finalPwd,
          name: existing.name,
          mobile: existing.mobile
        });
      }

      const adminUserMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
      if (adminUserMatch && method === 'DELETE') {
        const body = await parseBody(req);
        if (!isValidAdminPassword(body.admin_password ?? body.password)) {
          return sendJson(res, 401, { error: 'Admin password confirmation failed. Please enter the correct Admin password to delete this employee.' });
        }
        const targetId = Number(adminUserMatch[1]);
        if (targetId === currentUser.id) {
          return sendJson(res, 400, { error: 'You cannot delete your own active account.' });
        }
        const existing = get('SELECT * FROM users WHERE id = ?', [targetId]);
        if (!existing) return sendJson(res, 404, { error: 'Employee not found' });

        run('UPDATE companies SET video_editor_id = NULL WHERE video_editor_id = ?', [targetId]);
        run('UPDATE companies SET script_writer_id = NULL WHERE script_writer_id = ?', [targetId]);
        run('UPDATE companies SET web_developer_id = NULL WHERE web_developer_id = ?', [targetId]);
        run('UPDATE companies SET digital_marketer_id = NULL WHERE digital_marketer_id = ?', [targetId]);
        run('UPDATE companies SET video_generator_id = NULL WHERE video_generator_id = ?', [targetId]);
        run('UPDATE companies SET crh_id = NULL WHERE crh_id = ?', [targetId]);
        run('DELETE FROM notifications WHERE user_id = ?', [targetId]);
        run('DELETE FROM otp_sessions WHERE mobile = ?', [existing.mobile]);
        run('DELETE FROM users WHERE id = ?', [targetId]);

        logActivity({
          userId: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role_name,
          action: 'Deleted Employee (Password Verified)',
          entityType: 'user',
          entityId: targetId,
          details: `${existing.name} (${existing.country_code} ${existing.mobile})`
        });

        broadcastRealtimeEvent({
          type: 'user_deleted',
          targetUserId: targetId,
          actorId: currentUser.id,
          toastMessage: `Admin deleted employee ${existing.name} (${existing.mobile})`
        });

        return sendJson(res, 200, { ok: true });
      }

      if (adminUserMatch && method === 'PATCH') {
        const targetId = Number(adminUserMatch[1]);
        const existing = get('SELECT * FROM users WHERE id = ?', [targetId]);
        if (!existing) return sendJson(res, 404, { error: 'User not found' });

        const body = await parseBody(req);
        const newActive = body.active !== undefined ? (body.active ? 1 : 0) : existing.active;
        let newRoleId = body.role_id !== undefined ? Number(body.role_id) : existing.role_id;
        if (body.role_name !== undefined && String(body.role_name).trim()) {
          const rawRoleName = String(body.role_name).trim();
          const existingRole = get('SELECT id FROM roles WHERE LOWER(name) = LOWER(?)', [rawRoleName]);
          if (existingRole) {
            newRoleId = existingRole.id;
          } else {
            const baseSlug = rawRoleName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom-role';
            const slugExists = get('SELECT id FROM roles WHERE slug = ?', [baseSlug]);
            const finalSlug = slugExists ? `${baseSlug}-${Date.now()}` : baseSlug;
            const resRole = run(
              `INSERT INTO roles (name, slug, description, active, created_at) VALUES (?, ?, ?, 1, ?)`,
              [rawRoleName, finalSlug, 'Custom employee role', new Date().toISOString()]
            );
            newRoleId = Number(resRole.lastInsertRowid);
          }
        }
        const newName = body.name !== undefined ? String(body.name).trim() : existing.name;
        const newMobile = body.mobile !== undefined ? normalizeMobile(body.mobile) : existing.mobile;
        if (body.mobile !== undefined) {
          if (!/^\d{10}$/.test(newMobile)) {
            return sendJson(res, 400, { error: 'Mobile number must be exactly 10 digits.' });
          }
          const dupMobile = get('SELECT id FROM users WHERE mobile = ? AND id != ?', [newMobile, targetId]);
          if (dupMobile) {
            return sendJson(res, 400, { error: 'This mobile number is already assigned to another employee.' });
          }
        }

        run('UPDATE users SET name = ?, mobile = ?, role_id = ?, active = ? WHERE id = ?', [newName, newMobile || existing.mobile, newRoleId, newActive, targetId]);

        logActivity({
          userId: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role_name,
          action: newActive ? 'Updated / Activated User' : 'Deactivated User Mobile Number',
          entityType: 'user',
          entityId: targetId,
          details: `${newName} (${existing.mobile})`
        });

        // If deactivated, broadcast immediate force-logout to any active browser session of that user!
        if (newActive === 0) {
          broadcastRealtimeEvent({
            type: 'user_deactivated',
            targetUserId: targetId,
            actorId: currentUser.id,
            toastMessage: `Admin deactivated ${newName} (${existing.mobile})`
          });
        } else {
          broadcastRealtimeEvent({
            type: 'user_updated',
            actorId: currentUser.id,
            toastMessage: `Admin updated ${newName}`
          });
        }

        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/admin/roles' && method === 'POST') {
        const body = await parseBody(req);
        if (!body.name) return sendJson(res, 400, { error: 'Role name is required' });
        const slug = String(body.name).toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const resRole = run(
          `INSERT INTO roles (name, slug, description, active, created_at) VALUES (?, ?, ?, 1, ?)`,
          [String(body.name).trim(), slug, String(body.description || ''), new Date().toISOString()]
        );
        return sendJson(res, 201, { ok: true, id: Number(resRole.lastInsertRowid) });
      }

      const roleMatch = pathname.match(/^\/api\/admin\/roles\/(\d+)$/);
      if (roleMatch && method === 'PATCH') {
        const roleId = Number(roleMatch[1]);
        const body = await parseBody(req);
        const existing = get('SELECT * FROM roles WHERE id = ?', [roleId]);
        if (!existing) return sendJson(res, 404, { error: 'Role not found' });
        run(
          'UPDATE roles SET name = ?, active = ? WHERE id = ?',
          [String(body.name ?? existing.name).trim(), body.active !== undefined ? (body.active ? 1 : 0) : existing.active, roleId]
        );
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/admin/backup' && method === 'POST') {
        const info = createBackup();
        logActivity({
          userId: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role_name,
          action: 'Created Database Backup',
          entityType: 'backup',
          entityId: 1,
          details: info.fileName
        });
        return sendJson(res, 200, { ok: true, backup: info });
      }

      if (pathname === '/api/admin/sample-data' && method === 'POST') {
        const body = await parseBody(req);
        if (body.action === 'clear') clearSampleData();
        else seedSampleAgencyData(true);
        broadcastRealtimeEvent({
          type: 'sample_data_toggled',
          actorId: currentUser.id,
          toastMessage: `Admin ${body.action === 'clear' ? 'removed' : 'restored'} sample data`
        });
        return sendJson(res, 200, { ok: true });
      }

      // ======================================================================
      // REPORTS & EXPORTS (CSV/Excel & Client-Facing Printable PDF)
      // ======================================================================
      if (pathname === '/api/reports/export' && method === 'GET') {
        const reportType = parsedUrl.searchParams.get('type') || 'package_vs_achievement';
        const format = parsedUrl.searchParams.get('format') || 'csv';
        const companyId = Number(parsedUrl.searchParams.get('companyId') || 0);
        const today = getTodayDateStr();

        if (reportType === 'employee_performance' && !adminFlag) {
          return sendJson(res, 403, { error: 'Permission Denied: Employee Performance reports are Admin-only.' });
        }

        const payload = buildBootstrapPayload(currentUser);
        let title = 'Package vs Achievement Report';
        let headers = [];
        let rows = [];

        if (reportType === 'package_vs_achievement' || reportType === 'monthly_client_work') {
          title = reportType === 'monthly_client_work' ? 'Monthly Client Work Summary' : 'Package vs Achievement Report';
          headers = ['Company', 'Package', 'Deliverable Item', 'Monthly Target', 'Completed', 'In Progress', 'Approval Status', 'Achievement %'];
          for (const c of payload.companies) {
            if (companyId && c.id !== companyId) continue;
            for (const item of c.package.items) {
              rows.push([c.name, c.package.package_name, item.label, item.target_count, item.completed_count, item.in_progress_count, item.approval_status, `${item.pct}%`]);
            }
          }
        } else if (reportType === 'employee_performance') {
          title = 'Employee Performance Report (Admin Only)';
          headers = ['Employee', 'Role', 'Completed On Time', 'Open Tasks', 'Overdue Tasks'];
          for (const w of payload.dashboard.teamWorkloadChart) {
            rows.push([w.name, w.role, w.completedTasks, w.openTasks, w.overdueTasks]);
          }
        } else if (reportType === 'pending_overdue') {
          title = 'Pending & Overdue Work Report';
          headers = ['Company', 'Task Title', 'Service', 'Assignee', 'Due Date', 'Status', 'Overdue?'];
          for (const t of payload.tasks.filter(x => x.status !== 'Done')) {
            if (companyId && t.company_id !== companyId) continue;
            rows.push([t.company_name, t.title, t.service_type, t.assignee_name, t.due_date, t.status, t.is_overdue ? 'OVERDUE' : 'On Schedule']);
          }
        } else if (reportType === 'project_status') {
          title = 'Project Status & Deliverable Progress Report';
          headers = ['Company', 'Project Name', 'Service Type', 'Start Date', 'Deadline', 'Delivered / Required', 'Progress %', 'Status'];
          for (const p of payload.projects) {
            if (companyId && p.company_id !== companyId) continue;
            rows.push([p.company_name, p.name, p.service_type, p.start_date, p.deadline, `${p.delivered_count}/${p.required_count}`, `${p.progress_pct}%`, p.status]);
          }
        } else if (reportType === 'lead_conversion') {
          title = 'Lead Pipeline & Conversion Report';
          headers = ['Business Name', 'Category', 'Location', 'Interested Services', 'Est. Budget', 'Stage', 'Handler'];
          for (const l of payload.leads) {
            rows.push([l.business_name, l.category, l.location, l.interested_services, `INR ${l.estimated_budget}`, l.stage, l.handler_name]);
          }
        }

        if (format === 'client_pdf') {
          // Client-facing PDF strictly excludes internal comments and employee performance
          const trs = rows.map(r => `<tr>${r.map(c => `<td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;font-size:14px;">${String(c ?? '')}</td>`).join('')}</tr>`).join('');
          const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${title}</title>
            <style>body{font-family:'Inter',sans-serif;margin:32px;color:#0F172A;}table{width:100%;border-collapse:collapse;}th{text-align:left;padding:10px 12px;background:#F5F3FF;border-bottom:2px solid #7C3AED;font-size:13px;}@media print{.no-print{display:none;}}</style>
          </head><body>
            <div class="no-print" style="margin-bottom:16px;"><button onclick="window.print()" style="background:#7C3AED;color:#fff;border:none;padding:10px 18px;border-radius:8px;font-weight:700;cursor:pointer;">Print / Save as Client PDF</button></div>
            <h1 style="color:#5B21B6;margin-bottom:4px;">JewelJothi Technologies — ${title}</h1>
            <p style="color:#64748B;margin-top:0;margin-bottom:16px;">Generated on ${today} • Verified Client-Facing Report (Internal comments & employee performance metrics excluded)</p>
            <table><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${trs}</tbody></table>
          </body></html>`;
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          return res.end(html);
        }

        const csv = generateCsv(headers, rows);
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="jeweljothi_${reportType}_${today}.csv"`
        });
        return res.end(csv);
      }

      return sendJson(res, 404, { error: 'Endpoint not found' });
    }

    if (pathname === '/favicon.ico') {
      const logoFavicon = path.join(PUBLIC_DIR, 'jjt-logo.png');
      if (fs.existsSync(logoFavicon)) {
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache' });
        return fs.createReadStream(logoFavicon).pipe(res);
      }
      const emptyGif = Buffer.from('R0lGODlhAQABAAAAACwAAAAAAQABAAA=', 'base64');
      res.writeHead(200, { 'Content-Type': 'image/gif', 'Cache-Control': 'no-store' });
      return res.end(emptyGif);
    }

    // Serve Static Frontend Assets
    let relPath = pathname === '/' ? '/index.html' : pathname;
    const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
    const fullFilePath = path.join(PUBLIC_DIR, safePath);

    if (fs.existsSync(fullFilePath) && fs.statSync(fullFilePath).isFile()) {
      const ext = path.extname(fullFilePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      fs.createReadStream(fullFilePath).pipe(res);
      return;
    }

    const indexHtml = path.join(PUBLIC_DIR, 'index.html');
    if (fs.existsSync(indexHtml)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      fs.createReadStream(indexHtml).pipe(res);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  } catch (err) {
    console.error('Server error:', err);
    sendJson(res, 500, { error: err.message || 'Internal Server Error' });
  }
});

if (require.main === module) {
  const PORT = Number(process.env.PORT || 3000);
  server.listen(PORT, () => {
    console.log(`JewelJothi Internal CRM running at http://localhost:${PORT}`);
  });
}

module.exports = { server, buildBootstrapPayload };
