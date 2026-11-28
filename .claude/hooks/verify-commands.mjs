// PreToolUse hook for Bash, used by the verifier role.
// Allows only:
//   - read-only git inspection: git status, git diff, git log, git show
//   - the project checks: npm run lint | typecheck | test | build | test:e2e,
//     optionally with -w apps/web or -w apps/api
// Reads the hook JSON from stdin. Exit code 2 blocks the tool call, 0 allows it.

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

const command = data?.tool_input?.command;
if (typeof command !== 'string') block('no command in the tool input.');

const gitRead = /^\s*git\s+(status|diff|log|show)(\s|$)/;
const npmCheck = /^\s*npm\s+run\s+(lint|typecheck|test|build|test:e2e)(\s+-w\s+apps\/(web|api))?\s*$/;
// Chaining, redirects, substitutions, and options that write a file.
const forbidden = /[;&|<>`\n]|\$\(|--output/;

if (forbidden.test(command) || !(gitRead.test(command) || npmCheck.test(command))) {
  block(
    'this role may only run git status/diff/log/show and npm run lint, typecheck, test, build or test:e2e ' +
      `(optionally with -w apps/web or -w apps/api). Tried: ${command}`,
  );
}
