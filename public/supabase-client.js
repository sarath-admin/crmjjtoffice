// JewelJothi Technologies — Supabase Client & Data Layer
// Connects to Supabase Auth, Postgres, Storage, and Realtime without exposing any service role key.

(function () {
  let client = null;
  let activeChannels = [];

  async function init() {
    if (client) return client;
    if (!window.supabase || !window.supabase.createClient) {
      throw new Error('Supabase JS library not loaded');
    }
    const res = await fetch('/api/config');
    if (!res.ok) throw new Error('Failed to load Supabase config');
    const { supabaseUrl, supabaseAnonKey } = await res.json();
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('Supabase URL or Anon Key missing in environment');
    }
    client = window.supabase.createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
    return client;
  }

  function getClient() {
    if (!client) throw new Error('Supabase client not initialized. Call SupabaseCRM.init() first.');
    return client;
  }

  // ---------------------------------------------------------------------------
  // 1. AUTHENTICATION (Mobile OTP + users/roles lookup)
  // ---------------------------------------------------------------------------
  const auth = {
    async sendOtp(phone) {
      const sb = await init();
      const { data, error } = await sb.auth.signInWithOtp({ phone });
      if (error) throw error;
      return data;
    },

    async verifyOtp(phone, token) {
      const sb = await init();
      const { data, error } = await sb.auth.verifyOtp({ phone, token, type: 'sms' });
      if (error) throw error;
      const profile = await this.getCurrentUserProfile();
      if (!profile) {
        await sb.auth.signOut();
        throw new Error('User not found in CRM directory');
      }
      if (!profile.active) {
        await sb.auth.signOut();
        throw new Error('Account is inactive. Contact Admin.');
      }
      return { session: data.session, user: profile };
    },

    async getCurrentUserProfile() {
      const sb = await init();
      const { data: { session } } = await sb.auth.getSession();
      if (!session || !session.user) return null;
      const phone = session.user.phone || '';
      const cleanMobile = phone.replace(/^\+\d{1,3}/, '').replace(/\D/g, '');
      const { data, error } = await sb
        .from('users')
        .select('*, role:roles(id, name, slug, description)')
        .or(`mobile.eq.${phone},mobile.eq.${cleanMobile}`)
        .maybeSingle();
      if (error) throw error;
      return data;
    },

    async logout() {
      const sb = await init();
      unsubscribeAll();
      const { error } = await sb.auth.signOut();
      if (error) throw error;
    },

    onAuthStateChange(callback) {
      return getClient().auth.onAuthStateChange(callback);
    }
  };

  // ---------------------------------------------------------------------------
  // 2. DASHBOARD STATISTICS
  // ---------------------------------------------------------------------------
  const dashboard = {
    async getStats(currentUserId) {
      const sb = await init();
      const today = new Date().toISOString().slice(0, 10);

      const [
        companiesRes,
        activeCompaniesRes,
        leadsRes,
        projectsRes,
        waitingProjectsRes,
        pendingTasksRes,
        completedTasksRes,
        overdueTasksRes,
        myTasksRes,
        activitiesRes
      ] = await Promise.all([
        sb.from('companies').select('id', { count: 'exact', head: true }),
        sb.from('companies').select('id', { count: 'exact', head: true }).eq('status', 'Active'),
        sb.from('leads').select('id', { count: 'exact', head: true }),
        sb.from('projects').select('id', { count: 'exact', head: true }),
        sb.from('projects').select('id', { count: 'exact', head: true }).neq('waiting_on_client', ''),
        sb.from('tasks').select('id', { count: 'exact', head: true }).neq('quadrant', 'Done'),
        sb.from('tasks').select('id', { count: 'exact', head: true }).eq('quadrant', 'Done'),
        sb.from('tasks').select('id', { count: 'exact', head: true }).neq('quadrant', 'Done').lt('due_date', today),
        currentUserId
          ? sb.from('tasks').select('id', { count: 'exact', head: true }).eq('assigned_to', currentUserId).neq('quadrant', 'Done')
          : Promise.resolve({ count: 0 }),
        sb.from('activity_log').select('*').order('created_at', { ascending: false }).limit(15)
      ]);

      return {
        totalCompanies: companiesRes.count || 0,
        activeCompanies: activeCompaniesRes.count || 0,
        totalLeads: leadsRes.count || 0,
        totalProjects: projectsRes.count || 0,
        projectsWaitingForClient: waitingProjectsRes.count || 0,
        pendingTasks: pendingTasksRes.count || 0,
        completedTasks: completedTasksRes.count || 0,
        overdueTasks: overdueTasksRes.count || 0,
        tasksAssignedToMe: myTasksRes.count || 0,
        recentActivities: activitiesRes.data || []
      };
    }
  };

  // ---------------------------------------------------------------------------
  // 3. COMPANY MANAGEMENT
  // ---------------------------------------------------------------------------
  const companies = {
    async list({ search = '', status = '' } = {}) {
      const sb = await init();
      let q = sb.from('companies').select('*').order('created_at', { ascending: false });
      if (status) q = q.eq('status', status);
      if (search) q = q.or(`name.ilike.%${search}%,code.ilike.%${search}%,category.ilike.%${search}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },

    async getById(id) {
      const sb = await init();
      const { data, error } = await sb.from('companies').select('*').eq('id', id).single();
      if (error) throw error;
      return data;
    },

    async create(payload) {
      const sb = await init();
      const { data, error } = await sb.from('companies').insert(payload).select().single();
      if (error) throw error;
      return data;
    },

    async update(id, payload) {
      const sb = await init();
      const { data, error } = await sb
        .from('companies')
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async remove(id) {
      const sb = await init();
      const { error } = await sb.from('companies').delete().eq('id', id);
      if (error) throw error;
    },

    async uploadLogo(companyId, file) {
      const sb = await init();
      const ext = file.name.split('.').pop();
      const filePath = `logos/${companyId}-${Date.now()}.${ext}`;
      const { error: uploadError } = await sb.storage.from('company-logos').upload(filePath, file, { upsert: true });
      if (uploadError) throw uploadError;
      const { data: { publicUrl } } = sb.storage.from('company-logos').getPublicUrl(filePath);
      await this.update(companyId, { logo_url: publicUrl });
      return publicUrl;
    }
  };

  // ---------------------------------------------------------------------------
  // 4. LEAD MANAGEMENT
  // ---------------------------------------------------------------------------
  const leads = {
    async list({ search = '', stage = '' } = {}) {
      const sb = await init();
      let q = sb.from('leads').select('*').order('created_at', { ascending: false });
      if (stage) q = q.eq('stage', stage);
      if (search) q = q.or(`business_name.ilike.%${search}%,contact_person.ilike.%${search}%,phone.ilike.%${search}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },

    async create(payload) {
      const sb = await init();
      const { data, error } = await sb.from('leads').insert(payload).select().single();
      if (error) throw error;
      return data;
    },

    async update(id, payload) {
      const sb = await init();
      const { data, error } = await sb
        .from('leads')
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async remove(id) {
      const sb = await init();
      const { error } = await sb.from('leads').delete().eq('id', id);
      if (error) throw error;
    },

    async convertToCompany(lead) {
      const sb = await init();
      const code = `JJT-${String(Date.now()).slice(-4)}`;
      const { data: company, error: compErr } = await sb
        .from('companies')
        .insert({
          code,
          name: lead.business_name,
          category: lead.category,
          contact_person: lead.contact_person,
          phone: lead.phone,
          email: lead.email || '',
          location: lead.location || 'Coimbatore',
          status: 'Active',
          crh_id: lead.handler_id,
          notes: lead.notes || ''
        })
        .select()
        .single();
      if (compErr) throw compErr;

      const { data: updatedLead, error: leadErr } = await sb
        .from('leads')
        .update({
          stage: 'Converted',
          converted_company_id: company.id,
          updated_at: new Date().toISOString()
        })
        .eq('id', lead.id)
        .select()
        .single();
      if (leadErr) throw leadErr;

      return { company, lead: updatedLead };
    }
  };

  // ---------------------------------------------------------------------------
  // 5. PROJECT & PACKAGE MANAGEMENT
  // ---------------------------------------------------------------------------
  const projects = {
    async list(companyId = null) {
      const sb = await init();
      let q = sb.from('projects').select('*').order('created_at', { ascending: false });
      if (companyId) q = q.eq('company_id', companyId);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },

    async create(payload) {
      const sb = await init();
      const { data, error } = await sb.from('projects').insert(payload).select().single();
      if (error) throw error;
      return data;
    },

    async update(id, payload) {
      const sb = await init();
      const { data, error } = await sb
        .from('projects')
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async listItems(projectId) {
      const sb = await init();
      const { data, error } = await sb.from('project_items').select('*').eq('project_id', projectId);
      if (error) throw error;
      return data;
    }
  };

  const packages = {
    async listByCompany(companyId) {
      const sb = await init();
      const { data, error } = await sb
        .from('company_packages')
        .select('*, items:package_items(*)')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    }
  };

  // ---------------------------------------------------------------------------
  // 6. TASK MANAGEMENT (Quadrants, Comments, Attachments)
  // ---------------------------------------------------------------------------
  const tasks = {
    async list({ quadrant = '', assignedTo = null } = {}) {
      const sb = await init();
      let q = sb.from('tasks').select('*').order('due_date', { ascending: true });
      if (quadrant) q = q.eq('quadrant', quadrant);
      if (assignedTo) q = q.eq('assigned_to', assignedTo);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },

    async create(payload) {
      const sb = await init();
      const { data, error } = await sb.from('tasks').insert(payload).select().single();
      if (error) throw error;
      return data;
    },

    async update(id, payload) {
      const sb = await init();
      const updates = { ...payload, updated_at: new Date().toISOString() };
      if (payload.quadrant === 'Done' && !payload.completed_date) {
        updates.completed_date = new Date().toISOString().slice(0, 10);
      }
      const { data, error } = await sb.from('tasks').update(updates).eq('id', id).select().single();
      if (error) throw error;
      return data;
    },

    async listComments(taskId) {
      const sb = await init();
      const { data, error } = await sb
        .from('comments')
        .select('*')
        .eq('task_id', taskId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data;
    },

    async addComment(taskId, userId, body) {
      const sb = await init();
      const { data, error } = await sb
        .from('comments')
        .insert({ task_id: taskId, user_id: userId, body })
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async listAttachments(taskId) {
      const sb = await init();
      const { data, error } = await sb.from('attachments').select('*').eq('task_id', taskId);
      if (error) throw error;
      return data;
    }
  };

  // ---------------------------------------------------------------------------
  // 7. NOTIFICATIONS & ACTIVITY LOG
  // ---------------------------------------------------------------------------
  const notifications = {
    async list(userId) {
      const sb = await init();
      const { data, error } = await sb
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },

    async markAsRead(id) {
      const sb = await init();
      const { error } = await sb.from('notifications').update({ is_read: true }).eq('id', id);
      if (error) throw error;
    }
  };

  const activityLog = {
    async list(limit = 30) {
      const sb = await init();
      const { data, error } = await sb
        .from('activity_log')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return data;
    },

    async log(action, entityType, entityId, details, userId) {
      const sb = await init();
      const { error } = await sb.from('activity_log').insert({
        action,
        entity_type: entityType,
        entity_id: entityId,
        details,
        user_id: userId
      });
      if (error) console.error('Activity log error:', error);
    }
  };

  // ---------------------------------------------------------------------------
  // 8. SUPABASE REALTIME SUBSCRIPTIONS
  // ---------------------------------------------------------------------------
  function subscribeAll(onChange) {
    const sb = getClient();
    const tables = ['tasks', 'projects', 'companies', 'leads', 'notifications', 'activity_log'];
    unsubscribeAll();
    tables.forEach((table) => {
      const channel = sb
        .channel(`crm-realtime-${table}`)
        .on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => {
          if (typeof onChange === 'function') onChange(table, payload);
        })
        .subscribe();
      activeChannels.push(channel);
    });
  }

  function unsubscribeAll() {
    if (!client) return;
    activeChannels.forEach((ch) => client.removeChannel(ch));
    activeChannels = [];
  }

  window.SupabaseCRM = {
    init,
    getClient,
    auth,
    dashboard,
    companies,
    leads,
    projects,
    packages,
    tasks,
    notifications,
    activityLog,
    subscribeAll,
    unsubscribeAll
  };
})();
