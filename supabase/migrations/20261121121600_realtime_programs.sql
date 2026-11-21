-- A phase can arrive while the app is open, written by the coach and not by the app.
-- Realtime on this one table is how the app hears about it; row level security still
-- decides what it is allowed to hear.

alter publication supabase_realtime add table public.programs;
