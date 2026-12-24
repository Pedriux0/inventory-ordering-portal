// request limits per client ip (src/middleware/rateLimit.js). Every test makes its own app, so the
// counters always start at zero
const request = require('supertest');
const userModel = require('../../src/models/userModel');
const auditLogModel = require('../../src/models/auditLogModel');
const { hashPassword } = require('../../src/utils/password');
const createApp = require('../../src/app');

jest.mock('../../src/models/userModel');
jest.mock('../../src/models/auditLogModel');

const PASSWORD = 'RateLimitTestPass2026';
const savedEnv = { ...process.env };
let user;

beforeAll(async () => {
  user = {
    user_id: 7, full_name: 'Maria Garcia', email: 'maria@company.com', role: 'Staff', is_active: 1,
    password_hash: await hashPassword(PASSWORD),
  };
});

beforeEach(() => {
  process.env.JWT_SECRET = 'test-secret';
  // the real limits, even when the environment raises them (the CI workflow does)
  delete process.env.RATE_LIMIT_API_MAX;
  delete process.env.RATE_LIMIT_LOGIN_MAX;
  jest.clearAllMocks();
  auditLogModel.logEvent.mockResolvedValue();
  userModel.findByEmail.mockResolvedValue(undefined);
});

afterAll(() => {
  process.env = savedEnv;
});

const failLogin = (app, forwardedFor) => {
  const req = request(app).post('/api/auth/login');
  if (forwardedFor) req.set('X-Forwarded-For', forwardedFor);
  return req.send({ email: 'nobody@company.com', password: 'wrong' });
};

// an app behind one proxy, like on the server
function createProductionApp() {
  process.env.NODE_ENV = 'production';
  const app = createApp();
  process.env.NODE_ENV = savedEnv.NODE_ENV;
  return app;
}

test('the 11th failed login is refused with 429, before the database is asked', async () => {
  const app = createApp();
  for (let i = 0; i < 10; i += 1) expect((await failLogin(app)).status).toBe(401);
  userModel.findByEmail.mockClear();

  const res = await failLogin(app);

  expect(res.status).toBe(429);
  expect(res.body).toEqual({ error: 'Too many requests. Please wait a few minutes and try again.' });
  expect(res.headers['retry-after']).toBeDefined();
  expect(userModel.findByEmail).not.toHaveBeenCalled();
  // only the login is blocked, someone already logged in can keep working
  expect((await request(app).get('/api/health')).status).toBe(200);
});

test('successful logins do not use up the attempts', async () => {
  userModel.findByEmail.mockResolvedValue(user);
  const app = createApp();
  for (let i = 0; i < 12; i += 1) {
    const res = await request(app).post('/api/auth/login').send({ email: user.email, password: PASSWORD });
    expect(res.status).toBe(200);
  }
}, 20000);

test('many correct logins at the same moment do not lock the ip', async () => {
  userModel.findByEmail.mockResolvedValue(user);
  const app = createApp();
  const login = () => request(app).post('/api/auth/login').send({ email: user.email, password: PASSWORD });
  await Promise.all(Array.from({ length: 30 }, login));

  expect((await login()).status).toBe(200);
}, 20000);

test('refused logins do not free up new attempts', async () => {
  const app = createApp();
  for (let i = 0; i < 10; i += 1) await failLogin(app);
  for (let i = 0; i < 5; i += 1) expect((await failLogin(app)).status).toBe(429);
});

test('password reset requests are limited too', async () => {
  const app = createApp();
  const reset = () => request(app).post('/api/auth/resetpassword').send({ email: 'nobody@company.com' });
  for (let i = 0; i < 10; i += 1) expect((await reset()).status).toBe(200);
  expect((await reset()).status).toBe(429);
});

test('the whole api allows 300 requests a minute', async () => {
  const app = createApp();
  for (let i = 0; i < 300; i += 1) {
    if ((await request(app).get('/api/health')).status !== 200) throw new Error(`refused at ${i + 1}`);
  }
  expect((await request(app).get('/api/health')).status).toBe(429);
}, 20000);

test('behind nginx each client has its own count', async () => {
  const app = createProductionApp();
  for (let i = 0; i < 10; i += 1) await failLogin(app, '203.0.113.5');
  expect((await failLogin(app, '203.0.113.5')).status).toBe(429);
  expect((await failLogin(app, '203.0.113.6')).status).toBe(401);
});

test('a fake X-Forwarded-For does not give a new ip (nginx adds the real one at the end)', async () => {
  const app = createProductionApp();
  for (let i = 0; i < 10; i += 1) await failLogin(app, `198.51.100.${i}, 203.0.113.5`);
  expect((await failLogin(app, '198.51.100.99, 203.0.113.5')).status).toBe(429);
});
