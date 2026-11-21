-- Shared enums and the updated_at trigger every table uses.

create type exercise_tracking as enum ('reps', 'time', 'max_reps', 'max_time');
create type video_kind as enum ('youtube', 'page', 'storage');
create type media_match as enum ('exact', 'approx');
create type program_status as enum ('proposed', 'scheduled', 'active', 'completed', 'archived');
create type program_source as enum ('seed', 'chat', 'ai_review');
create type day_kind as enum ('workout', 'active_recovery', 'rest', 'assessment');
create type assessment_kind as enum ('initial', 'final');
create type session_status as enum ('in_progress', 'completed', 'partial', 'discarded');
create type session_exercise_status as enum ('pending', 'done', 'skipped');
create type body_side as enum ('left', 'right');
create type issue_type as enum ('pain', 'difficulty', 'equipment', 'other');
create type day_change_kind as enum ('skipped', 'moved');
create type coach_role as enum ('user', 'assistant');
create type phase_review_status as enum ('pending', 'running', 'done', 'error');

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
