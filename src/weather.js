import * as T from '../vendor/three.module.js';

const presets = {
  snow:  { name:'轻雪', amount:.43, wind:.37, fall:1,   haze:.015, light:1,    sky:[.66,.10,.86] },
  clear: { name:'晴夜', amount:0,   wind:.07, fall:.8,  haze:.010, light:1.08, sky:[1.34,0,1] },
  mist:  { name:'薄雾', amount:.04, wind:.14, fall:.52, haze:.040, light:.94,  sky:[.12,.63,.22] },
  gust:  { name:'风雪', amount:1,   wind:4.6, fall:2.38,haze:.032, light:.75,  sky:[.05,.83,.1] }
};
const cycle = ['snow','clear','mist','gust'];
export function createWeather(scene,sky,stars,hemisphere,moon,glow,mobile) {
  const count=mobile ? 1450 : 2600;
  const positions=new Float32Array(count*3);
  const speed=new Float32Array(count);
  for (let i=0;i<count;i++) {
    positions[i*3]=Math.random()*36-18;
    positions[i*3+1]=Math.random()*16;
    positions[i*3+2]=Math.random()*36-18;
    speed[i]=.61+Math.random()*.95;
  }
  const geo=new T.BufferGeometry();
  const attr=new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',attr);
  const flakes=new T.Points(geo,new T.PointsMaterial({
    map:glow,color:0xe7f8ff,size:.087,transparent:true,opacity:.83,depthWrite:false,
  }));
  flakes.name='Snowfall';
  flakes.frustumCulled=false;
  scene.add(flakes);
  const skyState=sky.material.uniforms.uWeather.value;
  const calm=new T.Color(0x425885), cloud=new T.Color(0x9baeca);
  let mode='auto', current='snow', elapsed=0;
  let values={...presets.snow};
  function set(key) {
    if (key!=='auto' && !cycle.includes(key)) return;
    mode=key;
    if (mode!=='auto') current=mode;
    else elapsed=cycle.indexOf(current)*75;
  }
  function update(dt,time,p,low) {
    if (mode==='auto') {
      elapsed+=dt;
      current=cycle[Math.floor(elapsed/75)%cycle.length];
    }
    const dest=presets[current];
    const mix=1-Math.exp(-dt*1.6);
    for (const prop of ['amount','wind','fall','haze','light']) values[prop]+=mix*(dest[prop]-values[prop]);
    skyState.x+=(dest.sky[0]-skyState.x)*mix;
    skyState.y+=(dest.sky[1]-skyState.y)*mix;
    skyState.z+=(dest.sky[2]-skyState.z)*mix;
    stars.material.opacity=skyState.z;
    scene.fog.density=values.haze;
    scene.fog.color.copy(calm).lerp(cloud,skyState.y*.79);
    hemisphere.intensity=1.5*values.light;
    moon.intensity=1.26*values.light;
    const active=Math.round((low ? count*.56 : count)*values.amount);
    geo.setDrawRange(0,active);
    flakes.visible=active>0;
    const wind=values.wind*(.94+.31*Math.sin(time*1.53)+.13*Math.cos(time*2.9));
    const dx=p.x-flakes.position.x, dz=p.z-flakes.position.z;
    for (let i=0;i<active;i++) {
      const k=i*3;
      const x=positions[k]+dt*(wind*speed[i]+.18*Math.sin(time+i))-dx;
      const z=positions[k+2]-dz+dt*wind*.28;
      positions[k]=x-36*Math.floor((x+18)/36);
      positions[k+2]=z-36*Math.floor((z+18)/36);
      positions[k+1]-=speed[i]*dt*values.fall;
      if (positions[k+1]<-.1) positions[k+1]+=16;
    }
    attr.needsUpdate=true;
    flakes.position.set(p.x,0,p.z);
  }
  return {
    update,set,
    get name(){return presets[current].name;},
    get mode(){return mode;},
    get wind(){return values.wind;},
    get count(){return geo.drawRange.count;}
  };
}
