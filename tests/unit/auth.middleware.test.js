const jwt = require('jsonwebtoken');
const auditLogModel = require('../../src/models/auditLogModel');
const userModel = require('../../src/models/userModel');
const { authenticate, requireRole } = require('../../src/middleware/auth');

jest.mock('../../src/models/auditLogModel');
jest.mock('../../src/models/userModel');

// small fake req/res, we dont need supertest here since these are plain functions
function mockReq(overrides = {}) {
  return { headers: {}, ip: '127.0.0.1', method: 'GET', originalUrl: '/api/test', ...overrides };
}
function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeAll(() => {
  process.env.JWT_SECRET = 'test-secret';
});

describe('authenticate middleware', () => {
  test('rejects a request with no token', async () => {
    const req = mockReq();
    const res = mockRes();
    const next = jest.fn();

    await authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  test('rejects a bad or expired token', async () => {
    const req = mockReq({ headers: { authorization: 'Bearer not-a-real-token' } });
    const res = mockRes();
    const next = jest.fn();

    await authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  // runs authenticate with a valid Staff token for user 5, while the users table holds "account"
  async function authenticateWith(account) {
    userModel.findAccess.mockResolvedValue(account);
    const token = jwt.sign({ userId: 5, role: 'Staff' }, 'test-secret');
    const req = mockReq({ headers: { authorization: `Bearer ${token}` } });
    const res = mockRes();
    const next = jest.fn();
    await authenticate(req, res, next);
    return { req, res, next };
  }

  test('accepts a valid token and attaches req.user', async () => {
    const { req, next } = await authenticateWith({ role: 'Staff', is_active: 1 });

    expect(userModel.findAccess).toHaveBeenCalledWith(5);
    expect(next).toHaveBeenCalled();
    expect(req.user).toEqual({ userId: 5, role: 'Staff' });
  });

  test('the role comes from the database, not from the token (req 2.5.7)', async () => {
    const { req } = await authenticateWith({ role: 'Manager', is_active: 1 });

    expect(req.user.role).toBe('Manager');
  });

  test.each([
    ['a deactivated user (req 2.3.4)', { role: 'Staff', is_active: 0 }],
    ['a user that no longer exists', undefined],
  ])('rejects a valid token of %s', async (name, account) => {
    const { req, res, next } = await authenticateWith(account);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
    expect(req.user).toBeUndefined();
  });

  test('a database error never lets the request through', async () => {
    userModel.findAccess.mockRejectedValue(new Error('db down'));
    const token = jwt.sign({ userId: 5, role: 'Staff' }, 'test-secret');
    const next = jest.fn();

    await expect(
      authenticate(mockReq({ headers: { authorization: `Bearer ${token}` } }), mockRes(), next)
    ).rejects.toThrow('db down');
    expect(next).not.toHaveBeenCalled();
  });
});

describe('requireRole middleware', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    auditLogModel.logEvent.mockResolvedValue();
  });

  // UT-06 (reqs 2.2.3, 2.2.4)
  test('UT-06 blocks a staff token on an admin only route and logs it', async () => {
    const req = mockReq({ user: { userId: 9, role: 'Staff' } });
    const res = mockRes();
    const next = jest.fn();

    await requireRole('Admin')(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
    expect(auditLogModel.logEvent).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 9, action: 'ACCESS_DENIED' })
    );
  });

  test('lets a matching role through without logging anything', async () => {
    const req = mockReq({ user: { userId: 1, role: 'Admin' } });
    const res = mockRes();
    const next = jest.fn();

    await requireRole('Admin')(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(auditLogModel.logEvent).not.toHaveBeenCalled();
  });

  test('accepts any role from a list of allowed roles', async () => {
    const req = mockReq({ user: { userId: 2, role: 'Manager' } });
    const res = mockRes();
    const next = jest.fn();

    await requireRole('Admin', 'Manager')(req, res, next);

    expect(next).toHaveBeenCalled();
  });
});
