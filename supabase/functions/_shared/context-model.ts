/**
 * The coach's view of the training, worked out from rows already read. Nothing here
 * touches the network or Deno, so the app's test suite runs it and checks that it reads
 * the week and the prescription the way the app does.
 */

export type Phase = {
  id: string;
  phase_number: number;
  name: string;
  goal: string | null;
  goals: Record<string, unknown> | null;
  coach_notes: string | null;
  starts_on: string;
  ends_on: string;
  weeks: number;
  week_offset: number;
  status: string;
  /** The first day the workout queue holds; null from the first day of the phase. */
  queue_from?: string | null;
  /** Days in a row of training before a day off, and days off after. Null: the rule. */
  workouts_in_a_row?: number | null;
  rest_days?: number | null;
};

export type ScheduleRow = {
  kind: string;
  title: string | null;
  program_workout_id: string | null;
};

export type ExceptionRow = ScheduleRow & { on_date: string };

export type WorkoutRow = { id: string; code: string; name: string };

export type Target = {
  sets: number | null;
  reps_min: number | null;
  reps_max: number | null;
  seconds_min: number | null;
  seconds_max: number | null;
  rest_seconds: number | null;
  rir_target: number | null;
};

export type PrescribedRow = Target & { id: string; position: number; name: string };

/** A movement of the phase, whichever workout it is in. */
export type PlanRow = PrescribedRow & { workoutId: string };

export type WeekChange = Partial<Target> & {
  program_workout_exercise_id: string;
  week_number: number;
};

export type SetRow = {
  name: string;
  reps: number | null;
  seconds: number | null;
  load: number | null;
  date: string;
  session?: string;
  workoutId?: string | null;
  setNumber?: number;
  side?: 'left' | 'right' | null;
};

export type AssessmentRow = { key: string; label: string; unit: string };
export type ResultRow = { kind: string; item_key: string; value: number | null };

export type SessionRow = {
  local_date: string;
  status: string;
  effort: number | null;
  sleep: number | null;
};

export type IssueRow = {
  local_date: string;
  type: string;
  body_area: string | null;
  intensity: number | null;
  text: string | null;
};

/** The date where Gabriel lives, for a caller that does not say which day it is. */
export function todayInBrazil(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

/** A day the phone sent, checked; anything else falls back to the date in Brazil. */
export function dayFrom(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return todayInBrazil();
  }

  // A date that exists: 2026-02-31 rolls into March, and the round trip catches it.
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
    ? value
    : todayInBrazil();
}

const DAY = 86_400_000;
const WEEKDAYS = ['', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
const KINDS: Record<string, string> = {
  rest: 'descanso',
  active_recovery: 'recuperação ativa',
  assessment: 'avaliação',
};

const utc = (date: string) =>
  Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10));

export function daysBetween(from: string, to: string): number {
  return Math.round((utc(to) - utc(from)) / DAY);
}

/** Monday is 1 and Sunday 7, the way the schedule stores weekdays. */
export function isoWeekday(date: string): number {
  return ((new Date(utc(date)).getUTCDay() + 6) % 7) + 1;
}

/** The same rule the app reads the week by: blocks of seven from the start, plus the shift. */
export function weekOf(phase: Phase, date: string): number {
  const elapsed = Math.max(0, daysBetween(phase.starts_on, date));
  return Math.min(phase.weeks, Math.max(1, Math.floor(elapsed / 7) + 1 + phase.week_offset));
}

/**
 * The phase that speaks for a date: an open one that covers it, else the latest open one
 * that already ended, else the next to start. A finished or proposed phase never does.
 */
export function phaseOn(phases: readonly Phase[], date: string): Phase | null {
  const open = phases.filter((row) => row.status === 'active' || row.status === 'scheduled');
  const covering = open.filter((row) => row.starts_on <= date && date <= row.ends_on);
  if (covering.length > 0) {
    return [...covering].sort((a, b) => (a.starts_on < b.starts_on ? 1 : -1))[0];
  }

  const ended = open.filter((row) => row.ends_on < date);
  if (ended.length > 0) {
    return [...ended].sort((a, b) => (a.ends_on < b.ends_on ? 1 : -1))[0];
  }

  return [...open].sort((a, b) => (a.starts_on < b.starts_on ? -1 : 1))[0] ?? null;
}

/** The exception written for a date, which wins over what the rhythm asks of it. */
export function entryOn(date: string, exceptions: readonly ExceptionRow[]): ScheduleRow | null {
  return exceptions.find((row) => row.on_date === date) ?? null;
}

/** What the reads of the sets are called when they fail. */
export const SETS = 'séries';

const STATUSES: Record<string, string> = { partial: 'parcial', in_progress: 'em curso' };
const ISSUES: Record<string, string> = {
  pain: 'dor',
  difficulty: 'dificuldade',
  equipment: 'equipamento',
  other: 'outro',
};

/** A day without its year, which every line would repeat; kept when it is another season's. */
function short(date: string, today: string): string {
  const day = `${date.slice(8, 10)}/${date.slice(5, 7)}`;
  return Math.abs(daysBetween(date, today)) > 300 ? `${day}/${date.slice(2, 4)}` : day;
}

const range = (min: number | null, max: number | null, unit: string) =>
  min === null && max === null
    ? null
    : min !== null && max !== null && min !== max
      ? `${min}-${max} ${unit}`
      : `${max ?? min} ${unit}`;

/** One movement as the week asks for it, field by field over the base (null keeps the base). */
export function prescribe(row: PrescribedRow, change: WeekChange | undefined): string {
  const pick = <K extends keyof Target>(key: K): Target[K] =>
    (change?.[key] ?? row[key]) as Target[K];

  const parts = [
    pick('sets') ? `${pick('sets')} séries` : null,
    range(pick('reps_min'), pick('reps_max'), 'reps') ??
      range(pick('seconds_min'), pick('seconds_max'), 's'),
    pick('rir_target') !== null ? `RIR ${pick('rir_target')}` : null,
    pick('rest_seconds') ? `descanso ${pick('rest_seconds')} s` : null,
  ].filter(Boolean);

  return `${row.name}: ${parts.join(', ') || 'sem prescrição'}`;
}

type Best = { name: string; unit: 'reps' | 's'; value: number; load: number | null; date: string };

/**
 * The best set of each movement in each unit. Reps and seconds are never compared with
 * each other, and a set with added load is kept apart from one without, since five reps
 * with ten kilos are not five reps.
 */
export function bestSets(rows: readonly SetRow[]): Best[] {
  const best = new Map<string, Best>();

  for (const row of rows) {
    const unit = row.seconds !== null && row.reps === null ? 's' : 'reps';
    const value = unit === 's' ? row.seconds : row.reps;
    if (!row.name || value === null || value <= 0) {
      continue;
    }

    const load = row.load && row.load > 0 ? row.load : null;
    const key = `${row.name}|${unit}|${load === null ? 'free' : 'loaded'}`;
    const current = best.get(key);

    const better =
      !current ||
      (load ?? 0) > (current.load ?? 0) ||
      ((load ?? 0) === (current.load ?? 0) && value > current.value);

    if (better) {
      best.set(key, { name: row.name, unit, value, load, date: row.date });
    }
  }

  return [...best.values()].sort((a, b) => a.name.localeCompare(b.name));
}

type LastTime = {
  name: string;
  unit: 'reps' | 's';
  date: string;
  /** One number per set; a set done side by side counts once, by the weaker side. */
  values: number[];
  load: number | null;
  target: string;
  rest: number | null;
  /** Every set the week asks for was done, and all of them reached the top of the range. */
  atTop: boolean;
  /** What to do with the load next time, and why. */
  verdict: string;
};

/**
 * The last time each movement of the phase was done, against what the phase asks of it.
 * Whether the top was reached is worked out here: left to the model, the phase's rule
 * "reached the top: add weight" was read as something that had happened.
 */
export function lastTimes(
  plan: readonly PlanRow[],
  changes: readonly WeekChange[],
  phase: Phase,
  sets: readonly SetRow[],
): LastTime[] {
  return [...new Set(plan.map((row) => row.name))].flatMap((name): LastTime[] => {
    const all = sets.filter((row) => row.name === name);
    const newest = all.reduce<SetRow | null>(
      (last, row) => (!last || row.date > last.date ? row : last),
      null,
    );
    if (!newest) {
      return [];
    }

    const options = plan.filter((row) => row.name === name);
    const base = options.find((row) => row.workoutId === newest.workoutId) ?? options[0];
    const week = weekOf(phase, newest.date);
    const change = changes.find(
      (row) => row.program_workout_exercise_id === base.id && row.week_number === week,
    );
    const pick = <K extends keyof Target>(key: K): Target[K] =>
      (change?.[key] ?? base[key]) as Target[K];

    const unit = pick('reps_max') === null && pick('seconds_max') !== null ? 's' : 'reps';
    const top = unit === 's' ? pick('seconds_max') : pick('reps_max');
    const span =
      unit === 's'
        ? range(pick('seconds_min'), pick('seconds_max'), 's')
        : range(pick('reps_min'), pick('reps_max'), 'reps');
    const asked = pick('sets');

    const bySet = new Map<number, number>();
    const loads: number[] = [];
    all
      .filter((row) => row.date === newest.date && row.session === newest.session)
      .forEach((row, index) => {
        const value = unit === 's' ? row.seconds : row.reps;
        if (value === null) {
          return;
        }
        const number = row.setNumber ?? index + 1;
        bySet.set(number, Math.min(value, bySet.get(number) ?? value));
        loads.push(row.load ?? 0);
      });
    if (bySet.size === 0) {
      return [];
    }

    const values = [...bySet].sort((a, b) => a[0] - b[0]).map(([, value]) => value);
    const short = asked !== null && values.length < asked;
    const atTop = top !== null && !short && values.every((value) => value >= top);
    return [
      {
        name,
        unit,
        date: newest.date,
        values,
        load: Math.max(...loads) || null,
        target: `${asked ? `${asked}x` : ''}${span ?? 'sem meta'}`,
        rest: pick('rest_seconds'),
        atTop,
        verdict: atTop
          ? 'chegou ao teto, pode subir a carga'
          : short
            ? `só ${values.length} de ${asked} séries, manter a carga`
            : top === null
              ? 'sem meta'
              : `abaixo do teto de ${top}, manter a carga`,
      },
    ];
  });
}

const said = (row: LastTime, day: (date: string) => string) =>
  `${day(row.date)} fez ${row.values.join(',')}${row.unit === 's' ? ' s' : ''}${
    row.load ? ` +${row.load} kg` : ''
  }`;

/**
 * The phase's notes without the rule for adding weight. Its answer is worked out for each
 * movement, and next to the numbers the rule itself was read as "he reached the top".
 */
export function notesWithoutLoadRule(notes: string): string {
  return notes
    .split(/(?<=[.!?])\s+/)
    .filter((line) => !(/\bteto\b/i.test(line) && /\b(peso|carga)\b/i.test(line)))
    .join(' ');
}

export type ContextInput = {
  today: string;
  profile: {
    height_cm: number | null;
    equipment: string[] | null;
  } | null;
  phase: Phase | null;
  exceptions: readonly ExceptionRow[];
  workouts: readonly WorkoutRow[];
  /** The movements of today's workout, with the base numbers. */
  prescribed: readonly PrescribedRow[];
  /** Every movement of the phase, for the last sets to be read against. */
  plan?: readonly PlanRow[];
  changes: readonly WeekChange[];
  sets: readonly SetRow[];
  assessment: readonly AssessmentRow[];
  results: readonly ResultRow[];
  sessions: readonly SessionRow[];
  issues: readonly IssueRow[];
  /** Reads that failed, named, so the coach says what it does not know instead of guessing. */
  missing: readonly string[];
  /** Today's exceptions did not load: what today asks cannot be said. */
  todayUnknown?: boolean;
  /** The week's changes did not load: the base numbers are all there is. */
  changesUnknown?: boolean;
  /**
   * What the rhythm asks of today: the next workout in the sequence, or a day off once the
   * days in a row are up. Absent: nothing can be said about today.
   */
  queue?: {
    asked: { workoutId: string | null; kind: string } | null;
    doneToday: boolean;
    /** Days in a row of training up to yesterday, and the rhythm in force. */
    inARow: number;
    workoutsInARow: number;
    restDays: number;
    /** The sessions did not load: today's workout cannot be told. */
    unknown: boolean;
  };
};

/** The week a workout is prescribed with: a carried one keeps the week it was planned in. */
export function prescribedWeek(input: ContextInput): number | null {
  if (!input.phase) {
    return null;
  }

  return weekOf(input.phase, input.today);
}

/** The context the coach answers from, in plain lines. */
export function writeContext(input: ContextInput): string {
  const lines: string[] = [];
  const { phase, today } = input;
  const day = (date: string) => short(date, today);
  const last = phase ? lastTimes(input.plan ?? [], input.changes, phase, input.sets) : [];
  const told = new Set<string>();
  // Without the week's changes the target is not known, and neither is the verdict.
  const verdict = (row: LastTime) => (input.changesUnknown ? '' : `: ${row.verdict}`);

  lines.push(`Hoje é ${today} (${WEEKDAYS[isoWeekday(today)]}).`);

  if (input.profile) {
    const person = input.profile;
    lines.push(
      `${person.height_cm ? `Altura ${person.height_cm} cm. ` : ''}Equipamento: ${
        (person.equipment ?? []).join(', ') || 'nenhum'
      }.`,
    );
  }

  if (phase) {
    const week = weekOf(phase, today);
    const started = today >= phase.starts_on;
    const number = `Fase ${phase.phase_number}`;
    const shift =
      phase.week_offset === 0
        ? ''
        : ` (deslocada ${phase.week_offset > 0 ? '+' : ''}${phase.week_offset} pelo ritmo)`;
    lines.push(
      `${phase.name.startsWith(number) ? phase.name : `${number}: ${phase.name}`}, de ${day(
        phase.starts_on,
      )} a ${day(phase.ends_on)}, ${
        started
          ? `semana ${week} de ${phase.weeks}${shift}`
          : `${phase.weeks} semanas, ainda não começou`
      }.`,
    );
    if (phase.goal) lines.push(`Objetivo: ${phase.goal}`);
    const notes = notesWithoutLoadRule(phase.coach_notes ?? '');
    if (notes) lines.push(`Regras da fase: ${notes}`);
    if (phase.goals && Object.keys(phase.goals).length > 0) {
      lines.push(`Metas: ${JSON.stringify(phase.goals).replace(/"/g, '')}`);
    }

    const code = new Map(input.workouts.map((row) => [row.id, `${row.code} ${row.name}`]));
    const label = (row: ScheduleRow) =>
      row.program_workout_id
        ? (code.get(row.program_workout_id) ?? 'treino')
        : (row.title ?? KINDS[row.kind] ?? row.kind);

    const sequence = input.workouts.map((row) => `${row.code} ${row.name}`);
    if (sequence.length > 0) {
      lines.push(`Sequência, em ciclo: ${sequence.join('; ')}.`);
    }

    const queue = input.queue;
    const override =
      today <= phase.ends_on && started && !input.todayUnknown
        ? entryOn(today, input.exceptions)
        : null;
    // The sequence says which workout the day is, and the days in a row say if it rests.
    const asked = queue && !queue.unknown && !override ? queue.asked : undefined;
    const entry =
      override ?? (asked ? { ...asked, title: null, program_workout_id: asked.workoutId } : null);
    const shownWeek = prescribedWeek(input) ?? week;

    if (queue && !queue.unknown) {
      lines.push(
        `Ritmo: ${queue.workoutsInARow} dias seguidos de treino e ${queue.restDays} de descanso. Dias seguidos até ontem: ${queue.inARow}. Dia sem registro é descanso e zera a conta; descanso é sugestão, nunca bloqueio.`,
      );
    }

    if (input.todayUnknown || queue?.unknown) {
      lines.push(
        'Não deu para saber o que a agenda pede hoje. Não afirme qual é o treino de hoje.',
      );
    } else if (queue?.doneToday) {
      lines.push('O treino de hoje já foi feito.');
    } else if (!entry) {
      lines.push('Hoje a fase não pede nada.');
    } else if (entry.program_workout_id) {
      const changes = input.changes.filter((row) => row.week_number === shownWeek);
      const what = label(entry);
      lines.push(
        input.changesUnknown
          ? `Treino de hoje: ${what}. Os ajustes da semana ${shownWeek} não carregaram: os números abaixo são a base da fase, não a prescrição desta semana.`
          : `Treino de hoje: ${what}, prescrição da semana ${shownWeek}:`,
      );
      for (const row of [...input.prescribed].sort((a, b) => a.position - b.position)) {
        const done = last.find((item) => item.name === row.name);
        if (done) told.add(row.name);
        lines.push(
          `- ${prescribe(
            row,
            changes.find((change) => change.program_workout_exercise_id === row.id),
          )}${
            done
              ? `. Em ${said(done, day)}${verdict(done)}`
              : input.plan && !input.missing.includes(SETS)
                ? '. Ainda sem registro'
                : ''
          }`,
        );
      }
    } else {
      lines.push(`Hoje: ${label(entry)}.`);
    }

    const measured = input.assessment.filter((item) =>
      input.results.some((row) => row.item_key === item.key && row.value !== null),
    );
    if (measured.length > 0) {
      const value = (kind: string, key: string) =>
        input.results.find((row) => row.kind === kind && row.item_key === key)?.value ?? null;
      lines.push(
        `Avaliação (início/fim): ${measured
          .map((item) => {
            const show = (number: number | null) => (number === null ? '?' : String(number));
            return `${item.label} ${show(value('initial', item.key))}/${show(
              value('final', item.key),
            )} ${item.unit === 'seconds' ? 's' : item.unit}`;
          })
          .join('; ')}.`,
      );
    }
  } else {
    lines.push('Nenhuma fase aberta.');
  }

  const others = last.filter((row) => !told.has(row.name));
  if (others.length > 0) {
    lines.push(
      `${told.size > 0 ? 'Outros movimentos da fase' : 'Movimentos da fase'}, última vez:`,
      ...others.map(
        (row) =>
          `- ${row.name} (${row.target}${row.rest ? `, descanso ${row.rest} s` : ''}): ${said(row, day)}${verdict(row)}`,
      ),
    );
  }
  if (last.length > 0 && !input.changesUnknown) {
    const top = last.filter((row) => row.atTop).map((row) => row.name);
    lines.push(
      top.length > 0
        ? `Pode subir a carga só em: ${top.join(', ')}. Em todos os outros, manter.`
        : 'Não é hora de subir a carga em nenhum movimento.',
    );
  }

  // A best set the last time already shows is not said twice.
  const best = bestSets(input.sets).filter(
    (row) =>
      !last.some(
        (shown) =>
          shown.name === row.name &&
          shown.unit === row.unit &&
          shown.load === row.load &&
          shown.values.includes(row.value),
      ),
  );
  if (best.length > 0) {
    lines.push(
      `Melhor série: ${best
        .map(
          (row) =>
            `${row.name} ${row.value} ${row.unit}${row.load ? ` +${row.load} kg` : ''} (${day(row.date)})`,
        )
        .join('; ')}.`,
    );
  }

  const done = input.sessions.filter((row) => row.status !== 'discarded');
  if (done.length > 0) {
    lines.push(
      `Últimos treinos (dia, esforço, sono; - é sem nota): ${done
        .map(
          (row) =>
            `${day(row.local_date)}${
              row.status === 'completed' ? '' : ` ${STATUSES[row.status] ?? row.status}`
            } ${row.effort || '-'} ${row.sleep || '-'}`,
        )
        .join('; ')}.`,
    );
  }

  if (input.issues.length > 0) {
    lines.push(
      `Problemas anotados: ${input.issues
        .map(
          (row) =>
            `${day(row.local_date)} ${ISSUES[row.type] ?? row.type}${row.body_area ? ` em ${row.body_area}` : ''}${
              row.intensity ? ` intensidade ${row.intensity}` : ''
            }${row.text ? `: ${row.text}` : ''}`,
        )
        .join('; ')}.`,
    );
  }

  if (input.missing.length > 0) {
    lines.push(`Não deu para ler agora: ${input.missing.join(', ')}. Não suponha esses dados.`);
  }

  return lines.join('\n');
}
