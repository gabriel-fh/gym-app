// Loads the Phase 1 contract into the account given on the command line. The seed
// enters as 'scheduled' because it is a phase I already agreed to.
// Run: npm run db:seed -- gabriel.f.hermenegildo@gmail.com
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

import { createClient } from '@supabase/supabase-js';

import { SUPABASE_URL, serviceRoleKey } from './supabase-admin.mjs';

const email = process.argv[2];

if (!email) {
  process.stderr.write('Usage: npm run db:seed -- <email of the account>\n');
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

const contract = JSON.parse(
  await readFile(path.join(process.cwd(), 'supabase', 'seed', 'phase-1.json'), 'utf8'),
);

const { data, error } = await admin.rpc('import_program', {
  payload: contract,
  target_user: user.id,
});

if (error) {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
}

process.stdout.write(`Phase ${contract.program.phase_number} imported as ${data}\n`);
