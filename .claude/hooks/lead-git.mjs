// PreToolUse hook for Bash, used by the lead role.
// Allows only read-only git: status, diff, log, show, branch --show-current, fetch.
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

const allowed = [
  /^\s*git\s+(status|diff|log|show)(\s|$)/,
  /^\s*git\s+branch\s+--show-current\s*$/,
  /^\s*git\s+fetch(\s+--prune)?(\s+origin)?\s*$/,
];
// Chaining, redirects, substitutions, and options that write a file.
const forbidden = /[;&|<>`\n]|\$\(|--output/;

const unquoted = command.replace(/["']/g, '');
const variants = [unquoted.replace(/\\/g, ''), unquoted.replace(/\\/g, '/')];
const outsideRepo = /--no-index|\$|(^|[\s={,])(\/|~|[A-Za-z]:|\.\.([\s/},]|$))|\/\.\.([\s/},]|$)/;

if (variants.some((text) => outsideRepo.test(text))) {
  block(`git must not read outside the repository (--no-index, absolute or ../ paths, $). Tried: ${command}`);
}

if (forbidden.test(command) || !allowed.some((re) => re.test(command))) {
  block(`this role may only run git status/diff/log/show, git branch --show-current and git fetch. Tried: ${command}`);
}
