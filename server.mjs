import { createServer as createHttpServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));
const routes = new Map([
  ['/', ['public/index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['public/index.html', 'text/html; charset=utf-8']],
  ['/app.mjs', ['public/app.mjs', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['public/styles.css', 'text/css; charset=utf-8']],
  ['/favicon.svg', ['public/favicon.svg', 'image/svg+xml']],
  ['/src/chatbot.mjs', ['src/chatbot.mjs', 'text/javascript; charset=utf-8']],
]);

const securityHeaders = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cache-Control': 'no-store',
};

function send(request, response, statusCode, body, contentType, extraHeaders = {}) {
  const bytes = Buffer.from(body);
  response.writeHead(statusCode, {
    ...securityHeaders,
    'Content-Type': contentType,
    'Content-Length': bytes.length,
    ...extraHeaders,
  });
  response.end(request.method === 'HEAD' ? undefined : bytes);
}

async function handleRequest(request, response) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    send(request, response, 405, 'Método não permitido.\n', 'text/plain; charset=utf-8', {
      Allow: 'GET, HEAD',
    });
    return;
  }

  // Match the original path exactly. Do not decode or normalize traversal paths.
  const pathname = (request.url ?? '').split('?', 1)[0];
  if (pathname === '/health') {
    send(request, response, 200, JSON.stringify({ status: 'ok' }), 'application/json; charset=utf-8');
    return;
  }

  const route = routes.get(pathname);
  if (!route) {
    send(request, response, 404, 'Página não encontrada.\n', 'text/plain; charset=utf-8');
    return;
  }

  const [relativePath, contentType] = route;
  try {
    const body = await readFile(resolve(projectRoot, relativePath));
    send(request, response, 200, body, contentType);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
      send(request, response, 404, 'Arquivo não encontrado.\n', 'text/plain; charset=utf-8');
      return;
    }
    throw error;
  }
}

export function createServer() {
  return createHttpServer((request, response) => {
    handleRequest(request, response).catch(() => {
      if (response.headersSent) {
        response.destroy();
        return;
      }
      send(request, response, 500, 'Erro interno do servidor.\n', 'text/plain; charset=utf-8');
    });
  });
}

export function readServerConfig(environment = process.env) {
  const portText = environment.PORT ?? '4177';
  const port = Number(portText);
  if (!/^\d+$/.test(portText) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT deve ser um número inteiro entre 1 e 65535.');
  }

  const host = environment.HOST ?? '127.0.0.1';
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
    throw new Error('HOST deve ser 127.0.0.1, localhost ou ::1.');
  }

  return { host, port };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { host, port } = readServerConfig();
    const server = createServer();
    server.on('error', (error) => {
      console.error(`Não foi possível iniciar o servidor: ${error.message}`);
      process.exitCode = 1;
    });
    server.listen(port, host, () => {
      const address = host === '::1' ? `[${host}]` : host;
      console.log(`Chatbot Facto disponível em http://${address}:${port}`);
    });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
