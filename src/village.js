import * as T from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';

const TAU = Math.PI * 2;
const clamp = T.MathUtils.clamp;
const damp = T.MathUtils.damp;

// A single atlas-sized ground decal keeps the masonry and gold inlay to one draw.
function squareMap(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.translate(size / 2, size / 2);
  g.scale(size / 24, size / 24);
  function ring(r, width, color, from = 0, to = TAU) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.arc(0, 0, r, from, to);
    g.stroke();
  }
  const stones = ['#607da2', '#627ea6', '#6586ab', '#6681a8', '#607da5', '#6a89b1'];
  for (const [start, count] of [[.1, 9], [5.8, 4], [9.65, 3]]) {
    for (let row = 0; row < count; row++) {
      const r = start + .23 + row * .46;
      const n = Math.ceil(r * 6);
      for (let i = 0; i < n; i++) {
        const a = (i + .5 * (row % 2)) * TAU / n;
        ring(r, .447, stones[(i * 47 + row * 13 + i * i) % stones.length], a, a + TAU / n - .02 / r);
      }
    }
  }
  for (const r of [3.27, 3.38, 4.26, 5.74, 7.70, 9.61, 11.09]) ring(r, .038, '#ffd178');
  for (let i = 0; i < 32; i++) {
    g.rotate(TAU / 32);
    g.fillStyle = '#ffda90';
    g.beginPath();
    g.moveTo(3.44, 0); g.lineTo(3.75, -.083); g.lineTo(4.13, 0); g.lineTo(3.75, .083);
    g.fill();
    if (i % 4 === 0) {
      ring(8.67, 1.77, '#7b9cc3', -.104, .104);
      for (const s of [-1, 1]) {
        g.beginPath(); g.moveTo(3.88, 0); g.lineTo(6.05, s * .29); g.lineTo(7.24, 0);
        g.strokeStyle = '#ffe2af'; g.lineWidth = .035; g.stroke();
      }
    }
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function actor(root, scene, glow, blue, terrain) {
  const part = name => root.getObjectByName(name);
  const body = part('Parka'), head = part('Head'), pom = part('Pom'), eyes = part('Eyes');
  const left = part('ArmL'), right = part('ArmR'), scarf = part('Scarf');
  const boots = [part('FootL'), part('FootR')];
  const suit = new T.MeshStandardMaterial({ vertexColors: true, roughness: .76 });
  root.traverse(o => {
    if (!o.isMesh) return;
    o.material = suit;
    if (!blue) return;
    // Keep the original vertex colours on the local player's copy.
    o.geometry = o.geometry.clone();
    const attr = o.geometry.attributes.color;
    for (let i = 0; i < attr.count; i++) {
      const r = attr.getX(i), g = attr.getY(i), b = attr.getZ(i);
      if (r > .36 && g < .028 && b > .03) attr.setXYZ(i, .012, r * .42, r * .91);
    }
  });
  const shade = new T.Mesh(new T.PlaneGeometry(1.85, 1.38),
    new T.MeshBasicMaterial({ map: glow, color: 0x101631, transparent: true, depthWrite: false }));
  shade.rotation.x = -Math.PI / 2;
  scene.add(root, shade);
  let sit = 0, step = 0, walk = 0, air = 0, lastY = 0, land = 0, yaw = 0, wasVisible = false;
  root.visible = shade.visible = false;
  return (p, dt, time) => {
    root.visible = shade.visible = !!p;
    if (!p) { wasVisible = false; return; }
    const follow = wasVisible && blue ? 1 - Math.exp(-dt * 14) : 1;
    const offset=p.seated ? .68 : 0;
    root.position.x += (p.x - offset*Math.sin(p.facing||0) - root.position.x) * follow;
    root.position.z += (p.z - offset*Math.cos(p.facing||0) - root.position.z) * follow;
    const y = Math.max(0, p.jumpY || 0);
    const floor = terrain.floor(root.position.x,root.position.z);
    root.position.y += (floor + y - root.position.y)*follow;
    shade.position.set(root.position.x, floor+.047, root.position.z);
    shade.scale.setScalar(floor>.08 ? .56 : 1);
    shade.material.opacity = .78 - .34 * y;
    const facing = p.facing ?? (p.yaw || 0) + Math.PI;
    const diff = facing - yaw;
    yaw += Math.atan2(Math.sin(diff), Math.cos(diff)) * (wasVisible ? 1 - Math.exp(-dt * 14) : 1);
    root.rotation.y = yaw;
    wasVisible = true;
    const speed = p.speed || 0;
    walk = damp(walk, clamp(speed / 3.3, 0, 1), 14, dt);
    air = damp(air, y > .03 ? 1 : 0, 18, dt);
    if (lastY > 0 && !y) land = 1;
    lastY = y;
    land = damp(land, 0, 11, dt);
    step += dt * (3.4 + Math.min(13, speed * 2.02));
    const swing = Math.sin(step) * walk * (1 - air);
    const breath = Math.sin(time * 2.55 + (blue ? 2 : 0));
    const bob = Math.abs(swing) * .059 + breath * .012;
    sit = damp(sit,p.seated ? 1 : 0,12,dt);
    const wave = p.wave || 0;
    body.position.y = bob - land * .07 + sit*.33;
    body.rotation.set(.12 * walk + .06 * air - land * .15, -.13 * swing, .043 * swing);
    head.rotation.set(-.06 * walk + breath * .034 - air * .12, Math.sin(time * 1.6) * .11, -.12 * wave - .041 * swing);
    eyes.scale.y = 1 - .94 * Math.pow(Math.max(0, Math.cos(time * 1.98)), 180);
    pom.position.y = .862 + .023 * Math.cos(step * 2) * walk + .015 * breath;
    scarf.rotation.set(.29 + .69 * walk + .17 * Math.sin(step) * walk, 0, .44 + .12 * breath);
    left.rotation.x = .69 * swing - air * .43;
    right.rotation.x = -.69 * swing - air * .38;
    left.rotation.z = .25 + .92 * air + .035 * breath;
    right.rotation.z = -.25 - .92 * air - wave * (2.12 + .33 * Math.sin(time * 17)) - .035 * breath;
    boots.forEach((foot, i) => {
      const phase = i ? swing : -swing;
      foot.rotation.x = phase * .67 + air * (i ? .84 : -.61) - sit*1.12;
      foot.position.z = sit*.18;
      foot.position.y = .374 + Math.max(0, phase) * .10 + air * .095;
    });
  };
}

export async function loadVillage(scene, glow, mobile, terrain) {
  const { scene: layout } = await new GLTFLoader().loadAsync(new URL('../assets/winter.glb', import.meta.url).href);
  const player = layout.getObjectByName('Traveller');
  const remote = actor(player.clone(true), scene, glow, true, terrain);
  const local = actor(player, scene, glow, false, terrain);
  layout.updateMatrixWorld();
  const plaza = new T.Mesh(new T.PlaneGeometry(24, 24),
    new T.MeshBasicMaterial({ map: squareMap(mobile ? 1024 : 2048), transparent: true, depthWrite: false, toneMapped: false }));
  plaza.position.y = .016;
  plaza.rotation.x = -Math.PI / 2;
  plaza.renderOrder = -3;
  scene.add(plaza);

  const solid = new T.MeshLambertMaterial({ vertexColors: true });
  const lit = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const batches = new Map(), glows = [], shadows = [], pools = [];
  layout.traverse(o => {
    if (!o.isMesh || ['Bell','Embers'].includes(o.name)) return;
    const mesh = o.geometry;
    if (!batches.has(mesh)) batches.set(mesh, []);
    batches.get(mesh).push(o);
    const pt = (x,y,z) => new T.Vector3(x,y,z).applyMatrix4(o.matrixWorld);
    const hit = (dx,dz,w,d,h=Infinity,circle=false) => {
      const p=pt(dx,0,dz);
      const a=new T.Euler().setFromQuaternion(o.quaternion,'YXZ').y;
      terrain.add(p.x,p.z,w*o.scale.x,d*o.scale.x,a,o.position.y+h*o.scale.x,circle);
    };
    const kind = o.name.replace(/\d+$/, '').replace(/_$/, '');
    const shadow = (r,x=0,z=0) => shadows.push([pt(x,.026,z),r*o.scale.x]);
    if (kind === 'Lantern') {
      hit(0,0,.17,.17,3.2,true);
      glows.push(pt(0,2.52,.02));
      pools.push([pt(0,.033,0),5]);
      shadow(1.15);
    } else if (kind === 'Chalet' || kind === 'ClockTower') {
      const house = kind === 'Chalet';
      hit(0,0,house ? 2.74 : 1.94,house ? 2.30 : 1.94);
      shadow(house ? 10 : 8);
      if (house) {
        for (const x of [-1.68,1.68]) glows.push(pt(x,1.8,2.56));
        pools.push([pt(0,.035,3),8]);
      }
    } else if (kind === 'Spruce') {
      hit(0,0,.54,.54,6,true);
      shadow(5.8);
    } else if (kind === 'Gateway') {
      for (const x of [-1.21,1.21]) {
        hit(x,0,.225,.225,2.75,true);
        shadow(1.83,x);
      }
      glows.push(pt(0,3.58,.46));
    } else if (kind === 'Bench') {
      hit(0,0,1.11,.35,1.35);
      shadow(3.5);
    } else if (kind === 'Parcel') {
      hit(0,0,.36,.35,.79);
      shadow(1.8);
    } else if (kind === 'Market') {
      shadow(5.5); pools.push([pt(0,0,1.44),4.5]);
    } else if (kind==='ChimePavilion') {
      shadow(7.2); pools.push([pt(0,0,0),6.4]);
    }
  });
  const bell = layout.getObjectByName('Bell'), embers = layout.getObjectByName('Embers');
  bell.material = solid;
  embers.material = lit;
  scene.add(bell,embers);
  const staticBatches = [];
  for (const [mesh, items] of batches) {
    const src = items[0];
    const batch = new T.InstancedMesh(mesh, src.material.name === 'Candlelight' ? lit : solid, items.length);
    batch.name = src.name;
    batch.frustumCulled = false;
    mesh.computeBoundingSphere();
    const entries = items.map(o => ({ matrix: o.matrixWorld, sphere: mesh.boundingSphere.clone().applyMatrix4(o.matrixWorld) }));
    staticBatches.push({ batch, entries, trees: src.name === 'Spruce', lamp: src.name === 'Lantern' || src.name === 'Flame' });
    scene.add(batch);
  }
  function decals(items, color, opacity, additive) {
    const material = new T.MeshBasicMaterial({ color, map: glow, transparent: true, depthWrite: false, opacity,
      blending: additive ? T.AdditiveBlending : T.NormalBlending });
    const batch = new T.InstancedMesh(new T.PlaneGeometry(1,1), material, items.length);
    const matrix = new T.Matrix4();
    items.forEach(([pos,size], i) => {
      pos.y = additive ? .032 : .025;
      batch.setMatrixAt(i, matrix.makeRotationX(-Math.PI/2).scale(new T.Vector3(size,size,1)).setPosition(pos));
    });
    batch.renderOrder = additive ? -1 : -2;
    scene.add(batch);
  }
  decals(shadows,0x182344,.62,false);
  decals(pools,0xffb15e,.54,true);
  const halos = new T.Points(new T.BufferGeometry().setFromPoints(glows),
    new T.PointsMaterial({ map: glow, size: 1.56, color: 0xffad4b, opacity: .68, blending: T.AdditiveBlending, transparent: true, depthWrite: false }));
  scene.add(halos);
  const frustum = new T.Frustum(), proj = new T.Matrix4();
  function update(camera, p, peer, dt, time) {
    local(p.firstPerson || p.nearCamera ? null : p, dt, time);
    remote(peer, dt, time);
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const { batch, entries, trees, lamp } of staticBatches) {
      let count = 0;
      for (const entry of entries) {
        if (!frustum.intersectsSphere(entry.sphere)) continue;
        if (lamp && Math.hypot(entry.sphere.center.x-camera.position.x,entry.sphere.center.z-camera.position.z)<.57) continue;
        if (trees) {
          const x = entry.sphere.center.x-camera.position.x, z = entry.sphere.center.z-camera.position.z;
          if (x*x + z*z < .24 * entry.sphere.radius**2) continue;
        }
        if (mobile && entry.sphere.radius < 7 && entry.sphere.center.distanceToSquared(camera.position) > 45*45) continue;
        batch.setMatrixAt(count++, entry.matrix);
      }
      batch.count = count;
      batch.visible = count > 0;
      batch.instanceMatrix.needsUpdate = count > 0;
    }
  }
  return {update, bell, embers};
}
