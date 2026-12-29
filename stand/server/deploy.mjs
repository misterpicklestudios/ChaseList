// Puts the site and the lists online. Needs CLOUDFLARE_API_TOKEN.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
const fail = (why) => { console.log(`::error::${why}`); process.exit(1); };
if (!token) fail('The secret CLOUDFLARE_API_TOKEN is missing in this repository.');
process.env.CLOUDFLARE_API_TOKEN = token;
if (!process.env.CLOUDFLARE_ACCOUNT_ID) {
  const a = await fetch('https://api.cloudflare.com/client/v4/accounts', { headers: { authorization: `Bearer ${token}` } }).then((r) => r.json());
  if (!a.success) fail(`Cloudflare refused the token: ${a.errors?.map((e) => e.message).join(', ')}`);
  if (a.result.length !== 1) fail(`The token can reach ${a.result.length} accounts; it needs exactly one, with Account Settings Read.`);
  process.env.CLOUDFLARE_ACCOUNT_ID = a.result[0].id;
}
const wrangler = (...args) => {
  try { return execFileSync('npx', ['wrangler', ...args], { encoding: 'utf8', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { return fail(`wrangler ${args.slice(0, 3).join(' ')}: ` + `${e.stdout}\n${e.stderr}`.replace(/\u001b\[[\d;]*m/g, '').trim().slice(-1200).replace(/\n/g, '%0A')); }
};
execFileSync('node', ['../build.mjs'], { stdio: 'inherit' });
const config = JSON.parse(readFileSync('wrangler.json', 'utf8')), db = config.d1_databases[0];
const find = () => JSON.parse(wrangler('d1', 'list', '--json')).find((d) => d.name === db.database_name)?.uuid;
db.database_id = find() || (wrangler('d1', 'create', db.database_name, '--location', 'weur'), find());
writeFileSync('wrangler.deploy.json', JSON.stringify(config));
wrangler('d1', 'migrations', 'apply', 'DB', '--remote', '-c', 'wrangler.deploy.json');
const url = wrangler('deploy', '-c', 'wrangler.deploy.json').match(/https:\/\/[\w.-]+\.workers\.dev/)?.[0];
if (!url) fail('Deployed, but Cloudflare gave no workers.dev address. Open Workers & Pages once in the Cloudflare dashboard.');
let up = false;
for (let i = 0; i < 30 && !up; i++) { up = await fetch(`${url}/api/health`).then((r) => r.ok, () => false); if (!up) await new Promise((r) => setTimeout(r, 5000)); }
if (!up) fail(`${url} does not answer`);
console.log(`::notice::Online at ${url}`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `url=${url}\n`);
