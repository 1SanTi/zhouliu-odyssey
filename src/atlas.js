import { createNavigation } from './navigation.js';

const $ = s=>document.querySelector(s);

export function createAtlas(world,closePanel,feedback) {
  const {weather,activities,plan}=world;
  const chart=$('#chart'), atlas=$('#atlas'), guide=$('#guide');
  const nav=createNavigation(world);
  const overlay=$('#map-route'), pin=overlay.querySelector('circle');
  let next=0, wasOpen=false, displayedVisits=-1;
  const destinations=[...activities.points,
    {title:'星河桥',x:plan.bridge.x,z:(plan.bridge.south+plan.bridge.north)/2},
    {title:'返回广场',x:plan.spawn[0],z:plan.spawn[1]}];
  function select(item) {
    nav.select(item);
    next=0;
    if (!item) {
      guide.classList.add('hidden');
      world.setTrail();
    }
  }
  const links=destinations.map(item=>{
    const el=document.createElement('button');
    el.textContent=item.title;
    el.type='button';
    el.onclick=()=>{select(nav.target===item ? null : item); closePanel();};
    $('#postcard').before(el);
    return el;
  });
  $('#guide button').onclick=()=>select(null);
  const modes=[...document.querySelectorAll('[data-mode]')];
  function weatherLabels() {
    $('#climate').textContent=weather.name;
    $('#forecast').textContent=weather.name+(weather.mode==='auto'?' · 每 75 秒轮换':' · 已固定');
    modes.forEach(b=>b.setAttribute('aria-pressed',String(weather.mode===b.dataset.mode)));
  }
  modes.forEach(b=>b.onclick=()=>{weather.set(b.dataset.mode);weatherLabels();});
  weatherLabels();
  $('#zoom').onclick=()=>{
    const zoom=atlas.classList.toggle('zoomed');
    $('#zoom').textContent=zoom?'−':'＋';
    const pin=$('#here');
    chart.scrollTo(pin.offsetLeft-chart.clientWidth/2,pin.offsetTop-chart.clientHeight/2);
  };
  function locate(el,p) {
    el.hidden=!p;
    if (!p) return;
    el.style.left=(50+p.x/112*100)+'%';
    el.style.top=(50+p.z/112*100)+'%';
    el.style.transform='translate(-50%,-50%) rotate('+(-p.yaw||0)+'rad)';
  }
  function update(p,peer,t,open) {
    if (open===wasOpen && t<next) return;
    const opening=open && !wasOpen;
    wasOpen=open;
    next=t+.1;
    if ($('#climate').textContent!==weather.name) weatherLabels();
    const target=nav.target;
    const route=nav.update(p);
    if (target) {
      world.setTrail(route?.path,route?.remaining);
      if (route?.unreachable) feedback('这里暂时找不到路，走到开阔处再试试');
      else if (route) {
        guide.querySelector('i').style.transform='rotate('+route.heading+'rad)';
        const label=target.title+' · '+Math.ceil(route.remaining)+' m';
        const text=guide.querySelector('span');
        if (text.textContent!==label) text.textContent=label;
      } else if (!target.id) feedback('已抵达'+(target.title==='返回广场'?'星光广场':target.title));
    }
    guide.classList.toggle('hidden',!nav.target || open);
    if (open) {
      locate($('#here'),p);
      locate($('#friend'),peer);
      if (!opening && displayedVisits===activities.visited.size) return;
      displayedVisits=activities.visited.size;
      $('#progress').textContent=activities.visited.size+' / '+activities.points.length;
      const complete=activities.visited.size===activities.points.length;
      $('#postcard').disabled=!complete;
      $('#postcard').textContent=complete ? '✦ 拍明信片' : '集齐解锁明信片';
      links.forEach((b,i)=>{
        const item=destinations[i];
        b.classList.toggle('visited',activities.visited.has(item.id));
        b.setAttribute('aria-pressed',String(nav.target===item));
        b.textContent=nav.target===item ? '取消 · '+item.title : item.title;
      });
      overlay.toggleAttribute('hidden',!route?.path);
      if (route?.path) {
        const line=route.path.map(q=>q.x+','+q.z).join(' ');
        overlay.querySelectorAll('polyline').forEach(el=>el.setAttribute('points',line));
        pin.setAttribute('cx',target.x);
        pin.setAttribute('cy',target.z);
      }
      if (atlas.classList.contains('zoomed')) {
        const here=$('#here');
        chart.scrollTo(here.offsetLeft-chart.clientWidth/2,here.offsetTop-chart.clientHeight/2);
      }
    }
  }
  return {update};
}
