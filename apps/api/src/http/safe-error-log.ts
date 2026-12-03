const maxSqlLength = 500;
const maxMessageLength = 300;
const maxFrames = 6;
const maxCauseDepth = 3;
const pgFields = ['code', 'constraint', 'table', 'column'] as const;

function oneLine(text: string, maxLength: number): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > maxLength ? `${line.slice(0, maxLength)}...` : line;
}

function field(error: Error, name: string): unknown {
  return (error as unknown as Record<string, unknown>)[name];
}

function stackFrames(error: Error): string[] {
  let stack = error.stack ?? '';
  const header = `${error.name}: ${error.message}`;
  if (stack.startsWith(header)) stack = stack.slice(header.length);
  return stack
    .split('\n')
    .filter((line) => /^\s+at /.test(line))
    .slice(0, maxFrames)
    .map((line) => line.trim());
}

function describeOne(error: unknown, depth: number): string {
  if (!(error instanceof Error)) return `non-Error value (${typeof error})`;

  const parts = [error.constructor.name || error.name];
  const sql = field(error, 'query');
  if (typeof sql === 'string') {
    parts.push(`sql: ${oneLine(sql, maxSqlLength)}`);
  } else {
    parts.push(`message: ${oneLine(error.message, maxMessageLength)}`);
  }
  for (const name of pgFields) {
    const value = field(error, name);
    if (typeof value === 'string' || typeof value === 'number')
      parts.push(`${name}: ${String(value)}`);
  }
  if (error.cause !== undefined && depth < maxCauseDepth) {
    parts.push(`cause: [${describeOne(error.cause, depth + 1)}]`);
  }
  return parts.join(', ');
}

export function describeError(error: unknown): string {
  const summary = describeOne(error, 1);
  if (!(error instanceof Error)) return summary;
  const frames = stackFrames(error);
  return frames.length > 0 ? `${summary}\n  ${frames.join('\n  ')}` : summary;
}

export function logError(label: string, error: unknown): void {
  console.error(`${label}: ${describeError(error)}`);
}
