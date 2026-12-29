// Online play settings. If these are empty, "Play with friends" only connects tabs in one browser.
// Where they come from: supabase.com > your project > Connect (or Settings > API Keys).
//   url: the Project URL, like https://abcdefgh.supabase.co
//   key: the publishable key (sb_publishable_...), or the older "anon" key.
// Both are meant to be public. Never put a secret or service_role key here.
// The game uses Realtime channels named "paper-towers:CODE" and one small table for the players' progress (accounts.sql).
const ONLINE = {
  url: 'https://dhhnzlzviwqmzztether.supabase.co',
  key: 'sb_publishable_ghnFgNcpBsuH4cRGOgbaJA_YhPDRh6J',
};
