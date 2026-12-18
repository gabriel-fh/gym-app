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
};

export type ScheduleRow = {
  weekday: number;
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

/** What a date asks for: an exception written for it wins over the weekday. */
export function entryOn(
  date: string,
  weekly: readonly ScheduleRow[],
  exceptions: readonly ExceptionRow[],
): ScheduleRow | null {
  return (
    exceptions.find((row) => row.on_date === date) ??
    weekly.find((row) => row.weekday === isoWeekday(date)) ??
    null
  );
}

const range = (min: number | null, max: number | null, unit: string) =>
  min === null && max === null
    ? null
    : min !== null && max !== null && min !== max
      ? `${min} a ${max} ${unit}`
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

export type ContextInput = {
  today: string;
  profile: {
    display_name: string | null;
    height_cm: number | null;
    equipment: string[] | null;
  } | null;
  phase: Phase | null;
  weekly: readonly ScheduleRow[];
  exceptions: readonly ExceptionRow[];
  workouts: readonly WorkoutRow[];
  /** The movements of today's workout, with the base numbers. */
  prescribed: readonly PrescribedRow[];
  changes: readonly WeekChange[];
  sets: readonly SetRow[];
  assessment: readonly AssessmentRow[];
  results: readonly ResultRow[];
  sessions: readonly SessionRow[];
  issues: readonly IssueRow[];
  /** Reads that failed, named, so the coach says what it does not know instead of guessing. */
  missing: readonly string[];
  /** The grid or today's exceptions did not load: what today asks cannot be said. */
  todayUnknown?: boolean;
  /** The week's changes did not load: the base numbers are all there is. */
  changesUnknown?: boolean;
  /**
   * What the workout queue offers today. A missed workout goes to the next workout day,
   * so today's may be an earlier one, and that day's own workout gives up its place.
   * Absent: the grid alone says what today asks.
   */
  queue?: {
    offered: { workoutId: string; occurrenceDate: string } | null;
    doneToday: boolean;
    behind: number;
    /** The sessions or skips did not load: today's workout cannot be told. */
    unknown: boolean;
  };
};

/** The week a workout is prescribed with: a carried one keeps the week it was planned in. */
export function prescribedWeek(input: ContextInput): number | null {
  if (!input.phase) {
    return null;
  }

  return weekOf(input.phase, input.queue?.offered?.occurrenceDate ?? input.today);
}

/** The context the coach answers from, in plain lines. */
export function writeContext(input: ContextInput): string {
  const lines: string[] = [];
  const { phase, today } = input;

  lines.push(`Hoje é ${today} (${WEEKDAYS[isoWeekday(today)]}).`);

  if (input.profile) {
    const person = input.profile;
    lines.push(
      `Pessoa: ${person.display_name ?? 'sem nome'}, ${person.height_cm ?? '?'} cm. Equipamento: ${
        (person.equipment ?? []).join(', ') || 'nenhum'
      }.`,
    );
  }

  if (phase) {
    const week = weekOf(phase, today);
    const started = today >= phase.starts_on;
    lines.push(
      `Fase ${phase.phase_number}: ${phase.name}. De ${phase.starts_on} a ${phase.ends_on}, ${phase.weeks} semanas.`,
    );
    lines.push(
      started
        ? `Semana em vigor: ${week} de ${phase.weeks}${
            phase.week_offset === 0
              ? ''
              : ` (deslocada ${phase.week_offset > 0 ? '+' : ''}${phase.week_offset} pelo ritmo)`
          }.`
        : `A fase ainda não começou.`,
    );
    if (phase.goal) lines.push(`Objetivo da fase: ${phase.goal}`);
    if (phase.coach_notes) lines.push(`Notas do coach: ${phase.coach_notes}`);
    if (phase.goals && Object.keys(phase.goals).length > 0) {
      lines.push(`Metas numéricas: ${JSON.stringify(phase.goals)}`);
    }

    const code = new Map(input.workouts.map((row) => [row.id, `${row.code} ${row.name}`]));
    const label = (row: ScheduleRow) =>
      row.program_workout_id
        ? (code.get(row.program_workout_id) ?? 'treino')
        : (row.title ?? KINDS[row.kind] ?? row.kind);

    const grid = [...input.weekly]
      .sort((a, b) => a.weekday - b.weekday)
      .map((row) => `${WEEKDAYS[row.weekday]} ${label(row)}`);
    if (grid.length > 0) {
      lines.push(`Grade da semana: ${grid.join('; ')}.`);
    }

    const queue = input.queue;
    const planned =
      today <= phase.ends_on && started && !input.todayUnknown && !queue?.unknown
        ? entryOn(today, input.weekly, input.exceptions)
        : null;
    // On a workout day the queue decides which workout it is: the oldest one not done.
    const offered = queue && planned?.kind === 'workout' ? queue.offered : undefined;
    const entry =
      planned && offered !== undefined
        ? offered
          ? { ...planned, program_workout_id: offered.workoutId }
          : null
        : planned;
    const carried = offered && offered.occurrenceDate < today ? offered.occurrenceDate : null;
    const shownWeek = prescribedWeek(input) ?? week;

    // A queue read from missing rows would count a wrong balance, so none is given.
    if (queue && !queue.unknown && queue.behind > 0) {
      lines.push(
        `Treinos atrasados na fila: ${queue.behind}. Um treino que falta vai para o próximo dia de treino, e o treino daquele dia cede o lugar; os dias seguintes seguem o que o plano pôs neles.`,
      );
    }

    if (input.todayUnknown || queue?.unknown) {
      lines.push(
        'Não deu para saber o que a agenda pede hoje. Não afirme qual é o treino de hoje.',
      );
    } else if (planned?.kind === 'workout' && queue?.doneToday) {
      lines.push('O treino de hoje já foi feito.');
    } else if (!entry) {
      lines.push('Hoje a fase não pede nada.');
    } else if (entry.program_workout_id) {
      const changes = input.changes.filter((row) => row.week_number === shownWeek);
      const what = carried ? `${label(entry)} (atrasado, era de ${carried})` : label(entry);
      lines.push(
        input.changesUnknown
          ? `Treino de hoje: ${what}. Os ajustes da semana ${shownWeek} não carregaram: os números abaixo são a base da fase, não a prescrição desta semana.`
          : `Treino de hoje: ${what}, prescrição da semana ${shownWeek}:`,
      );
      for (const row of [...input.prescribed].sort((a, b) => a.position - b.position)) {
        lines.push(
          `- ${prescribe(
            row,
            changes.find((change) => change.program_workout_exercise_id === row.id),
          )}`,
        );
      }
    } else {
      lines.push(`Hoje: ${label(entry)}.`);
    }

    if (input.assessment.length > 0) {
      const value = (kind: string, key: string) =>
        input.results.find((row) => row.kind === kind && row.item_key === key)?.value ?? null;
      lines.push(
        `Avaliação da fase (inicial / final): ${input.assessment
          .map((item) => {
            const show = (number: number | null) => (number === null ? '?' : String(number));
            return `${item.label} ${show(value('initial', item.key))} / ${show(
              value('final', item.key),
            )} ${item.unit}`;
          })
          .join('; ')}.`,
      );
    }
  } else {
    lines.push('Nenhuma fase aberta.');
  }

  const best = bestSets(input.sets);
  if (best.length > 0) {
    lines.push(
      `Melhor série de cada movimento: ${best
        .map(
          (row) =>
            `${row.name} ${row.value} ${row.unit}${row.load ? ` com +${row.load} kg` : ''} (${row.date})`,
        )
        .join('; ')}.`,
    );
  }

  const done = input.sessions.filter((row) => row.status !== 'discarded');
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

  if (input.issues.length > 0) {
    lines.push(
      `Problemas anotados: ${input.issues
        .map(
          (row) =>
            `${row.local_date} ${row.type}${row.body_area ? ` em ${row.body_area}` : ''}${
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
