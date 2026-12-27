// An in-memory two-player relay for the trusted LAN preview only.
// Player positions expire on disconnect. No persistence or external server.
export function createRooms() {
  const rooms = new Map();
  const ttl = 5000;
  const sweep = setInterval(() => {
    for (const [id, members] of rooms) {
      for (const [k, p] of members) if (Date.now()-p.at>ttl) members.delete(k);
      if (!members.size) rooms.delete(id);
    }
  },ttl);
  sweep.unref();
  return async function exchange(req,res) {
    res.setHeader('Cache-Control','no-store');
    if (req.method!=='POST' || req.headers['content-type']!=='application/json' ||
        req.headers.origin !== 'http://'+req.headers.host) {
      res.writeHead(403).end();
      return;
    }
    let buf = '';
    try {
      req.setEncoding('utf8');
      for await (const chunk of req) {
        buf += chunk;
        if (buf.length>1024) throw new Error();
      }
      const {id, code, state} = JSON.parse(buf);
      if (!/^[a-f0-9]{24}$/.test(id) || !/^[A-Z0-9-]{1,24}$/.test(code)) throw new Error();
      if (!rooms.has(code) && rooms.size>=50) { res.writeHead(503).end(); return; }
      const members = rooms.get(code) || new Map();
      const now = Date.now();
      for (const [key,p] of members) if (now-p.at>ttl) members.delete(key);
      if (!state) {
        members.delete(id);
        res.writeHead(204).end();
        return;
      }
      const {x,z,yaw,facing,jumpY,speed,wave} = state;
      if (![x,z,yaw,facing,jumpY,speed,wave].every(Number.isFinite) || Math.hypot(x,z)>56 ||
          jumpY<0 || jumpY>2.4 || speed<0 || speed>8 || wave<0 || wave>1) throw new Error();
      if (!members.has(id) && members.size>=2) { res.writeHead(409).end(); return; }
      members.set(id,{at:now, state:{x,z,yaw,facing,jumpY,speed,wave,seated:!!state.seated}});
      rooms.set(code,members);
      const peer = [...members.keys()].find(key=>key!==id);
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(members.get(peer)?.state ?? null));
    } catch {
      res.writeHead(400).end();
    }
  };
}
