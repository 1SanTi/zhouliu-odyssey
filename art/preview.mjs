import { createRooms } from './rooms.mjs';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat, readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';

const types = {
  '.js': 'text/javascript', '.css':'text/css', '.html':'text/html; charset=utf-8',
  '.glb':'model/gltf-binary', '.json':'application/json', '.webp':'image/webp',
  '.mp3':'audio/mpeg', '.mp4':'video/mp4'
};

export function previewServer(lan=false) {
  const exchange = lan ? createRooms() : null;
  return createServer(async (req, res) => {
    let url;
    try { url = new URL(req.url, 'http://localhost'); }
    catch { res.writeHead(400).end(); return; }
    if (exchange && url.pathname === '/room') return exchange(req,res);
    if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
    const path = url.pathname === '/' ? '/index.html' : url.pathname;
    const type = types[extname(path)];
    if (!type || !(path === '/index.html' || /^\/(assets|src|vendor|legacy)\/(?:[\w-]+\/)*[\w.-]+$/.test(path))) {
      res.writeHead(404).end();
      return;
    }
    const file = new URL('..'+path, import.meta.url);
    try {
      if (lan && path === '/index.html') {
        const html = await readFile(file,'utf8');
        res.writeHead(200, {'Content-Type':type,'Cache-Control':'no-store'});
        res.end(html.replace('<head>','<head><meta name="odyssey-lan" content="1">'));
        return;
      }
      const { size } = await stat(file);
      const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
      const start = range ? Number(range[1]) : 0;
      const end = range?.[2] ? Math.min(size-1,Number(range[2])) : size-1;
      if (start>end) { res.writeHead(416).end(); return; }
      res.setHeader('Accept-Ranges','bytes');
      if (range) res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
      res.writeHead(range ? 206 : 200, {'Content-Type':type,'Content-Length':end-start+1});
      if (req.method === 'HEAD') { res.end(); return; }
      const stream = createReadStream(file, {start,end});
      res.on('close', () => stream.destroy());
      stream.on('error', () => res.destroy());
      stream.pipe(res);
    } catch {
      res.writeHead(404).end();
    }
  });
}

if (pathToFileURL(process.argv[1]).href === import.meta.url) {
  const lan = process.argv.includes('--lan');
  const server = previewServer(lan);
  server.listen(4173, lan ? '0.0.0.0' : '127.0.0.1', () => {
    console.log('周流世界   http://127.0.0.1:4173/');
    if (lan) {
      for (const item of Object.values(networkInterfaces()).flat()) {
        if (item.family === 'IPv4' && !item.internal) console.log(`同一网络的手机可打开   http://${item.address}:4173/`);
      }
    }
    console.log('按 Ctrl+C 关闭预览');
  });
}
