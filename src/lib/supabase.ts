import { createClient } from '@supabase/supabase-js';

// These are PUBLIC keys — safe to use in browser
const SUPABASE_URL = 'https://ouoivwhboszpzwxdaine.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im91b2l2d2hib3N6cHp3eGRhaW5lIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYyNTMwMTcsImV4cCI6MjEwMTgyOTAxN30.7VJYwAZlC3mjihwARgO_sPAIX7RF0G-A2WJlZf0fas8';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
