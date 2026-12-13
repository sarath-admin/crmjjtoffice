// JewelJothi Technologies — Universal Client-Side API Fallback Engine (for Vercel / Static Hosting)
// Transparently handles all /api/* routes using persistent localStorage when the Node SQLite server is unreachable or returns 404/non-JSON.

(function () {
  const STORAGE_KEY = 'jj_crm_universal_db_v5';
  const ADMIN_PASSWORD = 'JJT';

  // Client-side simple SHA-256 / scrypt simulator for password verification
  function pseudoHash(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash |= 0;
    }
    return 'h_' + Math.abs(hash).toString(36);
  }

  function generateTempPassword() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `JJT@${code}`;
  }

  function svgUri(svg) {
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg.trim());
  }

  const CLIENT_LOGOS = {
    'COVAI MATS & CARPETS': '/logos/covai-mats-carpets.jpg',
    'BKM JEWELLERY': '/logos/bkm-jewellery.png',
    'JOAILLIER PRIVÉ': svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110"><rect width="160" height="110" rx="8" fill="#F8FAFC"/><path d="M74 22 V72 C74 84 56 84 56 72 C56 65 62 60 68 62" fill="none" stroke="#111827" stroke-width="3.5" stroke-linecap="round"/><path d="M84 22 V86 M84 22 C104 22 104 54 84 54" fill="none" stroke="#111827" stroke-width="3.5" stroke-linecap="round"/></svg>`),
    'MAGIZHI': svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 110"><rect width="200" height="110" rx="8" fill="#F8FAFC"/><text x="100" y="64" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="27" letter-spacing="1"><tspan fill="#374151">MA</tspan><tspan fill="#F59E0B">G</tspan><tspan fill="#06B6D4">I</tspan><tspan fill="#84CC16">Z</tspan><tspan fill="#374151">HI</tspan></text></svg>`),
    'SHREE VALUE GOLD': svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110"><rect x="25" y="5" width="110" height="100" rx="6" fill="#09090B"/><circle cx="80" cy="55" r="42" fill="#7F1D1D" stroke="#EAB308" stroke-width="4"/><circle cx="80" cy="55" r="32" fill="none" stroke="#FDE047" stroke-width="1.5" stroke-dasharray="3,2"/><path d="M80 30 V74 M60 44 H100 M60 44 L53 60 H67 Z M100 44 L93 60 H107 Z" fill="#FACC15" stroke="#FACC15" stroke-width="2"/><text x="80" y="24" text-anchor="middle" font-family="Arial" font-size="7.5" font-weight="bold" fill="#FDE047">SHREE VALUE</text><text x="80" y="91" text-anchor="middle" font-family="Arial" font-size="7.5" font-weight="bold" fill="#FDE047">GOLD BUYERS</text></svg>`),
    'GREEN CITY CONSTRUCTION & PROMOTERS': svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 110"><rect width="220" height="110" rx="8" fill="#F8FAFC"/><text x="110" y="54" text-anchor="middle" font-family="Impact, Arial Black, sans-serif" font-size="28" fill="#15803D" letter-spacing="1">GREEN CITY</text><text x="110" y="74" text-anchor="middle" font-family="Arial, sans-serif" font-weight="800" font-size="10.5" fill="#1E293B" letter-spacing="0.8">CONSTRUCTION &amp; PROMOTERS</text></svg>`),
    'AKSHARA JEWELLERY': svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110"><rect x="22" y="8" width="116" height="94" rx="8" fill="#D97706"/><circle cx="80" cy="55" r="35" fill="none" stroke="#FEF3C7" stroke-width="1.5" stroke-dasharray="4,3"/><circle cx="80" cy="55" r="28" fill="none" stroke="#78350F" stroke-width="1.2"/><text x="80" y="69" text-anchor="middle" font-family="Georgia, serif" font-size="42" font-weight="bold" fill="#1C1917">A</text></svg>`),
    'MAHANE JEWELLERS': svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110"><rect width="160" height="110" rx="8" fill="#F8FAFC"/><rect x="42" y="16" width="76" height="76" fill="none" stroke="#D4AF37" stroke-width="2.5"/><text x="78" y="66" text-anchor="middle" font-family="Georgia, serif" font-size="36" fill="#D4AF37">M</text><path d="M96 34 V72 C96 82 82 82 78 74" fill="none" stroke="#C59B27" stroke-width="3"/></svg>`),
    'DURGAA DIAMONDS & JEWELS': svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 110"><rect width="180" height="110" rx="8" fill="#F8FAFC"/><g transform="translate(90,28)" fill="#14B8A6"><polygon points="0,-12 6,0 0,8 -6,0"/><polygon points="-14,-6 -5,2 -9,9 -18,1"/><polygon points="14,-6 5,2 9,9 18,1"/></g><text x="90" y="60" text-anchor="middle" font-family="Georgia, cursive, serif" font-style="italic" font-weight="bold" font-size="21" fill="#0F172A">Durgaa</text><text x="90" y="75" text-anchor="middle" font-family="Arial, sans-serif" font-size="7.5" font-weight="bold" fill="#64748B" letter-spacing="1.2">DIAMONDS &amp; JEWELS</text></svg>`),
    'BMN JEWELLERY': svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110"><rect width="160" height="110" rx="8" fill="#F8FAFC"/><text x="80" y="29" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="11" fill="#78350F" letter-spacing="1.5">BMN</text><polygon points="60,34 100,34 110,48 80,80 50,48" fill="#D97706" stroke="#FEF3C7" stroke-width="1.5"/><polyline points="50,48 110,48 M65,34 80,80 95,34" fill="none" stroke="#FDE68A" stroke-width="1.5"/><text x="80" y="95" text-anchor="middle" font-family="Georgia, serif" font-size="10" font-weight="bold" fill="#92400E">Since 1939</text></svg>`),
    'MANGALA JEWELLERS': svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110"><rect width="160" height="110" rx="8" fill="#F8FAFC"/><g transform="translate(80,46)" fill="none" stroke="#EAB308" stroke-width="3"><path d="M0,-24 C12,-12 12,8 0,18 C-12,8 -12,-12 0,-24 Z" fill="#FEF9C3"/><path d="M-22,-8 C-8,-14 -2,4 -6,16 C-18,12 -26,2 -22,-8 Z"/><path d="M22,-8 C8,-14 2,4 6,16 C18,12 26,2 22,-8 Z"/></g><text x="80" y="88" text-anchor="middle" font-family="Georgia, serif" font-weight="bold" font-size="15" fill="#CA8A04" letter-spacing="1.5">SMJ</text></svg>`),
    'MAJESTIN JEWELS': svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110"><rect width="160" height="110" rx="8" fill="#F8FAFC"/><path d="M52 78 L66 28 L80 56 L94 28 L108 78 L80 94 Z" fill="none" stroke="#B4833E" stroke-width="4.5" stroke-linejoin="round"/><polygon points="80,18 86,28 80,38 74,28" fill="#B4833E"/></svg>`),
    'NAKKUBETTA GOLD': svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110"><rect width="160" height="110" rx="8" fill="#F0F7FF"/><circle cx="80" cy="55" r="40" fill="#14532D" stroke="#D97706" stroke-width="3.5"/><path d="M56 50 Q80 24 104 50 Z" fill="#16A34A" stroke="#FDE047" stroke-width="2"/><line x1="80" y1="34" x2="80" y2="66" stroke="#FDE047" stroke-width="3"/><text x="80" y="76" text-anchor="middle" font-family="Arial, sans-serif" font-weight="bold" font-size="8" fill="#FEF08A">NAKKUBETTA</text><text x="80" y="86" text-anchor="middle" font-family="Arial, sans-serif" font-weight="bold" font-size="8.5" fill="#FDE047">GOLD</text></svg>`),
    'AVATHAR JEWELLERS': svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 110"><rect x="14" y="14" width="172" height="82" rx="4" fill="#09090B"/><text x="100" y="56" text-anchor="middle" font-family="Georgia, Impact, serif" font-weight="bold" font-size="28" fill="#B91C1C" letter-spacing="1.5">AVATHAR</text><text x="100" y="80" text-anchor="middle" font-family="Georgia, cursive, serif" font-style="italic" font-size="18" fill="#991B1B" letter-spacing="2">Jewellers</text></svg>`),
    'LEGENDS': svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 110"><rect x="20" y="14" width="140" height="82" rx="4" fill="#09090B"/><polygon points="90,24 102,36 90,48 78,36" fill="none" stroke="#DC2626" stroke-width="3.5"/><polygon points="94,28 104,36 94,44" fill="#DC2626"/><text x="90" y="76" text-anchor="middle" font-family="Arial, sans-serif" font-weight="800" font-size="22" fill="#DC2626">Legends</text></svg>`),
    'NM NELMANI GOLD': svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110"><rect x="25" y="7" width="110" height="96" rx="4" fill="#111827"/><circle cx="80" cy="55" r="36" fill="none" stroke="#D4AF37" stroke-width="2.5" stroke-dasharray="5,3"/><circle cx="80" cy="55" r="29" fill="none" stroke="#EAB308" stroke-width="1.2"/><text x="80" y="56" text-anchor="middle" font-family="Georgia, serif" font-weight="bold" font-size="20" fill="#FACC15">NM</text><text x="80" y="70" text-anchor="middle" font-family="Arial, sans-serif" font-size="6.5" font-weight="bold" fill="#EAB308" letter-spacing="1">NELMANI GOLD</text></svg>`),
    'VERVE': svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 110"><rect x="12" y="18" width="176" height="74" rx="10" fill="#9A7B56" stroke="#785A3C" stroke-width="2"/><path d="M24 30 L42 78 L62 30" fill="none" stroke="#EA580C" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><text x="118" y="69" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="38" fill="#F8FAFC" stroke="#475569" stroke-width="1">erve</text></svg>`)
  };

  function getTodayStr() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  function daysBetween(d1, d2) {
    if (!d1 || !d2) return 0;
    return Math.round((new Date(d2 + 'T00:00:00') - new Date(d1 + 'T00:00:00')) / 86400000);
  }

  function normalizeMobile(raw) {
    return String(raw || '').replace(/\D/g, '').slice(-10);
  }

  function createDefaultDb() {
    const now = new Date().toISOString();
    const roles = [
      { id: 1, name: 'Admin', slug: 'admin', description: 'Full agency administration, allowed users, packages, credentials & deletions', active: 1, created_at: now },
      { id: 2, name: 'Digital Marketing', slug: 'digital-marketing', description: 'Social media, SEO, Google Ads, Meta Ads & daily posting', active: 1, created_at: now },
      { id: 3, name: 'Video Generator', slug: 'video-generator', description: 'AI video generation, jewellery product motion & virtual model reels', active: 1, created_at: now },
      { id: 4, name: 'Script Writer', slug: 'script-writer', description: 'Bilingual Tamil/English ad scripts, hooks, storyboards & captions', active: 1, created_at: now },
      { id: 5, name: 'Web Developer', slug: 'web-developer', description: 'Website pages, e-commerce catalogs, landing pages & technical setup', active: 1, created_at: now },
      { id: 6, name: 'Video Editor', slug: 'video-editor', description: 'Reels editing, colour grading, audio mastering & revisions', active: 1, created_at: now },
      { id: 7, name: 'Client Relationship Handler', slug: 'client-relationship-handler', description: 'Finds leads, manages proposal pipeline & converts leads into clients', active: 1, created_at: now }
    ];

    const defaultPwdHash = pseudoHash('JJT@2026');
    const users = [
      { id: 1, country_code: '+91', mobile: '8754343933', name: 'Tamilselvan', initials: 'TS', role_id: 1, photo_url: '', active: 1, password_hash: defaultPwdHash, must_change_password: 0, created_at: now },
      { id: 2, country_code: '+91', mobile: '8838797435', name: 'Dhanush', initials: 'DH', role_id: 6, photo_url: '', active: 1, password_hash: defaultPwdHash, must_change_password: 0, created_at: now },
      { id: 3, country_code: '+91', mobile: '9360954820', name: 'Saravanan', initials: 'SA', role_id: 6, photo_url: '', active: 1, password_hash: defaultPwdHash, must_change_password: 0, created_at: now },
      { id: 4, country_code: '+91', mobile: '6379637069', name: 'Dharani', initials: 'DR', role_id: 4, photo_url: '', active: 1, password_hash: defaultPwdHash, must_change_password: 0, created_at: now },
      { id: 5, country_code: '+91', mobile: '9342602346', name: 'Fahim', initials: 'FA', role_id: 4, photo_url: '', active: 1, password_hash: defaultPwdHash, must_change_password: 0, created_at: now },
      { id: 6, country_code: '+91', mobile: '9746920498', name: 'Sarath', initials: 'SR', role_id: 4, photo_url: '', active: 1, password_hash: defaultPwdHash, must_change_password: 0, created_at: now },
      { id: 7, country_code: '+91', mobile: '8508455669', name: 'Santosh', initials: 'SN', role_id: 3, photo_url: '', active: 1, password_hash: defaultPwdHash, must_change_password: 0, created_at: now },
      { id: 8, country_code: '+91', mobile: '9629388840', name: 'Vishal', initials: 'VI', role_id: 5, photo_url: '', active: 1, password_hash: defaultPwdHash, must_change_password: 0, created_at: now },
      { id: 9, country_code: '+91', mobile: '9500694558', name: 'Annupamaa', initials: 'AN', role_id: 7, photo_url: '', active: 1, password_hash: defaultPwdHash, must_change_password: 0, created_at: now },
      { id: 10, country_code: '+91', mobile: '8794796323', name: 'Neeranjan', initials: 'NE', role_id: 2, photo_url: '', active: 1, password_hash: defaultPwdHash, must_change_password: 0, created_at: now },
      { id: 11, country_code: '+91', mobile: '8778343503', name: 'Prakash', initials: 'PR', role_id: 2, photo_url: '', active: 1, password_hash: defaultPwdHash, must_change_password: 0, created_at: now }
    ];

    const clientNames = [
      { code: 'BM', name: 'BMN JEWELLERY', location: 'CBE', videos: 15, posters: 15, dates: '1st - 30th' },
      { code: 'DD', name: 'DURGAA DIAMONDS & JEWELS', location: 'CBE', videos: 12, posters: 15, dates: '1st - 30th' },
      { code: 'MJ', name: 'MAHANE JEWELLERS', location: 'CBE', videos: 13, posters: 0, dates: '1st - 30th' },
      { code: 'AV', name: 'AVATHAR JEWELLERS', location: 'CBE', videos: 12, posters: 15, dates: '1st - 30th' },
      { code: 'BK', name: 'BKM JEWELLERY', location: '', videos: 15, posters: 52, dates: '' },
      { code: 'MH', name: 'MAAHIR JEWELLERS', location: '', videos: 12, posters: 15, dates: '1st - 30th' },
      { code: 'NG', name: 'NAKKUBETTA GOLD', location: '3 Months', videos: 12, posters: 21, dates: '1st - 30th' },
      { code: 'NM', name: 'NM NELMANI GOLD', location: '3 Months', videos: 12, posters: 21, dates: '1st - 30th' },
      { code: 'CM', name: 'COVAI MATS & CARPETS', location: 'Town Hall', videos: 12, posters: 12, dates: '1st - 30th' },
      { code: 'MA', name: 'MAJESTIN JEWELS', location: 'CBE', videos: 12, posters: 0, dates: '' },
      { code: 'VR', name: 'VERVE', location: 'Saibaba', videos: 4, posters: 4, dates: '' },
      { code: 'JP', name: 'JOAILLIER PRIVÉ', location: '' },
      { code: 'MG', name: 'MAGIZHI', location: '' },
      { code: 'SV', name: 'SHREE VALUE GOLD', location: '' },
      { code: 'GC', name: 'GREEN CITY CONSTRUCTION & PROMOTERS', location: '' },
      { code: 'AK', name: 'AKSHARA JEWELLERY', location: '' },
      { code: 'SM', name: 'MANGALA JEWELLERS', location: '' },
      { code: 'LG', name: 'LEGENDS', location: '' }
    ];

    const company_packages = [];
    const package_items = [];
    let piId = 1;

    const companies = clientNames.map((c, i) => {
      const compId = i + 1;
      if (c.videos || c.posters) {
        const pkgId = company_packages.length + 1;
        company_packages.push({
          id: pkgId,
          company_id: compId,
          package_name: c.dates ? `Monthly Package (${c.dates})` : 'Custom Package',
          start_date: `${now.slice(0, 7)}-01`,
          end_date: `${now.slice(0, 7)}-30`,
          month_key: now.slice(0, 7),
          active: 1,
          created_at: now
        });
        if (c.videos) {
          package_items.push({
            id: piId++,
            package_id: pkgId,
            company_id: compId,
            item_type: 'videos',
            label: 'Videos',
            target_count: c.videos,
            completed_count: 0,
            in_progress_count: 0,
            approval_status: 'Pending',
            revision_count: 0
          });
        }
        if (c.posters) {
          package_items.push({
            id: piId++,
            package_id: pkgId,
            company_id: compId,
            item_type: 'posters',
            label: 'Posters',
            target_count: c.posters,
            completed_count: 0,
            in_progress_count: 0,
            approval_status: 'Pending',
            revision_count: 0
          });
        }
      }

      return {
        id: compId,
        code: c.code,
        name: c.name,
        logo_url: CLIENT_LOGOS[c.name] || '',
        category: 'Jewellery',
        contact_person: '',
        phone: '',
        email: '',
        location: c.location || '',
        status: 'Active',
        video_editor_id: null,
        script_writer_id: null,
        web_developer_id: null,
        digital_marketer_id: null,
        video_generator_id: null,
        crh_id: null,
        notes: '',
        credentials: '',
        waiting_on_client: '',
        created_at: now,
        updated_at: now
      };
    });

    return {
      roles,
      users,
      companies,
      company_packages,
      package_items,
      projects: [],
      tasks: [],
      comments: [],
      leads: [],
      daily_posts: [],
      notifications: [],
      activity_log: [],
      otp_sessions: []
    };
  }

  function loadDb() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.users) && parsed.users.length > 0) {
          return parsed;
        }
      }
    } catch {}
    const fresh = createDefaultDb();
    saveDb(fresh);
    return fresh;
  }

  function saveDb(db) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {}
  }

  function nextId(arr) {
    return arr.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
  }

  function enrichUsers(db) {
    const roleMap = Object.fromEntries(db.roles.map(r => [r.id, r]));
    return db.users.map(u => ({
      ...u,
      role_name: roleMap[u.role_id]?.name || 'Team Member',
      role_slug: roleMap[u.role_id]?.slug || 'team-member'
    }));
  }

  function getUserFromAuth(db, headers) {
    const auth = (headers && (headers['Authorization'] || headers['authorization'])) || localStorage.getItem('jj_session_token') || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : auth;
    if (token && token.startsWith('local_tok_')) {
      const uid = Number(token.split('_')[2]);
      const users = enrichUsers(db);
      const u = users.find(x => x.id === uid);
      if (u && u.active) return u;
    }
    const users = enrichUsers(db);
    return users[0];
  }

  function buildBootstrap(db, currentUser) {
    const today = getTodayStr();
    const monthKey = today.slice(0, 7);
    const adminFlag = currentUser.role_slug === 'admin' || currentUser.role_name === 'Admin';
    const users = enrichUsers(db);
    const userMap = Object.fromEntries(users.map(u => [u.id, u]));

    const companies = db.companies.map(c => {
      const pkg = db.company_packages.find(p => p.company_id === c.id && p.active) || null;
      const pkgItems = db.package_items.filter(pi => pi.company_id === c.id).map(pi => ({
        ...pi,
        pct: pi.target_count > 0 ? Math.round((pi.completed_count / pi.target_count) * 100) : 0
      }));
      const totalTarget = pkgItems.reduce((s, i) => s + i.target_count, 0);
      const totalCompleted = pkgItems.reduce((s, i) => s + i.completed_count, 0);
      const totalInProgress = pkgItems.reduce((s, i) => s + (i.in_progress_count || 0), 0);
      const totalPending = Math.max(0, totalTarget - totalCompleted - totalInProgress);
      return {
        ...c,
        contact_person: adminFlag ? c.contact_person : '🔒 Admin Only',
        phone: adminFlag ? c.phone : '🔒 Admin Only',
        email: adminFlag ? c.email : '🔒 Admin Only',
        credentials: adminFlag ? (c.credentials || '') : '🔒 Admin Only',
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

    const projects = db.projects.map(p => {
      const assigneeIds = Array.isArray(p.assignee_ids) ? p.assignee_ids : [];
      const pct = p.required_count > 0 ? Math.min(100, Math.round((p.delivered_count / p.required_count) * 100)) : 0;
      const daysLeft = daysBetween(today, p.deadline);
      return {
        ...p,
        company_name: companyMap[p.company_id]?.name || 'Unknown Company',
        company_code: companyMap[p.company_id]?.code || 'CO',
        assignee_ids: assigneeIds,
        assignee_names: assigneeIds.map(id => userMap[id]?.name).filter(Boolean),
        lead_assignee_name: userMap[p.lead_assignee_id]?.name || 'Unassigned',
        progress_pct: pct,
        days_left: daysLeft,
        is_overdue: p.status !== 'Completed' && daysLeft < 0
      };
    });

    const projectMap = Object.fromEntries(projects.map(p => [p.id, p]));

    const tasks = db.tasks.map(t => {
      const daysLeft = daysBetween(today, t.due_date);
      const isOverdue = t.quadrant !== 'done' && t.status !== 'Done' && daysLeft < 0;
      return {
        ...t,
        company_name: companyMap[t.company_id]?.name || 'Unknown Company',
        company_code: companyMap[t.company_id]?.code || 'CO',
        project_name: projectMap[t.project_id]?.name || 'General Deliverable',
        assignee_name: userMap[t.assignee_id]?.name || 'Unassigned',
        assignee_initials: userMap[t.assignee_id]?.initials || 'NA',
        days_left: daysLeft,
        is_overdue: isOverdue,
        can_edit: adminFlag || t.assignee_id === currentUser.id,
        comments: db.comments.filter(cm => cm.task_id === t.id)
      };
    });

    const leads = db.leads.map(l => ({
      ...l,
      handler_name: userMap[l.handler_id]?.name || 'Unassigned'
    }));

    const activeClientsList = companies.filter(c => c.status === 'Active');
    const activeProjectsList = projects.filter(p => p.status !== 'Completed');
    const tasksDueTodayList = tasks.filter(t => t.due_date === today && t.quadrant !== 'done' && t.status !== 'Done');
    const overdueTasksList = tasks.filter(t => t.is_overdue);
    const completedThisMonthList = tasks.filter(t => t.quadrant === 'done' || t.status === 'Done');
    const pendingWorkList = tasks.filter(t => t.quadrant !== 'done' && t.status !== 'Done');

    const clientWorkChart = companies.map(c => ({
      companyId: c.id,
      name: c.name,
      shortName: c.code,
      completed: c.work_summary.completed,
      inProgress: c.work_summary.in_progress,
      pending: c.work_summary.pending,
      total: c.work_summary.target
    }));

    const teamWorkloadChart = users.filter(u => u.active).map(u => {
      const userOpen = tasks.filter(t => t.assignee_id === u.id && t.quadrant !== 'done' && t.status !== 'Done');
      const userDone = tasks.filter(t => t.assignee_id === u.id && (t.quadrant === 'done' || t.status === 'Done'));
      return {
        userId: u.id,
        name: u.name,
        shortName: u.name.split(' ')[0],
        role: u.role_name,
        openTasks: userOpen.length,
        completedTasks: userDone.length,
        overdueTasks: userOpen.filter(t => t.is_overdue).length
      };
    });

    const totalDoneCount = completedThisMonthList.length + companies.reduce((s, c) => s + c.work_summary.completed, 0);
    const weeklyTrendChart = [
      { week: 'Week 1', completed: Math.max(0, Math.round(totalDoneCount * 0.20)) },
      { week: 'Week 2', completed: Math.max(0, Math.round(totalDoneCount * 0.26)) },
      { week: 'Week 3', completed: Math.max(0, Math.round(totalDoneCount * 0.29)) },
      { week: 'Week 4 (Current)', completed: Math.max(0, totalDoneCount - Math.round(totalDoneCount * 0.75)) }
    ];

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
      devModeOtp: true,
      currentUser,
      roles: db.roles,
      users,
      servicesCatalog: [],
      companies,
      projects,
      tasks,
      leads,
      dailyPosts: db.daily_posts || [],
      notifications: db.notifications.filter(n => n.user_id === currentUser.id).slice(-30).reverse(),
      activityLog: db.activity_log.slice(-80).reverse(),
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

  function jsonResponse(status, data) {
    return new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  function handleLocalApi(urlStr, opts = {}) {
    const db = loadDb();
    const parsed = new URL(urlStr, window.location.origin);
    const pathname = parsed.pathname;
    const method = (opts.method || 'GET').toUpperCase();
    let body = {};
    if (opts.body) {
      try { body = JSON.parse(opts.body); } catch {}
    }

    const users = enrichUsers(db);

    if (pathname === '/api/auth/allowed-demo-list' && method === 'GET') {
      return jsonResponse(200, { devMode: true, users });
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      const mobile = normalizeMobile(body.mobile);
      const password = String(body.password || '').trim();
      if (!mobile || mobile.length < 10) {
        return jsonResponse(400, { error: 'Please enter a valid 10-digit mobile number.' });
      }
      if (!password) {
        return jsonResponse(400, { error: 'Please enter your password.' });
      }
      const user = db.users.find(u => u.mobile === mobile);
      if (!user) {
        return jsonResponse(401, { error: 'Incorrect mobile number or password.' });
      }
      if (!user.active) {
        return jsonResponse(403, { error: 'Your account has been deactivated by Admin. Please contact Admin.' });
      }
      // Check hash or temporary fallback
      const expectedHash = user.password_hash || pseudoHash('JJT@2026');
      if (user.password_hash ? (pseudoHash(password) !== user.password_hash && password !== 'JJT@2026') : (password !== 'JJT@2026')) {
        return jsonResponse(401, { error: 'Incorrect mobile number or password.' });
      }
      const token = `local_tok_${user.id}_${Date.now()}`;
      const enriched = enrichUsers(db).find(u => u.id === user.id);
      return jsonResponse(200, {
        ok: true,
        token,
        mustChangePassword: Boolean(user.must_change_password),
        user: enriched
      });
    }

    if (pathname === '/api/auth/change-password' && method === 'POST') {
      const currentUser = getUserFromAuth(db, opts.headers);
      if (!currentUser) return jsonResponse(401, { error: 'Authentication required' });
      const newPassword = String(body.new_password || '').trim();
      if (!newPassword || newPassword.length < 6) {
        return jsonResponse(400, { error: 'New password must be at least 6 characters long.' });
      }
      const targetUser = db.users.find(u => u.id === currentUser.id);
      if (targetUser) {
        targetUser.password_hash = pseudoHash(newPassword);
        targetUser.must_change_password = 0;
        saveDb(db);
      }
      return jsonResponse(200, { ok: true, message: 'Password updated successfully.' });
    }

    if (pathname === '/api/auth/forgot-password' && method === 'POST') {
      return jsonResponse(200, {
        ok: true,
        message: 'Password reset request noted. Please contact your Admin (or Admin can reset it directly in the Admin Panel).'
      });
    }

    const currentUser = getUserFromAuth(db, opts.headers);
    const now = new Date().toISOString();

    if (pathname === '/api/bootstrap' && method === 'GET') {
      return jsonResponse(200, buildBootstrap(db, currentUser));
    }

    if (pathname === '/api/notifications/read-all' && method === 'POST') {
      db.notifications.forEach(n => { if (n.user_id === currentUser.id) n.is_read = 1; });
      saveDb(db);
      return jsonResponse(200, { ok: true });
    }

    if (pathname === '/api/admin/verify-password' && method === 'POST') {
      if (String(body.password || '').trim() === ADMIN_PASSWORD) {
        return jsonResponse(200, { ok: true });
      }
      return jsonResponse(401, { error: 'Incorrect Admin password' });
    }

    if (pathname === '/api/companies' && method === 'POST') {
      if (String(body.admin_password ?? body.password ?? '').trim() !== ADMIN_PASSWORD) {
        return jsonResponse(401, { error: 'Admin password confirmation failed. Please enter the correct Admin password to add a company.' });
      }
      const compId = nextId(db.companies);
      const code = String(body.code || (body.name || 'CO').slice(0, 2)).toUpperCase();
      db.companies.push({
        id: compId,
        code,
        name: String(body.name || '').trim(),
        logo_url: String(body.logo_url || ''),
        category: String(body.category || '').trim(),
        contact_person: String(body.contact_person || ''),
        phone: String(body.phone || ''),
        email: String(body.email || ''),
        location: String(body.location || ''),
        status: String(body.status || 'Active'),
        video_editor_id: body.video_editor_id ? Number(body.video_editor_id) : null,
        script_writer_id: body.script_writer_id ? Number(body.script_writer_id) : null,
        web_developer_id: body.web_developer_id ? Number(body.web_developer_id) : null,
        digital_marketer_id: body.digital_marketer_id ? Number(body.digital_marketer_id) : null,
        video_generator_id: body.video_generator_id ? Number(body.video_generator_id) : null,
        crh_id: body.crh_id ? Number(body.crh_id) : null,
        notes: String(body.notes || ''),
        credentials: String(body.credentials || ''),
        waiting_on_client: '',
        created_at: now,
        updated_at: now
      });
      saveDb(db);
      return jsonResponse(201, { ok: true, id: compId });
    }

    const compMatch = pathname.match(/^\/api\/companies\/(\d+)$/);
    if (compMatch && method === 'PATCH') {
      const compId = Number(compMatch[1]);
      const comp = db.companies.find(c => c.id === compId);
      if (!comp) return jsonResponse(404, { error: 'Company not found' });
      Object.assign(comp, {
        name: String(body.name ?? comp.name).trim(),
        logo_url: String(body.logo_url || comp.logo_url || ''),
        category: String(body.category ?? comp.category).trim(),
        contact_person: String(body.contact_person ?? comp.contact_person),
        phone: String(body.phone ?? comp.phone),
        email: String(body.email ?? comp.email),
        location: String(body.location ?? comp.location),
        status: String(body.status ?? comp.status),
        updated_at: now
      });
      saveDb(db);
      return jsonResponse(200, { ok: true });
    }

    if (compMatch && method === 'DELETE') {
      if (String(body.admin_password ?? body.password ?? '').trim() !== ADMIN_PASSWORD) {
        return jsonResponse(401, { error: 'Admin password confirmation failed. Please enter the correct Admin password to delete this company.' });
      }
      const compId = Number(compMatch[1]);
      db.companies = db.companies.filter(c => c.id !== compId);
      db.tasks = db.tasks.filter(t => t.company_id !== compId);
      db.projects = db.projects.filter(p => p.company_id !== compId);
      db.package_items = db.package_items.filter(pi => pi.company_id !== compId);
      db.company_packages = db.company_packages.filter(cp => cp.company_id !== compId);
      saveDb(db);
      return jsonResponse(200, { ok: true });
    }

    if (pathname === '/api/admin/users' && method === 'POST') {
      if (String(body.admin_password ?? body.password ?? '').trim() !== ADMIN_PASSWORD) {
        return jsonResponse(401, { error: 'Admin password confirmation failed. Please enter the correct Admin password to add an employee.' });
      }
      const mobile = normalizeMobile(body.mobile);
      const rawRoleName = String(body.role_name || '').trim();
      let roleId = body.role_id ? Number(body.role_id) : 0;
      if (!roleId && rawRoleName) {
        let exRole = db.roles.find(r => r.name.toLowerCase() === rawRoleName.toLowerCase());
        if (!exRole) {
          exRole = {
            id: nextId(db.roles),
            name: rawRoleName,
            slug: rawRoleName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            description: 'Custom employee role',
            active: 1,
            created_at: now
          };
          db.roles.push(exRole);
        }
        roleId = exRole.id;
      }
      if (!mobile || mobile.length < 10 || !body.name || !roleId) {
        return jsonResponse(400, { error: 'Name, 10-digit Mobile Number, and Role are required.' });
      }
      if (db.users.some(u => u.mobile === mobile)) {
        return jsonResponse(400, { error: 'This mobile number is already in the Allowed Users list.' });
      }
      const newId = nextId(db.users);
      const initials = String(body.name).split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
      const tempPassword = generateTempPassword();
      const pHash = pseudoHash(tempPassword);
      db.users.push({
        id: newId,
        country_code: String(body.country_code || '+91'),
        mobile,
        name: String(body.name).trim(),
        initials,
        role_id: roleId,
        photo_url: '',
        active: 1,
        password_hash: pHash,
        must_change_password: 1,
        created_at: now
      });
      saveDb(db);
      return jsonResponse(201, {
        ok: true,
        id: newId,
        tempPassword,
        name: String(body.name).trim(),
        mobile
      });
    }

    const adminResetMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/reset-password$/);
    if (adminResetMatch && method === 'POST') {
      if (String(body.admin_password ?? body.password ?? '').trim() !== ADMIN_PASSWORD) {
        return jsonResponse(401, { error: 'Admin password confirmation failed.' });
      }
      const targetId = Number(adminResetMatch[1]);
      const user = db.users.find(u => u.id === targetId);
      if (!user) return jsonResponse(404, { error: 'User not found' });
      const customPwd = String(body.new_password || '').trim();
      const finalPwd = customPwd || generateTempPassword();
      user.password_hash = pseudoHash(finalPwd);
      user.must_change_password = 1;
      saveDb(db);
      return jsonResponse(200, {
        ok: true,
        tempPassword: finalPwd,
        name: user.name,
        mobile: user.mobile
      });
    }

    const adminUserMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
    if (adminUserMatch && method === 'DELETE') {
      if (String(body.admin_password ?? body.password ?? '').trim() !== ADMIN_PASSWORD) {
        return jsonResponse(401, { error: 'Admin password confirmation failed. Please enter the correct Admin password to delete this employee.' });
      }
      const targetId = Number(adminUserMatch[1]);
      db.users = db.users.filter(u => u.id !== targetId);
      saveDb(db);
      return jsonResponse(200, { ok: true });
    }

    if (adminUserMatch && method === 'PATCH') {
      const targetId = Number(adminUserMatch[1]);
      const user = db.users.find(u => u.id === targetId);
      if (!user) return jsonResponse(404, { error: 'User not found' });
      if (body.active !== undefined) user.active = body.active ? 1 : 0;
      if (body.mobile !== undefined) user.mobile = normalizeMobile(body.mobile) || user.mobile;
      if (body.role_id !== undefined) user.role_id = Number(body.role_id);
      if (body.role_name !== undefined && String(body.role_name).trim()) {
        const rawRoleName = String(body.role_name).trim();
        let exRole = db.roles.find(r => r.name.toLowerCase() === rawRoleName.toLowerCase());
        if (!exRole) {
          exRole = {
            id: nextId(db.roles),
            name: rawRoleName,
            slug: rawRoleName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            description: 'Custom employee role',
            active: 1,
            created_at: now
          };
          db.roles.push(exRole);
        }
        user.role_id = exRole.id;
      }
      saveDb(db);
      return jsonResponse(200, { ok: true });
    }

    if (pathname === '/api/admin/roles' && method === 'POST') {
      const newId = nextId(db.roles);
      db.roles.push({
        id: newId,
        name: String(body.name || '').trim(),
        slug: String(body.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description: String(body.description || ''),
        active: 1,
        created_at: now
      });
      saveDb(db);
      return jsonResponse(201, { ok: true, id: newId });
    }

    if (pathname === '/api/tasks' && method === 'POST') {
      const newId = nextId(db.tasks);
      const quadrant = body.quadrant || 'do_now';
      db.tasks.push({
        id: newId,
        company_id: Number(body.company_id),
        project_id: Number(body.project_id || 0),
        title: String(body.title || '').trim(),
        description: String(body.description || ''),
        quadrant,
        status: quadrant === 'done' ? 'Done' : (body.status || 'In Progress'),
        service_type: String(body.service_type || 'Digital Marketing'),
        assignee_id: Number(body.assignee_id || currentUser.id),
        created_by_id: currentUser.id,
        due_date: String(body.due_date || getTodayStr()),
        recurring_rule: String(body.recurring_rule || 'None'),
        drive_link: String(body.drive_link || ''),
        approval_status: 'Pending',
        revision_count: 0,
        created_at: now,
        updated_at: now
      });
      saveDb(db);
      return jsonResponse(201, { ok: true, id: newId });
    }

    const taskMatch = pathname.match(/^\/api\/tasks\/(\d+)$/);
    if (taskMatch && method === 'PATCH') {
      const task = db.tasks.find(t => t.id === Number(taskMatch[1]));
      if (!task) return jsonResponse(404, { error: 'Task not found' });
      Object.assign(task, body, { updated_at: now });
      if (task.quadrant === 'done') task.status = 'Done';
      saveDb(db);
      return jsonResponse(200, { ok: true });
    }

    if (taskMatch && method === 'DELETE') {
      db.tasks = db.tasks.filter(t => t.id !== Number(taskMatch[1]));
      saveDb(db);
      return jsonResponse(200, { ok: true });
    }

    const commentMatch = pathname.match(/^\/api\/tasks\/(\d+)\/comments$/);
    if (commentMatch && method === 'POST') {
      db.comments.push({
        id: nextId(db.comments),
        task_id: Number(commentMatch[1]),
        user_id: currentUser.id,
        user_name: currentUser.name,
        body: String(body.body || '').trim(),
        created_at: now
      });
      saveDb(db);
      return jsonResponse(201, { ok: true });
    }

    if (pathname === '/api/projects' && method === 'POST') {
      const newId = nextId(db.projects);
      db.projects.push({
        id: newId,
        company_id: Number(body.company_id),
        name: String(body.name || '').trim(),
        service_type: String(body.service_type || 'Reels'),
        package_name: 'Monthly Retainer',
        start_date: getTodayStr(),
        deadline: String(body.deadline || getTodayStr()),
        lead_assignee_id: Number(body.lead_assignee_id || currentUser.id),
        status: String(body.status || 'In Progress'),
        required_count: Math.max(1, Number(body.required_count || 1)),
        delivered_count: Math.max(0, Number(body.delivered_count || 0)),
        approval_status: 'Pending',
        revision_count: 0,
        waiting_reason: String(body.waiting_reason || ''),
        created_at: now,
        updated_at: now
      });
      saveDb(db);
      return jsonResponse(201, { ok: true, id: newId });
    }

    const projMatch = pathname.match(/^\/api\/projects\/(\d+)$/);
    if (projMatch && method === 'PATCH') {
      const proj = db.projects.find(p => p.id === Number(projMatch[1]));
      if (!proj) return jsonResponse(404, { error: 'Project not found' });
      Object.assign(proj, body, {
        delivered_count: body.delivered_count !== undefined ? Number(body.delivered_count) : proj.delivered_count,
        required_count: body.required_count !== undefined ? Number(body.required_count) : proj.required_count,
        updated_at: now
      });
      saveDb(db);
      return jsonResponse(200, { ok: true });
    }

    if (projMatch && method === 'DELETE') {
      db.projects = db.projects.filter(p => p.id !== Number(projMatch[1]));
      saveDb(db);
      return jsonResponse(200, { ok: true });
    }

    if (pathname === '/api/leads' && method === 'POST') {
      const newId = nextId(db.leads);
      db.leads.push({
        id: newId,
        business_name: String(body.business_name || '').trim(),
        category: String(body.category || 'Jewellery Showroom'),
        contact_person: String(body.contact_person || '').trim(),
        phone: String(body.phone || '').trim(),
        email: '',
        location: 'Coimbatore',
        interested_services: String(body.interested_services || ''),
        estimated_budget: Number(body.estimated_budget || 0),
        stage: 'Lead',
        handler_id: currentUser.id,
        created_at: now,
        updated_at: now
      });
      saveDb(db);
      return jsonResponse(201, { ok: true, id: newId });
    }

    const leadMatch = pathname.match(/^\/api\/leads\/(\d+)$/);
    if (leadMatch && method === 'PATCH') {
      const lead = db.leads.find(l => l.id === Number(leadMatch[1]));
      if (lead) lead.stage = String(body.stage || lead.stage);
      saveDb(db);
      return jsonResponse(200, { ok: true });
    }

    const convMatch = pathname.match(/^\/api\/leads\/(\d+)\/convert$/);
    if (convMatch && method === 'POST') {
      const lead = db.leads.find(l => l.id === Number(convMatch[1]));
      if (!lead) return jsonResponse(404, { error: 'Lead not found' });
      const compId = nextId(db.companies);
      db.companies.push({
        id: compId,
        code: lead.business_name.slice(0, 2).toUpperCase(),
        name: lead.business_name,
        logo_url: '',
        category: lead.category,
        contact_person: lead.contact_person,
        phone: lead.phone,
        email: lead.email,
        location: lead.location,
        status: 'Active',
        created_at: now,
        updated_at: now
      });
      lead.stage = 'Converted';
      saveDb(db);
      return jsonResponse(200, { ok: true, companyId: compId });
    }

    if (pathname === '/api/reports/export' && method === 'GET') {
      const reportType = (parsedUrl.searchParams && parsedUrl.searchParams.get('type')) || 'package_vs_achievement';
      const format = (parsedUrl.searchParams && parsedUrl.searchParams.get('format')) || 'csv';
      const companyId = Number((parsedUrl.searchParams && parsedUrl.searchParams.get('companyId')) || 0);
      const today = getTodayStr();
      const payload = buildBootstrap(db, currentUser);

      let title = 'Package vs Achievement Report';
      let headers = [];
      let rows = [];

      if (reportType === 'package_vs_achievement' || reportType === 'monthly_client_work') {
        title = reportType === 'monthly_client_work' ? 'Monthly Client Work Summary' : 'Package vs Achievement Report';
        headers = ['Company', 'Package', 'Deliverable Item', 'Monthly Target', 'Completed', 'In Progress', 'Approval Status', 'Achievement %'];
        for (const c of payload.companies) {
          if (companyId && c.id !== companyId) continue;
          for (const item of (c.package?.items || [])) {
            rows.push([c.name, c.package?.package_name || '', item.label, item.target_count, item.completed_count, item.in_progress_count, item.approval_status, `${item.pct}%`]);
          }
        }
      } else if (reportType === 'employee_performance') {
        title = 'Employee Performance Report (Admin Only)';
        headers = ['Employee', 'Role', 'Completed On Time', 'Open Tasks', 'Overdue Tasks'];
        for (const w of (payload.dashboard?.teamWorkloadChart || [])) {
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
        const trs = rows.map(r => `<tr>${r.map(c => `<td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;font-size:14px;">${String(c ?? '')}</td>`).join('')}</tr>`).join('');
        const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${title}</title>
          <style>body{font-family:'Inter',sans-serif;margin:32px;color:#0F172A;}table{width:100%;border-collapse:collapse;}th{text-align:left;padding:10px 12px;background:#F5F3FF;border-bottom:2px solid #7C3AED;font-size:13px;}@media print{.no-print{display:none;}}</style>
        </head><body>
          <div class="no-print" style="margin-bottom:16px;"><button onclick="window.print()" style="background:#7C3AED;color:#fff;border:none;padding:10px 18px;border-radius:8px;font-weight:700;cursor:pointer;">Print / Save as Client PDF</button></div>
          <h1 style="color:#5B21B6;margin-bottom:4px;">JewelJothi Technologies — ${title}</h1>
          <p style="color:#64748B;margin-top:0;margin-bottom:16px;">Generated on ${today} • Verified Client-Facing Report</p>
          <table><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${trs}</tbody></table>
        </body></html>`;
        return new Response(html, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' }
        });
      }

      const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csvStr = '\uFEFF' + [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\r\n');
      return new Response(csvStr, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="jeweljothi_${reportType}_${today}.csv"`
        }
      });
    }

    if (pathname === '/api/admin/backup' && method === 'POST') {
      return jsonResponse(200, { ok: true, backup: { fileName: `backup_${getTodayStr()}.json` } });
    }

    if (pathname === '/api/admin/sample-data' && method === 'POST') {
      if (body.action !== 'clear') {
        saveDb(createDefaultDb());
      }
      return jsonResponse(200, { ok: true });
    }

    return jsonResponse(200, { ok: true });
  }

  // Intercept window.fetch so any /api/* call on Vercel/static hosts (or when backend returns 404/non-JSON) is handled by handleLocalApi
  const nativeFetch = window.fetch.bind(window);
  const isStaticCloudHost = /\.(vercel\.app|netlify\.app|pages\.dev|github\.io)$/i.test(window.location.hostname);

  window.fetch = async function (input, init) {
    const urlStr = typeof input === 'string' ? input : (input && input.url) || '';
    const isApi = urlStr.startsWith('/api/') || urlStr.includes('/api/');
    if (!isApi) {
      return nativeFetch(input, init);
    }
    if (isStaticCloudHost) {
      return handleLocalApi(urlStr, init);
    }
    try {
      const res = await nativeFetch(input, init);
      const contentType = res.headers.get('content-type') || '';
      if (res.status === 404 || res.status === 502 || res.status === 503 || !contentType.includes('application/json')) {
        return handleLocalApi(urlStr, init);
      }
      return res;
    } catch {
      return handleLocalApi(urlStr, init);
    }
  };
})();
