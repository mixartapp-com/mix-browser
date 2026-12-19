// Минимальный SOCKS5-агент без внешних зависимостей.
// Нужен, чтобы исходящие запросы поискового сервера шли через Tor-прокси
// браузера (Tor слушает SOCKS5 на 127.0.0.1:9050/9150).
const net = require('node:net');
const http = require('node:http');
const https = require('node:https');
const tls = require('node:tls');

function parseProxy(proxy) {
  const s = String(proxy || '').trim();
  const m = s.match(/^(?:socks5h?:\/\/)?([^:/\s]+):(\d+)$/i);
  if (!m) throw new Error('invalid proxy: ' + s);
  return { host: m[1], port: parseInt(m[2], 10) };
}

// Устанавливает SOCKS5-туннель до targetHost:targetPort и отдаёт готовый сокет.
function socksConnect(proxy, targetHost, targetPort, timeoutMs) {
  const p = typeof proxy === 'string' ? parseProxy(proxy) : proxy;
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host: p.host, port: p.port });
    let done = false;
    let stage = 0;
    let buf = Buffer.alloc(0);

    const fail = (err) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { socket.destroy(); } catch { /* ignore */ }
      reject(err);
    };
    const timer = setTimeout(() => fail(new Error('socks timeout')), timeoutMs || 15000);

    const onData = (chunk) => {
      buf = Buffer.concat([buf, chunk]);

      if (stage === 0) {
        if (buf.length < 2) return;
        if (buf[0] !== 0x05 || buf[1] !== 0x00) return fail(new Error('socks auth rejected'));
        buf = buf.slice(2);
        const host = Buffer.from(String(targetHost));
        const req = Buffer.alloc(7 + host.length);
        req[0] = 0x05; req[1] = 0x01; req[2] = 0x00; req[3] = 0x03;
        req[4] = host.length;
        host.copy(req, 5);
        req.writeUInt16BE(targetPort, 5 + host.length);
        socket.write(req);
        stage = 1;
      }

      if (stage === 1) {
        if (buf.length < 4) return;
        if (buf[0] !== 0x05) return fail(new Error('socks bad reply'));
        if (buf[1] !== 0x00) return fail(new Error('socks connect failed: ' + buf[1]));
        const atyp = buf[3];
        let len;
        if (atyp === 0x01) len = 10;
        else if (atyp === 0x04) len = 22;
        else if (atyp === 0x03) len = 7 + buf[4];
        else return fail(new Error('socks bad atyp'));
        if (buf.length < len) return;
        done = true;
        clearTimeout(timer);
        socket.removeListener('data', onData);
        const rest = buf.slice(len);
        if (rest.length) socket.unshift(rest);
        resolve(socket);
      }
    };

    socket.once('connect', () => socket.write(Buffer.from([0x05, 0x01, 0x00])));
    socket.on('data', onData);
    socket.on('error', fail);
  });
}

class SocksHttpAgent extends http.Agent {
  constructor(proxy, options) {
    super(options);
    this.proxy = parseProxy(proxy);
    this.proxyTimeout = (options && options.proxyTimeout) || 15000;
  }
  createConnection(options, cb) {
    socksConnect(this.proxy, options.host, options.port || 80, this.proxyTimeout)
      .then((socket) => cb(null, socket), (err) => cb(err));
  }
}

class SocksHttpsAgent extends https.Agent {
  constructor(proxy, options) {
    super(options);
    this.proxy = parseProxy(proxy);
    this.proxyTimeout = (options && options.proxyTimeout) || 15000;
  }
  createConnection(options, cb) {
    socksConnect(this.proxy, options.host, options.port || 443, this.proxyTimeout).then((socket) => {
      let settled = false;
      const finish = (err, tlsSocket) => {
        if (settled) return;
        settled = true;
        cb(err, tlsSocket);
      };
      const tlsSocket = tls.connect({
        socket,
        servername: options.servername || options.host,
        rejectUnauthorized: options.rejectUnauthorized !== false,
      });
      tlsSocket.once('secureConnect', () => finish(null, tlsSocket));
      tlsSocket.once('error', (err) => finish(err));
    }, (err) => cb(err));
  }
}

// Глобально направляем http/https через Tor (используется в форкнутом сервере).
function installSocksProxy(proxy) {
  const p = parseProxy(proxy);
  http.globalAgent = new SocksHttpAgent(proxy);
  https.globalAgent = new SocksHttpsAgent(proxy);
  return p;
}

module.exports = { parseProxy, socksConnect, SocksHttpAgent, SocksHttpsAgent, installSocksProxy };
