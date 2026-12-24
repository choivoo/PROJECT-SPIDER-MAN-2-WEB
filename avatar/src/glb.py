import json,struct,numpy as np,io
CT={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class GLB:
    def __init__(s,p):
        b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; s.j=json.loads(b[20:20+n]); o=20+n; m=struct.unpack('<I',b[o:o+4])[0]; s.b=b[o+8:o+8+m]
    def bv(s,i): v=s.j['bufferViews'][i]; o=v.get('byteOffset',0); return s.b[o:o+v['byteLength']]
    def acc(s,i):
        a=s.j['accessors'][i]; nc=NC[a['type']]; dt=np.dtype(CT[a['componentType']]); n=a['count']
        if 'bufferView' in a:
            v=s.j['bufferViews'][a['bufferView']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride') or dt.itemsize*nc
            r=np.frombuffer(s.b,np.uint8,count=(n-1)*st+dt.itemsize*nc,offset=o) if st!=dt.itemsize*nc else np.frombuffer(s.b,dt,count=n*nc,offset=o).reshape(n,nc)
            if st!=dt.itemsize*nc: r=np.stack([np.frombuffer(s.b,dt,count=nc,offset=o+k*st) for k in range(n)])
        else: r=np.zeros((n,nc),dt)
        r=r.copy()
        if 'sparse' in a:
            sp=a['sparse']; c=sp['count']; ii=np.frombuffer(s.bv(sp['indices']['bufferView']),CT[sp['indices']['componentType']],count=c,offset=sp['indices'].get('byteOffset',0)); vv=np.frombuffer(s.bv(sp['values']['bufferView']),dt,count=c*nc,offset=sp['values'].get('byteOffset',0)).reshape(c,nc); r[ii]=vv
        return r[:,0] if nc==1 else r
    def world(s):
        N=s.j['nodes']; W=[None]*len(N); par=[-1]*len(N)
        for i,n in enumerate(N):
            for c in n.get('children',[]): par[c]=i
        def T(i):
            if W[i] is None:
                t=np.array(N[i].get('translation',[0,0,0]),float); assert np.allclose(N[i].get('rotation',[0,0,0,1]),[0,0,0,1],atol=1e-4) and np.allclose(N[i].get('scale',[1,1,1]),1), N[i]
                W[i]=t+(T(par[i]) if par[i]>=0 else 0)
            return W[i]
        for i in range(len(N)): T(i)
        return np.array(W),par
