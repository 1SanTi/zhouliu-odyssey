// Capture only the WebGL scene. Copy immediately after rendering so regular
// frames don't need preserveDrawingBuffer, even on phones.
export function makePostcard(world) {
  const {renderer,scene,camera,activities}=world;
  const source=renderer.domElement;
  const card=document.createElement('canvas');
  const w=card.width=source.width>source.height ? 1600 : 1080;
  const scale=w/1080, border=24*scale;
  const photoWidth=w-2*border;
  const photoHeight=Math.round(photoWidth*source.height/source.width);
  card.height=photoHeight+Math.round(250*scale);
  const g=card.getContext('2d');
  g.fillStyle='#fff5dc';
  g.fillRect(0,0,w,card.height);
  const trail=scene.getObjectByName('Trail');
  const visible=trail.visible;
  try {
    trail.visible=false;
    renderer.render(scene,camera);
    g.drawImage(source,border,border,photoWidth,photoHeight);
  } finally {
    trail.visible=visible;
  }

  g.translate(0,border+photoHeight);
  g.scale(scale,scale);
  g.lineWidth=2;
  g.strokeStyle='#b1884a';
  g.fillStyle='#183555';
  g.font='bold 52px "Songti SC", SimSun, serif';
  g.fillText('周流世界',42,79);
  g.font='22px Georgia, serif';
  g.fillText('ZHOU LIU ODYSSEY    /    WINTER VILLAGE',44,119);
  g.beginPath();
  g.moveTo(44,145);
  g.lineTo(1036,145);
  g.stroke();
  const date=new Date();
  const stamp=[date.getFullYear(),date.getMonth()+1,date.getDate()].map(v=>String(v).padStart(2,'0')).join('.');
  g.textAlign='right';
  g.font='28px "Microsoft YaHei", sans-serif';
  g.fillText('雪村漫游纪念',1036,72);
  g.font='italic 28px Georgia, serif';
  g.fillText(stamp,1036,114);
  g.font='24px "Microsoft YaHei", sans-serif';
  g.textAlign='center';
  const step=1000/activities.points.length;
  activities.points.forEach((item,i)=>{
    const x=40+(i+.5)*step;
    g.fillStyle='#824523';
    g.fillText('✦  '+item.title,x,192);
  });
  return card.toDataURL('image/jpeg',.94);
}
