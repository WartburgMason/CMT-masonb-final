const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../db');
const router = express.Router();

const cleanUser = user => ({ id: Number(user.id), name: user.name, username: user.username });
const startSession = (req, user) => new Promise((resolve, reject) => {
  req.session.regenerate(error => {
    if (error) return reject(error);
    req.session.user = cleanUser(user);
    req.session.save(saveError => saveError ? reject(saveError) : resolve());
  });
});

router.post('/register', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const username = String(req.body.username || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (name.length < 2 || name.length > 80) return res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
    if (!/^[a-z0-9_]{3,24}$/.test(username)) return res.status(400).json({ error: 'Username must be 3–24 characters and use only letters, numbers, or underscores.' });
    if (password.length < 8 || password.length > 128 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return res.status(400).json({ error: 'Password must be 8–128 characters and contain at least one letter and one number.' });
    const passwordHash = await bcrypt.hash(password, 12);
    const result = await pool.query('INSERT INTO users (name, username, password_hash) VALUES ($1, $2, $3) RETURNING id, name, username', [name, username, passwordHash]);
    const user = result.rows[0];
    await startSession(req, user);
    res.status(201).json({ message: 'Account created successfully.', user: cleanUser(user) });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'That username is already taken. Please choose another.' });
    next(error);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const username = String(req.body.username || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const result = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: 'Username or password is incorrect.' });
    await startSession(req, user);
    res.json({ message: 'Signed in successfully.', user: cleanUser(user) });
  } catch (error) { next(error); }
});

router.get('/me', (req, res) => req.session.user
  ? res.json({ authenticated: true, user: req.session.user })
  : res.status(401).json({ authenticated: false }));

router.post('/logout', (req, res, next) => req.session.destroy(error => {
  if (error) return next(error);
  res.clearCookie('autocare.sid', { httpOnly: true, sameSite: 'none', secure: true });
  res.json({ message: 'Signed out successfully.' });
}));
module.exports = router;
