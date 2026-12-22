import { spawn } from 'node:child_process';

const server = spawn(process.execPath, ['server/index.mjs'], {
  stdio: 'inherit',
  env: process.env,
});

const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js'], {
  stdio: 'inherit',
  env: process.env,
});

const shutdown = () => {
  server.kill('SIGTERM');
  vite.kill('SIGTERM');
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.on('exit', (code) => {
  if (code && code !== 0) {
    console.error(`[dev] Servidor encerrado com código ${code}`);
    vite.kill('SIGTERM');
    process.exit(code);
  }
});

vite.on('exit', (code) => {
  server.kill('SIGTERM');
  process.exit(code ?? 0);
});
