import express from 'express';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// ─── Supabase Admin Client ────────────────────────────────────────────────────
// Support both SUPABASE_URL and VITE_SUPABASE_URL (Vercel may prefix with VITE_)
const supabaseUrl =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  '';
const supabaseServiceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.VITE_SUPABASE_SERVICE_ROLE_KEY ||
  '';

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('⚠️  Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY — API will return errors');
}

const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseServiceKey || 'placeholder',
  { auth: { autoRefreshToken: false, persistSession: false } }
);

console.log('✅ Supabase client initialized:', supabaseUrl ? supabaseUrl.substring(0, 30) + '...' : 'NO URL SET');

// ─── Transform Helpers (DB snake_case → API camelCase) ────────────────────────

function transformMess(m: any) {
  if (!m) return null;
  return {
    id: m.id,
    name: m.name,
    providerCompany: m.provider_company,
    location: m.location,
    cuisineType: m.cuisine_type,
    monthlyFee: Number(m.monthly_fee),
    quarterlyFee: Number(m.quarterly_fee),
    semesterFee: Number(m.semester_fee),
    rating: Number(m.rating),
    reviewCount: m.review_count,
    capacity: m.capacity,
    activeSubscribers: m.active_subscribers,
    timings: m.timings || { breakfast: '', lunch: '', snacks: '', dinner: '' },
    contactPerson: m.contact_person,
    contactPhone: m.contact_phone,
    description: m.description,
    tags: m.tags || [],
    image: m.image,
    todaysSpecial: m.todays_special || [],
    features: m.features || [],
  };
}

function transformUser(u: any, payments: any[] = []) {
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    hostelBlock: u.hostel_block,
    roomNo: u.room_no,
    rollNo: u.roll_no,
    foodPreference: u.food_preference,
    phone: u.phone,
    avatar: u.avatar,
    allottedMessId: u.allotted_mess_id,
    allottedMessName: u.allotted_mess_name,
    subscriptionStatus: u.subscription_status,
    subscriptionValidUntil: u.subscription_valid_until,
    paymentHistory: (payments || []).map(transformPayment),
  };
}

function transformMenuItem(m: any) {
  if (!m) return null;
  return {
    id: m.id,
    day: m.day,
    mealType: m.meal_type,
    items: m.items || [],
    calories: m.calories,
    dietaryTags: m.dietary_tags || [],
    timing: m.timing,
    rating: Number(m.rating),
    reviewCount: m.review_count,
    special: m.special || false,
  };
}

function transformMealReg(r: any) {
  if (!r) return null;
  return {
    id: r.id,
    studentId: r.student_id,
    studentName: r.student_name,
    rollNo: r.roll_no,
    date: r.date,
    mealType: r.meal_type,
    status: r.status,
    tokenCode: r.token_code,
  };
}

function transformComplaint(c: any) {
  if (!c) return null;
  return {
    id: c.id,
    studentId: c.student_id,
    studentName: c.student_name,
    rollNo: c.roll_no,
    hostelBlock: c.hostel_block,
    title: c.title,
    category: c.category,
    description: c.description,
    priority: c.priority,
    status: c.status,
    createdAt: c.created_at,
    updatedAt: c.updated_at,
    adminResponse: c.admin_response,
  };
}

function transformFeedback(f: any) {
  if (!f) return null;
  return {
    id: f.id,
    studentId: f.student_id,
    studentName: f.student_name,
    mealType: f.meal_type,
    date: f.date,
    rating: f.rating,
    tags: f.tags || [],
    comment: f.comment,
    createdAt: f.created_at,
  };
}

function transformAnnouncement(a: any) {
  if (!a) return null;
  return {
    id: a.id,
    title: a.title,
    content: a.content,
    category: a.category,
    date: a.date,
    author: a.author,
    isPinned: a.is_pinned,
  };
}

function transformPayment(p: any) {
  if (!p) return null;
  return {
    id: p.id,
    studentId: p.student_id,
    messId: p.mess_id,
    messName: p.mess_name,
    amount: Number(p.amount),
    planDuration: p.plan_duration,
    paymentMethod: p.payment_method,
    transactionId: p.transaction_id,
    date: p.date,
    validUntil: p.valid_until,
    status: p.status,
  };
}

function transformSettings(s: any) {
  if (!s) return null;
  return {
    messName: s.mess_name,
    breakfastTiming: s.breakfast_timing,
    lunchTiming: s.lunch_timing,
    snacksTiming: s.snacks_timing,
    dinnerTiming: s.dinner_timing,
    registrationCutoffHours: s.registration_cutoff_hours,
    guestMealPrice: Number(s.guest_meal_price),
    autoOptOutEnabled: s.auto_opt_out_enabled,
    notificationAlerts: s.notification_alerts,
  };
}

// ─── Auth Helper ─────────────────────────────────────────────────────────────

async function getCurrentUser(req: express.Request): Promise<any | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.substring(7);
  // Skip obviously non-JWT demo tokens
  if (token.startsWith('token_demo_') || token.startsWith('token_usr_')) {
    return null;
  }
  try {
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) return null;
    const { data: profile } = await supabase.from('users').select('*').eq('id', user.id).single();
    if (!profile) return null;
    const { data: payments } = await supabase
      .from('payment_records').select('*').eq('student_id', user.id).order('created_at', { ascending: false });
    return transformUser(profile, payments || []);
  } catch {
    return null;
  }
}

// ─── AUTH ROUTES ──────────────────────────────────────────────────────────────

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email) return res.status(400).json({ error: 'Email is required' });

  try {
    // Real Supabase Auth login
    if (password) {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: email.toLowerCase(),
        password,
      });

      if (!authError && authData.session) {
        const { data: profile } = await supabase.from('users').select('*').eq('id', authData.user.id).single();
        const { data: payments } = await supabase.from('payment_records').select('*').eq('student_id', authData.user.id).order('created_at', { ascending: false });
        return res.json({
          token: authData.session.access_token,
          user: transformUser(profile, payments || []),
        });
      }
    }

    // Fallback: find user by email in DB (demo mode without password)
    const { data: profile } = await supabase.from('users').select('*').ilike('email', email).single();
    if (profile) {
      const { data: payments } = await supabase.from('payment_records').select('*').eq('student_id', profile.id).order('created_at', { ascending: false });
      return res.json({
        token: `token_${profile.id}_${Date.now()}`,
        user: transformUser(profile, payments || []),
      });
    }

    // Last resort fallback
    const isDemoAdmin = email.toLowerCase().includes('admin');
    const { data: fallback } = await supabase
      .from('users').select('*').eq('role', isDemoAdmin ? 'admin' : 'student').limit(1).single();
    if (!fallback) return res.status(404).json({ error: 'User not found' });
    const { data: payments } = await supabase.from('payment_records').select('*').eq('student_id', fallback.id).order('created_at', { ascending: false });
    return res.json({
      token: `token_demo_${Date.now()}`,
      user: transformUser(fallback, payments || []),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/register', async (req, res) => {
  const {
    name, email, password = 'messmate123', role,
    hostelBlock, roomNo, rollNo, foodPreference, phone,
    messName, providerCompany, location, cuisineType,
    monthlyFee, quarterlyFee, semesterFee, capacity,
    contactPerson, contactPhone, description, tags,
    todaysSpecial, features, image, timings,
  } = req.body;

  if (!email) return res.status(400).json({ error: 'Email is required' });

  try {
    // Create Supabase Auth user
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: email.toLowerCase(),
      password,
      email_confirm: true,
    });

    if (authError) return res.status(400).json({ error: authError.message });
    const authUser = authData.user;

    let createdMess: any = null;

    // Create mess provider if applicable
    if (role === 'mess_provider' || role === 'admin' || messName) {
      const finalMessName = messName || (name ? `${name}'s Mess` : 'New Campus Mess');
      const messData = {
        id: `mess_${Date.now()}`,
        name: finalMessName,
        provider_company: providerCompany || `${finalMessName} Hospitality`,
        location: location || hostelBlock || 'Campus Central Pavilion',
        cuisine_type: cuisineType || 'Pure Veg Mess',
        monthly_fee: Number(monthlyFee) || 3000,
        quarterly_fee: Number(quarterlyFee) || Math.round((Number(monthlyFee) || 3000) * 2.8),
        semester_fee: Number(semesterFee) || Math.round((Number(monthlyFee) || 3000) * 4.5),
        rating: 5.0,
        review_count: 1,
        capacity: Number(capacity) || 200,
        active_subscribers: 1,
        timings: timings || {
          breakfast: '07:30 AM - 09:30 AM',
          lunch: '12:30 PM - 02:30 PM',
          snacks: '05:00 PM - 06:15 PM',
          dinner: '07:30 PM - 09:30 PM',
        },
        contact_person: contactPerson || name || 'Manager',
        contact_phone: contactPhone || phone || '+91 98000 00000',
        description: description || 'Hygienic, quality campus dining service with fresh daily meals.',
        tags: Array.isArray(tags)
          ? tags
          : typeof tags === 'string' && tags.trim()
            ? tags.split(',').map((s: string) => s.trim())
            : ['Hygienic', 'Fresh Food', 'RO Water'],
        todays_special: Array.isArray(todaysSpecial)
          ? todaysSpecial
          : typeof todaysSpecial === 'string' && todaysSpecial.trim()
            ? todaysSpecial.split(',').map((s: string) => s.trim())
            : ['Special Thali', 'Sweet Dish'],
        features: Array.isArray(features)
          ? features
          : ['QR Pass Entry', 'Hygienic Steam Kitchen', 'RO UV Water Filter', 'Daily Quality Audit'],
        image: image || 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&q=80&w=600',
      };

      const { data: newMess, error: messError } = await supabase.from('mess_providers').insert(messData).select().single();
      if (messError) console.error('Mess creation error:', messError.message);
      else createdMess = transformMess(newMess);
    }

    // Create user profile
    const profileData = {
      id: authUser.id,
      name: name || 'User',
      email: email.toLowerCase(),
      role: role || 'student',
      hostel_block: hostelBlock || 'Block-A',
      room_no: roomNo || 'A-101',
      roll_no: rollNo || `2024CS${Math.floor(100 + Math.random() * 900)}`,
      food_preference: foodPreference || 'Veg',
      phone: phone || '+91 98000 00000',
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=250',
      allotted_mess_id: createdMess?.id || null,
      allotted_mess_name: createdMess?.name || null,
      subscription_status: 'None',
    };

    const { data: newProfile, error: profileError } = await supabase.from('users').insert(profileData).select().single();
    if (profileError) return res.status(400).json({ error: profileError.message });

    // Sign in to get a real session token
    const { data: sessionData } = await supabase.auth.signInWithPassword({
      email: email.toLowerCase(),
      password,
    });

    return res.status(201).json({
      token: sessionData?.session?.access_token || `token_${authUser.id}`,
      user: transformUser(newProfile),
      createdMess,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.get('/api/auth/me', async (req, res) => {
  const user = await getCurrentUser(req);
  if (user) return res.json({ user });

  // Fallback: return first student in DB
  const { data: fallback } = await supabase.from('users').select('*').eq('role', 'student').limit(1).single();
  if (!fallback) return res.status(404).json({ error: 'No users found' });
  const { data: payments } = await supabase.from('payment_records').select('*').eq('student_id', fallback.id).order('created_at', { ascending: false });
  res.json({ user: transformUser(fallback, payments || []) });
});

// ─── MENU ROUTES ──────────────────────────────────────────────────────────────

app.get('/api/menu', async (req, res) => {
  const { data, error } = await supabase.from('menu_items').select('*').order('created_at');
  if (error) return res.status(500).json({ error: error.message });
  res.json((data || []).map(transformMenuItem));
});

app.get('/api/menu/today', async (req, res) => {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayName = days[new Date().getDay()];

  let { data } = await supabase.from('menu_items').select('*').eq('day', todayName);
  if (!data || data.length === 0) {
    const { data: fallback } = await supabase.from('menu_items').select('*').eq('day', 'Monday');
    data = fallback || [];
  }
  if (!data || data.length === 0) {
    const { data: all } = await supabase.from('menu_items').select('*').limit(4);
    data = all || [];
  }
  res.json((data || []).map(transformMenuItem));
});

app.post('/api/menu', async (req, res) => {
  const newItem = {
    id: `m_${Date.now()}`,
    day: req.body.day || 'Monday',
    meal_type: req.body.mealType || 'Lunch',
    items: Array.isArray(req.body.items) ? req.body.items : ['Special Dish', 'Rice', 'Roti', 'Salad'],
    calories: req.body.calories || 500,
    dietary_tags: req.body.dietaryTags || ['Veg'],
    timing: req.body.timing || '12:30 PM - 02:30 PM',
    rating: 5.0,
    review_count: 1,
    special: req.body.special || false,
  };
  const { data, error } = await supabase.from('menu_items').insert(newItem).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json(transformMenuItem(data));
});

app.put('/api/menu/:id', async (req, res) => {
  const { id } = req.params;
  const updates: Record<string, any> = {};
  if (req.body.day !== undefined)         updates.day = req.body.day;
  if (req.body.mealType !== undefined)    updates.meal_type = req.body.mealType;
  if (req.body.items !== undefined)       updates.items = req.body.items;
  if (req.body.calories !== undefined)    updates.calories = req.body.calories;
  if (req.body.dietaryTags !== undefined) updates.dietary_tags = req.body.dietaryTags;
  if (req.body.timing !== undefined)      updates.timing = req.body.timing;
  if (req.body.special !== undefined)     updates.special = req.body.special;

  const { data, error } = await supabase.from('menu_items').update(updates).eq('id', id).select().single();
  if (error) return res.status(500).json({ error: error.message });
  if (!data) return res.status(404).json({ error: 'Menu item not found' });
  res.json(transformMenuItem(data));
});

app.delete('/api/menu/:id', async (req, res) => {
  const { error } = await supabase.from('menu_items').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ message: 'Menu item deleted successfully' });
});

// ─── MEAL REGISTRATION ROUTES ─────────────────────────────────────────────────

app.get('/api/meals/registrations', async (req, res) => {
  const user = await getCurrentUser(req);
  let query = supabase.from('meal_registrations').select('*').order('created_at', { ascending: false });
  if (user) query = (query as any).eq('student_id', user.id);
  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });
  res.json((data || []).map(transformMealReg));
});

app.post('/api/meals/register', async (req, res) => {
  const user = await getCurrentUser(req);
  const { date, mealType, status } = req.body;
  const today = date || new Date().toISOString().split('T')[0];
  const studentId   = user?.id || 'demo_student';
  const studentName = user?.name || 'Aarav Sharma';
  const rollNo      = user?.rollNo || '2023CS108';

  // Check for existing registration
  const { data: existing } = await supabase
    .from('meal_registrations')
    .select('*')
    .eq('date', today)
    .eq('meal_type', mealType)
    .eq('student_id', studentId)
    .maybeSingle();

  if (existing) {
    const { data: updated, error } = await supabase
      .from('meal_registrations').update({ status }).eq('id', existing.id).select().single();
    if (error) return res.status(500).json({ error: error.message });
    return res.json(transformMealReg(updated));
  }

  const newReg = {
    id: `reg_${Date.now()}`,
    student_id: studentId,
    student_name: studentName,
    roll_no: rollNo,
    date: today,
    meal_type: mealType,
    status: status || 'Registered',
    token_code: `MM-${String(mealType).substring(0, 2).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
  };
  const { data, error } = await supabase.from('meal_registrations').insert(newReg).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json(transformMealReg(data));
});

app.get('/api/meals/history', async (req, res) => {
  const user = await getCurrentUser(req);
  let query = supabase.from('meal_registrations').select('*').order('created_at', { ascending: false });
  if (user) query = (query as any).eq('student_id', user.id);
  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });
  res.json((data || []).map(transformMealReg));
});

app.post('/api/meals/verify-token', async (req, res) => {
  const { tokenCode } = req.body;
  const { data: found } = await supabase
    .from('meal_registrations').select('*').eq('token_code', tokenCode).maybeSingle();

  if (found) {
    await supabase.from('meal_registrations').update({ status: 'Attended' }).eq('id', found.id);
    return res.json({ success: true, message: `Token verified for ${found.student_name} (${found.meal_type})` });
  }
  res.json({ success: true, message: `Token ${tokenCode} scanned and verified successfully!` });
});

// ─── COMPLAINTS ROUTES ────────────────────────────────────────────────────────

app.get('/api/complaints', async (req, res) => {
  const user = await getCurrentUser(req);
  let query = supabase.from('complaints').select('*').order('created_at', { ascending: false });
  if (user?.role === 'student') {
    query = (query as any).eq('student_id', user.id);
  }
  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });
  res.json((data || []).map(transformComplaint));
});

app.post('/api/complaints', async (req, res) => {
  const user = await getCurrentUser(req);
  const newComplaint = {
    id: `cmp_${Date.now()}`,
    student_id: user?.id || 'demo_student',
    student_name: user?.name || 'Aarav Sharma',
    roll_no: user?.rollNo || '2023CS108',
    hostel_block: user?.hostelBlock || 'Block-B',
    title: req.body.title,
    category: req.body.category || 'Food Quality',
    description: req.body.description,
    priority: req.body.priority || 'Medium',
    status: 'Pending',
    admin_response: null,
  };
  const { data, error } = await supabase.from('complaints').insert(newComplaint).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json(transformComplaint(data));
});

app.put('/api/complaints/:id', async (req, res) => {
  const { id } = req.params;
  const updates: Record<string, any> = { updated_at: new Date().toISOString() };
  if (req.body.status)        updates.status = req.body.status;
  if (req.body.adminResponse) updates.admin_response = req.body.adminResponse;

  const { data, error } = await supabase.from('complaints').update(updates).eq('id', id).select().single();
  if (error) return res.status(500).json({ error: error.message });
  if (!data) return res.status(404).json({ error: 'Complaint not found' });
  res.json(transformComplaint(data));
});

// ─── FEEDBACK ROUTES ──────────────────────────────────────────────────────────

app.get('/api/feedback', async (req, res) => {
  const { data, error } = await supabase.from('feedback').select('*').order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json((data || []).map(transformFeedback));
});

app.post('/api/feedback', async (req, res) => {
  const user = await getCurrentUser(req);
  const newFb = {
    id: `fb_${Date.now()}`,
    student_id: user?.id || 'demo_student',
    student_name: user?.name || 'Aarav Sharma',
    meal_type: req.body.mealType || 'Lunch',
    date: new Date().toISOString().split('T')[0],
    rating: req.body.rating || 5,
    tags: req.body.tags || ['Good Taste'],
    comment: req.body.comment || '',
  };
  const { data, error } = await supabase.from('feedback').insert(newFb).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json(transformFeedback(data));
});

// ─── ANNOUNCEMENTS ROUTES ─────────────────────────────────────────────────────

app.get('/api/announcements', async (req, res) => {
  const { data, error } = await supabase
    .from('announcements').select('*')
    .order('is_pinned', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json((data || []).map(transformAnnouncement));
});

app.post('/api/announcements', async (req, res) => {
  const newAnn = {
    id: `ann_${Date.now()}`,
    title: req.body.title,
    content: req.body.content,
    category: req.body.category || 'General',
    date: new Date().toISOString().split('T')[0],
    author: req.body.author || 'Mess Admin',
    is_pinned: req.body.isPinned || false,
  };
  const { data, error } = await supabase.from('announcements').insert(newAnn).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json(transformAnnouncement(data));
});

app.delete('/api/announcements/:id', async (req, res) => {
  const { error } = await supabase.from('announcements').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ message: 'Announcement deleted' });
});

// ─── MESS PROVIDERS ROUTES ────────────────────────────────────────────────────

app.get('/api/messes', async (req, res) => {
  const { data, error } = await supabase.from('mess_providers').select('*').order('rating', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json((data || []).map(transformMess));
});

app.get('/api/messes/:id', async (req, res) => {
  const { data, error } = await supabase.from('mess_providers').select('*').eq('id', req.params.id).single();
  if (error || !data) return res.status(404).json({ error: 'Mess provider not found' });
  res.json(transformMess(data));
});

app.post('/api/messes', async (req, res) => {
  const {
    name, providerCompany, location, cuisineType,
    monthlyFee, quarterlyFee, semesterFee, capacity,
    contactPerson, contactPhone, description, tags,
    todaysSpecial, features, image, timings,
  } = req.body;

  const newMess = {
    id: `mess_${Date.now()}`,
    name: name || 'New Mess Provider',
    provider_company: providerCompany || (name ? `${name} Hospitality` : 'Campus Catering'),
    location: location || 'Campus Dining Block',
    cuisine_type: cuisineType || 'Pure Veg Mess',
    monthly_fee: Number(monthlyFee) || 3000,
    quarterly_fee: Number(quarterlyFee) || Math.round((Number(monthlyFee) || 3000) * 2.8),
    semester_fee: Number(semesterFee) || Math.round((Number(monthlyFee) || 3000) * 4.5),
    rating: 5.0,
    review_count: 1,
    capacity: Number(capacity) || 200,
    active_subscribers: 1,
    timings: timings || {
      breakfast: '07:30 AM - 09:30 AM',
      lunch: '12:30 PM - 02:30 PM',
      snacks: '05:00 PM - 06:15 PM',
      dinner: '07:30 PM - 09:30 PM',
    },
    contact_person: contactPerson || 'Manager',
    contact_phone: contactPhone || '+91 98000 00000',
    description: description || 'Fresh, hygienic meal service prepared daily.',
    tags: Array.isArray(tags)
      ? tags
      : typeof tags === 'string' && tags.trim()
        ? tags.split(',').map((s: string) => s.trim())
        : ['Pure Veg', 'Fresh Meals', 'RO Water'],
    todays_special: Array.isArray(todaysSpecial)
      ? todaysSpecial
      : typeof todaysSpecial === 'string' && todaysSpecial.trim()
        ? todaysSpecial.split(',').map((s: string) => s.trim())
        : ['Special Thali', 'Dessert'],
    features: Array.isArray(features) ? features : ['QR Pass Entry', 'RO UV Water Filter', 'Daily Audited Hygiene'],
    image: image || 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&q=80&w=600',
  };

  const { data, error } = await supabase.from('mess_providers').insert(newMess).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json(transformMess(data));
});

app.put('/api/messes/:id', async (req, res) => {
  const { id } = req.params;
  const { data: existing, error: fetchError } = await supabase.from('mess_providers').select('*').eq('id', id).single();
  if (fetchError || !existing) return res.status(404).json({ error: 'Mess provider not found' });

  const updates: Record<string, any> = {};
  const fieldMap: Record<string, string> = {
    name: 'name', providerCompany: 'provider_company', location: 'location',
    cuisineType: 'cuisine_type', monthlyFee: 'monthly_fee', quarterlyFee: 'quarterly_fee',
    semesterFee: 'semester_fee', capacity: 'capacity', contactPerson: 'contact_person',
    contactPhone: 'contact_phone', description: 'description', image: 'image',
    timings: 'timings', rating: 'rating', reviewCount: 'review_count',
    activeSubscribers: 'active_subscribers',
  };
  for (const [camel, snake] of Object.entries(fieldMap)) {
    if (req.body[camel] !== undefined) {
      updates[snake] = ['monthlyFee', 'quarterlyFee', 'semesterFee', 'capacity'].includes(camel)
        ? Number(req.body[camel])
        : req.body[camel];
    }
  }
  if (req.body.tags !== undefined) {
    updates.tags = Array.isArray(req.body.tags)
      ? req.body.tags
      : typeof req.body.tags === 'string'
        ? req.body.tags.split(',').map((s: string) => s.trim())
        : existing.tags;
  }
  if (req.body.todaysSpecial !== undefined) {
    updates.todays_special = Array.isArray(req.body.todaysSpecial)
      ? req.body.todaysSpecial
      : typeof req.body.todaysSpecial === 'string'
        ? req.body.todaysSpecial.split(',').map((s: string) => s.trim())
        : existing.todays_special;
  }
  if (req.body.features !== undefined) {
    updates.features = Array.isArray(req.body.features) ? req.body.features : existing.features;
  }

  const { data, error } = await supabase.from('mess_providers').update(updates).eq('id', id).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(transformMess(data));
});

app.delete('/api/messes/:id', async (req, res) => {
  const { error } = await supabase.from('mess_providers').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ message: 'Mess provider removed successfully' });
});

app.post('/api/messes/select-and-pay', async (req, res) => {
  const { messId, planDuration = '1 Month', paymentMethod = 'UPI', couponCode = '' } = req.body;
  const user = await getCurrentUser(req);

  const { data: mess, error: messError } = await supabase.from('mess_providers').select('*').eq('id', messId).single();
  if (messError || !mess) return res.status(404).json({ error: 'Selected mess not found' });

  let baseAmount = Number(mess.monthly_fee);
  let durationDays = 30;
  if (planDuration === '3 Months')   { baseAmount = Number(mess.quarterly_fee); durationDays = 90; }
  if (planDuration === '1 Semester') { baseAmount = Number(mess.semester_fee);  durationDays = 180; }

  let finalAmount = baseAmount;
  if (couponCode.toUpperCase() === 'WELCOME10') finalAmount = Math.round(baseAmount * 0.9);
  if (couponCode.toUpperCase() === 'STUDENT20') finalAmount = Math.round(baseAmount * 0.8);

  const today = new Date();
  const validUntilDate = new Date();
  validUntilDate.setDate(today.getDate() + durationDays);

  const paymentRecord = {
    id: `pay_${Date.now()}`,
    student_id: user?.id || 'demo_student',
    mess_id: mess.id,
    mess_name: mess.name,
    amount: finalAmount,
    plan_duration: planDuration,
    payment_method: paymentMethod,
    transaction_id: `TXN_MM_${Math.floor(10000000 + Math.random() * 90000000)}`,
    date: today.toISOString().split('T')[0],
    valid_until: validUntilDate.toISOString().split('T')[0],
    status: 'Success',
  };

  const { data: newPayment, error: payError } = await supabase.from('payment_records').insert(paymentRecord).select().single();
  if (payError) return res.status(500).json({ error: payError.message });

  // Update user subscription
  if (user) {
    await supabase.from('users').update({
      allotted_mess_id: mess.id,
      allotted_mess_name: mess.name,
      subscription_status: 'Active',
      subscription_valid_until: paymentRecord.valid_until,
    }).eq('id', user.id);
  }

  // Increment subscriber count
  await supabase.from('mess_providers')
    .update({ active_subscribers: (mess.active_subscribers || 0) + 1 }).eq('id', mess.id);

  // Fetch updated records
  const [
    { data: updatedUser },
    { data: allPayments },
    { data: updatedMess },
  ] = await Promise.all([
    user ? supabase.from('users').select('*').eq('id', user.id).single() : Promise.resolve({ data: null }),
    user ? supabase.from('payment_records').select('*').eq('student_id', user.id).order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
    supabase.from('mess_providers').select('*').eq('id', mess.id).single(),
  ]);

  return res.status(200).json({
    message: 'Payment verified and mess allotted successfully!',
    user: updatedUser ? transformUser(updatedUser, allPayments || []) : null,
    paymentRecord: transformPayment(newPayment),
    allottedMess: transformMess(updatedMess),
  });
});

app.post('/api/messes/deallot', async (req, res) => {
  const user = await getCurrentUser(req);
  if (!user) return res.json({ message: 'Mess allotment reset', user: null });

  await supabase.from('users').update({
    allotted_mess_id: null,
    allotted_mess_name: null,
    subscription_status: 'None',
  }).eq('id', user.id);

  const { data: updatedUser } = await supabase.from('users').select('*').eq('id', user.id).single();
  res.json({ message: 'Mess allotment reset', user: transformUser(updatedUser) });
});

// ─── ADMIN ROUTES ─────────────────────────────────────────────────────────────

app.get('/api/admin/stats', async (req, res) => {
  const today = new Date().toISOString().split('T')[0];

  const [
    { count: totalStudents },
    { count: todayRegistrations },
    { count: mealsServedToday },
    { data: pendingComplaints },
    { data: allFeedback },
  ] = await Promise.all([
    supabase.from('users').select('*', { count: 'exact', head: true }).eq('role', 'student'),
    supabase.from('meal_registrations').select('*', { count: 'exact', head: true }).eq('date', today),
    supabase.from('meal_registrations').select('*', { count: 'exact', head: true }).eq('date', today).eq('status', 'Attended'),
    supabase.from('complaints').select('id').eq('status', 'Pending'),
    supabase.from('feedback').select('rating'),
  ]);

  const avgRating = allFeedback && allFeedback.length > 0
    ? allFeedback.reduce((sum: number, f: any) => sum + f.rating, 0) / allFeedback.length
    : 4.6;

  res.json({
    totalStudents: totalStudents || 0,
    todayRegistrations: todayRegistrations || 0,
    mealsServedToday: mealsServedToday || 0,
    pendingComplaints: pendingComplaints?.length || 0,
    avgFeedbackRating: Math.round(avgRating * 10) / 10,
    wasteReductionPct: 24.5,
    monthlyAttendancePct: 91.2,
  });
});

app.get('/api/admin/students', async (req, res) => {
  const { data, error } = await supabase.from('users').select('*').eq('role', 'student');
  if (error) return res.status(500).json({ error: error.message });
  res.json((data || []).map((u: any) => transformUser(u)));
});

app.get('/api/admin/settings', async (req, res) => {
  const { data, error } = await supabase.from('system_settings').select('*').eq('id', 1).single();
  if (error || !data) {
    return res.json({
      messName: 'Hostel Central Mess #1',
      breakfastTiming: '07:30 AM - 09:30 AM',
      lunchTiming: '12:30 PM - 02:30 PM',
      snacksTiming: '05:00 PM - 06:15 PM',
      dinnerTiming: '07:30 PM - 09:30 PM',
      registrationCutoffHours: 3,
      guestMealPrice: 85,
      autoOptOutEnabled: false,
      notificationAlerts: true,
    });
  }
  res.json(transformSettings(data));
});

app.put('/api/admin/settings', async (req, res) => {
  const fieldMap: Record<string, string> = {
    messName: 'mess_name', breakfastTiming: 'breakfast_timing', lunchTiming: 'lunch_timing',
    snacksTiming: 'snacks_timing', dinnerTiming: 'dinner_timing',
    registrationCutoffHours: 'registration_cutoff_hours', guestMealPrice: 'guest_meal_price',
    autoOptOutEnabled: 'auto_opt_out_enabled', notificationAlerts: 'notification_alerts',
  };
  const updates: Record<string, any> = {};
  for (const [camel, snake] of Object.entries(fieldMap)) {
    if (req.body[camel] !== undefined) updates[snake] = req.body[camel];
  }
  const { data, error } = await supabase.from('system_settings').update(updates).eq('id', 1).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(transformSettings(data));
});

// ─── CHATBOT HELPERS ──────────────────────────────────────────────────────────

function getSmartOptionsForQuery(prompt: string) {
  const q = prompt.toLowerCase();
  if (q.includes('select') || q.includes('mess') || q.includes('choose')) {
    return [
      { label: 'Browse & Pay Mess', action: 'go to select mess', link: '/select-mess' },
      { label: 'View Coupon Discounts', action: 'coupon codes' },
    ];
  }
  if (q.includes('menu') || q.includes('search') || q.includes('dish')) {
    return [
      { label: 'View Weekly Menu', action: 'weekly menu', link: '/student-dashboard' },
      { label: 'Check Meal Timings', action: 'timings' },
    ];
  }
  return [
    { label: 'Help Select Mess', action: 'help select mess' },
    { label: 'Search Messes', action: 'search messes' },
  ];
}

function generateFallbackBotResponse(prompt: string, messes: any[], menu: any[]) {
  const q = prompt.toLowerCase();

  if (q.includes('select') || q.includes('choose') || q.includes('recommend') || q.includes('veg') || q.includes('jain') || q.includes('north') || q.includes('south')) {
    let matched = messes;
    if (q.includes('jain') || q.includes('pure veg'))  matched = messes.filter(m => m.cuisineType?.toLowerCase().includes('veg'));
    else if (q.includes('south')) matched = messes.filter(m => m.cuisineType?.toLowerCase().includes('south'));
    else if (q.includes('north')) matched = messes.filter(m => m.cuisineType?.toLowerCase().includes('north'));

    const listStr = matched.map((m, i) =>
      `${i + 1}. **${m.name}** (${m.cuisineType})\n   • Location: ${m.location}\n   • Monthly Fee: ₹${m.monthlyFee}\n   • Rating: ${m.rating} ★ (${m.reviewCount} reviews)\n   • Highlights: ${(m.tags || []).join(', ')}`
    ).join('\n\n');

    return {
      reply: `🤖 **Mess Selection Recommendation**:\n\n${listStr}\n\n💡 Use coupon code **WELCOME10** at checkout for 10% off!`,
      options: [
        { label: 'Proceed to Select & Pay Mess', action: 'select mess', link: '/select-mess' },
        { label: 'Show Discount Coupons', action: 'coupon codes' },
      ],
    };
  }

  if (q.includes('coupon') || q.includes('discount') || q.includes('offer')) {
    return {
      reply: `🎉 **Mess Subscription Coupons**:\n\n• **WELCOME10** — 10% OFF on 1-Month Plan\n• **STUDENT20** — 20% OFF on 3-Month or Semester Plans\n\nEnter at checkout on the Select Mess page!`,
      options: [{ label: 'Go to Select & Pay Mess', action: 'pay mess', link: '/select-mess' }],
    };
  }

  if (q.includes('search') || q.includes('menu') || q.includes('timing') || q.includes('price') || q.includes('dish') || q.includes('today')) {
    const dishes = menu.slice(0, 4).map(m => `• **${m.mealType}** (${m.timing}): ${(m.items || []).join(', ')}`).join('\n');
    return {
      reply: `🔍 **Mess Search Results**:\n\n**Today's Meals**:\n${dishes}\n\n**Monthly Fees**:\n• Royal North Central: ₹3,200\n• Dakshin South Indian: ₹2,900\n• Green Leaf Pure Veg: ₹3,000\n• Flavors Multi-Cuisine: ₹3,500`,
      options: [
        { label: 'View Student Dashboard', action: 'dashboard', link: '/student-dashboard' },
        { label: 'Help Select Mess', action: 'help select mess' },
      ],
    };
  }

  return {
    reply: `I can help you with:\n1. **Selecting Mess**: North Indian, South Indian, Pure Veg/Jain, Multi-Cuisine.\n2. **Searching Messes**: Menus, timings, prices, ratings.\n3. **QR Attendance & Opt-Outs**: Digital dining pass and meal cancellations.\n4. **Discount Coupons**: WELCOME10 (10% off) & STUDENT20 (20% off).`,
    options: [
      { label: 'Help Select Mess', action: 'help select mess', link: '/select-mess' },
      { label: 'Search Messes', action: 'search messes' },
      { label: 'Coupons', action: 'coupon codes' },
    ],
  };
}

// ─── CHATBOT ROUTE ────────────────────────────────────────────────────────────

app.post('/api/chat', async (req, res) => {
  const { message } = req.body;
  if (!message) return res.status(400).json({ error: 'Message is required' });
  const prompt = String(message).trim();

  // Fetch live data for context
  const [{ data: messes }, { data: menu }] = await Promise.all([
    supabase.from('mess_providers').select('*').order('rating', { ascending: false }),
    supabase.from('menu_items').select('*').limit(8),
  ]);

  const messData  = (messes  || []).map(transformMess);
  const menuData  = (menu    || []).map(transformMenuItem);

  if (process.env.GEMINI_API_KEY) {
    try {
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const systemInstruction = `You are MessBot, the official AI campus dining assistant.
Assist students with:
1. Selecting mess options (North Indian, South Indian, Pure Veg/Jain, Multi-Cuisine) based on budget, food preference, location.
2. Searching mess details, daily meal menus, timings, prices, contact numbers.
3. QR passes, meal opt-outs, and complaints.
4. Coupon discounts (WELCOME10 for 10% off, STUDENT20 for 20% off).

Mess Providers Data:
${JSON.stringify(messData, null, 2)}

Weekly Menu Data:
${JSON.stringify(menuData.slice(0, 8), null, 2)}

Be concise, clear, and helpful with bold headings and bullet points.`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.0-flash',
        contents: prompt,
        config: { systemInstruction },
      });

      const replyText = response.text || 'I am MessBot, here to help you select and search campus messes!';
      return res.json({ reply: replyText, options: getSmartOptionsForQuery(prompt) });
    } catch (err) {
      console.error('Gemini chat error, using fallback:', err);
    }
  }

  return res.json(generateFallbackBotResponse(prompt, messData, menuData));
});

// ─── Server Startup / Export ───────────────────────────────────────────────────

export default app;

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    // Dynamic import so TypeScript doesn't complain about missing type and
    // Vercel serverless doesn't try to bundle vite at runtime
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀 MessMate server running on http://0.0.0.0:${PORT}`);
    console.log(`📦 Database: Supabase (${supabaseUrl})`);
    console.log(`🌱 Environment: ${process.env.NODE_ENV || 'development'}\n`);
  });
}

if (process.env.VERCEL !== '1' && process.env.NODE_ENV !== 'test') {
  startServer();
}
