const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const http = require('node:http');
const { SocksHttpAgent, parseProxy } = require('../search-engine/socks-agent');

// Мини-SOCKS5-сервер: handshake без авторизации + CONNECT к цели.
function startSocksServer() {
  return new Promise((resolve) => {
    const connections = new Set();
    const server = net.createServer((client) => {
      connections.add(client);
      client.unref();
      client.on('error', () => {});
      client.once('data', (greeting) => {
        if (greeting[0] !== 0x05) return client.destroy();
        client.write(Buffer.from([0x05, 0x00]));
        client.once('data', (req) => {
          if (req[0] !== 0x05 || req[1] !== 0x01) return client.destroy();
          const atyp = req[3];
          let host, port;
          if (atyp === 0x03) {
            const len = req[4];
            host = req.slice(5, 5 + len).toString();
            port = req.readUInt16BE(5 + len);
          } else if (atyp === 0x01) {
            host = Array.from(req.slice(4, 8)).join('.');
            port = req.readUInt16BE(8);
          } else {
            return client.destroy();
          }
          const upstream = net.connect(port, host, () => {
            client.write(Buffer.from([0x05, 0x00, 0x00, 0x01, 0, 0, 0, 0, 0, 0]));
            upstream.pipe(client);
            client.pipe(upstream);
          });
          upstream.unref();
          upstream.on('error', () => client.destroy());
          connections.add(upstream);
        });
      });
    });
    server.listen(0, '127.0.0.1', () => {
      server.unref();
      resolve({ server, connections, port: server.address().port });
    });
  });
}

test('socks-agent: http request goes through SOCKS5', { timeout: 10000 }, async () => {
  const target = http.createServer((req, res) => res.end('hello-through-socks'));
  await new Promise((r) => target.listen(0, '127.0.0.1', r));
  target.unref();
  const socks = await startSocksServer();
  const agent = new SocksHttpAgent('127.0.0.1:' + socks.port);

  const body = await new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port: target.address().port, path: '/', agent }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve(data));
    });
    req.on('error', reject);
    req.setTimeout(5000, () => req.destroy(new Error('timeout')));
  });

  assert.equal(body, 'hello-through-socks');
  agent.destroy();
  for (const c of socks.connections) { try { c.destroy(); } catch { /* ignore */ } }
  await new Promise((r) => socks.server.close(r));
  await new Promise((r) => target.close(r));
});

test('socks-agent: parses proxy formats', () => {
  assert.deepEqual(parseProxy('127.0.0.1:9050'), { host: '127.0.0.1', port: 9050 });
  assert.deepEqual(parseProxy('socks5://localhost:9150'), { host: 'localhost', port: 9150 });
  assert.throws(() => parseProxy('bad'));
});
