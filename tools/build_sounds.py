"""Every sound effect is synthesised here from scratch (modal bell synthesis + filtered noise). No samples are used."""
import numpy as np, subprocess, os, json
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SR=44100
J=f'{R}/java/src/main/resources/assets/bellwarden'; B=f'{R}/bedrock/bellwarden_rp'
rng=np.random.default_rng(11); T=lambda d:np.arange(int(SR*d))/SR
def bell(f,d,decay=1.0,bright=1.0,strike=.5):
    t=T(d); o=np.zeros_like(t)
    for r,a,k in [(.5,.55,1),(1,.9,.7),(1.19,.6,.55),(1.5,.35,.45),(2,.7,.38),(2.51,.3*bright,.25),(2.66,.25*bright,.22),(3.01,.28*bright,.18),(4.17,.2*bright,.11),(5.43,.14*bright,.07),(6.8,.1*bright,.045)]:
        for de in(-.0011,.0013): o+=a*.5*np.sin(2*np.pi*f*r*(1+de)*t+rng.random()*6.28)*np.exp(-t/(k*decay))
    n=min(len(t),int(.03*SR)); o[:n]+=strike*rng.normal(size=n)*np.exp(-np.arange(n)/(SR*.004)); return o
def noise(d,lo,hi):
    n=int(SR*d); F=np.fft.rfft(rng.normal(size=n)); f=np.fft.rfftfreq(n,1/SR); F*=1/(1+(lo/np.maximum(f,1))**4)/(1+(f/hi)**4); x=np.fft.irfft(F,n); return x/np.abs(x).max()
def sweep(d,f0,f1,p=1): t=T(d); f=f0*(f1/f0)**((t/d)**p); return np.sin(2*np.pi*np.cumsum(f)/SR)
def env(d,a,r): t=T(d); return np.minimum(1,t/max(a,1e-4))*np.minimum(1,np.maximum(0,(d-t)/max(r,1e-4)))
def mix(d,*L):
    o=np.zeros(int(SR*d))
    for at,g,x in L: i=int(at*SR); x=x[:len(o)-i]; o[i:i+len(x)]+=g*x
    return o
def verb(x,d=1.6,w=.3,tail=.8):
    ir=rng.normal(size=int(SR*d))*np.exp(-T(d)*5/d); ir=np.convolve(ir,np.ones(7)/7,'same'); n=len(x)+int(tail*SR); N=1<<int(np.ceil(np.log2(n+len(ir))))
    y=np.fft.irfft(np.fft.rfft(x,N)*np.fft.rfft(ir,N),N)[:n]; y/=np.abs(y).max()+1e-9; o=np.zeros(n); o[:len(x)]+=x/np.abs(x).max(); return o+w*y
rev=lambda x:x[::-1]; dec=lambda d,k:np.exp(-T(d)/k)
def loop(x,f=.25): n=int(f*SR); r=np.linspace(0,1,n); y=x[:-n].copy(); y[:n]=y[:n]*np.sqrt(r)+x[-n:]*np.sqrt(1-r); return y
def tone(d,fs,am=0): t=T(d); return sum(np.sin(2*np.pi*f*t+i)/(i+1)**.6 for i,f in enumerate(fs))*(1+am*np.sin(2*np.pi*8*t))
boom=lambda d,f=70:sweep(d,f*1.8,f*.5,.5)*dec(d,d/4)
S={
'transform':verb(mix(2.6,(0,.6,rev(bell(196,1.1,.6))),(1.05,1,bell(98,1.5,1.4)),(1.05,.8,boom(1.2)),(1.07,.4,bell(294,1.4,.8)),(1.1,.3,bell(441,1.3,.6)),(0,.25,noise(1.1,500,6000)*np.linspace(0,1,int(SR*1.1))**3))),
'revert':verb(mix(1.6,(0,.7,bell(294,1,.5)),(.12,.6,bell(196,1.2,.5)),(.24,.6,bell(147,1.3,.5)),(0,.3,noise(.8,300,3000)*env(.8,.05,.7)))),
'knell':verb(mix(.9,(0,1,bell(220,.9,.35,1.5,1)),(0,.9,boom(.5,85)),(0,.5,noise(.35,700,7000)*dec(.35,.05))),.9,.2,.4),
'knell_hit':verb(mix(.9,(0,1,boom(.7,60)),(0,.7,noise(.6,120,2500)*dec(.6,.12)),(0,.35,bell(330,.8,.25,1.6,1))),1,.25,.4),
'beam_start':verb(mix(.8,(0,.8,sweep(.5,180,880,1.5)*env(.5,.2,.1)),(.4,.9,bell(440,.4,.4)),(0,.4,noise(.6,900,9000)*env(.6,.35,.2))),.8,.2,.3),
'beam_loop':loop(tone(2.25,[110,220.5,331,440,663,881],.35)*.5+.35*noise(2.25,1500,8000)),
'shield_open':verb(mix(1.2,(0,1,bell(523,1.2,.7,1.4,.2)),(.05,.6,bell(784,1.1,.6,1.2,.1)),(0,.5,noise(.5,1800,11000)*env(.5,.04,.4)),(0,.6,boom(.6,90)))),
'shield_hit':verb(mix(.7,(0,1,bell(740,.7,.3,1.8,1)),(0,.6,bell(1110,.6,.2,1.8,.4)),(0,.5,boom(.3,110))),.7,.25,.3),
'shield_loop':loop(tone(2.25,[261.6,392.4,523.5,785],.12)*.4+.1*noise(2.25,2500,9000)),
'blink':verb(mix(.7,(0,.8,noise(.3,600,9000)*np.linspace(0,1,int(SR*.3))**3),(.28,.8,sweep(.35,900,140)*dec(.35,.12)),(.28,.6,bell(660,.4,.25,1.5,.5))),.7,.25,.3),
'lift':verb(mix(1.5,(0,1,sweep(1.3,45,120)*env(1.3,.4,.4)),(0,.45,noise(1.4,80,900)*env(1.4,.3,.6)),(.1,.4,rev(bell(165,1.2,.6))))),
'hurl':verb(mix(.9,(0,.8,noise(.7,250,4000)*env(.7,.06,.55)),(0,1,sweep(.6,300,60)*dec(.6,.2)),(0,.4,bell(196,.8,.3)))),
'crash':verb(mix(1.8,(0,1,boom(1.4,50)),(0,.9,noise(1.6,60,2200)*dec(1.6,.3)),*[(rng.random()*.7,.3,noise(.12,400,5000)*dec(.12,.03)) for _ in range(14)]),1.4,.3,.5),
'hush':verb(mix(4.2,(0,.7,sweep(1.9,160,38)*env(1.9,.3,.2)),(0,.35,noise(2,80,700)*np.linspace(0,1,2*SR)**2),(.2,.4,rev(bell(110,1.8,1))),(2,1.3,bell(65.4,2.2,2,1.2,1)),(2,1.2,boom(1.8,48)),(2,.6,noise(1.6,80,3000)*dec(1.6,.25))),2,.35,1),
'shockwave':verb(mix(1.6,(0,1.2,boom(1.4,58)),(0,1,bell(131,1.6,.9,1.3,1)),(0,.6,noise(1.2,200,5000)*env(1.2,.01,1.1)*dec(1.2,.35)))),
'drain_loop':loop(tone(2.25,[82.4,123.5,165,247],.5)*.5+.3*noise(2.25,150,1400)*(1+.7*np.sin(2*np.pi*4*T(2.25)))),
'still':verb(mix(1.8,(0,.5,rev(bell(880,.6,.3))),*[(.55+i*.17,.7-.1*i,bell(1320*(.94**i),.5,.12,1.4,.7)) for i in range(5)],(.55,.6,boom(.8,55)))),
'attune':verb(mix(2,*[(i*.16,.7,bell(f,1.4,.8,.7,.15)) for i,f in enumerate([392,494,587,784])])),
'summon':verb(mix(2.6,(0,.8,noise(1.8,50,900)*env(1.8,.8,.6)),(0,.6,sweep(1.6,36,90)*env(1.6,.5,.3)),(1.5,1,bell(110,1.1,1)),(1.5,.8,boom(1,60)),*[(.2+i*.22,.35,noise(.07,900,5000)*dec(.07,.015)) for i in range(6)])),
'carillon_step':mix(.45,(0,1,boom(.4,75)),(0,.5,noise(.25,250,2500)*dec(.25,.05)),(0,.25,bell(587,.4,.1))),
'carillon_hurt':mix(.7,(0,1,bell(247,.7,.25,1.7,1)),(0,.4,noise(.2,400,4000)*dec(.2,.04))),
'carillon_death':verb(mix(2.4,(0,1,bell(123,2,1)),*[(.3+i*.2,.6,bell(247*.89**i,.8,.3,1.5,1)) for i in range(6)],(1.5,.9,boom(.9,50)),(1.5,.6,noise(.9,100,2000)*dec(.9,.2)))),
'toll':verb(mix(7.5,(0,1.3,bell(43.6,7.5,4.2,1.5,1)),(0,.6,bell(87.6,7,2.8,1.2,.3)),(0,1.2,boom(2.5,42)),(0,.4,noise(2.5,60,1200)*dec(2.5,.5))),3,.4,1.2),
'last_descent':verb(mix(9,(0,.9,sweep(9,28,62)*env(9,3,1)),(0,.4,noise(9,40,380)*env(9,4,.5)),(0,.3,tone(9,[55,82.7,110.4,131],.1)*env(9,4,.6)),(5,.5,rev(bell(87.3,4,3)))),2,.2,.8),
'shatter':verb(mix(5,(0,1.4,boom(4,40)),(0,1,noise(4,50,4500)*dec(4,.7)),*[(rng.random()*1.8,.35,bell(400+rng.random()*1500,.7,.2,1.8,.6)) for _ in range(26)]),3,.4,1),
'power_down':verb(mix(.5,(0,1,bell(330,.5,.15,.6,.3)),(.1,.8,bell(277,.4,.15,.6,.3))),.5,.15,.2)}
KO=dict(transform='종지기가 깨어난다',revert='종소리가 잦아든다',knell='종파가 터진다',knell_hit='종파가 충돌한다',beam_start='공명이 모인다',beam_loop='공명 광선이 울린다',shield_open='종유리 방벽이 펼쳐진다',shield_hit='방벽이 공격을 튕겨낸다',shield_loop='방벽이 웅웅거린다',blink='잔향 도약',lift='땅이 뜯겨 나간다',hurl='덩어리가 날아간다',crash='덩어리가 부서진다',hush='침묵이 울린다',shockwave='충격파가 퍼진다',drain_loop='생명의 울림을 거둔다',still='시간이 멎는다',attune='마음이 조율된다',summon='종탑지기가 일어선다',carillon_step='종탑지기가 걷는다',carillon_hurt='종탑지기가 다친다',carillon_death='종탑지기가 무너진다',toll='마지막 종이 울린다',last_descent='하늘이 가라앉는다',shatter='마지막 종이 깨진다',power_down='아직 울릴 수 없다')
js={};bs={}; os.makedirs(J+'/sounds',exist_ok=True); os.makedirs(B+'/sounds/bellwarden',exist_ok=True); procs=[]
for k,x in S.items():
    x=np.tanh(x/np.abs(x).max()*1.5); x=x/np.abs(x).max()*.89
    if 'loop' not in k: n=int(.02*SR); x[-n:]*=np.linspace(1,0,n)
    raw=(x*32767).astype('<i2').tobytes()
    for f in(f'{J}/sounds/{k}.ogg',f'{B}/sounds/bellwarden/{k}.ogg'):
        subprocess.run(['ffmpeg','-v','error','-y','-f','s16le','-ar',str(SR),'-ac','1','-i','-','-c:a','libvorbis','-q:a','5',f],input=raw,check=True)
    js[k]=dict(subtitle='subtitles.bellwarden.'+k,sounds=[dict(name='bellwarden:'+k,**({'attenuation_distance':160} if k in('toll','shatter','last_descent') else {}))])
    bs['bellwarden.'+k]=dict(category='player',sounds=['sounds/bellwarden/'+k])
json.dump(js,open(J+'/sounds.json','w'),indent=1); json.dump({'format_version':'1.14.0','sound_definitions':bs},open(B+'/sounds/sound_definitions.json','w'),indent=1)
json.dump(KO,open('/tmp/claude-0/s/030606477289/scratchpad/ko.json','w')); print(len(S),'sounds')
