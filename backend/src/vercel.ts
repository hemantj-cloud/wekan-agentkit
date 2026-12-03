import type { IncomingMessage, ServerResponse } from 'node:http';
import { env } from './config/env';
import { createDb } from './db/client';
import { buildServer } from './server';

/** Vercel Node function entry: one Fastify instance per warm container. */
const config = env();
const { db } = createDb(config.DATABASE_URL);
const app = buildServer({ db, env: config });
const ready = app.ready();

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await ready;
  app.server.emit('request', req, res);
}
