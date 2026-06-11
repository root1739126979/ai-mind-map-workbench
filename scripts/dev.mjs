import { spawn } from 'node:child_process';

const commands = [
  ['pnpm', ['dev:web']],
  ['pnpm', ['dev:api']],
  ['pnpm', ['dev:worker']],
];

const children = commands.map(([command, args]) => {
  const child = spawn(command, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  child.on('exit', (code, signal) => {
    if (signal) {
      console.error(`${command} ${args.join(' ')} exited with signal ${signal}`);
    } else if (code && code !== 0) {
      console.error(`${command} ${args.join(' ')} exited with code ${code}`);
    }
    shutdown(code ?? 0);
  });

  return child;
});

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM');
  }
  process.exitCode = code;
}

process.on('SIGINT', () => shutdown(130));
process.on('SIGTERM', () => shutdown(143));
