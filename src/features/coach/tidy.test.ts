import { tidy, tidyReader } from '../../../supabase/functions/_shared/tidy';

const CASES: [string, string][] = [
  ['Barra 4×3-5 (4,4,4) – manter carga.', 'Barra 4×3-5 (4,4,4), manter carga.'],
  ['descanso 60 s – sem registro; Rosca', 'descanso 60 s, sem registro; Rosca'],
  ['de 3–5 reps e 10 – 15 reps', 'de 3-5 reps e 10 - 15 reps'],
  ['Pare. — Descanse', 'Pare. Descanse'],
  ['**Barra** – 4x5', '**Barra**: 4x5'],
  ['Hoje:\n– barra\n— flexão', 'Hoje:\n- barra\n- flexão'],
  ['push–pull e chin\u2011up', 'push-pull e chin-up'],
  ['Mantenha –\nDescanse', 'Mantenha\nDescanse'],
  ['Boa! 💪🏽 Siga', 'Boa! Siga'],
  ['✅ Barra\n🔥 Flexão', 'Barra\nFlexão'],
  ['Água 1️⃣ 👨‍👩‍👧 fim', 'Água 1 fim'],
  ['Suba de 10 → 12 e faça 3 x 5.', 'Suba de 10 → 12 e faça 3 x 5.'],
];

it.each(CASES)('cleans %j', (from, to) => {
  expect(tidy(from)).toBe(to);
});

it('cleans the same wherever the reads cut it', () => {
  for (const [from, to] of CASES) {
    for (let size = 1; size <= from.length; size += 1) {
      let live = '';
      const reader = tidyReader((text) => (live += text));
      for (let at = 0; at < from.length; at += size) {
        reader.push(from.slice(at, at + size));
      }
      reader.end();
      expect(live).toBe(to);
    }
  }
});
