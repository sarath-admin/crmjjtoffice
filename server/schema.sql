-- JewelJothi Technologies — Internal CRM Persistent Database Schema

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT DEFAULT '',
  active INTEGER DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  country_code TEXT NOT NULL DEFAULT '+91',
  mobile TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  initials TEXT NOT NULL,
  role_id INTEGER NOT NULL,
  photo_url TEXT DEFAULT '',
  active INTEGER DEFAULT 1,
  is_sample INTEGER DEFAULT 0,
  password_hash TEXT DEFAULT '',
  must_change_password INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (role_id) REFERENCES roles(id)
);

CREATE TABLE IF NOT EXISTS otp_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mobile TEXT NOT NULL,
  otp_code TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER DEFAULT 0,
  resend_available_at INTEGER NOT NULL,
  verified INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS services_catalog (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL,
  default_unit_label TEXT DEFAULT 'Items',
  active INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  logo_url TEXT DEFAULT '',
  category TEXT NOT NULL,
  contact_person TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  location TEXT DEFAULT 'Coimbatore',
  status TEXT NOT NULL DEFAULT 'Active', -- Lead | Active | Paused | Completed
  video_editor_id INTEGER DEFAULT 0,
  script_writer_id INTEGER DEFAULT 0,
  web_developer_id INTEGER DEFAULT 0,
  digital_marketer_id INTEGER DEFAULT 0,
  video_generator_id INTEGER DEFAULT 0,
  crh_id INTEGER DEFAULT 0, -- Client Relationship Handler
  notes TEXT DEFAULT '',
  credentials_encrypted TEXT DEFAULT '',
  waiting_on_client TEXT DEFAULT '',
  is_sample INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS company_packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  package_name TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  month_key TEXT NOT NULL,
  active INTEGER DEFAULT 1,
  created_at TEXT NOT NULL,
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS package_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  package_id INTEGER NOT NULL,
  company_id INTEGER NOT NULL,
  item_type TEXT NOT NULL, -- reels | videos | posters | posts | website_pages | seo_tasks | ads | other
  label TEXT NOT NULL,
  target_count INTEGER NOT NULL DEFAULT 0,
  completed_count INTEGER NOT NULL DEFAULT 0,
  in_progress_count INTEGER NOT NULL DEFAULT 0,
  approval_status TEXT DEFAULT 'Pending', -- Pending | Approved | Revision
  revision_count INTEGER DEFAULT 0,
  FOREIGN KEY (package_id) REFERENCES company_packages(id) ON DELETE CASCADE,
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_name TEXT NOT NULL,
  category TEXT NOT NULL,
  contact_person TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT DEFAULT '',
  location TEXT DEFAULT 'Coimbatore',
  interested_services TEXT DEFAULT '',
  estimated_budget REAL DEFAULT 0,
  stage TEXT NOT NULL DEFAULT 'Lead', -- Lead | Contacted | Meeting | Proposal | Converted
  handler_id INTEGER NOT NULL,
  converted_company_id INTEGER DEFAULT 0,
  notes TEXT DEFAULT '',
  is_sample INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  service_type TEXT NOT NULL, -- Reels | Videos | Website | SEO | Posters | Ads | Other
  package_name TEXT DEFAULT '',
  start_date TEXT NOT NULL,
  deadline TEXT NOT NULL,
  assignee_ids_json TEXT DEFAULT '[]',
  lead_assignee_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'In Progress', -- Not Started | In Progress | Waiting for Client | Review | Completed
  required_count INTEGER NOT NULL DEFAULT 1,
  delivered_count INTEGER NOT NULL DEFAULT 0,
  approval_status TEXT DEFAULT 'Pending', -- Pending | Approved | Revision
  revision_count INTEGER DEFAULT 0,
  waiting_reason TEXT DEFAULT '',
  is_sample INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS project_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'In Progress', -- Pending | In Progress | Waiting Approval | Revision | Delivered
  approval_status TEXT DEFAULT 'Pending',
  revision_count INTEGER DEFAULT 0,
  proof_link TEXT DEFAULT '',
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  project_id INTEGER DEFAULT 0,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  quadrant TEXT NOT NULL DEFAULT 'do_now', -- do_now | schedule | delegate | later | done
  status TEXT NOT NULL DEFAULT 'In Progress', -- Not Started | In Progress | Waiting for Client | Review | Done
  service_type TEXT DEFAULT 'Digital Marketing',
  assignee_id INTEGER NOT NULL,
  created_by_id INTEGER DEFAULT 1,
  due_date TEXT NOT NULL,
  position INTEGER DEFAULT 0,
  recurring_rule TEXT DEFAULT 'None', -- None | Daily | Weekly | Monthly
  attachment_url TEXT DEFAULT '',
  drive_link TEXT DEFAULT '',
  approval_status TEXT DEFAULT 'Pending', -- Pending | Approved | Revision
  revision_count INTEGER DEFAULT 0,
  completed_at TEXT DEFAULT '',
  is_sample INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  user_name TEXT NOT NULL,
  body TEXT NOT NULL,
  mentions_json TEXT DEFAULT '[]',
  created_at TEXT NOT NULL,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER DEFAULT 0,
  task_id INTEGER DEFAULT 0,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  uploaded_by_id INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  post_date TEXT NOT NULL,
  title TEXT NOT NULL,
  platform TEXT NOT NULL, -- Instagram | Facebook | YouTube | Google Business Profile | WhatsApp
  status TEXT NOT NULL DEFAULT 'Planned', -- Planned | Posted
  live_link TEXT DEFAULT '',
  owner_id INTEGER NOT NULL,
  is_sample INTEGER DEFAULT 0,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  type TEXT NOT NULL, -- assigned | due_soon | overdue | mention | system
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  entity_type TEXT DEFAULT 'task',
  entity_id INTEGER DEFAULT 0,
  is_read INTEGER DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  user_name TEXT NOT NULL,
  user_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER DEFAULT 0,
  company_name TEXT DEFAULT '',
  details TEXT DEFAULT '',
  created_at TEXT NOT NULL
);
