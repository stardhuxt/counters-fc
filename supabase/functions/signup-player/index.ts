// Counters FC: create a player account and log them in straight away (no email confirmation step).
// Only game players are created here; the shared project's own email-confirmation setting is left as it is.
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const AVATARS = ['ananse', 'yaa', 'anokye', 'agokoli', 'oseitutu', 'nsoromma', 'sankofa', 'dwennimmen', 'adinkrahene', 'akoma', 'nkyinkyim', 'nyamedua'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
  let email = '', password = '', name = '', avatar = '';
  try {
    const b = await req.json();
    email = String(b.email || '').trim().toLowerCase(); password = String(b.password || '');
    name = String(b.name || '').trim().replace(/\s+/g, ' '); avatar = String(b.avatar || '');
  } catch { return reply({ error: 'Bad request.' }, 400); }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return reply({ error: 'Please enter a real email address.' }, 400);
  if (password.length < 8 || password.length > 72) return reply({ error: 'Use a password of at least 8 characters.' }, 400);
  if (!/^[A-Za-z0-9_ ]{3,16}$/.test(name)) return reply({ error: 'Game names are 3 to 16 letters, numbers, spaces or _.' }, 400);
  if (!AVATARS.includes(avatar)) avatar = 'ananse';

  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: taken } = await admin.from('game_profiles').select('id').eq('game_name', name).maybeSingle();
  if (taken) return reply({ error: 'That game name is taken. Try another.' }, 409);

  const { error: cErr } = await admin.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { app: 'counters', game_name: name, avatar }
  });
  if (cErr) {
    const m = cErr.message || '';
    if (/already|registered|exists/i.test(m)) return reply({ error: 'That email already has an account. Log in instead.' }, 409);
    if (/database error/i.test(m)) return reply({ error: 'That game name is taken. Try another.' }, 409);
    return reply({ error: 'Could not create the account. Please try again.' }, 400);
  }

  const anon = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email, password });
  if (error || !data.session) return reply({ error: 'Account made. Please log in.' }, 200);
  return reply({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
});
