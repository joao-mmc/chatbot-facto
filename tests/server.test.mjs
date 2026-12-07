import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { after, before, test } from 'node:test';
import { createServer, readServerConfig } from '../server.mjs';

let server;
let port;

before(async () => {
  server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  port = server.address().port;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

function get(path, method = 'GET') {
  return new Promise((resolve, reject) => {
    const outgoing = request({ hostname: '127.0.0.1', port, path, method, agent: false }, (incoming) => {
      const chunks = [];
      incoming.on('data', (chunk) => chunks.push(chunk));
      incoming.on('error', reject);
      incoming.on('end', () => resolve({
        status: incoming.statusCode,
        headers: incoming.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    outgoing.on('error', reject);
    outgoing.end();
  });
}

test('health reports a working local server', async () => {
  const response = await get('/health');
  assert.equal(response.status, 200);
  assert.equal(response.headers['content-type'], 'application/json; charset=utf-8');
  assert.deepEqual(JSON.parse(response.body), { status: 'ok' });
});

test('serves the interface and browser engine with their correct MIME types', async () => {
  const paths = [
    ['/', 'text/html; charset=utf-8'],
    ['/index.html', 'text/html; charset=utf-8'],
    ['/app.mjs', 'text/javascript; charset=utf-8'],
    ['/styles.css', 'text/css; charset=utf-8'],
    ['/src/chatbot.mjs', 'text/javascript; charset=utf-8'],
  ];

  for (const [path, contentType] of paths) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers['content-type'], contentType, path);
    assert.ok(response.body.length > 0, path);
    assert.equal(Number(response.headers['content-length']), Buffer.byteLength(response.body), path);
  }

  const query = await get('/styles.css?v=1');
  assert.equal(query.status, 200);
});

test('HEAD returns resource headers without sending the body', async () => {
  for (const path of ['/', '/app.mjs', '/styles.css', '/src/chatbot.mjs', '/health']) {
    const full = await get(path);
    const head = await get(path, 'HEAD');
    assert.equal(head.status, 200, path);
    assert.equal(head.body, '', path);
    assert.equal(head.headers['content-type'], full.headers['content-type'], path);
    assert.equal(head.headers['content-length'], full.headers['content-length'], path);
  }
});

test('rejects unknown files, directory listings and raw or encoded traversal paths', async () => {
  for (const path of [
    '/missing', '/server.mjs', '/package.json', '/.git/config', '/public/',
    '/public/index.html', '/src/../styles.css', '/../server.mjs',
    '/%2e%2e/server.mjs', '/src/%2e%2e/styles.css', '/index.html%00', '//styles.css',
  ]) {
    const response = await get(path);
    assert.equal(response.status, 404, path);
    assert.doesNotMatch(response.body, /import\s|"name"\s*:/, path);
  }
});

test('accepts only GET and HEAD', async () => {
  for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH']) {
    const response = await get('/health', method);
    assert.equal(response.status, 405, method);
    assert.equal(response.headers.allow, 'GET, HEAD', method);
  }
});

test('applies security headers to successful and failed responses', async () => {
  for (const path of ['/health', '/missing']) {
    const response = await get(path);
    assert.match(response.headers['content-security-policy'], /default-src 'self'/);
    assert.match(response.headers['content-security-policy'], /connect-src 'self'/);
    assert.match(response.headers['content-security-policy'], /frame-ancestors 'none'/);
    assert.equal(response.headers['x-content-type-options'], 'nosniff');
    assert.equal(response.headers['x-frame-options'], 'DENY');
    assert.equal(response.headers['referrer-policy'], 'no-referrer');
    assert.equal(response.headers['cache-control'], 'no-store');
  }
});

test('configuration defaults to loopback and validates port and host', () => {
  assert.deepEqual(readServerConfig({}), { host: '127.0.0.1', port: 4177 });
  assert.deepEqual(readServerConfig({ HOST: 'localhost', PORT: '8080' }), { host: 'localhost', port: 8080 });
  assert.deepEqual(readServerConfig({ HOST: '::1', PORT: '65535' }), { host: '::1', port: 65535 });

  for (const value of ['', '0', '-1', '65536', '1.5', '123abc', ' 4177 ', 'NaN']) {
    assert.throws(() => readServerConfig({ PORT: value }), /PORT/);
  }
  for (const host of ['', '0.0.0.0', '::', 'example.com', '192.168.1.1']) {
    assert.throws(() => readServerConfig({ HOST: host }), /HOST/);
  }
});
