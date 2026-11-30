import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';

/**
 * What the coach is allowed to know, written small. The whole log would be tens of
 * thousands of tokens and would say less: what matters is the phase in force, the last
 * weeks of work, the best sets and what hurt.
 */
export async function trainingContext(db: SupabaseClient, userId: string): Promise<string> {
  const [profile, program, sessions, issues] = await Promise.all([
    db.from('profiles').select('display_name, height_cm, equipment').eq('id', userId).maybeSingle(),
    db
      .from('programs')
      .select('id, phase_number, name, goal, goals, coach_notes, starts_on, ends_on, weeks')
      .in('status', ['scheduled', 'active'])
      .order('starts_on', { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from('sessions')
      .select('local_date, status, effort, energy, sleep, notes')
      .order('local_date', { ascending: false })
      .limit(14),
    db
      .from('issues')
      .select('local_date, type, area, intensity, text')
      .order('local_date', { ascending: false })
      .limit(10),
  ]);

  const lines: string[] = [];

  if (profile.data) {
    lines.push(
      `Pessoa: ${profile.data.display_name ?? 'sem nome'}, ${
        profile.data.height_cm ?? '?'
      } cm. Equipamento: ${(profile.data.equipment ?? []).join(', ') || 'nenhum'}.`,
    );
  }

  if (program.data) {
    const phase = program.data;
    lines.push(
      `Fase ${phase.phase_number}: ${phase.name}. De ${phase.starts_on} a ${phase.ends_on}, ${phase.weeks} semanas.`,
    );
    if (phase.goal) {
      lines.push(`Objetivo da fase: ${phase.goal}`);
    }
    if (phase.coach_notes) {
      lines.push(`Notas do coach: ${phase.coach_notes}`);
    }
    if (phase.goals && Object.keys(phase.goals).length > 0) {
      lines.push(`Metas numéricas: ${JSON.stringify(phase.goals)}`);
    }

    const { data: records } = await db
      .from('set_logs')
      .select('reps, seconds, session_exercises!inner(exercises(name), sessions!inner(status))')
      .is('deleted_at', null)
      .neq('session_exercises.sessions.status', 'discarded')
      .order('reps', { ascending: false, nullsFirst: false })
      .limit(40);

    const best = new Map<string, number>();

    for (const row of records ?? []) {
      const name =
        (row as { session_exercises?: { exercises?: { name?: string } } }).session_exercises
          ?.exercises?.name ?? '';
      const value = row.reps ?? row.seconds ?? 0;

      if (name && value > (best.get(name) ?? 0)) {
        best.set(name, value);
      }
    }

    if (best.size > 0) {
      lines.push(
        `Melhores séries: ${Array.from(best.entries())
          .map(([name, value]) => `${name} ${value}`)
          .join('; ')}.`,
      );
    }
  }

  const done = (sessions.data ?? []).filter((row) => row.status !== 'discarded');

  if (done.length > 0) {
    lines.push(
      `Últimos treinos: ${done
        .map(
          (row) =>
            `${row.local_date} ${row.status}${row.effort ? ` esforço ${row.effort}` : ''}${
              row.sleep ? ` sono ${row.sleep}` : ''
            }`,
        )
        .join('; ')}.`,
    );
  }

  if ((issues.data ?? []).length > 0) {
    lines.push(
      `Problemas anotados: ${(issues.data ?? [])
        .map(
          (row) =>
            `${row.local_date} ${row.type}${row.area ? ` em ${row.area}` : ''}${
              row.intensity ? ` intensidade ${row.intensity}` : ''
            }${row.text ? `: ${row.text}` : ''}`,
        )
        .join('; ')}.`,
    );
  }

  return lines.join('\n');
}
