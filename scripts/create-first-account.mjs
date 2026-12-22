// Creates the first account in the LOCAL Supabase stack. Run in a terminal: node scripts/create-first-account.mjs
// Prompts for every value; nothing has a default and the password is never printed or stored in a file.
/* global Buffer, URL, console, process */
import { execSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { createClient } from '@supabase/supabase-js';
import {
  isValidUsername,
  normalizeUsername,
  usernameToEmail,
} from '../src/lib/username-email.ts';

// Throws instead of process.exit(): on Windows, Node crashes when it exits right after a fetch.
process.on('uncaughtException', (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
function fail(message) {
  throw new Error(message);
}

async function ask(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  rl.on('SIGINT', () => process.exit(130));
  const answer = await rl.question(question);
  rl.close();
  return answer.trim();
}

function askHidden(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    let value = '';
    const { stdin } = process;
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.resume();
    const finish = () => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      process.stdout.write('\n');
      resolve(value);
    };
    const onData = (chunk) => {
      if (chunk.startsWith('\u001b')) return; // arrow and function keys
      for (const char of chunk) {
        if (char === '\r' || char === '\n') return finish();
        if (char === '\u0003') {
          stdin.setRawMode(false);
          process.exit(130);
        }
        if (char === '\u007f' || char === '\b')
          value = [...value].slice(0, -1).join('');
        else if (char >= ' ') value += char;
      }
    };
    stdin.on('data', onData);
  });
}

if (!process.stdin.isTTY || !process.stdout.isTTY)
  fail(
    'Run this in a normal terminal window, so the password can be typed hidden.',
  );

let status = {};
try {
  status = JSON.parse(
    execSync('npx supabase status -o json', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }),
  );
} catch {
  // reported below
}
if (!status.API_URL || !status.SERVICE_ROLE_KEY)
  fail('Local Supabase is not running. Start it with: npx supabase start');
if (!['127.0.0.1', 'localhost'].includes(new URL(status.API_URL).hostname))
  fail('This script only works with the local Supabase stack.');
const supabase = createClient(status.API_URL, status.SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const username = normalizeUsername(await ask('Username: '));
if (!isValidUsername(username))
  fail(
    'Username: 2 to 40 letters, digits, dot, underscore or hyphen, no spaces.',
  );
const { data: existing, error: lookupError } = await supabase
  .from('profiles')
  .select('id')
  .eq('username', username);
if (lookupError) fail(`Could not read profiles: ${lookupError.message}`);
if (existing.length) fail('This username already exists. Nothing was changed.');

const displayName = await ask('Arabic display name: ');
if (!displayName) fail('The display name is required.');

const password = await askHidden(
  'Password (at least 10 characters, changed at first login): ',
);
if ([...password].length < 10 || Buffer.byteLength(password) > 72)
  fail('The password needs at least 10 characters (at most 72 bytes).');
if ((await askHidden('Same password again: ')) !== password)
  fail('The two passwords are different. Nothing was created.');

const { data, error } = await supabase.auth.admin.createUser({
  email: usernameToEmail(username),
  password,
  email_confirm: true,
});
if (error) fail(`Could not create the login: ${error.message}`);
// A database trigger grants every capability to a new profile.
const { error: profileError } = await supabase.from('profiles').insert({
  id: data.user.id,
  username,
  display_name_ar: displayName,
  must_change_password: true,
});
if (profileError) {
  const { error: orphan } = await supabase.auth.admin.deleteUser(data.user.id);
  fail(
    `Could not create the profile: ${profileError.message}. ` +
      (orphan
        ? `Remove the leftover login ${data.user.id} by hand.`
        : 'Nothing was left behind.'),
  );
}
console.log(
  `Account "${username}" created. Sign in and choose a new password.`,
);
