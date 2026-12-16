-- Counters FC accounts, applied to the shared Anwelle Supabase project on 15 Dec 2026.
-- Game players are marked with raw_user_meta_data.app = 'counters'.
-- 1. Anwelle's handle_new_user() now skips game players (otherwise unchanged).
-- 2. Game tables: public.game_profiles, public.game_matches (RLS on).
-- 3. A restrictive "no game players" policy on every Anwelle table and on storage.objects.
-- See the Supabase migrations list for the exact SQL: counters_fc_accounts, counters_fc_storage_lock, counters_fc_function_grants.

-- counters_fc_cpu_matches (applied): table public.game_cpu_matches for results against the computer.
-- Each player can read and insert only their own rows (RLS: player_id = auth.uid()).

-- counters_fc_levels_designs (applied): game_profiles.xp and game_profiles.design.
-- Players may only update their avatar directly. XP goes through counters_add_xp(amount) (at most 600 per call)
-- and designs through counters_set_design(design), which checks the level needed. Level = counters_level(xp).
