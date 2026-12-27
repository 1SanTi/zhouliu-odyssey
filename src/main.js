import { createAtlas } from './atlas.js';
import { makePostcard } from './postcard.js';
import { createWorld } from './world.js';
import { createControls } from './controls.js';
import { createNet, makeRoomCode, lanEnabled } from './net.js';
import { PLAYABLE, CATALOG, CATEGORIES } from './gamelib.js';
import { SAYINGS, SHAPE_LABELS } from './shapes.js';

const $ = s => document.querySelector(s);
const card = $('#card'), hud = $('#hud'), song = $('#song'), wish = $('#wish'), pauseBtn = $('#pause');
const shapeBtns = [...document.querySelectorAll('nav button')].slice(0, 7);
const touch = matchMedia('(any-pointer: coarse), (pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(hover: hover)').matches);
document.body.classList.toggle('touch',touch);
if (touch) $('#hint').textContent = '左侧摇杆移动 · 滑动画面转向 · 右侧跳跃';

let world = null, controls = null, started = false, auto = true, lastAction = -10;
let currentShape = 0, net = null, stopGame = null, activePanel = null;

// ---------- 全屏与横屏体验 ----------
const veil = $('#landscape-veil'), rotateTip = $('#rotate-tip');
let portraitDismissed = false, wasLandscape = innerWidth > innerHeight;
const needsLandscapeHint = () => innerHeight > innerWidth * 1.05 && (touch || innerWidth < 820);

async function enterFullscreenLandscape() {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    }
  } catch {}
  try { if (touch) await screen.orientation?.lock?.('landscape'); } catch {}
  setTimeout(syncOrientation, 300);
}
function syncOrientation() {
  const landscape = innerWidth > innerHeight;
  const showTip = started && needsLandscapeHint() && !portraitDismissed;
  rotateTip.classList.toggle('show', showTip);
  rotateTip.setAttribute('aria-hidden', String(!showTip));
  if (showTip) controls?.setEnabled(false);
  else if (started && !activePanel && !stopGame) controls?.setEnabled(true);
  if (started && landscape && !wasLandscape && touch) feedback('已切换横屏 · 沉浸雪村');
  wasLandscape = landscape;
  if (landscape) portraitDismissed = false;
}
$('#rotate-try').addEventListener('click', enterFullscreenLandscape);
$('#rotate-stay').addEventListener('click', () => { portraitDismissed = true; syncOrientation(); });
addEventListener('resize', syncOrientation);
addEventListener('orientationchange', () => setTimeout(syncOrientation, 250));
screen.orientation?.addEventListener?.('change', syncOrientation);

function say(m) {
  const log = $('#room-log');
  const entry = document.createElement('div');
  entry.textContent = m;
  log.append(entry);
  if (log.childElementCount > 60) log.firstElementChild.remove();
  log.scrollTop = log.scrollHeight;
}

function setShape(i, now = performance.now() / 1000) {
  if (!world) return;
  i = ((i % 7) + 7) % 7;
  currentShape = i;
  world.setShape(i, now);
  shapeBtns.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
  wish.style.opacity = 0;
  setTimeout(() => { wish.textContent = SAYINGS[i]; wish.style.opacity = 1; }, 220);
  lastAction = now;
  net?.sendEvent(`切换形态：${SHAPE_LABELS[i]}`);
}

const shapeToggle = $('#shapes-toggle');
function expandShapes(show) {
  shapeToggle.setAttribute('aria-expanded', String(show));
  $('#shapes').classList.toggle('expanded', show);
}
shapeToggle.onclick = () => expandShapes(shapeToggle.getAttribute('aria-expanded') === 'false');
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('#shapes,#shapes-toggle')) expandShapes(false);
});

let feedbackTimer;
function feedback(message) {
  const el=$('#feedback');
  clearTimeout(feedbackTimer);
  el.textContent=message;
  el.classList.toggle('on',!!message);
  feedbackTimer=setTimeout(()=>el.classList.remove('on'),2600);
}
function openPanel(id) {
  expandShapes(false);
  if (activePanel) closePanel();
  activePanel = id;
  hud.inert = true;
  $(`#${id}`).classList.add('open');
  $(`#${id}`).setAttribute('aria-hidden', 'false');
  $(`#${id} .close-x`).focus({preventScroll:true});
  controls?.setEnabled(false);
}
function closePanel() {
  if (!activePanel) return;
  if (activePanel==='postcard-panel') {
    $('#postcard-photo').removeAttribute('src');
    $('#postcard-save').removeAttribute('href');
  }
  hud.inert = false;
  if ($(`#${activePanel}`).contains(document.activeElement)) document.activeElement.blur();
  $(`#${activePanel}`).classList.remove('open');
  $(`#${activePanel}`).setAttribute('aria-hidden', 'true');
  activePanel = null;
  if (started && !stopGame) controls?.setEnabled(true);
}
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closePanel));
document.querySelectorAll('.panel').forEach(p => p.addEventListener('click', e => { if (e.target === p) closePanel(); }));

// ---------- 游戏库 ----------
let curCat = '全部';
function renderLib() {
  const q = $('#search').value.trim().toLowerCase();
  const all = [...PLAYABLE, ...CATALOG];
  const list = all.filter(g => (curCat === '全部' || g.cat === curCat || g.tag === '可玩') && (!q || (g.title + g.desc + g.cat).toLowerCase().includes(q)));
  $('#lib-count').textContent = `${PLAYABLE.length} 款可玩 / ${all.length} 款已收录`;
  $('#lib-grid').innerHTML = list.slice(0, 48).map(g => `
    <div class="card ${g.tag === '可玩' ? '' : 'soon'}" data-play="${g.id}">
      <span class="tag">${g.tag}</span><div class="ic">${g.icon}</div>
      <h4>${g.title}</h4><p>${g.desc}</p>
    </div>`).join('');
  $('#lib-grid').querySelectorAll('.card[data-play]').forEach(el => {
    el.addEventListener('click', () => {
      const g = PLAYABLE.find(x => x.id === el.dataset.play);
      if (g) launchGame(g);
    });
  });
}
$('#tabs').innerHTML = CATEGORIES.map(c => `<button class="tab ${c === '全部' ? 'on' : ''}" type="button">${c}</button>`).join('');
$('#tabs').addEventListener('click', e => {
  if (!e.target.classList.contains('tab')) return;
  curCat = e.target.textContent;
  $('#tabs').querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t === e.target));
  renderLib();
});
$('#search').addEventListener('input', renderLib);

// ---------- 小游戏舞台 ----------
function launchGame(g) {
  if (stopGame) stopGame();
  closePanel();
  controls.setEnabled(false);
  hud.inert = true;
  $('#game-title').textContent = g.title;
  $('#game-foot').textContent = touch ? g.touch : '按 Esc 或点击 ✕ 返回周流世界';
  $('#game-score').textContent = '准备开始…';
  $('#game-stage').classList.add('open');
  const pad = () => {
    const gp = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected);
    return gp ? gp.axes[0] : 0;
  };
  const padFire = () => {
    const gp = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected);
    return !!(gp?.buttons[0]?.pressed);
  };
  stopGame = g.play($('#game-canvas'), $('#game-score'), { pad, padFire, touch });
}
function closeGame() {
  if (!stopGame) return;
  stopGame(); stopGame = null;
  $('#game-stage').classList.remove('open');
  hud.inert = false;
  if (started) controls.setEnabled(true);
}
$('#game-close').addEventListener('click', closeGame);
$('#game-close').addEventListener('pointerup', e => {
  if (e.pointerType === 'touch') closeGame();
});

// ---------- 双人房间 ----------
function roomLog(m) { say(m); $('#room-status').textContent = m; }
function joinRoom(code) {
  const sig = $('#signal-input').value.trim() || undefined;
  if (lanEnabled && !sig && !/^[A-Z0-9-]{1,24}$/i.test(code.trim())) {
    roomLog('请使用字母、数字或短横线输入房间码');
    return;
  }
  const c = net.joinRoom(code, sig);
  $('#room-leave').classList.remove('hidden');
  $('#room-code').textContent = c;
  $('#room-input').value = c;
  $('#room-btn .dot').classList.remove('off');
}
if (lanEnabled) {
  $('#room-intro').textContent = '同一 Wi-Fi 下，两台设备打开本机预览地址，创建或输入相同的房间码，即可在雪村相见。每个房间限两人。';
}
$('#room-leave').onclick = () => {
  net.leaveRoom();
  $('#room-leave').classList.add('hidden');
  $('#room-code').textContent = '----';
  $('#room-btn .dot').classList.add('off');
  roomLog('已退出房间');
};
$('#room-create').addEventListener('click', () => joinRoom(makeRoomCode()));
$('#room-join').addEventListener('click', () => joinRoom($('#room-input').value || makeRoomCode()));
$('#room-btn').onclick = () => openPanel('room-panel');
$('#lib-btn').onclick = () => { renderLib(); openPanel('lib-panel'); };

// ---------- 音乐 ----------
song.volume = .72;
function toggleMusic() {
  if (!song.paused) song.pause();
  else song.play().catch(() => {});
}
function musicState() {
  const playing = !song.paused;
  $('#music').setAttribute('aria-pressed', String(playing));
  $('#music span').textContent = playing ? '音乐开' : '听音乐';
}
song.onpause = song.onplaying = musicState;
$('#music').onclick = toggleMusic;

// ---------- 启动 ----------
async function boot() {
  try {
    world = await createWorld($('#scene'), touch);
    $('#load-state').textContent = '✦ 星光已汇聚，可以开启周流世界';
  } catch (err) {
    $('#load-state').textContent = '加载失败：' + err.message;
    console.error(err);
    return;
  }
  $('#open').disabled = false;
  net = createNet(roomLog);
  addEventListener('pagehide', e => { if (!e.persisted) net.leaveRoom(); });
  const nowSec = () => performance.now() / 1000;
  const atlas=createAtlas(world,closePanel,feedback);
  const showMap=()=>{if (started && !stopGame) openPanel('map-panel');};
  $('#brand').onclick=showMap;
  $('#postcard').onclick=()=>{
    const image=makePostcard(world);
    $('#postcard-photo').src=image;
    $('#postcard-save').href=image;
    openPanel('postcard-panel');
  };
  controls = createControls(world.camera, $('#scene'), world.terrain, world.plan.spawn, {
    onMap:showMap,
    onInteract: () => {
      if (!started || activePanel || stopGame) return;
      const b = world.getNearbyBooth(controls.state.x, controls.state.z);
      if (!b) {
        const a=world.activities.nearby(controls.state);
        if (a?.id==='map') showMap();
        else if (a) {
          const {visited,points,interact}=world.activities;
          const previous=visited.size;
          const message=interact(a,controls.state);
          const progress=visited.size===points.length ? '足迹已集齐，去地图拍明信片' : '足迹 '+visited.size+' / '+points.length;
          feedback(visited.size>previous ? message+' · '+progress : message);
        }
        return;
      }
      if (b.game === 'library') { renderLib(); openPanel('lib-panel'); }
      else if (b.game === 'room') openPanel('room-panel');
      else { const g = PLAYABLE.find(x => x.id === b.game); if (g) launchGame(g); }
    },
    onLibrary: () => { if (started && !stopGame) { renderLib(); activePanel === 'lib-panel' ? closePanel() : openPanel('lib-panel'); } },
    onRoom: () => { if (started && !stopGame) openPanel('room-panel'); },
    onMusic: () => { if (started) toggleMusic(); },
    onShape: i => { if (!started) return; if (i < 0) setShape(currentShape + (i === -1 ? -1 : 1), nowSec()); else setShape(i, nowSec()); },
    onGamepad: name => {
      $('#pad-btn .dot').classList.toggle('off', !name);
      if (name) $('#pad-btn').title = '手柄已连接：' + name;
    },
    onLock: locked => { if (locked) $('#hint').classList.add('hidden'); }
  });

  shapeBtns.forEach((b, i) => b.onclick = () => { if (started) { setShape(i, nowSec()); expandShapes(false); } });
  pauseBtn.onclick = () => {
    auto = !auto;
    pauseBtn.classList.toggle('still', !auto);
    pauseBtn.title = auto ? '暂停轮播' : '继续轮播';
    pauseBtn.setAttribute('aria-label', pauseBtn.title);
    expandShapes(false);
  };
  $('#open').onclick = () => {
    if (!started) {
      started = true;
      card.classList.add('fade');
      setTimeout(() => card.classList.add('hidden'), 900);
      hud.classList.add('show');
      controls.setEnabled(true);
      world.camera.clearViewOffset();
      controls.wave();
      song.play().catch(() => {});
      setShape(0, nowSec());
      $('#hint').classList.add('visible');
      setTimeout(() => $('#hint').classList.add('hidden'), 5200);
      enterFullscreenLandscape();
      syncOrientation();
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        veil.classList.add('play');
        requestAnimationFrame(() => requestAnimationFrame(() => veil.classList.add('reveal')));
        setTimeout(() => veil.classList.remove('play', 'reveal'), 1000);
      }
    }
  };

  renderLib();
  let prev, netTimer = 0;
  function frame(ms) {
    requestAnimationFrame(frame);
    // The first frame timestamp can precede the end of async initialization.
    const dt = Math.max(0, Math.min(.05, (ms - (prev ?? ms)) / 1000));
    prev = ms;
    const t = ms / 1000;
    const p = controls.update(dt);
    if (!started && innerWidth/innerHeight > 1.18) {
      world.camera.setViewOffset(innerWidth,innerHeight,-innerWidth*.17,0,innerWidth,innerHeight);
    } else if (!started && world.camera.view?.enabled) world.camera.clearViewOffset();
    if (started) {
      atlas.update(p,net.peerState,t,activePanel==='map-panel');
      if (!activePanel && !stopGame) {
        if (auto && t - lastAction > 10.0) setShape(currentShape + 1, t);
        const b = world.getNearbyBooth(p.x, p.z);
        const prompt = $('#prompt');
        if (touch) {
          $('#lib-btn').classList.toggle('hidden', b?.game === 'library');
          $('#room-btn').classList.toggle('hidden', b?.game === 'room');
        }
        const action=b ? `进入「${b.title}」` : world.activities.nearby(p)?.action;
        const text=action ? (touch ? '' : '按 E ')+action : '';
        if (prompt.textContent!==text) prompt.textContent=text;
        prompt.classList.toggle('visible',!!action);
      } else $('#prompt').classList.remove('visible');
      netTimer += dt;
      if (netTimer > .08 && net?.code) {
        const { x,z,yaw,facing,speed,jumpY,wave,seated } = p;
        net.sendState({ x,z,yaw,facing,speed,jumpY,wave,seated });
        netTimer = 0;
      }
    }
    if (stopGame || document.hidden) return;
    world.update(dt, t, p, net?.peerState);
    world.renderer.render(world.scene, world.camera);
  }
  requestAnimationFrame(frame);
}


addEventListener('keydown', e => {
  if (activePanel==='map-panel' && e.key.toLowerCase()==='b' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
    e.stopImmediatePropagation();
    closePanel();
    return;
  }
  if (e.key === 'Escape' && stopGame) closeGame();
  else if (e.key === 'Escape' && activePanel) closePanel();
  else if (e.key === 'Escape') expandShapes(false);
});
boot();
