// World-space x,z are east,south in metres. Walkable surfaces and railings use
// the exact same dimensions as the Blender mesh, including the first riser.
export function createTerrain(plan) {
  const b = plan.bridge, t = plan.terrace, lake = plan.lake;
  const playerRadius=.31, maxStep=.245;
  const grid = new Map(), stairs = [], size = 6;
  function key(x,z) { return Math.floor(x/size)*128+Math.floor(z/size); }
  function add(x,z,w,d,yaw=0,top=Infinity,round=false) {
    const c=Math.cos(yaw), s=Math.sin(yaw);
    const ob={x,z,w,d,c,s,top,round};
    const dx=Math.abs(w*c)+Math.abs(d*s)+.6, dz=Math.abs(w*s)+Math.abs(d*c)+.6;
    for (let i=Math.floor((x-dx)/size); i<=Math.floor((x+dx)/size); i++) {
      for (let j=Math.floor((z-dz)/size); j<=Math.floor((z+dz)/size); j++) {
        const id=i*128+j;
        if (!grid.has(id)) grid.set(id,[]);
        grid.get(id).push(ob);
      }
    }
  }
  const empty=[];
  function contact(o,x,z,r) {
    if (o.round) {
      // A round post's outward normal is independent of the model's rotation.
      const dx=x-o.x, dz=z-o.z, l=Math.hypot(dx,dz);
      return l<r+o.w ? [l ? dx/l : 1,l ? dz/l : 0,o.w+r-l] : null;
    }
    const u=(x-o.x)*o.c-(z-o.z)*o.s, v=(z-o.z)*o.c+(x-o.x)*o.s;
    if (Math.abs(u)>=r+o.w || Math.abs(v)>=r+o.d) return null;
    const dx=u-Math.max(-o.w,Math.min(o.w,u)), dz=v-Math.max(-o.d,Math.min(o.d,v));
    const l=Math.hypot(dx,dz);
    if (l>=r) return null;
    if (l>1e-6) return [(dx*o.c+dz*o.s)/l,(dz*o.c-dx*o.s)/l,r-l];
    const du=o.w-Math.abs(u), dv=o.d-Math.abs(v);
    const a=Math.sign(u)||1, f=Math.sign(v)||1;
    return du<dv ? [a*o.c,-a*o.s,r+du] : [f*o.s,f*o.c,r+dv];
  }
  function blocked(x,z,r=playerRadius,camera=false,y=0) {
    for (const ob of grid.get(key(x,z)) || empty) {
      if (camera && (ob.top<=y || ob.w<.23)) continue;
      if (contact(ob,x,z,r)) return true;
    }
    return false;
  }
  // Test a straight segment without the sliding correction used for movement.
  function canWalk(from,to,padding=0) {
    const dx=to.x-from.x, dz=to.z-from.z;
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.105));
    let last=floor(from.x,from.z);
    for (let i=1;i<=steps;i++) {
      const x=from.x+dx*i/steps, z=from.z+dz*i/steps;
      const height=floor(x,z);
      if (Math.abs(height-last)>maxStep || blocked(x,z,playerRadius+padding)) return false;
      last=height;
    }
    return true;
  }
  function move(p,dx,dz) {
    // Smaller than a rail's diameter, even during a long frame. Resolve along
    // the surface normal so diagonal motion slides along rotated buildings.
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.105));
    for (let i=0;i<steps;i++) {
      let x=p.x+dx/steps,z=p.z+dz/steps;
      for (let pass=0;pass<3;pass++) {
        let changed=false;
        for (const ob of grid.get(key(x,z)) || empty) {
          const hit=contact(ob,x,z,playerRadius);
          if (!hit) continue;
          x+=hit[0]*(hit[2]+1e-5); z+=hit[1]*(hit[2]+1e-5);
          changed=true;
        }
        const r=Math.hypot(x,z);
        if (r>plan.radius) { x*=plan.radius/r; z*=plan.radius/r; }
        if (!changed) break;
      }
      if (Math.abs(floor(x,z)-floor(p.x,p.z))<=maxStep && !blocked(x,z,playerRadius-.001)) {
        p.x=x; p.z=z;
      }
    }
  }
  function rail(x,z,x2,z2,top) {
    add((x+x2)/2,(z+z2)/2,Math.abs(x-x2)/2+.084,Math.abs(z-z2)/2+.084,0,top);
  }
  for (const s of [-1,1]) {
    const x=b.x+s*(b.width/2-.06);
    rail(x,b.north,x,b.south,b.rise*b.steps+1.14);
    const u=t.x+s*(t.width/2-.08), v=t.x+s*t.stairWidth/2;
    rail(u,t.north,u,t.south,t.rise*t.steps+1.14);
    rail(u,t.south,v,t.south,t.rise*t.steps+1.14);
    rail(v,t.south,v,t.south+t.steps*t.tread,t.rise*t.steps+1.14);
  }
  rail(t.x-t.width/2,t.north,t.x+t.width/2,t.north,t.steps*t.rise+1.14);
  add(0,0,2.04,2.04,0,6,true);
  for (const [kind,,x,z] of plan.features) {
    if (kind==='bell') {
      for (let j=0;j<5;j++) {
        const a=(j+1)*Math.PI/3;
        add(x+2.226*Math.sin(a),z+2.226*Math.cos(a),1.4,.16,a,1.03);
      }
      add(x,z,.26,.26,0,2.9,true);
    }
    if (kind==='scope') add(x,z,.55,.55,0,t.steps*t.rise+1.88,true);
    if (kind==='fire') add(x,z,1.01,1.01,0,1.1,true);
    if (kind==='mail') add(x,z,.37,.59,0,1.8);
  }
  for (const [x,z,a] of plan.stalls) add(x,z,1.83,1.02,a,2.97);
  for (const [x,z] of plan.signs) add(x,z,.17,.17,0,2.35,true);
  for (const [x,z,a,k] of plan.homes) {
    stairs.push({x,z,c:Math.cos(a),s:Math.sin(a),k});
  }
  function stairHeight(depth,part) {
    return Math.min(part.steps,Math.max(0,Math.ceil(depth/part.tread)))*part.rise;
  }
  function ice(x,z) {
    return Math.hypot(x-lake.x,z-lake.z)<lake.radius &&
      !(Math.abs(x-b.x)<b.width/2 && z<b.south && z>b.north);
  }
  function floor(x,z) {
    if (Math.abs(x-b.x)<b.width*.5 && z<b.south && z>b.north)
      return stairHeight(Math.min(b.south-z,z-b.north),b);
    if (Math.abs(x-t.x)<t.width*.5 && z>=t.north && z<=t.south) return t.steps*t.rise;
    if (Math.abs(x-t.x)<t.stairWidth*.5 && z>t.south && z<t.south+t.tread*t.steps)
      return stairHeight(t.south+t.tread*t.steps-z,t);
    if (ice(x,z)) return .044;
    for (const {x:u,z:v,c,s,k} of stairs) {
      if (Math.abs(x-u)>4.6 || Math.abs(z-v)>4.6) continue;
      const front=((x-u)*s+(z-v)*c)/k;
      if (front<2.18 || front>3.36 || Math.abs((x-u)*c-(z-v)*s)>1.09*k) continue;
      return k*(.17+(front<2.75 ? .23 : front<3.05 ? .115 : 0));
    }
    return 0;
  }
  return {add,blocked,move,floor,ice,canWalk};
}
