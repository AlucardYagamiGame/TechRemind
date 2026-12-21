export type Level = 'full' | 'calm' | 'quiet';

export function backgroundLevel(path: string): Level {
  if (path.startsWith('/session')) return 'quiet';
  if (['/', '/login', '/register', '/forgot-password'].includes(path))
    return 'full';
  return 'calm';
}
