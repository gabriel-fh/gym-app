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
for m in "$HERE"/../../supabase/migrations/202612051*_coach_*.sql "$HERE"/../../supabase/migrations/20261222130000_coach_notes_and_origin.sql; do Q < "$m" || { echo "migration failed: $m"; exit 1; }; done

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
S3=00000000-0000-0000-0000-0000000000f7
Q -c "insert into public.coach_messages (id, user_id, role, content, thread_id, attempt) values ('$S3', '$A', 'user', 'q7', '$T', '$NEW')"
say "a store with a note and an origin" "$(Q -tAc "select public.coach_store_reply('$S3', '$NEW', gen_random_uuid(), 'a7', 'keep 3x8', '{\"provider\":\"Groq\"}')")" "t"
say "keeps both with the answer" "$(Q -tAc "select note || ' ' || (ai->>'provider') from public.coach_messages where reply_to = '$S3'")" "keep 3x8 Groq"
say "an answer from the old call has neither" "$(Q -tAc "select count(*) from public.coach_messages where reply_to = '$S2' and note is null and ai is null")" "1"
say "the client cannot call the new one either" "$(Q -tAc "set role authenticated; select has_function_privilege('public.coach_store_reply(uuid,uuid,uuid,text,text,jsonb)', 'execute')")" "f"
say "the client cannot call them" "$(Q -tAc "set role authenticated; select has_function_privilege('public.coach_store_reply(uuid,uuid,uuid,text)', 'execute')")" "f"


# 4. An answer stored while its conversation is deleted: they wait on each other, never in
# a circle. Delete first: the store waits, then finds nothing to store into.
T4=00000000-0000-0000-0000-0000000000c4
Q4=00000000-0000-0000-0000-0000000000d4
Q -c "insert into public.coach_threads (id, user_id, title) values ('$T4', '$A', 't4')"
Q -c "insert into public.coach_messages (id, user_id, role, content, thread_id, attempt) values ('$Q4', '$A', 'user', 'q4', '$T4', '$NEW')"
( printf "begin;\ndelete from public.coach_threads where id = '$T4';\nselect pg_sleep(3);\ncommit;\n" | Q ) &
sleep 1
out=$(Q -tAc "select public.coach_store_reply('$Q4', '$NEW', gen_random_uuid(), 'a4')" 2>&1)
wait
say "store during an open delete waits and stores nothing" "$out" "f"

# Store first: the delete waits for it, then takes question and answer.
T5=00000000-0000-0000-0000-0000000000c5
Q5=00000000-0000-0000-0000-0000000000d5
Q -c "insert into public.coach_threads (id, user_id, title) values ('$T5', '$A', 't5')"
Q -c "insert into public.coach_messages (id, user_id, role, content, thread_id, attempt) values ('$Q5', '$A', 'user', 'q5', '$T5', '$NEW')"
( printf "begin;\nselect public.coach_store_reply('$Q5', '$NEW', gen_random_uuid(), 'a5');\nselect pg_sleep(3);\ncommit;\n" | Q -tA ) > /tmp/store5.$$ &
sleep 1
out=$(Q -c "delete from public.coach_threads where id = '$T5'" 2>&1)
wait
say "delete during an open store waits, no deadlock" "${out:-done}" "done"
say "and takes both turns" "$(Q -tAc "select count(*) from public.coach_messages where thread_id = '$T5'")" "0"

# The lock order itself: conversation, then question. Taken the other way round, a store
# and a delete deadlock; taken this way, the delete only waits.
T6=00000000-0000-0000-0000-0000000000c6
Q6=00000000-0000-0000-0000-0000000000d6
Q -c "insert into public.coach_threads (id, user_id, title) values ('$T6', '$A', 't6')"
Q -c "insert into public.coach_messages (id, user_id, role, content, thread_id, attempt) values ('$Q6', '$A', 'user', 'q6', '$T6', '$NEW')"
( printf "begin;\nselect 1 from public.coach_messages where id = '$Q6' for update;\nselect pg_sleep(2);\ninsert into public.coach_messages (id, user_id, role, content, thread_id, reply_to) values (gen_random_uuid(), '$A', 'assistant', 'x', '$T6', '$Q6');\ncommit;\n" | Q 2>&1 ) > /tmp/inverse.$$ &
sleep 1
Q -c "delete from public.coach_threads where id = '$T6'" > /tmp/inverse_d.$$ 2>&1
wait
case "$(cat /tmp/inverse.$$ /tmp/inverse_d.$$)" in *deadlock*) r=deadlock ;; *) r=none ;; esac
say "the inverse order deadlocks (why the order matters)" "$r" "deadlock"

T7=00000000-0000-0000-0000-0000000000c7
Q7=00000000-0000-0000-0000-0000000000d7
Q -c "insert into public.coach_threads (id, user_id, title) values ('$T7', '$A', 't7')"
Q -c "insert into public.coach_messages (id, user_id, role, content, thread_id, attempt) values ('$Q7', '$A', 'user', 'q7', '$T7', '$NEW')"
( printf "begin;\nselect 1 from public.coach_threads where id = '$T7' for update;\nselect 1 from public.coach_messages where id = '$Q7' for update;\nselect pg_sleep(2);\ninsert into public.coach_messages (id, user_id, role, content, thread_id, reply_to) values (gen_random_uuid(), '$A', 'assistant', 'x', '$T7', '$Q7');\ncommit;\n" | Q 2>&1 ) > /tmp/order.$$ &
sleep 1
Q -c "delete from public.coach_threads where id = '$T7'" > /tmp/order_d.$$ 2>&1
wait
case "$(cat /tmp/order.$$ /tmp/order_d.$$)" in *deadlock*) r=deadlock ;; *) r=none ;; esac
say "the order the functions use only waits" "$r" "none"

# 5. A store whose reply was lost: taking the question back keeps a stored answer.
T8=00000000-0000-0000-0000-0000000000c8
Q8=00000000-0000-0000-0000-0000000000d8
Q9=00000000-0000-0000-0000-0000000000d9
Q -c "insert into public.coach_threads (id, user_id, title) values ('$T8', '$A', 't8')"
Q -c "insert into public.coach_messages (id, user_id, role, content, thread_id, attempt) values ('$Q8', '$A', 'user', 'q8', '$T8', '$NEW'), ('$Q9', '$A', 'user', 'q9', '$T8', '$NEW')"
Q -tAc "select public.coach_store_reply('$Q8', '$NEW', gen_random_uuid(), 'paid')" > /dev/null
say "take back after a stored answer refuses" "$(Q -tAc "select public.coach_take_back('$Q8', '$NEW')")" "f"
say "and both turns stay" "$(Q -tAc "select count(*) from public.coach_messages where id = '$Q8' or reply_to = '$Q8'")" "2"
say "take back by another attempt refuses" "$(Q -tAc "select public.coach_take_back('$Q9', '$OLD')")" "f"
say "take back of an unanswered question by its holder works" "$(Q -tAc "select public.coach_take_back('$Q9', '$NEW')")" "t"
say "and it is gone" "$(Q -tAc "select count(*) from public.coach_messages where id = '$Q9'")" "0"
rm -f /tmp/store5.$$ /tmp/inverse.$$ /tmp/inverse_d.$$ /tmp/order.$$ /tmp/order_d.$$
rm -f /tmp/store.$$ /tmp/take.$$
[ "$fails" = 0 ] && echo "ALL OK" || { echo "$fails FAILED"; exit 1; }
