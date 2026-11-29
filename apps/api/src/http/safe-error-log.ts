// The one place that decides what of an unexpected error may be written to the log.
// Why: drizzle-orm's DrizzleQueryError puts the SQL AND the query parameters into its message and stack, and the
// parameters can be a password hash, a token hash or an email. pg errors carry `detail` ("Key (email)=(...) already
// exists"). So an error is never passed to console.error as it is: use `logError` (or `describeError`).
//
// What is written: the class name, the SQL text WITHOUT parameters (for a query error), the message (never for a
// query error: its message contains the parameters), the pg `code`, `constraint`, `table` and `column`, the cause
// (same rules, at most 3 levels) and the stack frames (the lines "at ..."; the stack header repeats the message).
// What is never written: `params`, `detail`, `where`, the message of a query error, any other property.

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
  // The stack starts with "<name>: <message>" (the message can be several lines and can hold parameters): cut it off.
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
    // A query error (DrizzleQueryError): its message is "Failed query: <sql> params: <values>", so it is skipped.
    parts.push(`sql: ${oneLine(sql, maxSqlLength)}`);
  } else {
    parts.push(`message: ${oneLine(error.message, maxMessageLength)}`);
  }
  for (const name of pgFields) {
    const value = field(error, name);
    if (typeof value === 'string' || typeof value === 'number') parts.push(`${name}: ${String(value)}`);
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

// Use this instead of `console.error(label, error)` for every unexpected error.
export function logError(label: string, error: unknown): void {
  console.error(`${label}: ${describeError(error)}`);
}
