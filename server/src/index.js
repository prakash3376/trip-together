import process from 'node:process';
import mongoose from 'mongoose';

import { createApp } from './app.js';
import { initModels } from './models.js';

const mongoUri = process.env.MONGODB_URI;
const jwtSecret = process.env.JWT_SECRET;
const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? '3000');

if (!mongoUri || !jwtSecret || jwtSecret.length < 32 ||
    !Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('Set MONGODB_URI, a random JWT_SECRET of at least 32 characters, and a valid PORT in the server environment.');
  process.exit(1);
}

try {
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
  await initModels();
  const server = createApp(jwtSecret).listen(port, host, () => console.log(`Trip Together API listening on ${host}:${port}`));
  server.on('error', async (error) => {
    console.error('Could not start the API listener', error.code);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
} catch (error) {
  console.error('Could not connect to MongoDB or initialize its indexes', error.name);
  await mongoose.disconnect();
  process.exitCode = 1;
}
