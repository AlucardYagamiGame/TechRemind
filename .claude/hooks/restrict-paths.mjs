// PreToolUse hook for Edit and Write.
// Usage: node .claude/hooks/restrict-paths.mjs <allowed path> [<allowed path> ...]
// Reads the hook JSON from stdin. Exit code 2 blocks the tool call, 0 allows it.
// Allowed paths are files or folders relative to the project root.
import path from 'node:path';

function block(message) {
  process.stderr.write(`Blocked: ${message}\n`);
  process.exit(2);
}

const allowed = process.argv.slice(2);
if (allowed.length === 0) block('the hook has no allowed paths configured.');

let input = '';
for await (const chunk of process.stdin) input += chunk;

let data;
try {
  data = JSON.parse(input);
} catch {
  block('the hook could not read its input.');
}

const filePath = data?.tool_input?.file_path;
if (typeof filePath !== 'string' || filePath === '') {
  block('no file path in the tool input.');
}

const root = path.resolve(process.env.CLAUDE_PROJECT_DIR || data.cwd || process.cwd());
const target = path.resolve(root, filePath);

const isInside = (base) => {
  const relative = path.relative(base, target);
  return (
    relative === '' ||
    (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
  );
};

if (!allowed.some((entry) => isInside(path.resolve(root, entry)))) {
  block(`this role may edit only: ${allowed.join(', ')}. Tried: ${filePath}`);
}
