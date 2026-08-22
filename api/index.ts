import app from '../server';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { IncomingMessage, ServerResponse } from 'http';

// Export as a Vercel-compatible serverless handler
export default function handler(req: VercelRequest, res: VercelResponse) {
  return app(req as unknown as IncomingMessage, res as unknown as ServerResponse);
}
