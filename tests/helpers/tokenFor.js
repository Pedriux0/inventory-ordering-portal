// for the api tests: a token like the one authController.login makes, so they dont need a real login.
// the role is read from the database on every request (middleware/auth.js), so this also makes the
// fake users table answer with that account. The test file must call jest.mock() on userModel
const jwt = require('jsonwebtoken');
const userModel = require('../../src/models/userModel');

const accounts = new Map();

function tokenFor(userId, role, { isActive = 1 } = {}) {
  accounts.set(userId, { role, is_active: isActive });
  userModel.findAccess.mockImplementation(async (id) => accounts.get(id));
  return jwt.sign({ userId, role }, process.env.JWT_SECRET);
}

module.exports = tokenFor;
