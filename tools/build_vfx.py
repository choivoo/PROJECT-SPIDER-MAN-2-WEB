"""Procedural VFX / GUI textures."""
import numpy as np, os; from PIL import Image
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D=f'{R}/java/src/main/resources/assets/bellwarden/textures'; B=f'{R}/bedrock/bellwarden_rp/textures'
os.makedirs(D+'/vfx',exist_ok=True); os.makedirs(D+'/gui',exist_ok=True); os.makedirs(B+'/vfx',exist_ok=True); os.makedirs(B+'/items',exist_ok=True)
rng=np.random.default_rng(3)
def save(n,a,rgb=None):
    a=np.clip(a,0,1); q=np.round(a*12)/12; H,W=a.shape; o=np.zeros((H,W,4),np.uint8); o[...,:3]=255 if rgb is None else (np.clip(rgb,0,1)*255); o[...,3]=q*255
    Image.fromarray(o).save(f'{D}/vfx/{n}.png'); Image.fromarray(o).save(f'{B}/vfx/{n}.png')
def g(n): y,x=np.mgrid[0:n,0:n]; x=(x+.5)/n*2-1; y=(y+.5)/n*2-1; return x,y,np.hypot(x,y),np.arctan2(y,x)
def tnoise(n,f,o=4):
    r=np.zeros((n,n)); y,x=np.mgrid[0:n,0:n]/n
    for k in range(o):
        c=f*2**k; G=rng.random((c,c)); X,Y=x*c,y*c; i,j=X.astype(int),Y.astype(int); u,v=X-i,Y-j; u=u*u*(3-2*u); v=v*v*(3-2*v); a=lambda q,p:G[q%c,p%c]
        r+=.5**k*((a(j,i)*(1-u)+a(j,i+1)*u)*(1-v)+(a(j+1,i)*(1-u)+a(j+1,i+1)*u)*v)
    return (r-r.min())/(r.max()-r.min())
def cells(n,k):
    p=rng.random((k,2))*n; y,x=np.mgrid[0:n,0:n]; d=[]
    for a,b in p: dx=np.abs(x-a);dy=np.abs(y-b); d.append(np.hypot(np.minimum(dx,n-dx),np.minimum(dy,n-dy)))
    d=np.sort(np.array(d),0); return d[1]-d[0]
x,y,r,t=g(64)
save('glow',np.clip(1-r,0,1)**2)
save('flare',np.clip(1-r,0,1)**1.5*(.35+.65*np.abs(np.cos(t*4))**10)+np.clip(1-r*2.4,0,1))
save('ring',np.exp(-((r-.82)/.045)**2)+.5*np.exp(-((r-.62)/.03)**2)+.25*np.exp(-((r-.44)/.025)**2))
x,y,r,t=g(128)                                                   # rune dial: bell-ringing change notation, not letters
dial=np.exp(-((r-.95)/.012)**2)+np.exp(-((r-.72)/.01)**2)+.6*np.exp(-((r-.3)/.012)**2); s=((t/(2*np.pi)*24)%1); m=(r>.76)&(r<.91)
dial+=m*((np.abs(s-.5)<.07)|((np.abs(r-(.78+.11*(np.floor(t/(2*np.pi)*24)*7%5)/5))<.018)&(np.abs(s-.5)<.3))); dial+=((r>.3)&(r<.72))*np.exp(-((np.sin(t*3+r*9))/.05)**2)*.7
save('dial',dial)
c=cells(128,22); n=tnoise(128,4)
save('wave',np.exp(-((np.sin(np.linspace(0,2*np.pi*4,64,endpoint=False)[:,None]+2*np.sin(np.linspace(0,2*np.pi,64,endpoint=False))[None,:]))/.45)**2))
crack=np.exp(-(c/1.6)**2); v=.16+.5*n**2; rgb=np.stack([1*v**.2+0*n,.72*n+.25,.3+.35*(1-n)],-1); a=v+crack
rgb=np.where((crack>.35)[...,None],[1,.95,.78],rgb); save('shield',a,rgb)
q=np.abs(np.sin(tnoise(128,3,2)*np.pi*7)); rgb=np.stack([.25+.75*(q<.35),.18+.62*(q<.35),.5-.1*(q<.35)],-1); save('still',.45+.45*(q<.35),rgb)
save('smoke',np.clip((1-g(64)[2])*1.5,0,1)*tnoise(64,4)**1.3)
# particle: small broken bell-wave glyphs
for i in range(4):
    x,y,r,t=g(16); a=(np.abs(r-(.3+.17*i))<.13)*((np.cos(t*2+i)>-.35-.1*i)|(r<.2)); im=np.zeros((16,16,4),np.uint8); im[...,:3]=255; im[...,3]=a*255
    os.makedirs(D+'/particle',exist_ok=True); Image.fromarray(im).save(f'{D}/particle/mote_{i}.png')
Image.fromarray(im).save(B+'/vfx/mote.png')
# HUD icons 16px, drawn as pixel maps
I=dict(
 blink=["................","..........##....","........##..#...","..#....#.....#..","...#..#..##..#..","....#.#.#..#.#..",".##..##.#..#.#..","......#.####.#..","......#......#..",".###..########..",".....##########.","........##......","..##............","................","................","................"],
 shockwave=["................","......####......","....##....##....","...#........#...","..#...####...#..","..#..#....#..#..",".#..#..##..#..#.",".#..#.####.#..#.",".#..#.####.#..#.",".#..#..##..#..#.","..#..#....#..#..","..#...####...#..","...#........#...","....##....##....","......####......","................"],
 hush=["................","................",".......##.......","......####......",".....######.....","....########....","....########....","...##########...","...##########...","..############..","..............#.",".......##.....#.","..#...####...#..","...##......##...",".....######.....","................"],
 summon=["................","..############..","..#..........#..","..#....##....#..","..#...####...#..","..#..######..#..","..#..######..#..","..#.########.#..","..#..........#..","..#....##....#..","..#..........#..",".##..........##.",".##..........##.","###..........###","................","................"],
 drain=["................",".#............#.","..#....##....#..","...#...##...#...","....#......#....",".....#.##.#.....","......####......","..##.######.##..","..##.######.##..","......####......",".....#.##.#.....","....#......#....","...#...##...#...","..#....##....#..",".#............#.","................"],
 still=["................","...##########...","...#........#...","....#.####.#....","....#.####.#....",".....#.##.#.....","......#..#......",".......##.......","......#..#......",".....#.#..#.....","....#..#...#....","....#.####.#....","...#.######.#...","...##########...","................","................"],
 grasp=["................","......#..#......","....#.#..#.#....","....#.#..#.#....","....#.#..#.#....","..#.#.####.#....","..#.########....","..##########....","...#########....","....#######.....",".....#####......","................","...##########...","....########....",".....######.....","................"])
sheet=Image.new('RGBA',(16*len(I),16))
for i,(k,rows) in enumerate(I.items()):
    for yy,row in enumerate(rows):
        for xx,ch in enumerate(row[:16]):
            if ch=='#': sheet.putpixel((i*16+xx,yy),(255,int(236-yy*5),int(190-yy*9),255))
sheet.save(D+'/gui/skills.png'); print(list(I))
im=Image.new('RGBA',(16,16)); 
for yy,row in enumerate(I['hush']):
    for xx,ch in enumerate(row[:16]):
        if ch=='#': im.putpixel((xx,yy),(200+min(55,xx*4),146+yy*3,58,255))
os.makedirs(D+'/item',exist_ok=True); im.save(D+'/item/handbell.png'); im.save(B+'/items/handbell.png')
