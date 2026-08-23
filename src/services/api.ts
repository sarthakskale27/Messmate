/**
 * api.ts — All services query Supabase DIRECTLY from the frontend.
 * No Express backend required. Works on Vercel out of the box.
 */
import { supabase } from '../lib/supabase';
import {
  User, MenuItem, MealRegistration, Complaint,
  FeedbackItem, Announcement, AdminStats, SystemSettings,
  MessProvider, PaymentRecord,
} from '../types';

// ── Transforms: DB snake_case → App camelCase ─────────────────────────────────

function tmess(m: any): MessProvider | null {
  if (!m) return null;
  return {
    id: m.id, name: m.name, providerCompany: m.provider_company,
    location: m.location, cuisineType: m.cuisine_type,
    monthlyFee: Number(m.monthly_fee), quarterlyFee: Number(m.quarterly_fee),
    semesterFee: Number(m.semester_fee), rating: Number(m.rating),
    reviewCount: m.review_count, capacity: m.capacity,
    activeSubscribers: m.active_subscribers,
    timings: m.timings || { breakfast: '', lunch: '', snacks: '', dinner: '' },
    contactPerson: m.contact_person, contactPhone: m.contact_phone,
    description: m.description, tags: m.tags || [],
    image: m.image, todaysSpecial: m.todays_special || [],
    features: m.features || [],
  };
}

function tuser(u: any): User | null {
  if (!u) return null;
  return {
    id: u.id, name: u.name, email: u.email, role: u.role,
    hostelBlock: u.hostel_block, roomNo: u.room_no, rollNo: u.roll_no,
    foodPreference: u.food_preference, phone: u.phone, avatar: u.avatar,
    allottedMessId: u.allotted_mess_id, allottedMessName: u.allotted_mess_name,
    subscriptionStatus: u.subscription_status,
    subscriptionValidUntil: u.subscription_valid_until,
  };
}

function tmenu(m: any): MenuItem | null {
  if (!m) return null;
  return {
    id: m.id, day: m.day, mealType: m.meal_type,
    items: m.items || [], calories: m.calories || 0,
    dietaryTags: m.dietary_tags || [], timing: m.timing || '',
    rating: Number(m.rating || 5), reviewCount: m.review_count || 0,
    special: m.special || false,
  };
}

function treg(r: any): MealRegistration | null {
  if (!r) return null;
  return {
    id: r.id, studentId: r.student_id, studentName: r.student_name,
    rollNo: r.roll_no, date: r.date, mealType: r.meal_type,
    status: r.status, tokenCode: r.token_code,
  };
}

function tcomplaint(c: any): Complaint | null {
  if (!c) return null;
  return {
    id: c.id, studentId: c.student_id, studentName: c.student_name,
    rollNo: c.roll_no, hostelBlock: c.hostel_block, title: c.title,
    category: c.category, description: c.description, priority: c.priority,
    status: c.status, adminResponse: c.admin_response,
    createdAt: c.created_at, updatedAt: c.updated_at || c.created_at,
  };
}

function tfeedback(f: any): FeedbackItem | null {
  if (!f) return null;
  return {
    id: f.id, studentId: f.student_id, studentName: f.student_name,
    mealType: f.meal_type, date: f.date, rating: f.rating,
    tags: f.tags || [], comment: f.comment, createdAt: f.created_at,
  };
}

function tann(a: any): Announcement | null {
  if (!a) return null;
  return {
    id: a.id, title: a.title, content: a.content, category: a.category,
    date: a.date, author: a.author, isPinned: a.is_pinned,
  };
}

function tsettings(s: any): SystemSettings | null {
  if (!s) return null;
  return {
    messName: s.mess_name, breakfastTiming: s.breakfast_timing,
    lunchTiming: s.lunch_timing, snacksTiming: s.snacks_timing,
    dinnerTiming: s.dinner_timing, registrationCutoffHours: s.registration_cutoff_hours,
    guestMealPrice: Number(s.guest_meal_price), autoOptOutEnabled: s.auto_opt_out_enabled,
    notificationAlerts: s.notification_alerts,
  };
}

function storedUser(): any {
  try { return JSON.parse(localStorage.getItem('messmate_user') || 'null'); } catch { return null; }
}

// ── Auth Services ─────────────────────────────────────────────────────────────

export const authService = {
  login: async (email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();

    // 1. Try Supabase Auth
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail, password,
      });
      if (!error && data?.user) {
        const { data: profile } = await supabase
          .from('users').select('*').eq('id', data.user.id).maybeSingle();
        if (profile) {
          return { token: data.session?.access_token || `token_${profile.id}`, user: tuser(profile)! };
        }
      }
    } catch {
      // Continue to DB check
    }

    // 2. Query public.users table directly by email
    try {
      const { data: profile } = await supabase
        .from('users').select('*').ilike('email', cleanEmail).maybeSingle();
      if (profile) {
        return { token: `token_${profile.id}_${Date.now()}`, user: tuser(profile)! };
      }
    } catch {
      // ignore
    }

    // 3. Query localStorage registered users
    try {
      const localUsers: User[] = JSON.parse(localStorage.getItem('messmate_registered_users') || '[]');
      const found = localUsers.find(u => u.email.toLowerCase() === cleanEmail);
      if (found) {
        return { token: found.token || `token_${found.id}`, user: found };
      }
    } catch {
      // ignore
    }

    throw new Error('User not found. Please check your credentials.');
  },

  register: async (userData: any) => {
    const {
      email, password = 'messmate123', name, role,
      hostelBlock, roomNo, rollNo, foodPreference, phone,
      messName, providerCompany, location, cuisineType,
      monthlyFee, quarterlyFee, semesterFee, capacity,
      contactPerson, contactPhone, description, tags, image, timings,
    } = userData;

    const cleanEmail = (email || '').trim().toLowerCase();
    let userId = `usr_${Date.now()}`;
    let sessionToken = `token_${userId}`;

    // 1. Try Supabase Auth user creation
    try {
      const { data: authData } = await supabase.auth.signUp({
        email: cleanEmail, password,
      });
      if (authData?.user?.id) {
        userId = authData.user.id;
        if (authData.session?.access_token) {
          sessionToken = authData.session.access_token;
        }
      }
    } catch (authErr) {
      console.warn('Supabase auth signup notice:', authErr);
    }

    let messId: string | null = null;
    let messNameFinal: string | null = null;

    // 2. Create mess provider if applicable
    if (role === 'mess_provider' || role === 'admin' || messName) {
      const finalName = messName || (name ? `${name}'s Mess` : 'New Campus Mess');
      messId = `mess_${Date.now()}`;
      messNameFinal = finalName;
      
      const newMessObj = {
        id: messId, 
        name: finalName,
        provider_company: providerCompany || `${finalName} Hospitality`,
        location: location || hostelBlock || 'Campus Central Pavilion',
        cuisine_type: cuisineType || 'Pure Veg Mess',
        monthly_fee: Number(monthlyFee) || 3000,
        quarterly_fee: Number(quarterlyFee) || 8400,
        semester_fee: Number(semesterFee) || 13500,
        rating: 5.0, 
        review_count: 1, 
        capacity: Number(capacity) || 200,
        active_subscribers: 1,
        timings: timings || {
          breakfast: '07:30 AM - 09:30 AM', lunch: '12:30 PM - 02:30 PM',
          snacks: '05:00 PM - 06:15 PM', dinner: '07:30 PM - 09:30 PM',
        },
        contact_person: contactPerson || name || 'Manager', 
        contact_phone: contactPhone || phone || '+91 98000 00000',
        description: description || 'Quality campus dining with fresh daily meals.',
        tags: Array.isArray(tags) ? tags : ['Hygienic', 'Fresh Food', 'RO Water'],
        todays_special: ['Special Thali', 'Sweet Dish'],
        features: ['QR Pass Entry', 'Hygienic Steam Kitchen', 'RO UV Water Filter', 'Daily Quality Audit'],
        image: image || 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&q=80&w=600',
      };

      try {
        const { data: createdMess } = await supabase.from('mess_providers').insert(newMessObj).select().single();
        if (createdMess) { messId = createdMess.id; messNameFinal = createdMess.name; }
      } catch (mErr) {
        console.warn('Mess provider insert warning:', mErr);
      }

      // Also save to custom messes in localStorage (dedup by name to avoid duplicates)
      try {
        const customMesses = JSON.parse(localStorage.getItem('messmate_custom_messes') || '[]');
        const existingNames = new Set(customMesses.map((m: any) => m.name.trim().toLowerCase()));
        const existingIds = new Set(customMesses.map((m: any) => m.id));
        if (!existingNames.has(finalName.trim().toLowerCase()) && !existingIds.has(messId)) {
          localStorage.setItem('messmate_custom_messes', JSON.stringify([newMessObj, ...customMesses]));
        }
      } catch {
        // ignore
      }
    }

    // 3. Create user profile
    const profileData = {
      id: userId, 
      name: name || 'User', 
      email: cleanEmail,
      role: role || 'student',
      hostel_block: hostelBlock || 'Block-A',
      room_no: roomNo || 'A-101',
      roll_no: rollNo || `2024CS${Math.floor(100 + Math.random() * 900)}`,
      food_preference: foodPreference || 'Veg',
      phone: phone || '+91 98000 00000',
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=250',
      allotted_mess_id: messId, 
      allotted_mess_name: messNameFinal,
      subscription_status: 'None',
    };

    let userProfile = profileData;
    try {
      const { data: newProfile } = await supabase.from('users').insert(profileData).select().single();
      if (newProfile) userProfile = newProfile;
    } catch (pErr) {
      console.warn('User profile insert warning:', pErr);
    }

    // Try signing in
    try {
      const { data: session } = await supabase.auth.signInWithPassword({
        email: cleanEmail, password,
      });
      if (session?.session?.access_token) {
        sessionToken = session.session.access_token;
      }
    } catch {
      // ignore
    }

    const returnUser: User = {
      id: userProfile.id,
      name: userProfile.name,
      email: userProfile.email,
      role: (userProfile.role as any) || role || 'student',
      hostelBlock: userProfile.hostel_block,
      roomNo: userProfile.room_no,
      rollNo: userProfile.roll_no,
      foodPreference: userProfile.food_preference as any,
      phone: userProfile.phone,
      avatar: userProfile.avatar,
      allottedMessId: userProfile.allotted_mess_id,
      allottedMessName: userProfile.allotted_mess_name,
      subscriptionStatus: userProfile.subscription_status as any,
    };

    return {
      token: sessionToken,
      user: returnUser,
    };
  },

  getCurrentUser: async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');
    const { data: profile } = await supabase.from('users').select('*').eq('id', user.id).single();
    return tuser(profile);
  },
};

// ── Menu Services ─────────────────────────────────────────────────────────────

export const menuService = {
  getWeeklyMenu: async (): Promise<MenuItem[]> => {
    const { data, error } = await supabase.from('menu_items').select('*').order('created_at');
    if (error) throw new Error(error.message);
    return (data || []).map(tmenu).filter(Boolean) as MenuItem[];
  },
  getTodayMenu: async (): Promise<MenuItem[]> => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const today = days[new Date().getDay()];
    let { data } = await supabase.from('menu_items').select('*').eq('day', today);
    if (!data || data.length === 0) {
      const { data: fallback } = await supabase.from('menu_items').select('*').limit(4);
      data = fallback || [];
    }
    return (data || []).map(tmenu).filter(Boolean) as MenuItem[];
  },
  addMenuItem: async (item: Partial<MenuItem>): Promise<MenuItem> => {
    const { data, error } = await supabase.from('menu_items').insert({
      id: `m_${Date.now()}`, day: item.day, meal_type: item.mealType,
      items: item.items || [], calories: item.calories || 500,
      dietary_tags: item.dietaryTags || ['Veg'], timing: item.timing,
      rating: 5.0, review_count: 1, special: item.special || false,
    }).select().single();
    if (error) throw new Error(error.message);
    return tmenu(data) as MenuItem;
  },
  updateMenuItem: async (id: string, item: Partial<MenuItem>): Promise<MenuItem> => {
    const u: any = {};
    if (item.day !== undefined) u.day = item.day;
    if (item.mealType !== undefined) u.meal_type = item.mealType;
    if (item.items !== undefined) u.items = item.items;
    if (item.calories !== undefined) u.calories = item.calories;
    if (item.dietaryTags !== undefined) u.dietary_tags = item.dietaryTags;
    if (item.timing !== undefined) u.timing = item.timing;
    if (item.special !== undefined) u.special = item.special;
    const { data, error } = await supabase.from('menu_items').update(u).eq('id', id).select().single();
    if (error) throw new Error(error.message);
    return tmenu(data) as MenuItem;
  },
  deleteMenuItem: async (id: string) => {
    const { error } = await supabase.from('menu_items').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  },
};

// ── Meal Registration Services ────────────────────────────────────────────────

export const mealService = {
  getRegistrations: async (): Promise<MealRegistration[]> => {
    const today = new Date().toISOString().split('T')[0];
    const u = storedUser();
    if (!u?.id) return [];

    let dbRegs: MealRegistration[] = [];
    try {
      if (u.role === 'admin' || u.role === 'mess_provider') {
        // Admin and mess provider load ALL registrations for today
        const { data } = await supabase.from('meal_registrations').select('*').eq('date', today);
        dbRegs = (data || []).map(treg).filter(Boolean) as MealRegistration[];
      } else {
        const { data } = await supabase.from('meal_registrations').select('*')
          .eq('date', today).eq('student_id', u.id);
        dbRegs = (data || []).map(treg).filter(Boolean) as MealRegistration[];
      }
    } catch {
      // ignore
    }

    // Merge with locally stored registrations
    try {
      const localRegs: MealRegistration[] = JSON.parse(localStorage.getItem('messmate_meal_registrations') || '[]');
      const filteredLocal = u.role === 'student' ? localRegs.filter(r => r.studentId === u.id) : localRegs;
      
      const regMap = new Map<string, MealRegistration>();
      dbRegs.forEach(r => regMap.set(r.id, r));
      filteredLocal.forEach(r => regMap.set(r.id, r));
      return Array.from(regMap.values());
    } catch {
      return dbRegs;
    }
  },
  toggleMealRegistration: async (date: string, mealType: string, status: string): Promise<MealRegistration> => {
    const u = storedUser();
    const tokenCode = `MM-${mealType.substring(0, 2).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const id = `reg_${u?.id || 'anon'}_${date}_${mealType}`;
    const newReg: MealRegistration = {
      id,
      studentId: u?.id || 'student',
      studentName: u?.name || 'Student',
      rollNo: u?.rollNo || '',
      date,
      mealType: mealType as any,
      status: status as any,
      tokenCode,
      messId: u?.allottedMessId,
      messName: u?.allottedMessName,
    };

    try {
      await supabase.from('meal_registrations').upsert({
        id, student_id: u?.id, student_name: u?.name || 'Student',
        roll_no: u?.rollNo || '', date, meal_type: mealType, status, token_code: tokenCode,
        mess_id: u?.allottedMessId, mess_name: u?.allottedMessName,
      }, { onConflict: 'id' });
    } catch (err) {
      console.warn('Meal registration DB upsert warning:', err);
    }

    try {
      const localRegs: MealRegistration[] = JSON.parse(localStorage.getItem('messmate_meal_registrations') || '[]');
      const updated = [newReg, ...localRegs.filter(r => r.id !== id)];
      localStorage.setItem('messmate_meal_registrations', JSON.stringify(updated));
    } catch {
      // ignore
    }

    return newReg;
  },
  getMealHistory: async (): Promise<MealRegistration[]> => {
    const u = storedUser();
    if (!u?.id) return [];
    const { data } = await supabase.from('meal_registrations').select('*')
      .eq('student_id', u.id).order('created_at', { ascending: false });
    return (data || []).map(treg).filter(Boolean) as MealRegistration[];
  },
  scanMealToken: async (tokenCode: string) => {
    const { data, error } = await supabase.from('meal_registrations').select('*')
      .eq('token_code', tokenCode).single();
    if (error || !data) throw new Error('Invalid token');
    await supabase.from('meal_registrations').update({ status: 'Attended' }).eq('token_code', tokenCode);
    return { success: true, registration: treg(data) };
  },
};

// ── Complaint Services ────────────────────────────────────────────────────────

export const complaintService = {
  getComplaints: async (): Promise<Complaint[]> => {
    const u = storedUser();
    if (!u?.id) return [];
    const { data } = await supabase.from('complaints').select('*')
      .eq('student_id', u.id).order('created_at', { ascending: false });
    return (data || []).map(tcomplaint).filter(Boolean) as Complaint[];
  },
  createComplaint: async (d: { title: string; category: string; description: string; priority: string }): Promise<Complaint> => {
    const u = storedUser();
    const { data, error } = await supabase.from('complaints').insert({
      id: `cmp_${Date.now()}`, student_id: u?.id, student_name: u?.name,
      roll_no: u?.rollNo, hostel_block: u?.hostelBlock,
      title: d.title, category: d.category, description: d.description,
      priority: d.priority, status: 'Pending',
    }).select().single();
    if (error) throw new Error(error.message);
    return tcomplaint(data) as Complaint;
  },
  updateComplaintStatus: async (id: string, status: string, adminResponse?: string): Promise<Complaint> => {
    const { data, error } = await supabase.from('complaints').update({
      status, admin_response: adminResponse, updated_at: new Date().toISOString(),
    }).eq('id', id).select().single();
    if (error) throw new Error(error.message);
    return tcomplaint(data) as Complaint;
  },
};

// ── Feedback Services ─────────────────────────────────────────────────────────

export const feedbackService = {
  getFeedback: async (): Promise<FeedbackItem[]> => {
    const { data } = await supabase.from('feedback').select('*')
      .order('created_at', { ascending: false });
    return (data || []).map(tfeedback).filter(Boolean) as FeedbackItem[];
  },
  submitFeedback: async (d: { mealType: string; rating: number; tags: string[]; comment: string }): Promise<FeedbackItem> => {
    const u = storedUser();
    const { data, error } = await supabase.from('feedback').insert({
      id: `fb_${Date.now()}`, student_id: u?.id, student_name: u?.name,
      meal_type: d.mealType, date: new Date().toISOString().split('T')[0],
      rating: d.rating, tags: d.tags, comment: d.comment,
    }).select().single();
    if (error) throw new Error(error.message);
    return tfeedback(data) as FeedbackItem;
  },
};

// ── Announcement Services ─────────────────────────────────────────────────────

export const announcementService = {
  getAnnouncements: async (): Promise<Announcement[]> => {
    const { data } = await supabase.from('announcements').select('*')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false });
    return (data || []).map(tann).filter(Boolean) as Announcement[];
  },
  createAnnouncement: async (d: Partial<Announcement>): Promise<Announcement> => {
    const { data, error } = await supabase.from('announcements').insert({
      id: `ann_${Date.now()}`, title: d.title, content: d.content,
      category: d.category || 'General',
      date: d.date || new Date().toISOString().split('T')[0],
      author: d.author || 'Admin', is_pinned: d.isPinned || false,
    }).select().single();
    if (error) throw new Error(error.message);
    return tann(data) as Announcement;
  },
  deleteAnnouncement: async (id: string) => {
    const { error } = await supabase.from('announcements').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  },
};

// ── Admin Services ────────────────────────────────────────────────────────────

export const adminService = {
  getDashboardStats: async (): Promise<AdminStats> => {
    const today = new Date().toISOString().split('T')[0];
    const [
      { count: totalStudents },
      { count: activeSubscriptions },
      { count: pendingComplaints },
      { count: todayOptIns },
      { data: messes },
    ] = await Promise.all([
      supabase.from('users').select('*', { count: 'exact', head: true }).eq('role', 'student'),
      supabase.from('users').select('*', { count: 'exact', head: true }).eq('subscription_status', 'Active'),
      supabase.from('complaints').select('*', { count: 'exact', head: true }).eq('status', 'Pending'),
      supabase.from('meal_registrations').select('*', { count: 'exact', head: true }).eq('date', today).eq('status', 'Registered'),
      supabase.from('mess_providers').select('name, active_subscribers').limit(5),
    ]);
    return {
      totalStudents: totalStudents || 0,
      todayRegistrations: todayOptIns || 0,
      mealsServedToday: todayOptIns || 0,
      pendingComplaints: pendingComplaints || 0,
      avgFeedbackRating: 4.8,
      wasteReductionPct: 24.5,
      monthlyAttendancePct: 94.2,
    };
  },
  getStudents: async (): Promise<User[]> => {
    let dbStudents: User[] = [];
    try {
      const { data } = await supabase.from('users').select('*').eq('role', 'student')
        .order('created_at', { ascending: false });
      dbStudents = (data || []).map(tuser).filter(Boolean) as User[];
    } catch {
      // ignore
    }

    try {
      const localUsers: User[] = JSON.parse(localStorage.getItem('messmate_registered_users') || '[]');
      const localAllotted: User[] = JSON.parse(localStorage.getItem('messmate_allotted_students') || '[]');
      const studentMap = new Map<string, User>();

      dbStudents.forEach(s => {
        if (s.email) studentMap.set(s.email.toLowerCase(), s);
      });

      localUsers.filter(u => u.role === 'student').forEach(s => {
        if (s.email) {
          const existing = studentMap.get(s.email.toLowerCase());
          studentMap.set(s.email.toLowerCase(), { ...(existing || {}), ...s });
        }
      });

      localAllotted.forEach(s => {
        if (s.email) {
          const existing = studentMap.get(s.email.toLowerCase());
          studentMap.set(s.email.toLowerCase(), { ...(existing || {}), ...s });
        }
      });

      return Array.from(studentMap.values());
    } catch {
      return dbStudents;
    }
  },
  removeStudentFromMess: async (studentId: string, studentEmail?: string) => {
    // 1. Update in Supabase
    try {
      if (studentId) {
        await supabase.from('users').update({
          allotted_mess_id: null,
          allotted_mess_name: null,
          subscription_status: 'None',
          subscription_valid_until: null,
        }).eq('id', studentId);
      }
      if (studentEmail) {
        await supabase.from('users').update({
          allotted_mess_id: null,
          allotted_mess_name: null,
          subscription_status: 'None',
          subscription_valid_until: null,
        }).ilike('email', studentEmail.toLowerCase());
      }
    } catch (err) {
      console.warn('DB student de-allot notice:', err);
    }

    // 2. Update local storage
    try {
      const activeUser = storedUser();
      if ((studentEmail && activeUser?.email?.toLowerCase() === studentEmail.toLowerCase()) || (studentId && activeUser?.id === studentId)) {
        const updated = {
          ...activeUser,
          allottedMessId: undefined,
          allottedMessName: undefined,
          subscriptionStatus: 'None' as any,
          subscriptionValidUntil: undefined,
        };
        localStorage.setItem('messmate_user', JSON.stringify(updated));
      }

      // Update registered users registry
      const localUsers: User[] = JSON.parse(localStorage.getItem('messmate_registered_users') || '[]');
      const updatedLocal = localUsers.map(usr => {
        if ((studentEmail && usr.email.toLowerCase() === studentEmail.toLowerCase()) || (studentId && usr.id === studentId)) {
          return {
            ...usr,
            allottedMessId: undefined,
            allottedMessName: undefined,
            subscriptionStatus: 'None' as any,
            subscriptionValidUntil: undefined,
          };
        }
        return usr;
      });
      localStorage.setItem('messmate_registered_users', JSON.stringify(updatedLocal));

      // Remove from allotted list
      const allottedList: User[] = JSON.parse(localStorage.getItem('messmate_allotted_students') || '[]');
      const filteredAllotted = allottedList.filter(a => 
        (studentEmail ? a.email?.toLowerCase() !== studentEmail.toLowerCase() : true) && 
        (studentId ? a.id !== studentId : true)
      );
      localStorage.setItem('messmate_allotted_students', JSON.stringify(filteredAllotted));
    } catch {
      // ignore
    }

    return { success: true, message: 'Student removed from mess successfully' };
  },
  getSettings: async (): Promise<SystemSettings> => {
    const { data, error } = await supabase.from('system_settings').select('*').eq('id', 1).single();
    if (error) throw new Error(error.message);
    return tsettings(data) as SystemSettings;
  },
  updateSettings: async (settings: Partial<SystemSettings>): Promise<SystemSettings> => {
    const u: any = {};
    if (settings.messName !== undefined) u.mess_name = settings.messName;
    if (settings.breakfastTiming !== undefined) u.breakfast_timing = settings.breakfastTiming;
    if (settings.lunchTiming !== undefined) u.lunch_timing = settings.lunchTiming;
    if (settings.snacksTiming !== undefined) u.snacks_timing = settings.snacksTiming;
    if (settings.dinnerTiming !== undefined) u.dinner_timing = settings.dinnerTiming;
    if (settings.registrationCutoffHours !== undefined) u.registration_cutoff_hours = settings.registrationCutoffHours;
    if (settings.guestMealPrice !== undefined) u.guest_meal_price = settings.guestMealPrice;
    if (settings.autoOptOutEnabled !== undefined) u.auto_opt_out_enabled = settings.autoOptOutEnabled;
    if (settings.notificationAlerts !== undefined) u.notification_alerts = settings.notificationAlerts;
    const { data, error } = await supabase.from('system_settings').update(u).eq('id', 1).select().single();
    if (error) throw new Error(error.message);
    return tsettings(data) as SystemSettings;
  },
};

// ── Mess Selection Services ───────────────────────────────────────────────────

export const messService = {
  getMessProviders: async (): Promise<MessProvider[]> => {
    const { data, error } = await supabase.from('mess_providers').select('*').order('name');
    if (error) throw new Error(error.message);
    return (data || []).map(tmess).filter(Boolean) as MessProvider[];
  },
  getMessProviderById: async (id: string): Promise<MessProvider> => {
    const { data, error } = await supabase.from('mess_providers').select('*').eq('id', id).single();
    if (error) throw new Error(error.message);
    return tmess(data) as MessProvider;
  },
  createMessProvider: async (d: Partial<MessProvider>): Promise<MessProvider> => {
    const { data, error } = await supabase.from('mess_providers').insert({
      id: `mess_${Date.now()}`, name: d.name, provider_company: d.providerCompany,
      location: d.location, cuisine_type: d.cuisineType,
      monthly_fee: d.monthlyFee, quarterly_fee: d.quarterlyFee, semester_fee: d.semesterFee,
      rating: 5.0, review_count: 1, capacity: d.capacity || 200, active_subscribers: 0,
    }).select().single();
    if (error) throw new Error(error.message);
    return tmess(data) as MessProvider;
  },
  updateMessProvider: async (id: string, d: Partial<MessProvider>): Promise<MessProvider> => {
    const u: any = {};
    if (d.name !== undefined) u.name = d.name;
    if (d.providerCompany !== undefined) u.provider_company = d.providerCompany;
    if (d.location !== undefined) u.location = d.location;
    if (d.cuisineType !== undefined) u.cuisine_type = d.cuisineType;
    if (d.monthlyFee !== undefined) u.monthly_fee = d.monthlyFee;
    if (d.description !== undefined) u.description = d.description;
    const { data, error } = await supabase.from('mess_providers').update(u).eq('id', id).select().single();
    if (error) throw new Error(error.message);
    return tmess(data) as MessProvider;
  },
  deleteMessProvider: async (id: string) => {
    try {
      await supabase.from('mess_providers').delete().eq('id', id);
    } catch (err) {
      console.warn('Supabase deleteMessProvider notice:', err);
    }

    // Remove from localStorage custom messes
    try {
      const customMesses = JSON.parse(localStorage.getItem('messmate_custom_messes') || '[]');
      localStorage.setItem('messmate_custom_messes', JSON.stringify(customMesses.filter((m: any) => m.id !== id)));
    } catch { /* ignore */ }

    // Mark as deleted so it won't reappear from DB cache
    try {
      const deletedIds: string[] = JSON.parse(localStorage.getItem('messmate_deleted_mess_ids') || '[]');
      if (!deletedIds.includes(id)) {
        localStorage.setItem('messmate_deleted_mess_ids', JSON.stringify([...deletedIds, id]));
      }
    } catch { /* ignore */ }

    return { success: true };
  },
  selectAndPayMess: async (payload: {
    messId: string; planDuration: '1 Month' | '3 Months' | '1 Semester';
    paymentMethod: 'UPI' | 'Card' | 'Net Banking' | 'Campus Wallet'; couponCode?: string;
  }) => {
    const u = storedUser();
    
    // 1. Fetch mess provider details
    let mess: any = null;
    try {
      const { data } = await supabase.from('mess_providers').select('*').eq('id', payload.messId).single();
      mess = data;
    } catch {
      // ignore
    }

    if (!mess) {
      try {
        const localMesses = JSON.parse(localStorage.getItem('messmate_custom_messes') || '[]');
        const found = localMesses.find((m: any) => m.id === payload.messId);
        if (found) {
          mess = {
            id: found.id,
            name: found.name,
            provider_company: found.providerCompany,
            location: found.location,
            cuisine_type: found.cuisineType,
            monthly_fee: found.monthlyFee,
            quarterly_fee: found.quarterlyFee,
            semester_fee: found.semesterFee,
            active_subscribers: found.activeSubscribers || 0,
          };
        }
      } catch {
        // ignore
      }
    }

    if (!mess) {
      mess = {
        id: payload.messId,
        name: 'Campus Central Mess',
        monthly_fee: 3000,
        quarterly_fee: 8500,
        semester_fee: 13800,
      };
    }

    const amounts: Record<string, number> = {
      '1 Month': Number(mess.monthly_fee || 3000), 
      '3 Months': Number(mess.quarterly_fee || 8500), 
      '1 Semester': Number(mess.semester_fee || 13800),
    };
    const amount = amounts[payload.planDuration] || Number(mess.monthly_fee || 3000);
    const months = payload.planDuration === '1 Month' ? 1 : payload.planDuration === '3 Months' ? 3 : 6;
    const validUntil = new Date();
    validUntil.setMonth(validUntil.getMonth() + months);
    const validUntilStr = validUntil.toISOString().split('T')[0];

    const txnId = `TXN_MM_${Date.now()}`;
    const paymentRec: PaymentRecord = {
      id: `pay_${Date.now()}`,
      studentId: u?.id || 'demo_student',
      messId: mess.id,
      messName: mess.name,
      amount,
      planDuration: payload.planDuration,
      paymentMethod: payload.paymentMethod,
      transactionId: txnId,
      date: new Date().toISOString().split('T')[0],
      validUntil: validUntilStr,
      status: 'Success',
    };

    // Update DB record if possible
    try {
      if (u?.id) {
        await supabase.from('users').update({
          allotted_mess_id: mess.id,
          allotted_mess_name: mess.name,
          subscription_status: 'Active',
          subscription_valid_until: validUntilStr,
        }).eq('id', u.id);
      }
      if (u?.email) {
        await supabase.from('users').update({
          allotted_mess_id: mess.id,
          allotted_mess_name: mess.name,
          subscription_status: 'Active',
          subscription_valid_until: validUntilStr,
        }).ilike('email', u.email.toLowerCase());
      }
    } catch (err) {
      console.warn('DB student allotment update notice:', err);
    }

    const updatedUser: User = {
      ...(u || {}),
      allottedMessId: mess.id,
      allottedMessName: mess.name,
      subscriptionStatus: 'Active',
      subscriptionValidUntil: validUntilStr,
      paymentHistory: [paymentRec, ...((u?.paymentHistory) || [])],
    };

    // Update in localStorage
    try {
      localStorage.setItem('messmate_user', JSON.stringify(updatedUser));

      // 1. Update registered users list
      const localUsers: User[] = JSON.parse(localStorage.getItem('messmate_registered_users') || '[]');
      const updatedLocal = localUsers.map(usr => {
        if ((u?.email && usr.email.toLowerCase() === u.email.toLowerCase()) || (u?.id && usr.id === u.id)) {
          return { ...usr, allottedMessId: mess.id, allottedMessName: mess.name, subscriptionStatus: 'Active', subscriptionValidUntil: validUntilStr };
        }
        return usr;
      });
      localStorage.setItem('messmate_registered_users', JSON.stringify(updatedLocal));

      // 2. Save in allotted students list
      const allottedList: User[] = JSON.parse(localStorage.getItem('messmate_allotted_students') || '[]');
      const updatedAllotted = [updatedUser, ...allottedList.filter((a: any) => (a.email?.toLowerCase() !== u?.email?.toLowerCase()) && (a.id !== u?.id))];
      localStorage.setItem('messmate_allotted_students', JSON.stringify(updatedAllotted));
    } catch {
      // ignore
    }

    return {
      message: 'Mess allotted successfully',
      user: updatedUser,
      paymentRecord: paymentRec,
      allottedMess: tmess(mess) || {
        id: mess.id,
        name: mess.name,
        providerCompany: mess.provider_company || mess.name,
        location: mess.location || 'Campus Dining Complex',
        cuisineType: mess.cuisine_type || 'Pure Veg Mess',
        monthlyFee: amount,
        quarterlyFee: amount * 2.8,
        semesterFee: amount * 4.5,
        rating: 4.8,
        reviewCount: 15,
        capacity: 200,
        activeSubscribers: 1,
        timings: { breakfast: '07:30 AM - 09:30 AM', lunch: '12:30 PM - 02:30 PM', snacks: '05:00 PM - 06:15 PM', dinner: '07:30 PM - 09:30 PM' },
        contactPerson: 'Mess Manager',
        contactPhone: '+91 98000 00000',
        description: 'Clean campus mess with fresh daily meals.',
        tags: ['Hygienic', 'RO Water'],
        image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&q=80&w=600',
        todaysSpecial: ['Special Thali', 'Sweet Dish'],
        features: ['QR Pass Entry', 'Hygienic Steam Kitchen'],
      },
    };
  },
  deallotMess: async () => {
    const u = storedUser();
    const isValidUuid = u?.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(u.id);

    if (isValidUuid) {
      try {
        await supabase.from('users').update({
          allotted_mess_id: null, allotted_mess_name: null, subscription_status: 'None',
        }).eq('id', u.id);
      } catch {
        // ignore
      }
    }

    const updatedUser: User = {
      ...(u || {}),
      allottedMessId: undefined,
      allottedMessName: undefined,
      subscriptionStatus: 'None',
    };
    return { message: 'Mess allotment reset successfully', user: updatedUser };
  },
};

export const api = { get: async () => ({}), post: async () => ({}), put: async () => ({}), delete: async () => ({}) };
