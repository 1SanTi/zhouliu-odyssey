"""Blender 4.5 | Zhou Liu Odyssey. Run from the project root with blender -b -t 4 -P art/winter.py."""
from math import sin, cos, pi, tau, sqrt, atan2, hypot
from pathlib import Path
import random
import json
import sys
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'art'))
import landmarks
plan = json.loads((ROOT/'assets/lobby.json').read_text('utf8'))
random.seed(1225)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
bpy.context.preferences.filepaths.save_version = 0
wood, dark, beam, pine, trim = '93412b', '392438', '632e27', '164546', 'e69549'
snow, ice, gold, red, glow = 'f5fbff', 'b7d9ff', 'ffbb4e', 'dd2340', 'ffdb83'
iron, mint = '1d304b', '289685'
V = Vector

def linear(c):
    return tuple(((int(c[i:i+2], 16)/255+.055)/1.055)**2.4 for i in (0,2,4)) + (1,)

def surface(name, luminous):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    bs = nodes.get('Principled BSDF')
    col = nodes.new('ShaderNodeVertexColor')
    col.layer_name = 'Tint'
    col.location = (-570, 300)
    m.node_tree.links.new(col.outputs[0], bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value = .81
    if luminous:
        bs.inputs['Emission Color'].default_value = (1,.45,.12,1)
        bs.inputs['Emission Strength'].default_value = .7
    return m

mat, light = surface('Gouache', False), surface('Candlelight', True)

def coords(p):
    x,y,z = p
    return (x,-z,y)

# Model in game coordinates, with front +Z, then convert to Blender Z-up.
class Model:
    def __init__(self):
        self.v, self.f, self.c, self.smooth = [], [], [], []

    def add(self, pts, faces, c, smooth=False):
        n = len(self.v)
        self.v.extend(coords(p) for p in pts)
        self.f.extend([n+i for i in f] for f in faces)
        self.c.extend([linear(c)]*len(pts))
        self.smooth.extend([smooth]*len(faces))

    def box(self,c,p,size,roll=0):
        x,y,z = p
        a,b,d = [i/2 for i in size]
        pts = [(x+i*cos(roll)-j*sin(roll),y+i*sin(roll)+j*cos(roll),z+k)
               for k in (-d,d) for i,j in [(-a,-b),(a,-b),(a,b),(-a,b)]]
        self.add(pts, [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],c)

    def rod(self,c,p,q,r,r2=None,n=8,smooth=False):
        a,b = V(p),V(q)
        axis = (b-a).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        pts = [o+rad*(u*cos(i*tau/n)+v*sin(i*tau/n))
               for o,rad in [(a,r),(b,r if r2 is None else r2)] for i in range(n)]
        faces = [list(reversed(range(n))),list(range(n,2*n))]
        faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
        self.add(pts,faces,c,smooth)

    def pillar(self,c,x,z,base,top,r,r2=None,n=10):
        self.rod(c,(x,base,z),(x,top,z),r,r2,n)

    def ball(self,c,p,r,n=10,k=6,smooth=True):
        x,y,z = p
        a,b,d = r if isinstance(r,tuple) else (r,r,r)
        pts = [(x,y-b,z)]
        for j in range(1,k):
            h = j*pi/k
            pts.extend((x+a*sin(h)*cos(i*tau/n),y-b*cos(h),z+d*sin(h)*sin(i*tau/n)) for i in range(n))
        end = len(pts)
        pts.append((x,y+b,z))
        faces = []
        for i in range(n):
            l,t = 1+i,1+(i+1)%n
            faces += [(0,l,t),(end,t+n*(k-2),l+n*(k-2))]
            for j in range(k-2):
                faces.append((l,l+n,t+n,t))
                l += n
                t += n
        self.add(pts,faces,c,smooth)

    def chain(self,c,points,r,n=6):
        for a,b in zip(points,points[1:]):
            self.rod(c,a,b,r,n=n)

    def star(self,c,p,r,points=5):
        x,y,z = p
        pts = [(x,y,z+r*.32),(x,y,z-r*.32)]
        for i in range(points*2):
            t = i*pi/points
            rad = r if i%2==0 else r*.45
            pts.append((x+sin(t)*rad,y+cos(t)*rad,z))
        self.add(pts,[(s,2+(i+1-s)%(points*2),2+(i+s)%(points*2))
                      for s in (0,1) for i in range(points*2)],c)

    def mesh(self,name,lit=False):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.v,[],self.f)
        mesh.update()
        mesh.polygons.foreach_set('use_smooth', self.smooth)
        col = mesh.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='POINT')
        col.data.foreach_set('color',[x for c in self.c for x in c])
        mesh.materials.append(light if lit else mat)
        return mesh

def group(name):
    result = bpy.data.collections.new(name)
    scene.collection.children.link(result)
    return result

town, park, woods, actors = [group(s) for s in ('01 Chalets','02 Lantern square','03 Alpine forest','04 Snow traveller')]

def place(col,mesh,p=(0,0,0),a=0,scale=1,parent=None,name=None):
    ob = bpy.data.objects.new(name or mesh.name,mesh)
    col.objects.link(ob)
    ob.parent = parent
    ob.location = coords(p)
    ob.rotation_euler.z = a
    ob.scale = (scale,)*3
    return ob

def garland(m,l,p,q,dip,count=11):
    pts = []
    for i in range(count+1):
        t = i/count
        pt = V(p).lerp(V(q),t) - V((0,dip*sin(pi*t),0))
        pts.append(pt)
        if i:
            l.ball(['fff5bf','ff9949','ffcf51','fff2ce'][i%4],pt,.058,6,4)
    m.chain(pine,pts,.024,5)

def chalet():
    m,l = Model(),Model()
    m.box(dark,(0,.2,0),(5.7,.46,4.7))
    for j in range(11):
        y = .51+j*.26
        m.box((wood,'a24b2d')[j%2],(0,y,0),(5.43,.25,4.37))
    for i in (-1,1):
        for k in (-1,1):
            m.box(beam,(i*2.6,1.8,k*2.14),(.22,3.1,.22))
        # High pitched gable, carved bargeboards and heavy snow.
        for j in range(9):
            m.box(beam,(0,3.38+j*.24,i*2.1),(5.4-j*.6,.26,.24))
        for h,c,w,t in [(4.04,dark,4.31,.31),(4.28,snow,4.42,.27)]:
            m.box(c,(1.59*i,h,0),(w,t,5.55),-.68*i)
        m.box(trim,(1.59*i,4.01,2.8),(4.31,.13,.12),-.68*i)
        garland(m,l,(0,5.20,2.84),(3*i,2.82,2.84),.53,12)
        for j in range(9):
            x = i*(.3+j*.33)
            m.pillar(ice,x,2.77,5.41-abs(x)*.81-random.uniform(.1,.43),5.49-abs(x)*.81,.009,.063,5)
        for j in range(10):
            m.ball(snow,(3.19*i,2.98,j*.56-2.5),(.23,.14,.42),7,4)
        # Window sill, timber crossbars and shutters.
        for face in (-1,1):
            x,z = i*1.68,face*2.25
            m.box(dark,(x,1.81,z),(1.47,1.58,.15))
            l.box(glow,(x,1.81,z+.09*face),(1.19,1.34,.08))
            m.box(beam,(x,1.81,z+.15*face),(.08,1.39,.08))
            m.box(beam,(x,1.88,z+.15*face),(1.22,.075,.08))
            for k in (-1,1):
                m.box(pine,(x+.78*k,1.82,z+.07*face),(.23,1.49,.13))
                m.box(trim,(x,1.81+.77*k,z+.09*face),(1.58,.12,.28))
            m.box(snow,(x,1.15,z+.20*face),(1.52,.08,.22))
            # side windows
            m.box(beam,(i*2.72,1.84,face*1.0),(.14,1.55,1.4))
            l.box('ffb651',(i*2.8,1.84,face*1.0),(.06,1.31,1.18))
            m.box(beam,(i*2.85,1.84,face*1.0),(.08,.09,1.27))
            m.box(beam,(i*2.85,1.84,face*1.0),(.08,1.37,.09))
    m.box(dark,(0,1.38,2.3),(1.53,2.47,.2))
    m.box(pine,(0,1.33,2.45),(1.23,2.34,.13))
    m.ball(gold,(.44,1.25,2.55),.085)
    for j in range(16):
        t = j*tau/16
        m.ball((mint,pine)[j%2],(.33*cos(t),1.81+.33*sin(t),2.57),.13,7,4)
        if j%3==0:
            m.ball(red,(.32*cos(t),1.81+.32*sin(t),2.69),.062,6,4)
    m.star(gold,(0,1.43,2.72),.18)
    for j in range(3):
        m.box(wood,(0,.09+j*.115,3.15-j*.31),(2.18,.16,.42))
    m.rod(trim,(0,3.99,2.22),(0,3.99,2.32),.62,n=20)
    l.rod(glow,(0,3.99,2.32),(0,3.99,2.35),.47,n=20)
    m.box(beam,(0,3.99,2.39),(.07,1,.1))
    m.box(beam,(0,3.99,2.39),(1,.07,.1))
    m.box(beam,(1.7,5,-.87),(.64,2.25,.71))
    for j in range(5):
        m.box(wood,(1.7,5.35+.17*j,-.87),(.66,.15,.73))
    m.box(dark,(1.7,6.1,-.87),(.86,.23,.89))
    m.box(snow,(1.7,6.25,-.87),(.85,.11,.89))
    return m.mesh('Chalet'),l.mesh('WarmWindows',True)

def clock():
    m,l = Model(),Model()
    m.box(beam,(0,4,0),(3.8,8,3.8))
    for h,r in [(.4,4.8),(5,4.4),(8,4.6),(10.6,5.2)]:
        m.box(dark,(0,h,0),(r,.39,r))
        m.box(snow,(0,h+.24,0),(r,.14,r))
    m.box(wood,(0,9.28,0),(3.8,2.5,3.8))
    for i in (-1,1):
        for j in (-1,1):
            m.box(trim,(i*1.82,5,j*1.82),(.28,10,.28))
        for j in range(-1,2):
            l.box(glow,(j,6.52,1.93),(.48,1.58,.1))
        l.box(glow,(i*1.94,6.52,0),(.08,1.59,1.34))
    m.rod(gold,(0,9.27,1.9),(0,9.27,2.02),1.11,n=32)
    l.rod('fff3cc',(0,9.27,2.02),(0,9.27,2.06),.96,n=32)
    for i in range(12):
        a = i*tau/12
        m.box(iron,(sin(a)*.81,9.27+cos(a)*.81,2.12),(.07,.16,.05),-a)
    for x,y in [(-.41,9.54),(.51,9.70)]:
        m.rod(iron,(0,9.27,2.15),(x,y,2.15),.064,n=5)
    for h,r,h2,r2 in [(10.82,2.81,12.66,1.18),(12.78,1.45,15.6,.05)]:
        m.pillar(pine,0,0,h,h2,r,r2,8)
        m.pillar(snow,0,0,h+.22,h2+.12,r*.96,r2,8)
    m.pillar(gold,0,0,15.61,16.55,.073)
    l.star(glow,(0,16.6,0),.67)
    return m.mesh('ClockTower'), l.mesh('ClockFace',True)


def gate():
    m,l = Model(),Model()
    for s in (-1,1):
        x = 1.21*s
        m.pillar(pine,x,0,0,2.54,.17,.135)
        for y,h,r,c in [(0,.33,.30,iron),(.33,.16,.24,gold),(.51,.15,.20,beam),
                        (2.25,.16,.21,gold),(2.41,.21,.25,pine),(2.62,.08,.26,snow)]:
            m.pillar(c,x,0,y,y+h,r,n=8)
        for j in range(5):
            m.pillar(red,x,0,.62+j*.33,.76+j*.33,.17-j*.006)
        for j in range(6):
            a = j*pi/12
            m.ball(pine,(s*1.24*cos(a),2.5+1.05*sin(a),0),.23,7,4)
            m.ball(snow,(s*1.23*cos(a),2.6+1.1*sin(a),0),(.24,.19,.19),7,4)
            l.ball(glow,(s*1.19*cos(a),2.43+1.01*sin(a),.21),.073,7,4)
        m.ball(red,(s*.18,3.56,.27),(.20,.14,.11))
        m.box(red,(s*.17,3.36,.28),(.14,.36,.06),s*.34)
    for z in (-.11,.11):
        m.chain(gold,[(1.07*cos(i*pi/16),2.44+.93*sin(i*pi/16),z) for i in range(17)],.048)
    l.star('ffe4a2',(0,3.58,.41),.27)
    return m.mesh('Gateway'),l.mesh('ArchLights',True)

def lamp():
    m,l = Model(),Model()
    for y,h,r,t,c in [(0,.25,.24,.18,iron),(.24,.38,.16,.1,iron),(.6,.09,.135,.135,gold),
                       (.69,1.45,.075,.06,iron),(2.08,.09,.14,.14,gold),(2.17,.13,.13,.28,iron),
                       (2.81,.25,.36,.09,iron),(2.88,.22,.33,.065,snow)]:
        m.pillar(c,0,0,y,y+h,r,t,8)
    l.pillar('ffda74',0,0,2.30,2.81,.185,.237,8)
    for i in range(4):
        a = pi/4+i*pi/2
        m.rod(iron,(.2*sin(a),2.25,.2*cos(a)),(.25*sin(a),2.82,.25*cos(a)),.021)
    m.ball(gold,(0,3.13,0),.081)
    m.ball(pine,(0,1.86,0),(.24,.18,.24),8,4)
    m.ball(red,(0,1.87,.225),.098)
    return m.mesh('Lantern'),l.mesh('Flame',True)

def fir():
    m = Model()
    m.pillar(beam,0,0,-.45,2,.21,.11,7)
    for i,(y,r,h) in enumerate([(.66,1.56,2.27),(1.55,1.39,2.39),(2.56,1.12,2.42),(3.58,.83,2.18),(4.54,.53,1.77)]):
        # Each tier has a scalloped, irregular snow lip over dark boughs.
        n = 16
        for dy,rad,c in [(0,1,pine if i%2 else '145056'),(.22,.94,snow)]:
            pts = [(0,y+h+dy,0),(0,y+.24+dy,0)]
            for j in range(n):
                a = tau*j/n+i
                d = r*rad*(1 if j%2 else .68)
                pts.append((d*cos(a),y+dy+(.0 if j%2 else .21)+random.random()*.12,d*sin(a)))
            m.add(pts,[(k,2+(j+1-k)%n,2+(j+k)%n) for k in (0,1) for j in range(n)],c)
    return m.mesh('Spruce')

def peaks():
    m = Model()
    for j in range(28):
        t = j*tau/28
        d = random.uniform(78,96)
        x,z = d*sin(t),d*cos(t)
        y = random.uniform(11,26)
        r = random.uniform(13,22)
        pts = [(x,y,z)]
        for i in range(12):
            a = i*tau/12
            h = random.uniform(.44,.87)
            pts += [(x+(1-h)*r*cos(a),y*h,z+(1-h)*r*sin(a)),(x+r*cos(a),-2,z+r*sin(a))]
        for i in range(12):
            u,v = i*2+1,((i+1)%12)*2+1
            m.add([pts[0],pts[v],pts[u]],[(0,1,2)],random.choice([snow,ice,'b8ceea']))
            m.add([pts[u],pts[v],pts[v+1],pts[u+1]],[(0,1,2),(0,2,3)],random.choice(['324474','3a5686','425c8c']))
    return m.mesh('Peaks')

def parcel(c,ribbon):
    m = Model()
    m.box(c,(0,.31,0),(.71,.62,.68))
    m.box(c,(0,.605,0),(.75,.14,.72))
    m.box(ribbon,(0,.35,0),(.12,.69,.73))
    m.box(ribbon,(0,.35,0),(.76,.69,.11))
    for s in (-1,1):
        m.chain(ribbon,[(0,.69,0),(s*.13,.84,0),(s*.23,.82,0),(s*.22,.73,0),(0,.69,0)],.033)
    return m.mesh('Parcel')

def bench():
    m = Model()
    for i in (-1,1):
        m.box(iron,(i*.82,.29,0),(.11,.58,.59))
        m.box(iron,(i*.82,.77,-.32),(.11,.92,.09))
    for j in range(3):
        m.box(wood,(0,.58,-.25+j*.24),(2.25,.11,.21))
        m.box(wood,(0,.79+j*.18,-.29),(2.25,.15,.12))
    m.box(snow,(0,1.27,-.29),(2.27,.11,.16))
    m.ball(snow,(.66,.64,-.075),(.49,.11,.28),9,4)
    return m.mesh('Bench')

def traveller():
    root = place(actors,None,(plan['spawn'][0],0,plan['spawn'][1]),name='Traveller')
    def part(m,name,pos,parent=root):
        return place(actors,m.mesh(name),pos,parent=parent)
    # A fitted parka with piping, buttons, shoulder straps and a saddlebag.
    m = Model()
    coat = 'b51d39'
    m.ball(coat,(0,.58,0),(.361,.375,.319),24,14)
    m.pillar(red,0,0,.31,.53,.363,.355,24)
    m.pillar('ffedd3',0,0,.302,.373,.372,.37,24)
    m.box('791c32',(0,.53,.327),(.048,.36,.044))
    for j in range(3):
        m.ball(gold,(0,.438+j*.115,.355),.033)
    for s in (-1,1):
        m.rod(beam,(s*.174,.85,-.16),(s*.176,.47,-.289),.041)
    m.ball('79342b',(0,.576,-.298),(.26,.245,.117),16,8)
    m.box('a54725',(0,.58,-.31),(.414,.30,.164))
    m.ball('c5652b',(0,.666,-.373),(.25,.095,.076),14,8)
    m.box(gold,(0,.594,-.444),(.076,.075,.027))
    m.star(gold,(0,.494,-.411),.050)
    body = part(m,'Parka',(0,0,0))
    m = Model()
    m.ball('18645e',(0,0,0),(.394,.133,.366),24,10)
    m.ball(mint,(0,.063,0),(.393,.109,.368),24,10)
    m.ball(gold,(-.269,-.008,.273),.063)
    part(m,'Collar',(0,.854,0),body)
    m = Model()
    m.box(mint,(0,-.215,0),(.141,.46,.075))
    for j in range(2):
        m.box('ffeabc',(0,-.35-.056*j,0),(.144,.029,.08))
    for j in range(5):
        m.box(gold,(-.06+j*.03,-.47,0),(.017,.063,.045))
    part(m,'Scarf',(.302,.878,-.206),body)
    m = Model()
    m.ball('fffbf4',(0,.26,0),(.437,.397,.423),32,20)
    m.rod('f77528',(0,.247,.413),(0,.228,.615),.064,.011,14,True)
    for i in (-1,1):
        m.ball('ff9891',(i*.257,.21,.338),(.079,.045,.03),12,6)
        m.rod(beam,(i*.139,.419,.35),(i*.211,.406,.34),.014)
    m.chain('602338',[(.11*sin(t),.182-.044*cos(t),.41-.013*abs(sin(t))) for t in (-1.14,-.68,0,.68,1.14)],.011)
    # Ribbed alpine hat, diamond pattern and a fluffy pompom.
    m.ball(red,(0,.535,0),(.439,.383,.425),24,14)
    m.ball('ffeacc',(0,.498,0),(.475,.126,.459),24,10)
    for j in range(32):
        a = tau*j/32
        m.ball('fff3e0',(.437*sin(a),.498,.423*cos(a)),(.044,.086,.044),7,6)
    for j in range(16):
        a = tau*j/16
        m.star(gold if j%2 else snow,(.397*sin(a),.679,.385*cos(a)),.057,4)
        m.ball('fff1d6',(.394*sin(a),.68,.382*cos(a)),.036,7,5)
    head = part(m,'Head',(0,.915,0),body)
    m = Model()
    for s in (-1,1):
        m.ball('221a31',(s*.161,0,0),(.048,.066,.038),14,9)
        m.ball(snow,(s*.161-.011,.026,.035),.016,8,6)
    part(m,'Eyes',(0,.294,.391),head)
    m = Model()
    m.ball('fff6df',(0,.102,0),.139,14,9)
    for j in range(9):
        m.ball('fff6df',(.104*cos(j*tau/9),.11,.104*sin(j*tau/9)),.055,8,5)
    part(m,'Pom',(0,.862,0),head)
    for side,s in [('L',1),('R',-1)]:
        m = Model()
        m.ball(coat,(0,-.126,0),(.119,.206,.121),14,9)
        m.pillar('ffebcf',0,0,-.308,-.225,.12,.123,14)
        m.ball(pine,(0,-.365,0),(.112,.135,.106),14,9)
        m.ball(mint,(-s*.064,-.349,.075),(.06,.085,.069))
        part(m,'Arm'+side,(s*.308,.793,0),body)
        m = Model()
        m.pillar(iron,0,0,-.27,.015,.108,.11,14)
        m.pillar(trim,0,0,-.167,-.10,.124,.122,14)
        m.ball(beam,(0,-.257,.043),(.137,.112,.197),16,8)
        m.ball(dark,(0,-.32,.04),(.142,.048,.205),16,6)
        part(m,'Foot'+side,(s*.165,.374,0),body)


def arrange():
    house,tower,arch,post = chalet(),clock(),gate(),lamp()
    tree,seat = fir(),bench()
    place(woods,peaks())
    landmarks.build((Model,place,garland),plan,group('06 Crossings and gathering places'))
    for x,z,a,s in plan['homes']:
        for mesh in house:
            place(town,mesh,(x,0,z),a,s)
    x,z,a,s=plan['tower']
    y=plan['terrace']['steps']*plan['terrace']['rise']
    for mesh in tower:
        place(town,mesh,(x,y,z),a,s)
    for a,*_ in plan['gates']:
        r=plan['gateRadius']
        for mesh in arch:
            place(park,mesh,(r*sin(a),0,r*cos(a)),pi+a)
    for x,z in plan['lamps']:
        for mesh in post:
            place(park,mesh,(x,0,z),pi,.87)
    for x,z,a in plan['benches']:
        place(park,seat,(x,0,z),a)
    gifts = [parcel(red,gold),parcel(mint,'fff2b3'),parcel('395697',glow)]
    for a in [-1.1,1.28,2.79,-2.28]:
        for j in range(4):
            t = a+(j-1.5)*.20
            r = random.uniform(2.57,3.04)
            place(park,gifts[j%3],(sin(t)*r,0,cos(t)*r),a+j*.27,random.uniform(.59,1.14))
    # Low banks and clusters of firs follow the shore and frame the square.
    bank = Model()
    bank.ball(ice,(0,.045,0),(1,.27,.76),9,5,False)
    bank.ball(snow,(-.14,.13,.09),(.91,.25,.67),9,5)
    bank = bank.mesh('Drift')
    lake=plan['lake']
    def on_road(x,z,extra):
        for width,points in plan['roads']:
            for (a,b),(c,d) in zip(points,points[1:]):
                u,v=c-a,d-b
                t=max(0,min(1,((x-a)*u+(z-b)*v)/(u*u+v*v)))
                if hypot(x-a-u*t,z-b-v*t)<width/2+extra:
                    return True
        return False
    for j in range(52):
        a=j*tau/52
        x,z=lake['x']+10.13*sin(a),lake['z']+10.13*cos(a)
        if abs(x-lake['x'])>3.1 and not on_road(x,z,.86):
            place(woods,bank,(x,0,z),a,random.uniform(.63,1.27))
    for x,z,s in [(-5.9,-4.6,.94),(6,-4.6,.92),(-10,-2.5,.85),(11,-9,.79),(-4,-16,1.04),(4.5,-16,.9),
                  (-5,11,.87),(5,11,.93),(-15,-17,.91),(-18,-9,.86),(15,1.4,.83),(-5,17,1.08),(5,17,1.07)]:
        place(woods,tree,(x,0,z),x,s)
    for j in range(490):
        a=random.uniform(0,tau)
        r=random.uniform(12,62)
        x,z=sin(a)*r,cos(a)*r
        s=random.uniform(.59,1.38)
        if on_road(x,z,s*1.53) or any(hypot(x-u,z-v)<d+s for u,v,d in plan['clearings']):
            continue
        if any(hypot(x-u,z-v)<4.62*k+s for u,v,_,k in plan['homes']):
            continue
        if any(hypot(x-u,z-v)<1.8 for u,v,*_ in plan['lamps']+plan['signs']+plan['benches']):
            continue
        place(woods,tree,(x,-.14,z),a,s)
        if j%2:
            place(woods,bank,(x+.55,0,z+.45),a,random.uniform(.85,1.51))
    traveller()

arrange()
scene.world = bpy.data.worlds.new('Polar twilight')
scene.world.color = (.045,.085,.16)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.shading.color_type = 'VERTEX'
            view.shading.show_cavity = True
            view.region_3d.view_distance = 35
            view.region_3d.view_rotation = (V((0,0,2))-V((12,-26,15))).to_track_quat('-Z','Y')
bpy.ops.export_scene.gltf(filepath=str(ROOT/'assets'/'winter.glb'),export_format='GLB',
    export_animations=False, export_texcoords=False, export_vertex_color='MATERIAL',
    export_normals=True, export_yup=True, export_cameras=False, export_lights=False)

# Viewport counterparts to the animated point cloud, surface shader and
# interactive rig. Keep them out of the web export to avoid double rendering.
preview = group('05 Layout preview - browser effects')
ground = Model()
ground.box('92add9',(0,-.18,0),(170,.33,170))
ground.pillar('3984b2',plan['lake']['x'],plan['lake']['z'],-.05,.025,plan['lake']['radius'],n=80)
for r in [3.41,5.8,7.7,9.65,11.13]:
    ground.chain(gold,[(r*sin(t*tau/100),.018,r*cos(t*tau/100)) for t in range(101)],.027)
for r in [6.75,10.38]:
    ground.chain('6481a6',[(r*sin(t*tau/100),-.49,r*cos(t*tau/100)) for t in range(101)],.78,8)
place(preview,ground.mesh('FrostAndInlays'))
pine_tree = Model()
pine_tree.pillar(beam,0,0,0,2,.29)
for i in range(6):
    pine_tree.pillar(pine,0,0,.66+i,2.87+.89*i,2.35-.36*i,.02,24)
place(preview,pine_tree.mesh('CenterTree'))
fairy = Model()
fairy.star(glow,(0,7.57,0),.63)
strand = []
for j in range(151):
    t = j/150
    a,r = tau*t*5.4,2.45*(1-t)+.1
    point = (r*cos(a),.8+t*6.21,r*sin(a))
    strand.append(point)
    fairy.ball((glow,'ff964c',snow)[j%3],point,.068,7,4)
fairy.chain(gold,strand,.022)
place(preview,fairy.mesh('FairyLights',True))
scene.frame_start,scene.frame_end = 1,90
for frame,angle in [(1,.26),(13,2.11),(19,2.55),(25,2.05),(31,2.48),(37,2.08),(43,2.53),(50,2.06),(64,.25),(90,.26)]:
    for name,axis,value in [('ArmR',1,angle),('ArmL',1,-.26),('Head',1,.066*angle),('Scarf',0,.4)]:
        ob = bpy.data.objects[name]
        ob.rotation_euler[axis] = value
        ob.keyframe_insert('rotation_euler',index=axis,frame=frame)
scene.frame_set(19)

def aimed(name,kind,start,end):
    data = bpy.data.cameras.new(name) if kind == 'CAMERA' else bpy.data.lights.new(name,kind)
    obj = place(preview,data,start)
    obj.rotation_euler = (V(coords(end))-obj.location).to_track_quat('-Z','Y').to_euler()
    return obj

scene.camera = aimed('Plaza view','CAMERA',(0,2.26,13.92),(0,1.36,4.92))
scene.camera.data.lens = 17
scene.render.resolution_x = 1440
scene.render.resolution_y = 900
sun = aimed('Blue hour','SUN',(-6,12,-7),(0,0,0))
sun.data.energy, sun.data.color, sun.data.angle = 2,(.52,.75,1),.24
fill = aimed('Softbox','AREA',(2,8,14),(0,1,8))
fill.data.energy,fill.data.size = 1400,9
for i,(x,y,z) in enumerate([(0,3,1),(-10,3,-4),(11,3,-2)]):
    obj = aimed('Candle'+str(i),'POINT',(x,y,z),(0,0,0))
    obj.data.energy,obj.data.color,obj.data.shadow_soft_size = 820,(1,.5,.15),2
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art'/'winter.blend'),compress=True)
