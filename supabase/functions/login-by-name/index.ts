// Counters FC: log in with a game name instead of an email.
// The email is looked up here on the server, so it is never shown to anyone.
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
  let name = '', password = '';
  try { const b = await req.json(); name = String(b.name || '').trim(); password = String(b.password || ''); } catch { return reply({ error: 'Bad request.' }, 400); }
  if (!/^[A-Za-z0-9_ ]{3,16}$/.test(name) || !password) return reply({ error: 'Wrong game name or password.' }, 400);

  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: prof } = await admin.from('game_profiles').select('id').eq('game_name', name).maybeSingle();
  if (!prof) return reply({ error: 'Wrong game name or password.' }, 401);
  const { data: u } = await admin.auth.admin.getUserById(prof.id);
  const email = u?.user?.email;
  if (!email) return reply({ error: 'Wrong game name or password.' }, 401);

  const anon = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    const msg = /not confirmed/i.test(error?.message || '') ? 'Please confirm your email first. Check your inbox.' : 'Wrong game name or password.';
    return reply({ error: msg }, 401);
  }
  return reply({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
});
