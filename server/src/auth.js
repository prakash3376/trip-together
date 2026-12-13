import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import { Session, User } from './models.js';

const tokenLifetimeSeconds = 8 * 60 * 60;
const issuer = 'trip-together';

function credentials(body) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) return null;
  return { email, password };
}

function userProfile(user) {
  return { id: String(user._id), name: user.name, email: user.email };
}

export function createAuth(secret) {
  const router = Router();

  async function startSession(user) {
    const subject = String(user._id);
    const jwtid = randomUUID();
    const exp = Math.floor(Date.now() / 1000) + tokenLifetimeSeconds;
    const token = jwt.sign({ exp }, secret, { algorithm: 'HS256', issuer, subject, jwtid });
    await Session.create({ _id: jwtid, user: subject, expiresAt: new Date(exp * 1000) });
    return { token, user: userProfile(user) };
  }

  async function requireAuth(req, res, next) {
    const token = req.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
    const unauthorized = () => res.status(401).json({ message: 'Please sign in to continue.' });
    if (!token) return unauthorized();

    let claims;
    try {
      claims = jwt.verify(token, secret, { algorithms: ['HS256'], issuer });
    } catch {
      return unauthorized();
    }

    if (typeof claims !== 'object' || !Number.isInteger(claims.exp) ||
        !mongoose.isObjectIdOrHexString(claims.sub) || typeof claims.jti !== 'string') {
      return unauthorized();
    }

    const session = await Session.exists({ _id: claims.jti, user: claims.sub, expiresAt: { $gt: new Date() } });
    if (!session) return unauthorized();

    res.locals.auth = { userId: claims.sub, sessionId: claims.jti };
    next();
  }

  router.post('/sign-up', async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const account = credentials(req.body);
    if (!name || name.length > 80 || !account) {
      return res.status(400).json({ message: 'Enter a name, a valid email, and a password of at least 8 characters and at most 72 bytes.' });
    }

    const passwordHash = await bcrypt.hash(account.password, 12);
    let user;
    try {
      user = await User.create({ name, email: account.email, passwordHash });
    } catch (error) {
      if (error.code !== 11000) throw error;
      return res.status(409).json({ message: 'An account already exists for this email.' });
    }
    res.status(201).json(await startSession(user));
  });

  router.post('/sign-in', async (req, res) => {
    const account = credentials(req.body);
    const user = account && await User.findOne({ email: account.email }).select('+passwordHash');
    if (!user || !await bcrypt.compare(account.password, user.passwordHash)) {
      return res.status(401).json({ message: 'Email or password is incorrect.' });
    }
    res.json(await startSession(user));
  });

  router.get('/me', requireAuth, async (_req, res) => {
    const user = await User.findById(res.locals.auth.userId);
    if (!user) return res.status(401).json({ message: 'Please sign in to continue.' });
    res.json(userProfile(user));
  });

  router.post('/sign-out', requireAuth, async (_req, res) => {
    await Session.deleteOne({ _id: res.locals.auth.sessionId });
    res.sendStatus(204);
  });

  return { router, requireAuth };
}
