"""Architecture for the lobby. Geometry helpers and palettes live in winter.py."""
from math import sin, cos, tau, pi
from random import uniform

def build(api, plan, col):
    Model, place, strand = api
    pine, beam, wood, bronze, iron = '155055','583336','a95837','eaab53','26354e'
    red, snow, glass, stone, slate = 'bd2746','effaff','ffde82','879fc0','486286'
    def put(m, name, p=(0,0,0), a=0, lit=False):
        return place(col,m.mesh(name,lit),p,a)

    def fence(m,l,p,q,n,h=.95,festive=False):
        x,y,z=p
        u,v,w=q
        for j in range(n+1):
            t=j/n
            X,Y,Z=x+(u-x)*t,y+(v-y)*t,z+(w-z)*t
            m.box(beam,(X,Y+.46*h,Z),(.18,h+.12,.18))
            m.box(bronze,(X,Y+h,Z),(.24,.09,.24))
            m.box(snow,(X,Y+h+.085,Z),(.24,.09,.24))
            if festive and j%2==0:
                l.pillar(glass,X,Z,Y+h+.1,Y+h+.44,.12,.14,6)
                m.pillar(iron,X,Z,Y+h+.44,Y+h+.59,.21,.01,6)
        for dy,r,c in [(.38,.054,wood),(.86,.086,beam),(.93,.037,snow)]:
            m.rod(c,(x,y+dy*h,z),(u,v+dy*h,w),r,n=8)

    def stair(m,l,x,z,w,n,rise,tread,d,c):
        for j in range(n):
            y=(j+1)*rise
            Z=z+d*(j+.5)*tread
            m.box(c,(x,(y-.045)*.5,Z),(w,y-.045,tread))
            m.box(wood if c==beam else stone,(x,y-.023,Z),(w+.05,.046,tread))
            m.box(bronze,(x,y-.033,Z-d*(tread*.5-.02)),(w+.07,.052,.058))
            for s in [-1,1]:
                l.box(glass,(x+s*(w*.5-.31),y-.086,Z-d*(tread*.5+.01)),(.22,.052,.048))
        for s in [-1,1]:
            X=x+s*(w*.5-.06)
            fence(m,l,(X,.04,z),(X,n*rise,z+d*n*tread),n//3)
    b=plan['bridge']
    x,z0,z1,w=b['x'],b['south'],b['north'],b['width']
    h=b['steps']*b['rise']
    n=b['steps']*b['tread']
    m,l=Model(),Model()
    for z,d in [(z0,-1),(z1,1)]:
        stair(m,l,x,z,w,b['steps'],b['rise'],b['tread'],d,beam)
    mid=(z0+z1)*.5
    span=z0-z1-2*n
    count=round(span/.32)
    m.box(beam,(x,h-.21,mid),(w,.24,span))
    for j in range(count):
        Z=z0-n-(j+.5)*span/count
        m.box(('b66d40','99603e','b27449','8b4f36')[j%4],(x,h-.045,Z),(w,.09,span/count-.009))
        for s in [-1,1]:
            m.pillar(iron,x+s*1.62,Z,h,h+.006,.026,n=5)
    for s in [-1,1]:
        X=x+s*(w*.5-.06)
        fence(m,l,(X,h,z0-n),(X,h,z1+n),10,festive=True)
        for j in range(6):
            Z=z0-n-j*span/5
            m.pillar(beam,X,Z,-.12,h-.18,.17,n=8)
            m.pillar(bronze,X,Z,.09,.21,.18,n=8)
            if j:
                m.rod(wood,(X,.06,Z),(X,h-.23,Z+span/5),.085,n=6)
        for j in [0,1,2]:
            Z=mid+(j-1)*6.4
            m.pillar(beam,X,Z,h,h+3.55,.113,n=8)
            m.pillar(snow,X,Z,h+3.55,h+3.68,.16,n=8)
            if s==1:
                strand(m,l,(x-1.94,h+3.38,Z),(x+1.94,h+3.38,Z),.54,12)
                l.star(glass,(x,h+2.57,Z),.19)
    put(m,'LakeBridge')
    put(l,'BridgeGarlands',lit=True)

    t=plan['terrace']
    x,z0,z1,w=t['x'],t['south'],t['north'],t['width']
    H=t['steps']*t['rise']
    m,l=Model(),Model()
    mid=(z0+z1)/2
    m.box(slate,(x,H/2-.06,mid),(w,H-.12,z0-z1))
    m.box(stone,(x,H-.06,mid),(w+.1,.12,z0-z1+.1))
    for i in range(5):
        for j in range(10):
            X=x-w*.5+(j+.5)*w/10
            m.box(('6982a4','62789a')[(i+j)%2],(X,.19+i*.387,z0+.05),(w/10-.024,.366,.12))
    for s in [-1,1]:
        X=x+s*(w*.5-.08)
        fence(m,l,(X,H,z0),(X,H,z1),6,festive=True)
        fence(m,l,(X,H,z0),(x+s*t['stairWidth']/2,H,z0),2)
        for j in range(4):
            Z=z0-.5-j*3
            m.box(stone,(X,H/2,Z),(.48,H,.57))
            m.box(bronze,(X,H-.24,Z),(.52,.1,.68))
    for r in [1.5,1.62]:
        m.chain(bronze,[(3+r*cos(j*tau/30),H+.009,-25.5+r*sin(j*tau/30)) for j in range(31)],.024,5)
    fence(m,l,(x-w*.5,H,z1),(x+w*.5,H,z1),8,festive=True)
    stair(m,l,x,z0+t['steps']*t['tread'],t['stairWidth'],t['steps'],t['rise'],t['tread'],-1,slate)
    put(m,'Observatory')
    put(l,'ObservatoryLights',lit=True)

    features={key:(u,v) for key,title,u,v,*_ in plan['features']}
    # Brass refractor and its survey tripod.
    m=Model()
    for j in range(3):
        a=j*tau/3
        m.rod(wood,(.61*sin(a),0,.61*cos(a)),(0,1.23,0),.055,.094)
    m.ball(bronze,(0,1.25,0),.155)
    m.pillar(iron,0,0,1.26,1.55,.082)
    def axis(v): return (.7*v,1.53+.45*v,-.71*v)
    for a,b,r,c in [(-.68,-.3,.068,iron),(-.37,.46,.165,bronze),(.12,.57,.19,pine),
                    (.57,.89,.21,bronze),(.87,1.08,.235,iron),(1.08,1.12,.244,bronze),(1.12,1.14,.201,'78dded')]:
        m.rod(c,axis(a),axis(b),r,n=16)
    x,z=features['scope']
    put(m,'Telescope',(x,H,z))

    # The six-sided belvedere leaves a wide opening facing the bridge.
    x,z=features['bell']
    m,l=Model(),Model()
    for i in range(6):
        a=(i+.5)*tau/6
        X,Z=2.57*sin(a),2.57*cos(a)
        m.pillar(beam,X,Z,0,3.32,.126,n=8)
        m.pillar(stone,X,Z,0,.44,.24,n=8)
        m.pillar(bronze,X,Z,2.92,3.22,.19,n=8)
        if i!=5:
            fence(m,l,(X,0,Z),(2.57*sin(a+tau/6),0,2.57*cos(a+tau/6)),2,.81)
        strand(m,l,(X,3.25,Z),(2.57*sin(a+tau/6),3.25,2.57*cos(a+tau/6)),.41,7)
    for h,r,H2,r2,c in [(3.25,3.34,3.5,3.16,pine),(3.5,3.26,5.14,.23,snow),(5.05,.32,5.44,.06,bronze)]:
        m.pillar(c,0,0,h,H2,r,r2,12)
    m.pillar(beam,0,0,2.72,3.45,.06)
    l.star(glass,(0,5.52,0),.37)
    put(m,'ChimePavilion',(x,0,z))
    put(l,'PavilionLights',(x,0,z),lit=True)
    m=Model()
    m.pillar(bronze,0,0,-.8,0,.35,.135,16)
    m.pillar('ffca54',0,0,-.88,-.7,.46,.30,16)
    m.ball(iron,(0,-.96,0),.12)
    m.rod(red,(0,-1,0),(0,-1.63,0),.024)
    m.ball(red,(0,-1.61,0),.079)
    put(m,'Bell',(x,2.86,z))

    for j,(x,z,a) in enumerate(plan['stalls']):
        m,l=Model(),Model()
        color=(pine,red,'34578b','a24226')[j]
        m.box(wood,(0,.48,0),(3.48,.96,1.64))
        m.box(beam,(0,1,0),(3.73,.14,1.78))
        for s in [-1,1]:
            m.pillar(beam,1.64*s,0,0,2.78,.086)
        for k in range(11):
            X=(k-5)*.36
            c=color if k%2==0 else 'ffe8bb'
            m.box(c,(X,2.69,0),(.36,.19,2.38))
            m.box(c,(X,2.57,1.14),(.36,.3,.13))
            m.ball(c,(X,2.45,1.14),(.18,.114,.071),8,4)
            m.box(beam,(X*.85,.56,.83),(.055,.89,.07))
        m.box(snow,(0,2.83,0),(3.96,.124,2.3))
        strand(m,l,(-1.65,2.53,1.24),(1.65,2.53,1.24),.36,9)
        for k in range(5):
            X=(k-2)*.53
            if j==1:
                m.pillar('ffebc7',X,.33,1.07,1.37,.11,.144)
                m.pillar(beam,X,.33,1.37,1.38,.114)
                m.ball(snow,(X,1.39,.33),(.085,.043,.075))
                m.ball('ffebc7',(X+.13,1.24,.33),(.092,.087,.04))
            elif j==2:
                m.pillar(pine,X,.34,1.08,1.57,.21,.017)
                m.star(bronze,(X,1.62,.34),.073)
            else:
                m.box((red,pine)[k%2],(X,1.23,.25),(.39,.36,.41))
                m.box(bronze,(X,1.23,.25),(.06,.38,.43))
        put(m,'Market',(x,0,z),a)
        put(l,'CanopyLight',(x,0,z),a,True)

    x,z=features['mail']
    m=Model()
    m.pillar(iron,0,0,0,1.32,.106)
    m.pillar(bronze,0,0,0,.22,.23,.16)
    m.box(red,(0,1.27,0),(1.12,.76,.65))
    m.box(snow,(0,1.7,0),(1.22,.13,.72))
    m.box(iron,(0,1.41,.339),(.78,.088,.04))
    m.box('fff1d8',(0,1.14,.35),(.44,.25,.03))
    m.chain(red,[(-.21,1.23,.38),(0,1.11,.38),(.21,1.23,.38)],.016)
    put(m,'Mailbox',(x,0,z),-1.57)
    x,z=features['fire']
    m=Model()
    for i in range(11):
        a=i*tau/11
        m.ball(stone,(.86*sin(a),.127,.86*cos(a)),(.294,.226,.278),7,4,False)
    for i in range(6):
        a=i*pi/3
        m.rod(beam,(.61*sin(a),.1,.61*cos(a)),(-.25*sin(a),.64,-.25*cos(a)),.115)
    put(m,'Fireplace',(x,0,z))
    m=Model()
    for j in range(7):
        a=j*tau/7
        m.pillar('ff8b2f' if j%2 else 'ffdc69',.26*sin(a),.26*cos(a),.29,uniform(.76,1.28),.2,.004,6)
    put(m,'Embers',(x,0,z),lit=True)

    m=Model()
    m.pillar(beam,0,0,0,2.36,.085)
    m.pillar(snow,0,0,2.31,2.43,.135)
    for s,y,c in [(-1,1.49,pine),(1,2,wood)]:
        m.box(c,(s*.19,y,0),(1.33,.34,.17))
        for k in [-1,1]:
            m.box(bronze,(s*.55,y+k*.054,.107),(.28,.054,.041),-.47*k*s)
        m.box(snow,(s*.19,y+.19,0),(1.35,.067,.2))
    sign=m.mesh('Signpost')
    for x,z,a in plan['signs']:
        place(col,sign,(x,0,z),a)


    # Staggered flagstones, edging, and a fine brass line on primary streets.
    # All surfaces are merged in Blender. Intersections have distinct heights.
    m=Model()
    for i,(width,points) in enumerate(plan['roads']):
        h=.006+i*.001
        for x,z in points:
            m.pillar('607687',x,z,-.06,h-.0005,width*.5,n=12)
        for (x,z),(u,v) in zip(points,points[1:]):
            length=((u-x)**2+(v-z)**2)**.5
            a,b=(u-x)/length,(v-z)/length
            def tile(t0,t1,l,r,y,c):
                verts=[(x+a*t-b*f,y,z+b*t+a*f) for t,f in [(t0,l),(t0,r),(t1,r),(t1,l)]]
                m.add(verts,[(0,1,2,3)],c)
            w=width*.5
            tile(0,length,-w,w,h,'445974')
            for s in [-1,1]:
                edge=s*(w-.1)
                tile(0,length,edge-.1,edge+.1,h+.001,'90a6b5')
                if width>=3:
                    tile(0,length,edge-.025,edge+.025,h+.002,bronze)
            rows=round(length/.68)
            cols=4 if width>=3 else 3
            for j in range(rows):
                for k in range(cols):
                    left=.2-w+(width-.4)*k/cols
                    c=(('a28773','917f74','98857a','a08c7d') if width>=3 else
                       ('7489a3','8091aa','758ca0','8194ad'))[(j*5+k*7+j*k)%4]
                    tile((j+.015)*length/rows,(j+.985)*length/rows,left+.014,left+(width-.4)/cols-.014,h+.0015,c)
    put(m,'Streets')
