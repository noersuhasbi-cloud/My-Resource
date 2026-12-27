import type { IncomingMessage, ServerResponse } from 'node:http';
import { ensureAppInitialized } from '../server.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const app = await ensureAppInitialized();
  return app(req as any, res as any);
}
