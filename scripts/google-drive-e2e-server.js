const http = require('node:http');
const { Buffer } = require('node:buffer');
const { URL } = require('node:url');

const port = Number(process.env.GOOGLE_DRIVE_E2E_PORT ?? 8787);
let backup = null;
let modifiedAt = null;

function sendJson(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(value));
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    request.on('error', reject);
  });
}

function multipartPayload(request, body) {
  const contentType = request.headers['content-type'] ?? '';
  const boundary = /boundary=([^;]+)/i.exec(contentType)?.[1];
  if (!boundary) throw new Error('Missing multipart boundary');

  const parts = body
    .split(`--${boundary}`)
    .map((part) => part.split('\r\n\r\n')[1]?.replace(/\r\n$/, ''))
    .filter(Boolean);
  if (parts.length < 2) throw new Error('Missing backup payload');
  return parts.at(-1);
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);

  try {
    if (request.headers.authorization !== 'Bearer maestro-loopback-token') {
      return sendJson(response, 401, { error: 'invalid test token' });
    }

    if (request.method === 'GET' && url.pathname === '/drive/v3/files') {
      return sendJson(response, 200, {
        files: backup ? [{ id: 'calorie-tracker-backup', modifiedTime: modifiedAt }] : [],
      });
    }

    if (request.method === 'GET' && url.pathname === '/drive/v3/files/calorie-tracker-backup') {
      if (!backup) return sendJson(response, 404, { error: 'not found' });
      response.writeHead(200, { 'Content-Type': 'application/json' });
      return response.end(backup);
    }

    if (
      (request.method === 'POST' || request.method === 'PATCH') &&
      (url.pathname === '/upload/drive/v3/files' ||
        url.pathname === '/upload/drive/v3/files/calorie-tracker-backup')
    ) {
      backup = multipartPayload(request, await readBody(request));
      JSON.parse(backup);
      modifiedAt = new Date().toISOString();
      return sendJson(response, 200, { id: 'calorie-tracker-backup', modifiedTime: modifiedAt });
    }

    if (request.method === 'DELETE' && url.pathname === '/drive/v3/files/calorie-tracker-backup') {
      backup = null;
      modifiedAt = null;
      response.writeHead(204);
      return response.end();
    }

    return sendJson(response, 404, { error: 'unsupported test request' });
  } catch (error) {
    return sendJson(response, 400, {
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

server.listen(port, '0.0.0.0', () => {
  process.stdout.write(`Google Drive E2E server listening on ${port}\n`);
});
