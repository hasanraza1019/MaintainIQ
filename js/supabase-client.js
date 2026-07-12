// =========================================================
// MaintainIQ — Supabase client
// Fill these two values from: Supabase Dashboard > Project Settings > API
// =========================================================
const SUPABASE_URL = "https://zhevrlmciqtjgttrrqke.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_iXBWuQ3aGnnHwPRxtqGf3Q_1TBs4wV5";

// supabase-js is loaded via CDN in each HTML file before this script
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);