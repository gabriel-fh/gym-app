// Shared helper for the scripts that need the service role. The secret is never
// stored in the repository: it is read from the environment when it is there, and
// otherwise fetched from the Supabase CLI, which holds its own login.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';

export const PROJECT_REF = 'zhmkabeapfjiltvdaecj';
export const SUPABASE_URL = `https://${PROJECT_REF}.supabase.co`;

export function serviceRoleKey() {
  const fromEnv = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (fromEnv) {
    return fromEnv;
  }

  const cli = path.join(
    process.cwd(),
    'node_modules',
    '.bin',
    process.platform === 'win32' ? 'supabase.cmd' : 'supabase',
  );

  const raw = execFileSync(
    cli,
    ['projects', 'api-keys', '--remote', PROJECT_REF, '--output', 'json'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], shell: process.platform === 'win32' },
  );

  const keys = JSON.parse(raw.slice(raw.indexOf('[')));
  // The CLI masks the modern secret key but prints the legacy one in full, so the
  // legacy key is the one a script can actually use.
  const usable = (candidate) => candidate?.api_key && !candidate.api_key.includes('·');
  const legacy = keys.find((key) => key.id === 'service_role');
  const secret = keys.find((key) => key.type === 'secret' && !key.disabled);
  const key = [legacy, secret].find(usable)?.api_key;

  if (!key) {
    throw new Error(
      'No service role key. Set SUPABASE_SERVICE_ROLE_KEY or log in with: npx supabase login',
    );
  }

  return key;
}
