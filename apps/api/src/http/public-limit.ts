import type { NextFunction, Request, Response } from 'express';

export function publicLimit() {
  const windows = new Map<string, { count: number; until: number }>();
  return (request: Request, response: Response, next: NextFunction) => {
    const now = Date.now();
    for (const [key, value] of windows) if (value.until <= now) windows.delete(key);
    const key = request.ip ?? request.socket.remoteAddress ?? 'unknown';
    const entry = windows.get(key) ?? { count: 0, until: now + 60000 };
    if (windows.size >= 10000 && !windows.has(key)) {
      response.status(429).json({ message: 'Tente novamente em instantes' });
      return;
    }
    windows.set(key, entry);
    entry.count += 1;
    if (entry.count > 120) {
      response.setHeader('Retry-After', String(Math.ceil((entry.until - now) / 1000)));
      response.status(429).json({ message: 'Tente novamente em instantes' });
      return;
    }
    next();
  };
}
