// Starts the website: node server.js, then open http://localhost:3000
import { fileURLToPath } from 'node:url';
import { createApp } from './lib/app.js';

const port = Number(process.env.PORT) || 3000;
const dataFile = fileURLToPath(new URL('data.csv', import.meta.url));

const app = createApp(dataFile);
app.on('error', (problem) => {
  console.error(problem.code === 'EADDRINUSE' ? `Port ${port} is busy. Is the website already running?` : problem.message);
  process.exit(1);
});
app.listen(port, 'localhost', () => console.log(`Open http://localhost:${port}`));
