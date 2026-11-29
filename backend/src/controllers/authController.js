const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-key';
const SALT_ROUNDS = 10;
const PUBLIC_ROLES = ['customer', 'technician'];

function signToken(user) {
  return jwt.sign({ user_id: user.user_id, role: user.role }, JWT_SECRET, {
    expiresIn: '7d',
  });
}

function formatUserResponse(user) {
  return {
    user_id: user.user_id,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
  };
}

/**
 * Registers a new customer or technician account.
 * Rejects privileged roles (`admin`, `inventory_manager`) with 403.
 */
async function register(req, res) {
  const {
    full_name,
    email,
    phone,
    password,
    role = 'customer',
    operating_area,
    skills = [],
    nid_number = null,
  } = req.body;

  if (!PUBLIC_ROLES.includes(role)) {
    return res.status(403).json({
      error: 'Forbidden: public registration is restricted to customer or technician roles',
    });
  }

  if (!full_name || !email || !phone || !password) {
    return res.status(400).json({
      error: 'full_name, email, phone, and password are required',
    });
  }

  if (role === 'technician' && !operating_area) {
    return res.status(400).json({
      error: 'operating_area is required for technician registration',
    });
  }

  try {
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const insertUserSql = `
      INSERT INTO users (full_name, email, phone, password_hash, role)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING user_id, full_name, email, role
    `;
    const userParams = [full_name, email, phone, passwordHash, role];

    let createdUser;

    if (role === 'technician') {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const userResult = await client.query(insertUserSql, userParams);
        createdUser = userResult.rows[0];

        const insertTechSql = `
          INSERT INTO technician_profiles (tech_id, operating_area, skills, nid_number, is_verified)
          VALUES ($1, $2, $3::jsonb, $4, false)
        `;
        await client.query(insertTechSql, [
          createdUser.user_id,
          operating_area,
          JSON.stringify(skills),
          nid_number,
        ]);

        await client.query('COMMIT');
      } catch (txErr) {
        await client.query('ROLLBACK');
        throw txErr;
      } finally {
        client.release();
      }
    } else {
      const userResult = await pool.query(insertUserSql, userParams);
      createdUser = userResult.rows[0];
    }

    const token = signToken(createdUser);
    return res.status(201).json({
      token,
      user: formatUserResponse(createdUser),
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Email or phone already registered' });
    }
    return res.status(500).json({ error: 'Failed to register user' });
  }
}

/**
 * Authenticates a user with email and password and returns a signed JWT.
 */
async function login(req, res) {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }

  try {
    const result = await pool.query(
      'SELECT user_id, full_name, email, password_hash, role, is_active FROM users WHERE email = $1',
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = result.rows[0];
    if (user.is_active !== true) {
      return res.status(403).json({ error: 'Account is deactivated' });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = signToken(user);
    return res.status(200).json({
      token,
      user: formatUserResponse(user),
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to log in' });
  }
}

module.exports = {
  register,
  login,
};
