const { all, get, run } = require('./db');
const { hashPassword } = require('./crypto');
const { CLIENT_LOGOS, REFERENCE_CLIENTS_DATA } = require('./client-logos');

function seedCoreSystem(force = false) {
  const now = new Date().toISOString();

  // 1. Seed Roles
  const roleCount = get('SELECT COUNT(*) as c FROM roles').c;
  if (roleCount === 0) {
    const rolesList = [
      { name: 'Admin', slug: 'admin', desc: 'Full agency administration, allowed users, packages, credentials & deletions' },
      { name: 'Digital Marketing', slug: 'digital-marketing', desc: 'Social media, SEO, Google Ads, Meta Ads & daily posting' },
      { name: 'Video Generator', slug: 'video-generator', desc: 'AI video generation, jewellery product motion & virtual model reels' },
      { name: 'Script Writer', slug: 'script-writer', desc: 'Bilingual Tamil/English ad scripts, hooks, storyboards & captions' },
      { name: 'Web Developer', slug: 'web-developer', desc: 'Website pages, e-commerce catalogs, landing pages & technical setup' },
      { name: 'Video Editor', slug: 'video-editor', desc: 'Reels editing, colour grading, audio mastering & revisions' },
      { name: 'Client Relationship Handler', slug: 'client-relationship-handler', desc: 'Finds leads, manages proposal pipeline & converts leads into clients' }
    ];
    for (const r of rolesList) {
      run(
        `INSERT INTO roles (name, slug, description, active, created_at) VALUES (?, ?, ?, 1, ?)`,
        [r.name, r.slug, r.desc, now]
      );
    }
  }

  // 2. Seed Official JewelJothi Team Members (when database is fresh or has <= 1 user, or when forced)
  const userCount = get('SELECT COUNT(*) as c FROM users').c;
  if (userCount <= 1 || force) {
    const roleMap = Object.fromEntries(all('SELECT id, name FROM roles').map(r => [r.name, r.id]));
    const officialUsers = [
      { id: 1, country_code: '+91', mobile: '8754343933', name: 'Tamilselvan', initials: 'TS', role: 'Admin' },
      { id: 2, country_code: '+91', mobile: '8838797435', name: 'Dhanush', initials: 'DH', role: 'Video Editor' },
      { id: 3, country_code: '+91', mobile: '9360954820', name: 'Saravanan', initials: 'SA', role: 'Video Editor' },
      { id: 4, country_code: '+91', mobile: '6379637069', name: 'Dharani', initials: 'DR', role: 'Script Writer' },
      { id: 5, country_code: '+91', mobile: '9342602346', name: 'Fahim', initials: 'FA', role: 'Script Writer' },
      { id: 6, country_code: '+91', mobile: '9746920498', name: 'Sarath', initials: 'SR', role: 'Script Writer' },
      { id: 7, country_code: '+91', mobile: '8508455669', name: 'Santosh', initials: 'SN', role: 'Video Generator' },
      { id: 8, country_code: '+91', mobile: '9629388840', name: 'Vishal', initials: 'VI', role: 'Web Developer' },
      { id: 9, country_code: '+91', mobile: '9500694558', name: 'Annupamaa', initials: 'AN', role: 'Client Relationship Handler' },
      { id: 10, country_code: '+91', mobile: '8794796323', name: 'Neeranjan', initials: 'NE', role: 'Digital Marketing' },
      { id: 11, country_code: '+91', mobile: '8778343503', name: 'Prakash', initials: 'PR', role: 'Digital Marketing' }
    ];

    for (const u of officialUsers) {
      const roleId = roleMap[u.role] || 1;
      const existingByName = get('SELECT id, mobile FROM users WHERE LOWER(name) = LOWER(?)', [u.name]);
      const existingByMobile = get('SELECT id, mobile FROM users WHERE mobile = ?', [u.mobile]);
      const target = existingByName || existingByMobile;

      if (target) {
        const nextMobile = target.mobile && !target.mobile.startsWith('98422100') ? target.mobile : u.mobile;
        run(
          `UPDATE users SET name = ?, initials = ?, mobile = ?, role_id = ?, active = 1 WHERE id = ?`,
          [u.name, u.initials, nextMobile, roleId, target.id]
        );
        const curUser = get('SELECT password_hash FROM users WHERE id = ?', [target.id]);
        if (!curUser || !curUser.password_hash) {
          run('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword('JJT@2026'), target.id]);
        }
      } else {
        run(
          `INSERT INTO users (country_code, mobile, name, initials, role_id, active, is_sample, password_hash, must_change_password, created_at)
           VALUES (?, ?, ?, ?, ?, 1, 0, ?, 0, ?)`,
          [u.country_code, u.mobile, u.name, u.initials, roleId, hashPassword('JJT@2026'), now]
        );
      }
    }
  }

  // 3. Seed Services Catalog
  const srvCount = get('SELECT COUNT(*) as c FROM services_catalog').c;
  if (srvCount === 0) {
    const services = [
      { name: 'Reels', category: 'Video & Motion', unit: 'Reels' },
      { name: 'Videos', category: 'Video & Motion', unit: 'Videos' },
      { name: 'AI Video Generation', category: 'Video & Motion', unit: 'AI Videos' },
      { name: 'Posters', category: 'Creative & Social', unit: 'Posters' },
      { name: 'Social Media Posts', category: 'Creative & Social', unit: 'Posts' },
      { name: 'Website Development', category: 'Web & Tech', unit: 'Pages' },
      { name: 'SEO Optimization', category: 'Organic Growth', unit: 'SEO Tasks' },
      { name: 'Google & Meta Ads', category: 'Paid Growth', unit: 'Campaigns' },
      { name: 'Model Photoshoot', category: 'Studio', unit: 'Shoot Sets' }
    ];
    for (const s of services) {
      run(`INSERT INTO services_catalog (name, category, default_unit_label, active) VALUES (?, ?, ?, 1)`, [s.name, s.category, s.unit]);
    }
  }
}

/**
 * Ensures ONLY the 18 official JewelJothi company logos and names are present,
 * and removes all default/sample tasks, projects, leads, daily posts, package counts,
 * and dummy company metadata.
 */
function seedSampleAgencyData(force = false) {
  seedCoreSystem(force);
  const now = new Date().toISOString();

  // 1. Remove all default sample records from tasks, projects, leads, daily_posts, package_items
  const hasSampleTasks = get('SELECT COUNT(*) as c FROM tasks WHERE is_sample = 1').c > 0;
  const hasSampleProjects = get('SELECT COUNT(*) as c FROM projects WHERE is_sample = 1').c > 0;
  const hasSampleLeads = get('SELECT COUNT(*) as c FROM leads WHERE is_sample = 1').c > 0;
  const hasSamplePosts = get('SELECT COUNT(*) as c FROM daily_posts WHERE is_sample = 1').c > 0;

  if (hasSampleTasks || hasSampleProjects || hasSampleLeads || hasSamplePosts) {
    run(`DELETE FROM daily_posts WHERE is_sample = 1`);
    run(`DELETE FROM comments WHERE task_id IN (SELECT id FROM tasks WHERE is_sample = 1)`);
    run(`DELETE FROM tasks WHERE is_sample = 1`);
    run(`DELETE FROM projects WHERE is_sample = 1`);
    run(`DELETE FROM leads WHERE is_sample = 1`);
    run(`DELETE FROM notifications`);
    run(`DELETE FROM activity_log`);
  }

  // 2. Remove excluded clients and all their associated data
  const removedNames = ['SREE THANGAM JEWELLERY', 'SRI MPM JEWELLERY', 'SMART SPACES'];
  for (const rName of removedNames) {
    const remComp = get('SELECT id FROM companies WHERE name = ?', [rName]);
    if (remComp) {
      run(`DELETE FROM daily_posts WHERE company_id = ?`, [remComp.id]);
      run(`DELETE FROM comments WHERE task_id IN (SELECT id FROM tasks WHERE company_id = ?)`, [remComp.id]);
      run(`DELETE FROM tasks WHERE company_id = ?`, [remComp.id]);
      run(`DELETE FROM projects WHERE company_id = ?`, [remComp.id]);
      run(`DELETE FROM package_items WHERE company_id = ?`, [remComp.id]);
      run(`DELETE FROM company_packages WHERE company_id = ?`, [remComp.id]);
      run(`DELETE FROM companies WHERE id = ?`, [remComp.id]);
    }
  }

  // 3. Ensure official JewelJothi companies exist when database is empty or when forced
  const companyCount = get('SELECT COUNT(*) as c FROM companies').c;
  for (let idx = 0; idx < REFERENCE_CLIENTS_DATA.length; idx++) {
    const rc = REFERENCE_CLIENTS_DATA[idx];
    const logoUri = CLIENT_LOGOS[rc.name] || '';
    const existing = get('SELECT id, logo_url FROM companies WHERE name = ?', [rc.name]);
    if (existing) {
      if (!existing.logo_url && logoUri) {
        run(`UPDATE companies SET code = ?, logo_url = ?, updated_at = ? WHERE id = ?`, [rc.code, logoUri, now, existing.id]);
      }
    } else if (companyCount === 0 || force) {
      run(
        `INSERT INTO companies
         (code, name, logo_url, category, contact_person, phone, email, location, status,
          video_editor_id, script_writer_id, web_developer_id, digital_marketer_id, video_generator_id, crh_id,
          notes, credentials_encrypted, waiting_on_client, is_sample, created_at, updated_at)
         VALUES (?, ?, ?, '', '', '', '', '', 'Active', NULL, NULL, NULL, NULL, NULL, NULL, '', '', '', 1, ?, ?)`,
        [rc.code, rc.name, logoUri, now, now]
      );
    }
  }
}

function clearSampleData() {
  run(`DELETE FROM activity_log`);
  run(`DELETE FROM notifications`);
  run(`DELETE FROM comments`);
  run(`DELETE FROM attachments`);
  run(`DELETE FROM daily_posts`);
  run(`DELETE FROM tasks`);
  run(`DELETE FROM project_items`);
  run(`DELETE FROM projects`);
  run(`DELETE FROM leads`);
}

function initDatabaseSeeds() {
  seedCoreSystem();
  seedSampleAgencyData();
}

module.exports = {
  seedCoreSystem,
  seedSampleAgencyData,
  clearSampleData,
  initDatabaseSeeds
};
