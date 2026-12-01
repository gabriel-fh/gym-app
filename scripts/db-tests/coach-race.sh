#!/usr/bin/env bash
# Races between two sessions on the coach tables, on a throwaway postgres:16 container.
# Needs Docker. Usage: npm run db:test:coach
set -u
C=coach-race-$$
docker run -d --rm --name "$C" -e POSTGRES_PASSWORD=x postgres:16 >/dev/null
trap 'docker rm -f "$C" >/dev/null 2>&1' EXIT
for i in $(seq 1 30); do docker exec "$C" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
sleep 2
Q() { docker exec -i "$C" psql -U postgres -v ON_ERROR_STOP=1 -q -X "$@"; }
HERE=$(dirname "$0")
Q < "$HERE/coach-base.sql"
for m in "$HERE"/../../supabase/migrations/2026120512*_coach_*.sql "$HERE"/../../supabase/migrations/2026120513*_coach_*.sql "$HERE"/../../supabase/migrations/2026120514*_coach_*.sql "$HERE"/../../supabase/migrations/2026120515*_coach_*.sql; do Q < "$m" || { echo "migration failed: $m"; exit 1; }; done

A=00000000-0000-0000-0000-00000000000a
X=00000000-0000-0000-0000-0000000000c1
fails=0
say() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: got [$2] want [$3]"; fails=$((fails+1)); fi; }

# 1. A create racing a delete of the same id must not bring it back.
Q -c "insert into public.coach_threads (id, user_id, title) values ('$X', '$A', 't')"
( printf "begin;\ndelete from public.coach_threads where id = '$X';\nselect pg_sleep(3);\ncommit;\n" | Q ) &
sleep 1
out=$(Q -c "insert into public.coach_threads (id, user_id, title) values ('$X', '$A', 'back')" 2>&1)
wait
case "$out" in *"was deleted"*) r=refused ;; *) r="accepted: $out" ;; esac
say "create during an open delete is refused" "$r" "refused"
say "the thread stays deleted" "$(Q -tAc "select count(*) from public.coach_threads where id = '$X'")" "0"

# 2. Taking over an abandoned send while its old attempt stores the answer.
T=00000000-0000-0000-0000-0000000000c2
S=00000000-0000-0000-0000-0000000000d1
OLD=00000000-0000-0000-0000-0000000000e1
NEW=00000000-0000-0000-0000-0000000000e2
Q -c "insert into public.coach_threads (id, user_id, title) values ('$T', '$A', 't2')"
Q -c "insert into public.coach_messages (id, user_id, role, content, thread_id, attempt, created_at) values ('$S', '$A', 'user', 'q', '$T', '$OLD', now() - interval '20 minutes')"
( printf "begin;\nselect public.coach_store_reply('$S', '$OLD', gen_random_uuid(), 'old answer');\nselect pg_sleep(3);\ncommit;\n" | Q -tA ) > /tmp/store.$$ &
sleep 1
took=$(Q -tAc "select public.coach_take_send('$S', '$A', '$NEW', 600)")
wait
say "old attempt stored its answer" "$(tr -d '\n' < /tmp/store.$$)" "t"
say "takeover waits and sees that answer" "$took" "f"
say "the question keeps its old attempt" "$(Q -tAc "select attempt from public.coach_messages where id = '$S'")" "$OLD"

# 3. A takeover first: the old attempt can no longer store.
S2=00000000-0000-0000-0000-0000000000d2
Q -c "insert into public.coach_messages (id, user_id, role, content, thread_id, attempt, created_at) values ('$S2', '$A', 'user', 'q2', '$T', '$OLD', now() - interval '20 minutes')"
( printf "begin;\nselect public.coach_take_send('$S2', '$A', '$NEW', 600);\nselect pg_sleep(3);\ncommit;\n" | Q -tA ) > /tmp/take.$$ &
sleep 1
stored=$(Q -tAc "select public.coach_store_reply('$S2', '$OLD', gen_random_uuid(), 'late')")
wait
say "takeover won" "$(tr -d '\n' < /tmp/take.$$)" "t"
say "the old attempt's late answer is refused" "$stored" "f"
say "the new attempt stores" "$(Q -tAc "select public.coach_store_reply('$S2', '$NEW', gen_random_uuid(), 'new')")" "t"
say "only once" "$(Q -tAc "select public.coach_store_reply('$S2', '$NEW', gen_random_uuid(), 'again')")" "f"
say "a fresh question is not taken" "$(Q -tAc "insert into public.coach_messages (id, user_id, role, content, thread_id, attempt) values ('00000000-0000-0000-0000-0000000000d3', '$A', 'user', 'q3', '$T', '$OLD'); select public.coach_take_send('00000000-0000-0000-0000-0000000000d3', '$A', '$NEW', 600)")" "f"
say "the answer sits in the question's conversation" "$(Q -tAc "select thread_id from public.coach_messages where reply_to = '$S2'")" "$T"
say "the client cannot call them" "$(Q -tAc "set role authenticated; select has_function_privilege('public.coach_store_reply(uuid,uuid,uuid,text)', 'execute')")" "f"

rm -f /tmp/store.$$ /tmp/take.$$
[ "$fails" = 0 ] && echo "ALL OK" || { echo "$fails FAILED"; exit 1; }
