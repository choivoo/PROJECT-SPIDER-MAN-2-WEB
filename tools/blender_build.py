"""Blender (bpy): rebuilds the cube models for beauty renders and sculpts the Last Bell mesh used by the finale.
   python3 tools/blender_build.py <spec.json>"""
import bpy, sys, os, json, math, random
from mathutils import Vector, Euler, Matrix, noise
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); spec=json.load(open(sys.argv[1]))
MESH=f'{R}/java/src/main/resources/assets/bellwarden/meshes'; os.makedirs(MESH,exist_ok=True)
def clear(): bpy.ops.wm.read_factory_settings(use_empty=True)
def conv(p): return Vector((-p[0],p[2],p[1]))/16     # Blockbench -> Blender (Z up, camera sits at -Y)
def mat_tex(path):
    m=bpy.data.materials.new('atlas'); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; b=n['Principled BSDF']
    t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(path); t.interpolation='Closest'; b.inputs['Roughness'].default_value=.5
    l.new(t.outputs[0],b.inputs['Base Color']); return m
def mat_glow():
    m=bpy.data.materials.new('glow'); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Emission Color'].default_value=(1,.55,.15,1); b.inputs['Emission Strength'].default_value=6; b.inputs['Base Color'].default_value=(1,.7,.3,1); return m
def cubes(m, pose={}):
    A,G=mat_tex(m['png']),mat_glow(); T=m['tex']; B={b['name']:b for b in m['bones']}
    def rot(p,b):
        while b:
            r=[a+c for a,c in zip(b['rot'],pose.get(b['name'],(0,0,0)))]
            o=Vector(b['pivot']); p=Euler([math.radians(a) for a in r]).to_matrix()@(Vector(p)-o)+o; b=B.get(b['parent'])
        return p
    for b in m['bones']:
        for cu in b['cubes']:
            i=cu.get('inflate',0); a=[x-i for x in cu['frm']]; z=[x+s+i for x,s in zip(cu['frm'],cu['size'])]
            u,v=cu['uv']; w,h,d=cu['size']; X0,Y0,Z0=a; X1,Y1,Z1=z
            # corners ordered TL,TR,BR,BL as seen from outside
            F=[((X1,Y1,Z0),(X0,Y1,Z0),(X0,Y0,Z0),(X1,Y0,Z0),(u+d,v+d,w,h)),((X0,Y1,Z1),(X1,Y1,Z1),(X1,Y0,Z1),(X0,Y0,Z1),(u+2*d+w,v+d,w,h)),
               ((X1,Y1,Z1),(X1,Y1,Z0),(X1,Y0,Z0),(X1,Y0,Z1),(u,v+d,d,h)),((X0,Y1,Z0),(X0,Y1,Z1),(X0,Y0,Z1),(X0,Y0,Z0),(u+d+w,v+d,d,h)),
               ((X1,Y1,Z1),(X0,Y1,Z1),(X0,Y1,Z0),(X1,Y1,Z0),(u+d,v,w,d)),((X1,Y0,Z0),(X0,Y0,Z0),(X0,Y0,Z1),(X1,Y0,Z1),(u+d+w,v,w,d))]
            vs=[];fs=[];uv=[]
            for *q,(U,V,W,H) in F:
                k=len(vs); vs+=[conv(rot(p,b)) for p in q]; fs.append((k,k+1,k+2,k+3)); uv+=[(U/T,1-V/T),((U+W)/T,1-V/T),((U+W)/T,1-(V+H)/T),(U/T,1-(V+H)/T)]
            me=bpy.data.meshes.new(b['name']); me.from_pydata(vs,[],fs); L=me.uv_layers.new()
            for k,t in enumerate(uv): L.data[k].uv=t
            ob=bpy.data.objects.new(b['name'],me); bpy.context.collection.objects.link(ob); me.materials.append(G if cu['mat']=='glow' else A)
def stage(h, dist, cam_z, res=(900,1100), az=-28):
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=48; s.cycles.use_denoising=False; s.cycles.device='CPU'; s.render.resolution_x,s.render.resolution_y=res
    s.view_settings.view_transform='AgX'
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.05,.045,.12,1)
    def light(loc,e,col,size):
        d=bpy.data.lights.new('l','AREA'); d.energy=e; d.color=col; d.size=size; o=bpy.data.objects.new('l',d); o.location=loc
        o.rotation_euler=(Vector((0,0,h*.5))-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.collection.objects.link(o)
    k=h*h; light((-2*h,-2*h,2.2*h),110*k,(1,.86,.66),h); light((2.2*h,-1*h,1.2*h),45*k,(.5,.5,1),h); light((.5*h,2.4*h,1.8*h),130*k,(.7,.6,1),h)
    bpy.ops.mesh.primitive_plane_add(size=h*40); fm=bpy.data.materials.new('f'); fm.use_nodes=True; fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.045,.04,.09,1); bpy.context.object.data.materials.append(fm)
    c=bpy.data.cameras.new('c'); c.lens=60; o=bpy.data.objects.new('c',c); a=math.radians(az); o.location=(math.sin(a)*dist,-math.cos(a)*dist,cam_z)
    o.rotation_euler=(Vector((0,0,h*.5))-o.location).to_track_quat('-Z','Y').to_euler(); bpy.context.collection.objects.link(o); s.camera=o
def shot(name): bpy.context.scene.render.filepath=f'{R}/art/preview/{name}.png'; bpy.ops.render.render(write_still=True)
POSE={'bellwarden':{'right_arm':(80,-12,0),'left_arm':(-14,0,-9),'right_leg':(8,0,0),'left_leg':(-10,0,0),'head':(4,12,0)},
      'carillon':{'right_hammer':(35,0,0),'left_hammer':(-18,0,0),'bell':(9,0,0),'leg_fr':(14,0,0),'leg_bl':(14,0,0)}}
for m in spec:
    clear(); cubes(m,POSE[m['name']]); H=m['height']/16; stage(H,H*2.9,H*.85); 
    bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=f"{R}/art/blender/{m['name']}.blend",compress=True); shot(m['name'])
# ---- The Last Bell: lathe + relief + a jagged crack, vertex colours baked, exported as a tiny quad list
clear(); random.seed(7); N=48
prof=[(0,1.0),(.10,1.0),(.20,.985),(.30,.95),(.355,.90),(.375,.84),(.385,.80),(.41,.79),(.41,.765),(.39,.755),(.40,.62),(.425,.48),(.45,.40),(.475,.39),(.475,.36),(.46,.35),(.49,.25),(.54,.15),(.59,.085),(.625,.05),(.64,.02),(.625,0),(.57,0),(.53,.06),(.44,.25),(.37,.55),(.33,.80),(0,.90)]
crack=lambda y: .35+.22*noise.noise(Vector((y*7,1.3,0)))+.06*noise.noise(Vector((y*31,5,0)))
V=[];Q=[]
def add(pts,cols,e):
    k=len(V); V.extend([[*p,*c,e] for p,c in zip(pts,cols)]); Q.append((k,k+1,k+2,k+3))
def lit(p,n,base,k):
    f=.5+.5*max(0,n.dot(Vector((-.45,.6,-.66)).normalized())); f*=.72+.28*noise.noise(Vector(p)*9); f*=k; return [max(0,min(1,b*f)) for b in base]
for i in range(len(prof)-1):
    (r0,y0),(r1,y1)=prof[i],prof[i+1]; inner=i>=21; steps=max(1,int(abs(y1-y0)/.035)) 
    for s in range(steps):
        a0,a1=s/steps,(s+1)/steps; ra,rb=r0+(r1-r0)*a0,r0+(r1-r0)*a1; ya,yb=y0+(y1-y0)*a0,y0+(y1-y0)*a1
        for j in range(N):
            t0,t1=2*math.pi*j/N,2*math.pi*(j+1)/N; P=lambda r,y,t:(r*math.cos(t),y,r*math.sin(t))
            pts=[P(ra,ya,t0),P(ra,ya,t1),P(rb,yb,t1),P(rb,yb,t0)]; mid=(t0+t1)/2
            n=(Vector(pts[1])-Vector(pts[0])).cross(Vector(pts[2])-Vector(pts[1])); n=n.normalized() if n.length>1e-9 else Vector((0,1,0))
            rad=Vector((math.cos(mid),0,math.sin(mid)))
            if (n.dot(rad)<0)!=inner and abs(n.dot(rad))>1e-4: n=-n
            ym=(ya+yb)/2; dc=abs((mid-(-math.pi/2)%(2*math.pi))-(crack(ym)-.35)*1.6); isc=not inner and ym<.74 and dc<.075
            band=not inner and .42<ym<.60 and (j%8 in(2,3,4)) and int(ym*28)%3!=0
            base=(.10,.08,.2) if inner else (1,.80,.42) if band else (.42,.27,.16) if ym<.36 else (.62,.42,.2)
            if isc: add(pts,[[1,.86,.5]]*4,1)
            else: add(pts,[lit(p,n,base,1) for p in pts],0)
def box(x0,y0,z0,x1,y1,z1,base,e=0):
    c=[(x,y,z) for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)]
    for f,n in [((0,1,3,2),(-1,0,0)),((4,6,7,5),(1,0,0)),((0,4,5,1),(0,-1,0)),((2,3,7,6),(0,1,0)),((0,2,6,4),(0,0,-1)),((1,5,7,3),(0,0,1))]:
        p=[c[i] for i in f]; add(p,[base if e else lit(q,Vector(n),base,1) for q in p],e)
for x in(-.16,.10): box(x,.98,-.04,x+.06,1.16,.04,(.5,.33,.17))
box(-.2,1.14,-.05,.2,1.21,.05,(.7,.48,.22)); box(-.03,.12,-.03,.03,.9,.03,(.2,.2,.26)); box(-.1,-.08,-.1,.1,.12,.1,(1,.8,.45),1)
json.dump(dict(v=[[round(x,4) for x in v] for v in V],q=Q),open(f'{MESH}/last_bell.json','w'),separators=(',',':')); print('bell quads',len(Q))
me=bpy.data.meshes.new('last_bell'); me.from_pydata([(-v[0],v[2],v[1]) for v in V],[],Q); ca=me.color_attributes.new('Col','FLOAT_COLOR','POINT')
for i,v in enumerate(V): ca.data[i].color=(*[x**2.2 for x in v[3:6]],v[6])
m=bpy.data.materials.new('b'); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; a=n.new('ShaderNodeVertexColor'); a.layer_name='Col'; b=n['Principled BSDF']
l.new(a.outputs[0],b.inputs['Base Color']); l.new(a.outputs[0],b.inputs['Emission Color']); mu=n.new('ShaderNodeMath'); mu.operation='MULTIPLY'; mu.inputs[1].default_value=5; l.new(a.outputs[1],mu.inputs[0]); l.new(mu.outputs[0],b.inputs['Emission Strength'])
me.materials.append(m); o=bpy.data.objects.new('last_bell',me); o.location.z=.12; bpy.context.collection.objects.link(o); stage(1.25,3.6,.75,(900,900),0)
bpy.ops.wm.save_as_mainfile(filepath=f'{R}/art/blender/last_bell.blend',compress=True); shot('last_bell')
