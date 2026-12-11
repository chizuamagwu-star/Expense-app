/**
 * Where the shared server lives. Set these in app/.env (see .env.example) or in the build settings.
 * Both values are public by design: the server only allows the actions in supabase/migrations.
 */
export const server = {
  url: (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, ''),
  key: process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '',
};
export const serverConfigured = () => (server.url.startsWith('https://') || server.url.startsWith('http://localhost')) && server.key.length > 20;
