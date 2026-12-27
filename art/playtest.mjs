import { chromium } from 'playwright-core';
import { strict as assert } from 'node:assert';
import { mkdir } from 'node:fs/promises';
import { once } from 'node:events';
import { previewServer } from './preview.mjs';

const lan = previewServer(true).listen(0,'127.0.0.1');
await once(lan,'listening');
const server = previewServer().listen(0,'127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:'+server.address().port;
const dir = process.env.SHOTS || 'test-results';
await mkdir(dir, {recursive:true});
const errors = [];
const shot = (page, name) => page.screenshot({path:dir+'/'+name+'.jpg',quality:93});
let browser;
async function start(context, host=origin) {
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  page.on('pageerror', e => errors.push(e.stack));
  page.on('console', msg => { if (msg.type()==='error') errors.push(msg.text()); });
  // Keep test instrumentation out of the deployed modules.
  await page.route('**/src/main.js', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace('world = await','window.world = world = await')
      .replace('controls = createControls','window.controls = controls = createControls');
    await route.fulfill({response,body});
  });
  await page.goto(host);
  await page.waitForFunction(()=> !document.querySelector('#open').disabled);
  return page;
}
async function open(page) {
  await page.click('#open');
  if (await page.locator('#shapes-toggle').isVisible()) await page.click('#shapes-toggle');
  await page.click('#pause');
  await page.waitForSelector('#card.hidden',{state:'attached'});
}
async function metrics(page) {
  const result = await page.evaluate(()=>{
    const out = [], targets = ['#brand','#topbar','nav','#stick','#gestures','#shapes-toggle','#hint','#prompt'];
    const items = targets.map(s=>document.querySelector(s)).filter(el=>el.offsetWidth && getComputedStyle(el).opacity!=='0');
    for (const [i,a] of items.entries()) {
      const r = a.getBoundingClientRect();
      if (r.left<-.1 || r.top<-.1 || r.right > innerWidth+.1 || r.bottom > innerHeight+.1) out.push(a.id+' clipped');
      for (const b of items.slice(i+1)) {
        const q = b.getBoundingClientRect();
        if (r.left<q.right && r.right>q.left && r.top<q.bottom && r.bottom>q.top) out.push(a.id+' overlaps '+b.id);
      }
    }
    for (const b of document.querySelectorAll('#gestures button,#topbar button,#shapes-toggle,nav button')) {
      if (!b.offsetWidth) continue;
      const {x,y,width,height}=b.getBoundingClientRect();
      if (!b.contains(document.elementFromPoint(x+width/2,y+height/2))) out.push((b.id||b.title)+' obstructed');
    }
    const names = [...document.querySelectorAll('#hud button')].filter(b=>b.offsetWidth && getComputedStyle(b).opacity!=='0').map(b=>b.ariaLabel || b.title || b.textContent.trim());
    if (new Set(names).size !== names.length) out.push('duplicate buttons');
    return {names, traveller:world.scene.getObjectByName('Traveller').visible || world.scene.children.some(o=>o.name==='Traveller' && o.visible),size:[innerWidth,innerHeight],out,stats:world.renderer.info.render};
  });
  console.log(result);
  assert.deepEqual(result.out,[]);
  assert(result.traveller && result.stats.triangles > 20000);
}
async function center(page, selector, id) {
  const b = await page.locator(selector).boundingBox();
  return { x:b.x+b.width/2, y:b.y+b.height/2, id };
}
async function room(page) {
  await page.click('#room-btn');
  await page.fill('#room-input','WINTER');
  await page.click('#room-join');
  await page.click('#room-panel .close-x');
}
try {
  browser = await chromium.launch({channel:process.env.BROWSER || 'msedge',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']});
  const desktop = await browser.newContext({viewport:{width:1366,height:768}});
  const page = await start(desktop);
  await shot(page,'desktop-cover');
  await open(page);
  await metrics(page);
  await shot(page,'desktop');
  await page.keyboard.down('w');
  await page.waitForFunction(()=>controls.state.z<8.45);
  await page.keyboard.up('w');
  await page.keyboard.press('Space');
  await page.waitForFunction(()=> controls.state.jumpY>.45);
  await page.waitForFunction(()=> controls.state.jumpY===0);
  await page.keyboard.press('v');
  await page.waitForFunction(()=>controls.state.firstPerson);
  await page.keyboard.press('v');
  await page.keyboard.press('h');
  await page.waitForFunction(()=>controls.state.wave>.25);
  assert(await page.evaluate(()=>world.blocked(-13,-7) && !world.blocked(0,9.4)));
  await room(page);
  const peer = await start(desktop);
  await open(peer);
  await room(peer);
  await peer.waitForFunction(()=> world.scene.children.filter(o=>o.name==='Traveller' && o.visible).length===2);
  await peer.keyboard.down('d');
  await peer.waitForFunction(()=>controls.state.x>1.9);
  await peer.keyboard.up('d');
  await page.bringToFront();
  await page.waitForFunction(()=>world.scene.children.some(o=>o.name==='Traveller' && o.position.x>1));
  await shot(page,'room');
  await desktop.close();
  console.log('desktop, collision and room OK');

  const touch = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  const phone = await start(touch);
  await shot(phone,'phone-cover');
  await open(phone);
  await metrics(phone);
  await shot(phone,'phone');
  const session = await touch.newCDPSession(phone);
  const send = (type,...touchPoints) => session.send('Input.dispatchTouchEvent',{type,touchPoints});
  const stick = await center(phone,'#stick',1);
  const look = {x:260,y:375,id:2};
  const jump = await center(phone,'#jump',3);
  const push = {...stick,y:stick.y-42};
  await send('touchStart',stick,look);
  await send('touchMove',push,{...look,x:230});
  await send('touchStart',push,{...look,x:230},jump);
  await phone.waitForFunction(()=>controls.state.z<9 && controls.state.jumpY>.25 && controls.state.yaw>.05);
  await send('touchCancel');
  await phone.waitForFunction(()=>controls.state.speed<.1 && controls.state.jumpY===0);
  await phone.tap('#view');
  assert(await phone.evaluate(()=>controls.state.firstPerson));
  await phone.tap('#view');
  await phone.tap('#wave');
  await phone.waitForFunction(()=>controls.state.wave>.4);
  await phone.tap('#shapes-toggle');
  await metrics(phone);
  await shot(phone,'shapes');
  await phone.tap('nav button[aria-label="星光爱心"]');
  await phone.waitForFunction(()=>world.getShape()===6);
  await phone.waitForTimeout(2000);
  await shot(phone,'heart');
  await phone.tap('#shapes-toggle');
  await phone.tap('nav button[aria-label="圣诞树"]');
  for (const [width,height] of [[320,568],[768,1024],[568,320],[844,390]]) {
    await phone.setViewportSize({width,height});
    await phone.waitForTimeout(260);
    await metrics(phone);
  }
  await phone.evaluate(()=>Object.assign(controls.state,{x:0,z:9.4,yaw:0,pitch:-.1,facing:0}));
  await phone.waitForTimeout(1220);
  await phone.tap('#wave');
  await phone.waitForTimeout(430);
  await shot(phone,'wide');
  await phone.tap('#shapes-toggle');
  await metrics(phone);
  await phone.tap('#shapes-toggle');
  for (const [game,top] of [['room','#room-btn'],['library','#lib-btn']]) {
    await phone.evaluate(game=>{
      const b = world.booths.find(o=>o.game===game);
      Object.assign(controls.state,{x:b.x*.83,z:b.z*.83,yaw:b.angle+Math.PI});
    },game);
    await phone.waitForSelector(top,{state:'hidden'});
    await phone.waitForSelector('#prompt.visible');
    await phone.tap('#prompt');
    const panel=game==='library'?'#lib-panel':'#room-panel';
    await phone.waitForSelector(panel+'.open');
    await phone.tap(panel+' .close-x');
  }
  await phone.evaluate(()=>{
    const b=world.booths[0];
    Object.assign(controls.state,{x:b.x*.83,z:b.z*.83,yaw:b.angle+Math.PI});
  });
  await phone.waitForSelector('#lib-btn',{state:'visible'});
  await phone.waitForSelector('#prompt.visible');
  await phone.waitForTimeout(400);
  await metrics(phone);
  await phone.tap('#prompt');
  await phone.waitForSelector('#game-stage.open');
  assert.equal(await phone.locator('#game-title').textContent(),'星光接雪');
  const basket = await center(phone,'#game-canvas',1);
  await send('touchStart',basket);
  await send('touchMove',{...basket,x:basket.x+70});
  await send('touchEnd');
  await phone.waitForTimeout(300);
  await shot(phone,'catch');
  await phone.tap('#game-close');
  await phone.waitForSelector('#game-stage.open',{state:'detached'});
  for (const game of ['duel','decorate']) {
    await phone.tap('#lib-btn');
    await phone.tap('[data-play="'+game+'"]');
    await phone.waitForSelector('#game-stage.open');
    const box = await phone.locator('#game-canvas').boundingBox();
    assert(box.y>0 && box.y+box.height<390);
    if (game==='duel') {
      const left={x:box.x+55,y:box.y+90,id:1},right={x:box.x+box.width-55,y:box.y+90,id:2};
      await send('touchStart',left,right);
      await send('touchMove',{...left,x:left.x+23},{...right,x:right.x-23});
      await phone.waitForFunction(()=>!document.querySelector('#game-score').textContent.includes('5'));
      await shot(phone,game);
      await send('touchEnd');
    } else {
      for (let i=0; i<14; i++) {
        const x=410+Math.cos(i*2.4)*(145*i/14+17), y=94+i/14*302;
        await phone.touchscreen.tap(box.x+x/820*box.width,box.y+y/480*box.height);
      }
      assert((await phone.locator('#game-score').textContent()).includes('14 / 14'));
      await shot(phone,game);
    }
    await phone.tap('#game-close');
    await phone.waitForSelector('#game-stage.open',{state:'detached'});
  }
  await touch.close();
  console.log('Testing phone and desktop in separate LAN browser sessions');
  const addr='http://127.0.0.1:'+lan.address().port;
  const a=await browser.newContext({viewport:{width:1024,height:680}});
  const b=await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true});
  const pc=await start(a,addr), mobile=await start(b,addr);
  await open(pc);
  await room(pc);
  await open(mobile);
  await room(mobile);
  await mobile.waitForFunction(()=>document.querySelector('#room-status').textContent.includes('已连接另一位'));
  await mobile.evaluate(()=>{controls.state.x=-1.55;controls.wave()});
  await pc.waitForFunction(()=>world.scene.children.some(o=>o.name==='Traveller' && o.visible && o.position.x<-1));
  await pc.bringToFront();
  await pc.click('#room-btn');
  await pc.click('#room-leave');
  await mobile.waitForFunction(()=>document.querySelector('#room-status').textContent.includes('等待另一位'));
  await a.close();
  await b.close();
  console.log('LAN room join, movement and departure OK');
  assert.deepEqual(errors,[]);
  console.log('Multi-touch, orientation, gates and all three games OK');
} finally {
  if (errors.length) console.error(errors);
  await browser?.close();
  server.close();
  lan.close();
}
