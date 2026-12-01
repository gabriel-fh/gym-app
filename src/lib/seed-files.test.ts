import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { programContractSchema } from './program-contract';

const SEED = path.join(__dirname, '..', '..', 'supabase', 'seed');

// A phase goes into supabase/seed before it is imported, so the tests check it first:
// the import function on the server checks less than the contract does.
const phases = readdirSync(SEED).filter(
  (name) => name.endsWith('.json') && !name.endsWith('.local.json'),
);

describe('the phases waiting in supabase/seed', () => {
  it.each(phases)('%s fits the contract', (name) => {
    const result = programContractSchema.safeParse(
      JSON.parse(readFileSync(path.join(SEED, name), 'utf8')),
    );

    expect(result.error?.issues ?? []).toEqual([]);
  });
});
