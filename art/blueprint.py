"""Build the map and its printable key from the same metre grid as the village."""
from pathlib import Path
import math as m
import random
import json
import os
from PIL import Image, ImageDraw, ImageFont

base = Path(__file__).resolve().parents[1]
plan = json.loads((base / 'assets/lobby.json').read_text('utf8'))
rng = random.Random(2301)
navy='#092338'
line='#22516a'
paper='#eff8f8'
gold='#ffcc73'
aqua='#83e6cf'
sea='#12394d'
N=2240
im=Image.new('RGB',(N,N),navy)
d=ImageDraw.Draw(im)
fonts=Path(os.environ.get('WINDIR','C:/Windows'))/'Fonts'
def font(size,bold=False):
    return ImageFont.truetype(str(fonts/('msyhbd.ttc' if bold else 'msyh.ttc')),size)
def pt(x,z):
    return (round(N/2+20*x),round(N/2+20*z))
def path(coords,c,w):
    d.line([pt(*p) for p in coords],c,w,joint='curve')
def circ(x,z,r,c=None,edge=None,w=2):
    d.ellipse([*pt(x-r,z-r),*pt(x+r,z+r)],c,edge,w)
def box(x,z,w,h,c,edge=None):
    d.rounded_rectangle([*pt(x-w/2,z-h/2),*pt(x+w/2,z+h/2)],7,c,edge,3)
def write(x,z,text,size,c,b=False):
    d.text(pt(x,z),text,font=font(size,b),fill=c,anchor='mm')
def tag(x,z,text,size=41):
    width=d.textlength(text,font=font(size,True))
    box(x,z,(width+38)/20,(size+24)/20,navy)
    write(x,z,text,size,paper,True)
def star(x,z,r,c):
    d.polygon([pt(x+r*m.sin(i*m.pi/5)*(.46 if i%2 else 1),z-r*m.cos(i*m.pi/5)*(.46 if i%2 else 1)) for i in range(10)],fill=c)

circ(0,0,55,'#0e3045',line,5)
for n in range(-55,56,5):
    for a,b in [((n,-56),(n,56)),((-56,n),(56,n))]:
        path([a,b], '#164057' if n%10 else '#1b465c',2)
for i in range(720):
    x,z=rng.uniform(-53,53),rng.uniform(-53,53)
    if m.hypot(x,z)>54 or any(m.hypot(x-p,z-q)<r for p,q,r in plan['clearings']): continue
    r=rng.uniform(.38,1.08)
    for h in (0,.56):
        d.polygon([pt(x-r,z+h),pt(x+r,z+h),pt(x,z+h-r*1.65)],'#16465a','#286073',2)
lake=plan['lake']
x,z=lake['x'],lake['z']
circ(x,z,10.25,'#12628a','#72dafa',5)
for i in range(65):
    a=rng.uniform(0,6.28)
    r=rng.uniform(0,9.1)
    p,q=x+r*m.cos(a),z+r*m.sin(a)
    path([(p-.5,q+.1),(p+.5,q-.1)],'#2781a0',3)
for width, points in plan['roads']:
    for c,w in [(navy,width*20+10),('#357183' if width<3 else '#b58644',width*20),('#224d62' if width<3 else '#554d42',width*20-10)]:
        path(points,c,round(w))
    for (a,b),(u,v) in zip(points,points[1:]):
        n=max(1,int(m.hypot(a-u,b-v)/1.15))
        for j in range(n):
            k=j/n
            circ(a+(u-a)*k,b+(v-b)*k,.11,aqua if width<3 else gold)

for x,z,a,s in plan['homes']:
    def corner(u,v):
        return x+s*(u*m.cos(a)+v*m.sin(a)),z+s*(v*m.cos(a)-u*m.sin(a))
    d.polygon([pt(*corner(u,v)) for u,v in [(-2.7,-2.2),(2.7,-2.2),(2.7,2.2),(-2.7,2.2)]],'#245a70','#85adbd',4)
    path([corner(0,-2.2),corner(0,2.2)],'#b7d5de',4)
    path([corner(-.52,2.2),corner(.52,2.2)],gold,7)
for x,z,a in plan['stalls']:
    box(x,z,2.2,3.65,'#994755','#ffb69b')
    for k in [-1,0,1]:
        path([(x-1,z+k),(x+1,z+k)],'#ffcec0',6)
for x,z in plan['lamps']:
    circ(x,z,.23,gold)
for r,c in [(11.1,'#14445b'),(8.8,'#325768'),(7.2,'#0e3247'),(3.4,'#2e6070')]:
    circ(0,0,r,c,gold if r in [11.1,3.4] else '#699aae',5)
for a,*_ in plan['gates']:
    x,z=plan['gateRadius']*m.sin(a),plan['gateRadius']*m.cos(a)
    circ(x,z,.92,navy,'#94dafc',4)
    d.arc([*pt(x-.4,z-.5),*pt(x+.4,z+.79)],180,360,'#94dafc',6)
    for dx in (-.4,.4): path([(x+dx,z+.12),(x+dx,z+.51)],'#94dafc',6)
star(0,0,2.3,gold)
s=plan['terrace']
box(0,-25,s['width'],10,'#3d5968',aqua)
box(-2.8,-26.6,3.7,3.7,'#573c37',gold)
circ(-2.8,-26.6,1.2,navy,gold,4)
path([(-2.8,-27.4),(-2.8,-26.6),(-2.3,-26)],paper,4)
bridge=plan['bridge']
box(bridge['x'],-15,bridge['width'],22,'#915e38',gold)
for j in range(32):
    path([(18.14,-7-j/2),(21.86,-7-j/2)],'#edb56c',3)
for x,z,k,step in [(20,-4,6,-1),(20,-26,6,1),(0,-14,12,-1)]:
    for i in range(k):
        box(x,z+(i+.5)*step*.5,4,.5,'#164156',aqua)
for name,title,x,z,*_ in plan['features']:
    circ(x,z,1.21,'#0e293a',aqua,4)
    star(x,z,.76,aqua)
circ(*plan['spawn'],.8,'#fc7692',paper,4)
tag(0,-5.2,'星光广场')
tag(-3,-33.7,'钟楼观星台')
tag(-31,-8,'暖冬集市')
tag(-17,-7,'篝火营地',36)
tag(20,-38,'风铃亭')
tag(20,-15,'星河桥',39)
tag(29,-10.4,'冰湖',34)
tag(6.3,25.2,'松林邮局')
tag(-4.7,12,'出生点',34)
for x,z,label in [(-11,8.7,'星光接雪'),(11,8.7,'雪球对决'),(-11,-3.9,'游戏库'),(11,-3.9,'点亮圣诞树'),(3.9,-11.2,'双人房间')]:
    tag(x,z,label,30)
for i in range(0,360,5):
    a=m.radians(i)
    path([(54*m.cos(a),54*m.sin(a)),(55*m.cos(a),55*m.sin(a))],'#78aabd',4)
write(0,-50,'N',48,gold,True)
d.polygon([pt(-1.1,-44.7),pt(0,-48),pt(1.1,-44.7),pt(0,-45.4)],gold)
path([(-5,44),(5,44)],paper,5)
for x in [-5,0,5]:
    path([(x,43.6),(x,44.4)],paper,4)
write(0,46,'10 m',37,paper)
im.resize((1344,1344),Image.Resampling.LANCZOS).save(base/'assets/atlas.webp',quality=93)
board=Image.new('RGB',(2370,1740),'#071c2e')
board.paste(im.resize((1640,1640),Image.Resampling.LANCZOS),(50,50))
d=ImageDraw.Draw(board)
def text(x,y,t,s,color=paper,b=False):
    d.text((x,y),t,font=font(s,b),fill=color,anchor='lt')
text(1740,93,'ZHOU LIU   /   01',35,gold,True)
text(1735,165,'周流世界',89,paper,True)
text(1740,302,'雪村大厅  ·  总体蓝图',45,aqua)
for k,(title,desc,sub) in enumerate([
    ('01   星光广场','南侧出生，沿内环抵达五座游戏门','中央留出观赏和双人活动空间'),
    ('02   北坡观星台','12 级石阶通往钟楼和望远镜','台面高 2.16 m，楼梯净宽约 4 m'),
    ('03   东岸星河桥','两端各 6 级，桥面横跨冰湖','全长 22 m，宽 4 m，两侧有护栏'),
    ('04   西侧暖冬集市','棚亭、篝火和长椅围合休息区','主路向北接钟楼，向南接邮局'),
    ('05   南林邮局','顺着灯柱走到信箱，再绕林间回村','主路宽 3.1–3.3 m，支路 2.1–2.6 m')
]):
    y=440+205*k
    d.line((1740,y-27,2300,y-27),line,3)
    text(1740,y,title,41,gold,True)
    text(1740,y+69,desc,31)
    text(1740,y+115,sub,30,'#9ec3d3')
for i,(title,c) in enumerate([('主路',gold),('支路','#5ea3b9'),('互动点',aqua),('出生点','#fc7692')]):
    x=1740+i*142
    d.ellipse([x,1539,x+20,1559],c)
    text(x+30,1534,title,29)
text(1740,1621,'北向朝上    /    可探索直径 110 m',30,'#9ec3d3')
board.save(base/'art/lobby-plan.png')
