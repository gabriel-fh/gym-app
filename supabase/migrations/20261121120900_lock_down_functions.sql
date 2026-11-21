-- Postgres grants EXECUTE on a new function to PUBLIC, which the Data API exposes
-- as an RPC endpoint. These two are triggers and fire on their own, so nobody needs
-- to call them.
--
-- set_program_status and set_program_week_offset stay callable by `authenticated`
-- on purpose: they are the only way the app may touch a program, and each one
-- checks the owner and the transition before it writes.

revoke all on function public.handle_new_user() from public;
revoke all on function public.handle_new_user() from anon;
revoke all on function public.handle_new_user() from authenticated;

revoke all on function public.rls_auto_enable() from public;
revoke all on function public.rls_auto_enable() from anon;
revoke all on function public.rls_auto_enable() from authenticated;
