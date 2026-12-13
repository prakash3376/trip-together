import process from 'node:process';
import mongoose from 'mongoose';

import { createApp } from './app.js';
import { initModels } from './models.js';

const mongoUri = process.env.MONGODB_URI;
const jwtSecret = process.env.JWT_SECRET;
const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? '3000');
const safeMongoErrorNames = new Set([
  'MongoNetworkError',
  'MongoParseError',
  'MongoServerError',
  'MongoServerSelectionError',
  'MongooseServerSelectionError',
]);

if (!mongoUri || !jwtSecret || jwtSecret.length < 32 ||
    !Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('Set MONGODB_URI, a random JWT_SECRET of at least 32 characters, and a valid PORT in the server environment.');
  process.exit(1);
}

let startupStep = 'connect';
try {
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
  startupStep = 'initialize-indexes';
  await initModels();
  startupStep = 'start-api';
  const server = createApp(jwtSecret).listen(port, host, () => console.log(`Trip Together API listening on ${host}:${port}`));
  server.on('error', async (error) => {
    console.error('Could not start the API listener', error.code);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
} catch (error) {
  const name = safeMongoErrorNames.has(error?.name) ? error.name : 'Error';
  const code = Number.isInteger(error?.code) ? error.code : undefined;
  console.error(`Startup failed at ${startupStep}`, { name, code });
  await mongoose.disconnect();
  process.exitCode = 1;
}
