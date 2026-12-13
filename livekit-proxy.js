// Serves the LiveKit signalling server under this app's own address at /lk,
// so one HTTPS link (a domain or a free Cloudflare quick tunnel) covers chat and voice.
// Media still flows directly to the VPS on LiveKit's TCP/UDP ports.
const http = require('http');
const net = require('net');

const PREFIX = '/lk';

function enabled() {
  return Boolean(process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET);
}

function target() {
  return { host: '127.0.0.1', port: parseInt(process.env.LIVEKIT_LOCAL_PORT || '7880', 10) };
}

function matches(url) {
  return typeof url === 'string' && (url === PREFIX || url.startsWith(PREFIX + '/') || url.startsWith(PREFIX + '?'));
}

function strip(url) {
  const rest = url.slice(PREFIX.length);
  return rest.startsWith('/') ? rest : '/' + rest;
}

function proxyHttp(req, res) {
  const t = target();
  const upstream = http.request(
    { host: t.host, port: t.port, method: req.method, path: strip(req.url), headers: { ...req.headers, host: `${t.host}:${t.port}` } },
    (up) => {
      res.writeHead(up.statusCode || 502, up.headers);
      up.pipe(res);
    },
  );
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
    res.end('Voice server is not reachable');
  });
  req.pipe(upstream);
}

function proxyUpgrade(req, socket, head) {
  const t = target();
  const upstream = net.connect(t.port, t.host, () => {
    const lines = [`${req.method} ${strip(req.url)} HTTP/${req.httpVersion}`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const key = req.rawHeaders[i];
      lines.push(`${key}: ${key.toLowerCase() === 'host' ? `${t.host}:${t.port}` : req.rawHeaders[i + 1]}`);
    }
    upstream.write(lines.join('\r\n') + '\r\n\r\n');
    if (head && head.length) upstream.write(head);
    upstream.pipe(socket);
    socket.pipe(upstream);
  });
  const close = () => { upstream.destroy(); socket.destroy(); };
  upstream.on('error', close);
  socket.on('error', close);
  socket.on('close', () => upstream.destroy());
}

module.exports = { enabled, matches, proxyHttp, proxyUpgrade };
