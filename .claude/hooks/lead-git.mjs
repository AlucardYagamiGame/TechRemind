const allowed = [
  /^\s*git\s+(status|diff|log|show)(\s|$)/,
  /^\s*git\s+branch\s+--show-current\s*$/,
  /^\s*git\s+fetch(\s+--prune)?(\s+origin)?\s*$/,
];
// Chaining, redirects, substitutions, and options that write a file.
const forbidden = /[;&|<>`\n]|\$\(|--output/;

if (forbidden.test(command) || !allowed.some((re) => re.test(command))) {
  block(`this role may only run git status/diff/log/show, git branch --show-current and git fetch. Tried: ${command}`);
}