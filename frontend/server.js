import { createServer } from 'vite';

async function start() {
  try {
    const server = await createServer({
      configFile: './vite.config.ts',
      server: {
        port: 5173,
        host: '127.0.0.1'
      }
    });
    await server.listen();
    console.log('Vite Frontend Server running at http://127.0.0.1:5173/');
  } catch (e) {
    console.error('Failed to start Vite server:', e);
    process.exit(1);
  }
}

start();
