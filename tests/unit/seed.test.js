// the demo passwords are public, so the seed must never fill a production database by accident
const { spawnSync } = require('child_process');
const path = require('path');

const ROOT = path.join(__dirname, '../..');

// port 1: nothing listens there, so a seed that does start can never reach a real database
const runSeed = (env) =>
  spawnSync(process.execPath, ['db/seed.js'], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, DB_HOST: '127.0.0.1', DB_PORT: '1', ALLOW_PRODUCTION_SEED: '', ...env },
  });

test('the seed refuses to run with NODE_ENV=production', () => {
  const { status, stdout, stderr } = runSeed({ NODE_ENV: 'production' });
  expect(status).toBe(1);
  expect(stderr).toContain('seed refused');
  expect(stdout).not.toContain('demo logins');
});

test.each([
  ['in development', { NODE_ENV: '' }],
  ['in production when it is allowed on purpose', { NODE_ENV: 'production', ALLOW_PRODUCTION_SEED: 'yes' }],
])('the seed starts %s', (name, env) => {
  // it gets as far as the database, which is not there
  expect(runSeed(env).stderr).toContain('seed failed');
});
