// =====================================================================
// Diamond Ledger — settings
// Paste your Supabase project details below (Supabase → Project Settings → API).
// The "anon public" key is safe to use in a website; your data is protected
// by the Row Level Security rules in supabase/schema.sql.
//
// If you leave these empty, the app runs in DEMO MODE: everything is saved
// only in this browser — good for trying it out, NOT for real business data.
// =====================================================================
window.APP_CONFIG = {
  SUPABASE_URL: 'https://ulsjpftdgodxtriqijlj.supabase.co',        // e.g. 'https://abcdxyz.supabase.co'
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVsc2pwZnRkZ29keHRyaXFpamxqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUzNDcyNDUsImV4cCI6MjExMDkyMzI0NX0.jWaAk22b-2vuhmaYuEUQ0sVMwOhk92czms86wvZg9Rs',   // e.g. 'eyJhbGciOi...'
  APP_NAME: 'Diamond Ledger',
  CURRENCY: '₹',           // currency symbol shown everywhere
  DUE_SOON_DAYS: 3         // "due soon" alert window, in days
};
