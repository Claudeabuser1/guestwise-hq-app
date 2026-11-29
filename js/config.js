// From Supabase → Project settings (see SETUP.md). Both are safe to publish:
// the publishable key only works together with the database's rules, which let in nobody but the two members.
// While they are empty the app runs in demo mode, saving to this device only.
export const SUPABASE_URL = 'https://essmexnupbdlltfgpdmk.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_bWxCWsCnfp4gj_j_F4oV3w_dZHb927t';
export const VAPID_PUBLIC_KEY = 'BDW6vYcNY91HQJdbINiLe7A9ibhTSo6s6ZctZe3gF39Ojdr367TZP7kjAdHY-MqMY3PmENR2c30_Px9LDvSjYRI'; // public half of the push key pair (the private half is a Supabase secret)
