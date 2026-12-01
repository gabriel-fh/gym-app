// Loads a phase contract into the account given on the command line, Phase 1 unless a
// file is named. A seed enters as 'scheduled' because it is a phase I already agreed to.
// The file is checked against the contract before anything is sent.
// Run: npm run db:seed -- gabriel.f.hermenegildo@gmail.com [supabase/seed/phase-N.json]
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';

import { createClient } from '@supabase/supabase-js';

import { SUPABASE_URL, serviceRoleKey } from './supabase-admin.mjs';

const email = process.argv[2];
const file = process.argv[3] ?? path.join('supabase', 'seed', 'phase-1.json');

if (!email) {
  process.stderr.write('Usage: npm run db:seed -- <email of the account> [contract file]\n');
  process.exit(1);
}

// The server's import checks less than src/lib/program-contract.ts, so the contract,
// run through its test, decides first. It checks a copy read once, and that same copy
// is what gets sent: the file can be saved again while the account is looked up.
const text = await readFile(path.resolve(process.cwd(), file), 'utf8');
const contract = JSON.parse(text);
const scratch = await mkdtemp(path.join(os.tmpdir(), 'gym-seed-'));
const copy = path.join(scratch, 'contract.json');
await writeFile(copy, text, 'utf8');

const check = spawnSync('npx', ['jest', 'src/lib/seed-files.test.ts'], {
  env: { ...process.env, SEED_FILE: copy },
  shell: true,
  stdio: 'inherit',
});

await rm(scratch, { recursive: true, force: true });

if (check.status !== 0) {
  process.stderr.write(`${file} does not fit the contract; nothing was imported.\n`);
  process.exit(1);
}

const admin = createClient(SUPABASE_URL, serviceRoleKey(), {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function findUser(address) {
  let page = 1;

  while (page <= 20) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) {
      throw new Error(`could not list accounts: ${error.message}`);
    }

    const match = data.users.find((user) => user.email?.toLowerCase() === address.toLowerCase());
    if (match) {
      return match;
    }

    if (data.users.length < 200) {
      return null;
    }

    page += 1;
  }

  return null;
}

const user = await findUser(email);

if (!user) {
  process.stderr.write(`No account for ${email}. Sign up in the app first.\n`);
  process.exit(1);
}

const { data, error } = await admin.rpc('import_program', {
  payload: contract,
  target_user: user.id,
});

if (error) {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
}

process.stdout.write(`Phase ${contract.program.phase_number} imported as ${data}\n`);
