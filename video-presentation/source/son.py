# Mixe la voix (dossier voix/) et une musique originale synthétisée ici : python3 son.py sortie.wav
import numpy as np,soundfile as sf,sys,os
SR=44100;D=60;n=SR*D;d=os.path.dirname(os.path.abspath(__file__))
mus=np.zeros((n+SR*6,2))
def note(t,m,dur,amp,pan,pad=False):
    f=440*2**((m-69)/12);k=int(dur*SR);x=np.arange(k)/SR
    if pad:
        y=sum(np.sin(2*np.pi*f*dt*x)/(h) for h,dt in((1,1),(1.6,1.003),(4,2)));e=np.minimum(1,x/1.2)*np.minimum(1,(dur-x)/1.2)
    else:
        y=sum(np.sin(2*np.pi*f*h*x)*np.exp(-x*(2.2+h*1.3))/h**1.7 for h in(1,2,3,4));e=np.minimum(1,x/.004)*np.minimum(1,(dur-x)/.1)
    i=int(t*SR);mus[i:i+k]+=(amp*y*e)[:,None]*[np.cos(pan),np.sin(pan)]
acc=[[48,55,64,67,71],[45,52,60,64,67],[41,53,60,64,69],[43,55,59,62,67]]
B=2.5
for b in range(24):
    a=acc[b%4] if b<22 else acc[0]
    for m in a[:4]:note(b*B,m+(12 if m<50 else 0),B+1.2,.035,.785,True)
    note(b*B,a[0]-0,2.4,.10,.785)
    if b<23:
        for k,ix in enumerate([1,2,3,4,3,2,3,2]):note(b*B+k*B/8,a[ix]+12,1.6,.05 if k%2 else .065,.5+.57*(k%3)/2)
mus=mus[:n];mus/=abs(mus).max()
v=np.zeros(n)
for i in range(6):
    s,r=sf.read(f'{d}/voix/v{i+1}.wav');s=np.interp(np.arange(0,len(s),r/SR),np.arange(len(s)),s);s/=np.sqrt((s**2).mean())
    k=int((i*10+.9)*SR);v[k:k+len(s)]+=s
v*=.1
act=np.convolve((abs(v)>.004).astype(float)[::441],np.ones(60)/60,'same');g=np.interp(np.arange(n),np.arange(len(act))*441,np.clip(act*1.6,0,1))
t=np.arange(n)/SR;fade=np.minimum(1,t/1)*np.clip((D-t)/2.5,0,1)
mix=v[:,None]+mus*(.20*(1-.5*g)*fade)[:,None]
sf.write(sys.argv[1],mix/abs(mix).max()*.9,SR)
