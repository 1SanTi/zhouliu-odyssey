const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createControls(camera, dom, terrain, spawn, cb) {
  const state = { x: spawn[0], z: spawn[1], ground: 0, seated:false, yaw: 0, pitch: -.1, vy: 0, jumpY: 0, locked: false,
    facing: 0, speed: 0, firstPerson: false, wave: 0 };
  let vx = 0, vz = 0, arm = 4.45, waveTime = 0, cameraFloor = 0;
  const keys = new Set();
  const stick = document.querySelector('#stick'), knob = stick.firstElementChild;
  const view = document.querySelector('#view');
  let enabled = false, gpConnected = false, gpPrev = [];
  let moveId = null, look = null, mx = 0, mz = 0;

  function rotate(dx, dy) {
    state.yaw -= dx;
    state.pitch = clamp(state.pitch - dy, -1.08, state.firstPerson ? 1.1 : .24);
  }
  function jump() {
    if (enabled && state.jumpY === 0) {
      state.seated = false;
      state.vy = 6.85;
    }
  }
  function wave() {
    if (!enabled) return;
    state.facing = state.yaw;
    waveTime = 1.8;
  }
  function changeView() {
    if (!enabled) return;
    state.firstPerson = !state.firstPerson;
    state.pitch = state.firstPerson ? .1 : -.10;
    view.setAttribute('aria-pressed', String(state.firstPerson));
    view.title = state.firstPerson ? '切换第三人称' : '切换第一人称';
    view.setAttribute('aria-label', view.title);
  }
  function move(e) {
    if (moveId !== e.pointerId) return;
    const box = stick.getBoundingClientRect();
    const x = e.clientX-box.left-box.width/2, z = e.clientY-box.top-box.height/2;
    const d = Math.hypot(x,z), max = box.width*.34;
    const factor = clamp((d/max-.11)/.89, 0, 1) / (d || 1);
    mx = x*factor; mz = z*factor;
    knob.style.transform = `translate(${mx*max}px,${mz*max}px)`;
  }
  function release() {
    mx = mz = 0;
    moveId = null;
    knob.style.transform = '';
  }
  function reset() {
    release();
    look = null;
    keys.clear();
    state.speed = vx = vz = 0;
  }
  stick.onpointerdown = e => {
    if (!enabled || moveId !== null) return;
    moveId = e.pointerId;
    stick.setPointerCapture(moveId);
    move(e);
  };
  stick.onpointermove = move;
  stick.onpointerup = stick.onpointercancel = stick.onlostpointercapture =
    e => { if (e.pointerId === moveId) release(); };
  document.querySelector('#jump').onpointerdown = jump;
  document.querySelector('#prompt').onclick = () => { if (enabled) cb.onInteract(); };
  document.querySelector('#wave').onclick = wave;
  view.onclick = changeView;

  dom.onpointerdown = e => {
    if (!enabled || look) return;
    if (e.pointerType === 'mouse' && dom.requestPointerLock) {
      if (!state.locked) dom.requestPointerLock()?.catch(() => {});
      return;
    }
    look = { id:e.pointerId, x:e.clientX, y:e.clientY };
    dom.setPointerCapture(e.pointerId);
  };
  dom.onpointermove = e => {
    if (e.pointerId !== look?.id || !enabled) return;
    const scale = 3.3 / Math.min(innerWidth, innerHeight);
    rotate((e.clientX-look.x)*scale, (e.clientY-look.y)*scale*.68);
    look.x = e.clientX; look.y = e.clientY;
  };
  dom.onpointerup = dom.onpointercancel = dom.onlostpointercapture =
    e => { if (e.pointerId === look?.id) look = null; };
  document.addEventListener('pointerlockchange', () => {
    state.locked = document.pointerLockElement === dom;
    cb.onLock(state.locked);
  });
  document.addEventListener('mousemove', e => {
    if (enabled && state.locked) rotate(e.movementX*.0022, e.movementY*.0022);
  });
  addEventListener('keydown', e => {
    if (!enabled || e.ctrlKey || e.altKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    keys.add(k);
    if (k === ' ') e.preventDefault();
    if (e.repeat) return;
    const actions = { ' ':jump, e:cb.onInteract, g:cb.onLibrary, r:cb.onRoom, m:cb.onMusic, v:changeView, h:wave, b:cb.onMap };
    actions[k]?.();
    if (k >= '1' && k <= '7') cb.onShape(+k - 1);
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', reset);
  document.addEventListener('visibilitychange', reset);
  addEventListener('orientationchange', reset);

  function pollPad(dt) {
    const gp = [...(navigator.getGamepads?.() || [])].find(p => p?.connected);
    if (!!gp !== gpConnected) {
      gpConnected = !!gp;
      gpPrev = [];
      cb.onGamepad(gp ? gp.id || '已连接手柄' : null);
    }
    if (!gp) return { x:0, z:0 };
    const axis = i => Math.abs(gp.axes[i]) > .15 ? gp.axes[i] : 0;
    const buttons = gp.buttons.map(b => b.pressed);
    rotate(axis(2)*2*dt, axis(3)*1.5*dt);
    [jump,cb.onMusic,cb.onInteract,cb.onRoom,wave,changeView,null,null,null,cb.onLibrary,
      () => cb.onShape(-1), () => cb.onShape(-2)].forEach((fn,i) => {
      if (enabled && buttons[i] && !gpPrev[i]) fn?.();
    });
    gpPrev = buttons;
    return { x:axis(0), z:axis(1), sprint:buttons[6] || buttons[7] };
  }

  function update(dt) {
    const p = state;
    const pad = enabled ? pollPad(dt) : null;
    if (enabled) {
      const z = mz + pad.z + (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
      const x = mx + pad.x + (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
      const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
      const speed = (keys.has('shift') || pad.sprint || Math.hypot(mx,mz) > .92 ? 6.85 : 4.25) / Math.max(1, Math.hypot(x,z));
      if (p.seated && (x || z)) p.seated = false;
      if (p.seated) vx=vz=0;
      const slide = terrain.ice(p.x,p.z) && p.jumpY === 0;
      const f = 1-Math.exp(-dt*(slide ? 3.8 : 16));
      vx += ((x*cos+z*sin)*speed-vx)*f;
      vz += ((z*cos-x*sin)*speed-vz)*f;
      const oldX = p.x, oldZ = p.z;
      if (!p.seated) terrain.move(p,vx*dt,vz*dt);
      p.speed = Math.hypot(p.x-oldX,p.z-oldZ) / Math.max(.001,dt);
      if (p.speed > .22) {
        p.facing = Math.atan2(p.x-oldX,p.z-oldZ);
        waveTime = 0;
      } else if (p.firstPerson && !p.seated) p.facing = p.yaw+Math.PI;
    }
    waveTime = Math.max(0,waveTime-dt);
    p.wave = clamp(Math.min(waveTime,1.8-waveTime)*5,0,1);
    const ground = terrain.floor(p.x,p.z);
    if (p.jumpY>0 || p.vy>0) {
      p.vy -= 18*dt;
      p.jumpY = Math.max(0, p.ground + p.jumpY + p.vy*dt - ground);
      if (!p.jumpY) p.vy = 0;
    }
    p.ground = ground;
    cameraFloor += (ground-cameraFloor)*(1-Math.exp(-dt*14));
    const y = cameraFloor - (p.seated ? .22 : 0);
    if (p.firstPerson) {
      camera.position.set(p.x,y+1.64+p.jumpY,p.z);
    } else {
      // Shorten the boom before it enters a building, then ease back out.
      const dx = Math.sin(p.yaw), dz = Math.cos(p.yaw);
      let limit = 4.45;
      for (let t=.3; t<limit; t+=.22) {
        if (terrain.blocked(p.x+dx*t,p.z+dz*t,.21,true,y+1.74+t*(.18-Math.sin(p.pitch+.1)))) { limit = t-.19; break; }
      }
      arm = Math.min(limit, arm+(limit-arm)*(1-Math.exp(-9*dt)));
      const a = p.pitch + .1;
      const distance = Math.max(.1, arm*Math.cos(a));
      camera.position.set(p.x+dx*distance, y+1.49+.18*arm-arm*Math.sin(a)+p.jumpY*.49, p.z+dz*distance);
    }
    camera.position.y = Math.max(camera.position.y, terrain.floor(camera.position.x,camera.position.z)+.32);
    p.nearCamera = !p.firstPerson && arm < 1;
    camera.rotation.set(p.pitch,p.yaw,0,'YXZ');
    return p;
  }
  return {
    state, update, wave,
    setEnabled(v) {
      enabled = v;
      reset();
      if (!v && document.pointerLockElement === dom) document.exitPointerLock?.();
    }
  };
}
