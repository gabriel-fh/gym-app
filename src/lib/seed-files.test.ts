import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { programContractSchema } from './program-contract';

const SEED = path.join(__dirname, '..', '..', 'supabase', 'seed');

// A phase goes into supabase/seed before it is imported, so the tests check it first:
// the import function on the server checks less than the contract does. The seed script
// runs this suite with SEED_FILE set to the file it is about to send, wherever it is.
const phases = process.env.SEED_FILE
  ? [path.resolve(process.env.SEED_FILE)]
  : readdirSync(SEED)
      .filter((name) => name.endsWith('.json') && !name.endsWith('.local.json'))
      .map((name) => path.join(SEED, name));

describe('the phases waiting to be imported', () => {
  it.each(phases)('%s fits the contract', (file) => {
    const result = programContractSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));

    expect(result.error?.issues ?? []).toEqual([]);
  });
});
