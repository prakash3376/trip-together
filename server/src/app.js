import express from 'express';

import { createAuth } from './auth.js';
import { createPhotoStorage } from './photo-storage.js';
import { createTrips } from './trips.js';

export function createApp(jwtSecret, photoStorage = createPhotoStorage()) {
  const app = express();
  const { router, requireAuth } = createAuth(jwtSecret);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '16kb' }));
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/auth', router);
  app.use('/trips', createTrips(requireAuth, photoStorage));
  app.use((_req, res) => res.status(404).json({ message: 'Endpoint not found.' }));
  app.use((error, _req, res, _next) => {
    if (error.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON body.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ message: 'Request body is too large.' });
    console.error('API request failed', error.name);
    res.status(500).json({ message: 'Something went wrong. Try again.' });
  });
  return app;
}
