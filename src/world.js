import { createTerrain } from './terrain.js';
import { createWeather } from './weather.js';
import { createActivities } from './activities.js';
import { loadVillage } from './village.js';
import * as THREE from '../vendor/three.module.js';
import { loadShapes, N, SHAPE_LABELS } from './shapes.js';

function mountainHeight(x, z) {
  const t = THREE.MathUtils.smoothstep(Math.hypot(x,z), 59, 82);
  return t * (1.6 + Math.sin(x * .16) * Math.cos(z * .12));
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, 'rgba(255,255,255,1)');
  q.addColorStop(.25, 'rgba(255,248,225,.85)');
  q.addColorStop(.6, 'rgba(255,222,160,.24)');
  q.addColorStop(1, 'rgba(255,210,140,0)');
  g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function labelTexture(title, sub, color) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(4,14,32,.78)';
  g.beginPath(); g.roundRect(6, 6, 372, 116, 18); g.fill();
  g.strokeStyle = color; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#ffe8be'; g.textAlign = 'center';
  g.font = '600 34px "Songti SC","Noto Serif CJK SC",serif';
  g.fillText(title, 192, 58);
  g.fillStyle = '#a9c5df'; g.font = '16px Consolas,monospace';
  g.fillText(sub, 192, 94);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A single instanced draw follows the walkable surface, including each step.
function createTrail(scene, terrain) {
  const shape = new THREE.Shape();
  shape.moveTo(0,.26);
  for (const [x,y] of [[.34,-.04],[.34,-.23],[0,.05],[-.34,-.23],[-.34,-.04]]) shape.lineTo(x,y);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape).rotateX(-Math.PI/2);
  const arrows = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({
    color:0xffdf87, transparent:true, opacity:.94, depthWrite:false, toneMapped:false
  }), 10);
  arrows.name = 'Trail';
  arrows.visible = false;
  arrows.frustumCulled = false;
  scene.add(arrows);
  const matrix = new THREE.Matrix4();
  return (path=[], remaining=0) => {
    // Anchor the spacing to the destination so footsteps stay put as we walk.
    let count=0, next=.85+remaining%1.45;
    for (let i=1; i<path.length && count<arrows.instanceMatrix.count; i++) {
      const a=path[i-1], b=path[i];
      const dx=b.x-a.x, dz=b.z-a.z, length=Math.hypot(dx,dz);
      matrix.makeRotationY(Math.atan2(-dx,-dz));
      for (; next<length && count<arrows.instanceMatrix.count; next+=1.45) {
        const x=a.x+dx*next/length, z=a.z+dz*next/length;
        matrix.setPosition(x,terrain.floor(x,z)+.085,z);
        arrows.setMatrixAt(count++,matrix);
      }
      next-=length;
    }
    arrows.count=count;
    arrows.visible=count>0;
    if (count) arrows.instanceMatrix.needsUpdate=true;
  };
}

export async function createWorld(canvas, mobile) {
  const glow = glowTexture();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x475d90, .016);
  const plan = await fetch(new URL('../assets/lobby.json',import.meta.url)).then(res=>res.json());
  const terrain = createTerrain(plan);
  const ready = Promise.all([loadShapes(), loadVillage(scene, glow, mobile, terrain)]);
  const camera = new THREE.PerspectiveCamera(innerWidth < innerHeight ? 74 : 64, innerWidth / innerHeight, 0.1, 260);
  camera.position.set(0, 2.28, 13.8);

  // ---------- sky dome ----------
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(180, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uWeather:{value:new THREE.Vector3(.66,.1,.86)} },
      vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vP; uniform float uTime; uniform vec3 uWeather;
        void main(){
          vec3 ray = normalize(vP);
          float h = ray.y;
          vec3 c = mix(vec3(.36,.44,.68),vec3(.075,.16,.33),smoothstep(-.05,.33,h));
          c = mix(c,vec3(.012,.033,.13),smoothstep(.2,.78,h));
          float m = distance(ray, normalize(vec3(-.46,.38,-1.)));
          c += uWeather.z*(vec3(.65,.74,.85) * (1.-smoothstep(.050,.053,m)) + vec3(.23,.23,.21) * exp(-m*7.));
          float w = sin(ray.x*5.+ray.z*3.+uTime*.12)*.09 + sin(ray.z*11.-ray.x*6.+uTime*.16)*.036;
          float b = h-.31-w;
          float curtain = exp(-abs(b)*9.) * smoothstep(-.04,.045,b);
          float folds = .8+.1*sin(ray.x*90.+w*14.)+.1*sin(ray.x*46.+uTime*.28);
          c += mix(vec3(.02,.49,.34), vec3(.32,.15,.52),smoothstep(.0,.22,b))*curtain*folds*uWeather.x;
          float cloud = sin(ray.x*8.+ray.y*14.+uTime*.16)*.5 + sin(ray.z*12.+ray.y*17.-uTime*.31)*.26;
          c = mix(c, mix(vec3(.51,.62,.77),vec3(.13,.22,.37),smoothstep(.02,.49,h+cloud*.09)),uWeather.y);
          gl_FragColor=vec4(c,1.0);
        }`
    })
  );
  scene.add(sky);

  // ---------- stars ----------
  const starPos = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) {
    const a = Math.random() * Math.PI * 2, y = 0.08 + Math.random() * 0.85, r = Math.sqrt(1 - y * y);
    starPos[i * 3] = Math.cos(a) * r * 150;
    starPos[i * 3 + 1] = y * 150;
    starPos[i * 3 + 2] = Math.sin(a) * r * 150;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xe8f4ff, size: 0.75, sizeAttenuation: true, transparent: true, opacity: 0.9, fog: false, map: glow, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(stars);

  // ---------- lights ----------
  const hemi = new THREE.HemisphereLight(0xc9ddff, 0x8491c2, 1.50);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xb3ceff, 1.24);
  moon.position.set(-24, 34, -18);
  scene.add(moon);
  const fill = new THREE.DirectionalLight(0xffddb5, 1.25);
  fill.position.set(7, 10, 13);
  scene.add(fill);
  const treeLight = new THREE.PointLight(0xffd68a, 2.2, 24, 1.4);
  treeLight.position.set(0, 5.2, 0);
  scene.add(treeLight);

  // ---------- snowfield ----------
  const groundGeo = new THREE.PlaneGeometry(170, 170, 72, 72);
  groundGeo.rotateX(-Math.PI / 2);
  const gp = groundGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) gp.setY(i, mountainHeight(gp.getX(i), gp.getZ(i)));
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ color: 0x7c99cb }));
  scene.add(ground);
  const [shapes, village] = await ready;

  // ---------- frozen lake ----------
  const {x:lx,z:lz,radius:lr} = plan.lake;
  const lake = new THREE.Mesh(new THREE.CircleGeometry(lr, 64), new THREE.MeshStandardMaterial({ color: 0x267aa0, emissive: 0x123256, emissiveIntensity: .5, roughness: .16, metalness: .35, transparent: true, opacity: .82 }));
  lake.rotation.x = -Math.PI / 2; lake.position.set(lx, 0.04, lz); scene.add(lake);
  const lakeGlow = new THREE.Mesh(new THREE.RingGeometry(lr-.4, lr+.6, 64), new THREE.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: .28, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  lakeGlow.rotation.x = -Math.PI / 2; lakeGlow.position.set(lx, 0.06, lz); scene.add(lakeGlow);

  const iceLines = [];
  for (let i=0; i<230; i++) {
    const t = i*2.4, r = 9.35*Math.sqrt(i/230);
    const x = lx+r*Math.cos(t), z = lz+r*Math.sin(t);
    iceLines.push(new THREE.Vector3(x-.26,.055,z),new THREE.Vector3(x+.29,.055,z+.05));
  }
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(iceLines),
    new THREE.LineBasicMaterial({ color: 0xa0eaff, transparent: true, opacity: .46 })));

  // ---------- particle Christmas tree (morphing 3D point cloud) ----------

  const makeAttr = (arr, size) => new THREE.BufferAttribute(arr, size);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', makeAttr(new Float32Array(shapes[0].pos), 3));
  geo.setAttribute('aTarget', makeAttr(new Float32Array(shapes[0].pos), 3));
  geo.setAttribute('aColor', makeAttr(new Float32Array(shapes[0].col), 3));
  geo.setAttribute('aColorB', makeAttr(new Float32Array(shapes[0].col), 3));
  geo.setAttribute('aBright', makeAttr(new Float32Array(shapes[0].bright), 1));
  const rnd = new Float32Array(N * 2);
  for (let i = 0; i < N * 2; i++) rnd[i] = Math.random();
  geo.setAttribute('aSeed', makeAttr(rnd, 2));

  const treeUniforms = {
    uMorph: { value: 0 }, uTime: { value: 0 }, uSize: { value: 1.7 * renderer.getPixelRatio() }
  };
  const treeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: treeUniforms,
    vertexShader: `attribute vec3 aTarget; attribute vec3 aColor; attribute vec3 aColorB;
      attribute float aBright; attribute vec2 aSeed;
      uniform float uMorph,uTime,uSize;
      varying vec3 vCol; varying float vAlpha;
      void main(){
        float v=smoothstep(0.0,1.0,uMorph);
        float q=4.0*v*(1.0-v);
        vec3 p=mix(position,aTarget,v);
        float ang=aSeed.x*6.28318+v*3.72;
        p.x+=cos(ang)*aSeed.y*q*1.95;
        p.y+=sin(ang)*aSeed.y*q*2.0-q*0.45;
        p.z+=sin(ang*1.3)*aSeed.y*q*1.4;
        p.y+=sin(uTime*1.7+aSeed.x*18.0)*0.015;
        vCol=mix(aColor,aColorB,v);
        vAlpha=aBright*.68;
        vec4 mv=modelViewMatrix*vec4(p,1.0);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(uSize*aBright*(22.0/max(1.0,-mv.z)),1.0,13.0);
      }`,
    fragmentShader: `varying vec3 vCol; varying float vAlpha;
      void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d);
        if(r>0.5) discard;
        float a=exp(-r*r*13.0)*vAlpha;
        float cross=max(0.0,1.0-abs(d.x)*14.0)*max(0.0,1.0-abs(d.y)*14.0)*0.28;
        gl_FragColor=vec4(vCol*vCol*(1.0+cross),a); }`
  });
  const tree = new THREE.Points(geo, treeMat);
  tree.frustumCulled = false;
  scene.add(tree);

  // golden spiral garland + ornaments + star (visible on pine shape)
  const pineDecor = new THREE.Group();
  const spiralPts = [];
  for (let i = 0; i <= 420; i++) {
    const t = i / 420, y = .5 + t * 6.2, rad = 2.15 * Math.pow(1 - t, .85) + .05;
    const a = t * Math.PI * 2 * 5.2;
    spiralPts.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
  }
  const garland = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiralPts), 420, .018, 5, false),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: .8, blending: THREE.AdditiveBlending })
  );
  pineDecor.add(garland);
  const ornColors = [0xe0364b, 0xffd27a, 0x5ed6ff, 0xfff8ef];
  const ornaments = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ roughness: .27 }), 55);
  const matrix = new THREE.Matrix4();
  for (let i=0; i<ornaments.count; i++) {
    const t = .07 + (i * .371 % .79), y = .5 + t*6.2, rad = 2.25 * Math.pow(1-t,.85);
    const a = i * 2.399, r = .095 + (i%3)*.017;
    ornaments.setMatrixAt(i,matrix.makeScale(r,r,r).setPosition(Math.cos(a)*rad,y,Math.sin(a)*rad));
    ornaments.setColorAt(i,new THREE.Color(ornColors[i%4]));
  }
  pineDecor.add(ornaments);
  const star = new THREE.Shape();
  for (let i=0; i<10; i++) {
    const a = i*Math.PI/5, r = i%2 ? .25 : .59;
    star[i ? 'lineTo' : 'moveTo'](r*Math.sin(a), r*Math.cos(a));
  }
  const topper = new THREE.Mesh(new THREE.ExtrudeGeometry(star, { depth:.09, bevelSize:.028, bevelThickness:.03, bevelSegments:1 }),
    new THREE.MeshBasicMaterial({ color:0xffd463, toneMapped:false }));
  topper.position.y = 7.35;
  pineDecor.add(topper);
  const starSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffe6a8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  starSprite.position.set(0, 7.35, 0); starSprite.scale.set(2.6, 2.6, 1);
  pineDecor.add(starSprite);
  scene.add(pineDecor);

  // rotating base light ring
  const ringN = 180, ringPos = new Float32Array(ringN * 3);
  for (let i = 0; i < ringN; i++) {
    const a = (i / ringN) * Math.PI * 2, rad = i % 3 ? 3.1 : 2.35;
    ringPos[i * 3] = Math.cos(a) * rad; ringPos[i * 3 + 1] = .06; ringPos[i * 3 + 2] = Math.sin(a) * rad;
  }
  const ringGeo = new THREE.BufferGeometry();
  ringGeo.setAttribute('position', new THREE.BufferAttribute(ringPos, 3));
  const lightRing = new THREE.Points(ringGeo, new THREE.PointsMaterial({ color: 0xffdf9e, size: .14, map: glow, transparent: true, opacity: .72, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(lightRing);

  // ---------- game booths (portals around the plaza) ----------
  const boothDefs = plan.gates.map(([angle,title,sub,color,game])=>({angle,title,sub,color,game}));
  const booths = [];
  boothDefs.forEach(d => {
    const rad = plan.gateRadius, x = Math.sin(d.angle) * rad, z = Math.cos(d.angle) * rad;
    const g = new THREE.Group();
    g.position.set(x, terrain.floor(x, z), z);
    g.lookAt(0, 0, 0);
    const col = new THREE.Color(d.color);
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 2.65), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .16, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    veil.position.y = 1.45; g.add(veil);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(d.title, d.sub, d.color), transparent: true, depthWrite: false }));
    label.position.set(0, 4.29, 0); label.scale.set(2.44, .81, 1); g.add(label);
    scene.add(g);
    booths.push({ ...d, x, z, group: g });
  });

  const weather = createWeather(scene,sky,stars,hemi,moon,glow,mobile);
  const activities = createActivities(scene,village,plan,terrain,glow);
  const setTrail = createTrail(scene,terrain);

  // ---------- state & API ----------
  let cur = 0, morphStart = -10, morphDur = 1.78, decorAlpha = 1;
  let slowFrames = 0, lowQuality = false;

  function setShape(i, now) {
    i = ((i % shapes.length) + shapes.length) % shapes.length;
    if (i === cur) return;
    // Preserve the visible intermediate shape if a player switches mid-transition.
    if (morphStart >= 0) {
      const t = THREE.MathUtils.smoothstep((now-morphStart)/morphDur,0,1);
      for (const [from,to] of [['position','aTarget'],['aColor','aColorB']]) {
        const a = geo.attributes[from], b = geo.attributes[to];
        for (let k=0; k<a.array.length; k++) a.array[k] += (b.array[k]-a.array[k])*t;
        a.needsUpdate = true;
      }
    }
    const tgt = shapes[i];
    geo.attributes.aTarget.array.set(tgt.pos); geo.attributes.aTarget.needsUpdate = true;
    geo.attributes.aColorB.array.set(tgt.col); geo.attributes.aColorB.needsUpdate = true;
    geo.attributes.aBright.array.set(tgt.bright); geo.attributes.aBright.needsUpdate = true;
    morphStart = now;
    cur = i;
  }

  function update(dt, time, player, remoteState) {
    if (!lowQuality) {
      slowFrames = dt > .042 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames > 20) {
        lowQuality = true;
        geo.setDrawRange(0, 9000);
        renderer.setPixelRatio(1);
        treeUniforms.uSize.value = 2.05;
      }
    }
    sky.position.copy(camera.position);
    sky.material.uniforms.uTime.value = time;
    village.update(camera, player, remoteState, dt, time);
    for (const b of booths) {
      const veil = b.group.children[0];
      veil.material.opacity = .14 + .052 * Math.sin(time*2 + b.angle);
      b.group.children[1].visible = Math.hypot(b.x-player.x, b.z-player.z) < 18;
    }
    treeUniforms.uTime.value = time;
    const u = Math.min(1, Math.max(0, (time - morphStart) / morphDur));
    treeUniforms.uMorph.value = u;
    if (morphStart >= 0 && u >= 1) {
      // 把当前形态固化为起点，方便下一次变形
      const s = shapes[cur];
      geo.attributes.position.array.set(s.pos); geo.attributes.position.needsUpdate = true;
      geo.attributes.aColor.array.set(s.col); geo.attributes.aColor.needsUpdate = true;
      morphStart = -10; treeUniforms.uMorph.value = 0;
    }
    decorAlpha += ((cur === 0 ? 1 : 0) - decorAlpha) * Math.min(1, dt * 2.4);
    pineDecor.visible = decorAlpha > .02;
    pineDecor.scale.setScalar(.85 + .15 * decorAlpha);
    garland.material.opacity = .8 * decorAlpha;
    starSprite.material.opacity = (.72 + .24 * Math.sin(time * 2.6)) * decorAlpha;
    topper.rotation.y = time * .88;
    treeLight.intensity = 14 + 18 * decorAlpha;
    lightRing.rotation.y = time * .12;
    tree.rotation.y = Math.sin(time * .18) * .12;

    weather.update(dt,time,player,lowQuality);
    activities.update(dt,time,player,weather.wind);
  }

  function getNearbyBooth(x, z) {
    let best = null, bestD = 2.35;
    for (const b of booths) {
      const d = Math.hypot(x - b.x, z - b.z);
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  }

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? 74 : 64;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }
  addEventListener('resize', resize);

  return { scene, camera, renderer, shapes, setShape, setTrail, update, getNearbyBooth, booths, terrain, plan, weather, activities, blocked: terrain.blocked, getShape: () => cur, SHAPE_LABELS };
}
