// PostToolUse hook: run Prettier on the file Claude just edited/wrote.
// Cross-platform (Node only, no jq). Never blocks Claude: always exits 0.
import { execFileSync } from 'node:child_process';

let input = '';
process.stdin.on('data', (chunk) => (input += chunk));
process.stdin.on('end', () => {
  try {
    const filePath = JSON.parse(input)?.tool_input?.file_path;
    if (typeof filePath === 'string' && /\.(ts|js|mjs|json|md|ya?ml)$/.test(filePath)) {
      execFileSync('npx', ['prettier', '--write', '--log-level', 'warn', filePath], {
        stdio: 'ignore',
        shell: process.platform === 'win32',
      });
    }
  } catch {
    // formatting is best-effort
  }
  process.exit(0);
});
