import * as T from '../vendor/three.module.js';

const dist = (p,o)=>Math.hypot(p.x-o.x,p.z-o.z);
const progressKey='zhouliu.village.visited.v1';

function loadProgress(points) {
  try {
    const saved=JSON.parse(localStorage.getItem(progressKey));
    if (Array.isArray(saved)) return new Set(points.map(a=>a.id).filter(id=>saved.includes(id)));
  } catch { /* Storage may be unavailable in private browsing. */ }
  return new Set();
}

function chime() {
  // A short decaying metallic strike, started only by the interaction gesture.
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  const ctx = new Audio();
  const gain=ctx.createGain(), osc=ctx.createOscillator();
  osc.frequency.value=847;
  gain.gain.setValueAtTime(.08,ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+1.35);
  osc.connect(gain).connect(ctx.destination);
  osc.onended=()=>ctx.close();
  osc.start();
  osc.stop(ctx.currentTime+1.4);
}

export function createActivities(scene,village,plan,terrain,glow) {
  const points=plan.features.map(([id,title,x,z,action,again])=>({id,title,x,z,action,again}));
  const benches=plan.benches.map(([x,z,a])=>({id:'seat',x,z,a,action:'坐下休息'}));
  const signs=plan.signs.map(([x,z])=>({id:'map',x,z,action:'查看路牌地图'}));
  const interactions=[...points,...benches,...signs];
  const lookup=Object.fromEntries(points.map(p=>[p.id,p]));
  const visited=loadProgress(points);
  addEventListener('storage',event=>{
    if (event.key===progressKey) for (const id of loadProgress(points)) visited.add(id);
  });
  const {bell,embers}=village;
  const fire=new T.PointLight(0xff8036,0,8,1.65);
  fire.position.set(lookup.fire.x,1.13,lookup.fire.z);
  const ring=new T.Mesh(new T.RingGeometry(.95,1,44),
    new T.MeshBasicMaterial({color:0x9bfff2,transparent:true,side:T.DoubleSide,depthWrite:false}));
  ring.rotation.x=-Math.PI/2;
  const letter=new T.Group();
  const rect=new T.Mesh(new T.BoxGeometry(.63,.41,.06),new T.MeshBasicMaterial({color:0xffe9b6}));
  const seal=new T.Mesh(new T.SphereGeometry(.078,8,6),new T.MeshBasicMaterial({color:0xe73b46}));
  seal.position.z=.044;
  letter.add(rect,seal);
  const stars=new T.BufferGeometry();
  const xyz=new Float32Array(92*3);
  stars.setAttribute('position',new T.BufferAttribute(xyz,3));
  const sparks=new T.Points(stars,new T.PointsMaterial({map:glow,color:0xffcf68,transparent:true,depthWrite:false,size:.23,blending:T.AdditiveBlending}));
  sparks.frustumCulled=false;
  const marker=new T.Mesh(new T.OctahedronGeometry(.146),
    new T.MeshBasicMaterial({color:0xffde8b,toneMapped:false}));
  scene.add(fire,marker,ring,letter,sparks);
  const residual={fire:0,bell:0,mail:0,cart:0,scope:0};
  function nearby(p) {
    if (p.seated) return {id:'rise',action:'起身'};
    if (p.jumpY>.05) return null;
    let closest=null,score=Infinity;
    for (const a of interactions) {
      const d=dist(p,a);
      if (d>score || d>(a.id==='cart' ? 2.94 : a.id==='seat' ? 1.62 : 2.36)) continue;
      if (a.id==='scope' && terrain.floor(p.x,p.z)<2) continue;
      if (a.id==='seat' && (p.x-a.x)*Math.sin(a.a)+(p.z-a.z)*Math.cos(a.a)<.18) continue;
      closest=a; score=d;
    }
    if (closest && visited.has(closest.id)) return {...closest,action:closest.again};
    return closest;
  }
  function interact(a,p) {
    if (a.id==='rise') { p.seated=false; return ''; }
    if (a.id==='seat') {
      const x=a.x+Math.sin(a.a)*.79, z=a.z+Math.cos(a.a)*.79;
      if (terrain.blocked(x,z)) return '换个位置试试';
      p.x=x; p.z=z; p.facing=a.a; p.yaw=a.a-Math.PI; p.seated=true; p.pitch=-.18;
      return '移动或跳跃即可起身';
    }
    if (!visited.has(a.id)) {
      // Merge discoveries from another tab before saving this visit.
      for (const id of loadProgress(points)) visited.add(id);
      visited.add(a.id);
      try { localStorage.setItem(progressKey,JSON.stringify([...visited])); }
      catch { /* Keep playing with in-memory progress. */ }
    }
    p.facing=Math.atan2(a.x-p.x,a.z-p.z);
    if (a.id==='fire') { residual.fire=55; return '炉火升起来了'; }
    if (a.id==='bell') { residual.bell=3; chime(); return '风铃响彻冰湖'; }
    if (a.id==='mail') { residual.mail=4; return '心愿随雪花飞向远方'; }
    if (a.id==='cart') { residual.cart=8; return '热可可暖手，出发吧'; }
    if (a.id==='scope') {
      p.yaw=-.74;
      p.pitch=p.firstPerson ? .47 : .23;
      residual.scope=6;
      return '流星从钟楼上空划过';
    }
  }

  // Independent effect lifetimes let a fire keep burning while visitors explore.
  const effects={};
  function particles(id,n,color,size,opacity) {
    const attr=new T.BufferAttribute(new Float32Array(3*n),3);
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',attr);
    const points=new T.Points(geo,new T.PointsMaterial({color,size,map:glow,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending}));
    points.frustumCulled=false;
    scene.add(points);
    effects[id]={attr,points};
  }
  particles('fire',34,0xff9b31,.14,.98);
  particles('cart',19,0xfff5dd,.28,.52);
  particles('scope',144,0xc4f7ff,.33,1);

  function update(dt,time,p,wind) {
    for (const key in residual) residual[key]=Math.max(0,residual[key]-dt);
    const a=nearby(p);
    marker.visible=!!lookup[a?.id];
    if (marker.visible) {
      marker.position.set(a.x,terrain.floor(a.x,a.z)+({cart:3.35,bell:2.21,fire:1.8,mail:2.13,scope:2.46}[a.id])+.08*Math.sin(time*3),a.z);
      marker.rotation.y=time*2.5;
      marker.scale.y=1.55;
    }
    const heat=Math.min(1,residual.fire), beat=Math.min(1,residual.bell/3);
    fire.intensity=heat*(16+2.5*Math.sin(time*13)+Math.sin(time*19));
    embers.visible=heat>0;
    embers.scale.y=(.92+Math.sin(time*12)*.12)*heat;
    embers.rotation.y=time*2.8;
    bell.rotation.z=Math.sin(time*11)*beat*.64+Math.sin(time*1.2)*wind*.012;
    ring.visible=beat>0;
    if (ring.visible) {
      const t=(1-beat)*3%1;
      ring.position.set(bell.position.x,1.94,bell.position.z);
      ring.scale.setScalar(.3+t*2.1);
      ring.material.opacity=(1-t)*beat;
    }
    letter.visible=sparks.visible=residual.mail>0;
    if (letter.visible) {
      const f=4-residual.mail;
      letter.position.set(lookup.mail.x-.51-f*.46,1.41+f*1.5,lookup.mail.z+Math.sin(f*3)*.43);
      letter.rotation.set(f*.36,-1.57+f*2.2,f*.59);
      letter.scale.setScalar(Math.min(1,residual.mail));
      sparks.position.copy(letter.position);
      for (let i=0;i<xyz.length/3;i++) {
        const t=(i*.382+time*.67)%1;
        xyz[i*3]=Math.cos(i)*t;
        xyz[i*3+1]=-t*2.95;
        xyz[i*3+2]=Math.sin(i)*t;
      }
      sparks.material.opacity=Math.min(1,residual.mail);
      stars.attributes.position.needsUpdate=true;
    }
    for (const key in effects) {
      const {points,attr}=effects[key];
      points.visible=residual[key]>0;
      if (!points.visible) continue;
      if (key==='fire') points.position.copy(fire.position);
      if (key==='cart') points.position.set(p.x+.47*Math.cos(p.facing),p.ground+p.jumpY+1,p.z-.47*Math.sin(p.facing));
      for (let i=0;i<attr.count;i++) {
        const f=(time*.72+i*.618)%1;
        if (key==='scope') {
          const j=Math.floor(i/24), span=((6-residual.scope)*.38+j*.357)%1-(i%24)*.004;
          attr.setXYZ(i,p.x+3+span*18,p.ground+10+j*1.2-span*7,p.z-18+span*5+j);
        } else if (key==='fire') attr.setXYZ(i,.37*Math.sin(i)+f*wind*.12,2*f-.63,.35*Math.cos(i));
        else attr.setXYZ(i,.15*Math.cos(i+time)+f*wind*.05,1.2*f,.18*Math.sin(i));
      }
      attr.needsUpdate=true;
    }
  }
  return {update,nearby,interact,visited,points,residual};
}
