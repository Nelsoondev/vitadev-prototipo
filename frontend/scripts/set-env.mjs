// Inyecta la URL del backend (Render) en el build de producción de Vercel.
import { writeFileSync } from 'node:fs';

const apiUrl = (process.env.API_URL || 'http://localhost:5080').replace(/\/$/, '');
writeFileSync(
  new URL('../src/environments/environment.ts', import.meta.url),
  `// Generado por scripts/set-env.mjs\nexport const environment = {\n  apiUrl: '${apiUrl}',\n};\n`,
);
console.log(`environment.apiUrl = ${apiUrl}`);
