import { spawn } from 'child_process';

const vite = spawn('npx.cmd', ['vite'], {
  stdio: 'inherit',
  shell: true
});

vite.on('close', (code) => {
  console.log(`Vite process exited with code ${code}`);
});

// Keep main process alive
setInterval(() => {}, 100000);
