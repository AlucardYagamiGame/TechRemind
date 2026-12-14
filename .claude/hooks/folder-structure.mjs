import { existsSync } from 'node:fs';
import path from 'node:path';

const sourceRoots = ['apps/web/src', 'apps/api/src'];

function block(message) {
  process.stderr.write(`Blocked: ${message}\n`);
  process.exit(2);
}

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

const root = path.resolve(
  process.env.CLAUDE_PROJECT_DIR || data.cwd || process.cwd(),
);
const target = path.resolve(root, filePath);
const relative = path.relative(root, target).split(path.sep).join('/');

if (!relative.startsWith('apps/') || existsSync(target)) process.exit(0);

if (!existsSync(path.dirname(target))) {
  block(
    `${relative} would create a new folder. Follow the folder rules in docs/architecture/. ` +
      'If none fits, ask the owner; only the owner creates folders.',
  );
}

if (sourceRoots.includes(path.posix.dirname(relative))) {
  block(
    `${relative} would be a new file in the root of src/. Put it in the folder the rules in ` +
      'docs/architecture/ name (web: a feature, components, hooks, lib or i18n; ' +
      'code that combines features goes into App.tsx).',
  );
}
