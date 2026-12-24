# 把 lin-pycom/ragdoll-pet 的 ragdoll-cat.glb(CC BY 4.0,https://github.com/lin-pycom/ragdoll-pet)減面、挑毛、壓縮成 assets/cat.bin
# 用法:先在工作資料夾 npm i meshoptimizer,再 python tools/cat_pack.py ragdoll-cat.glb cat.bin 135000 60000
import sys,os,json,struct,gzip,subprocess,numpy as np
from cat_glb import G
SRC,OUT=sys.argv[1:3]; NH=int(sys.argv[3]) if len(sys.argv)>3 else 140000; TT=int(sys.argv[4]) if len(sys.argv)>4 else 62000
g=G(SRC); j=g.j; rs=np.random.RandomState(3); HEAD={'s':{}}; BL=[]; off=0
def put(n,a):
    global off
    b=a.tobytes(); HEAD['s'][n]=[off,int(a.size),a.dtype.str.strip('<|')]; b+=b'\0'*(-len(b)%4); BL.append(b); off+=len(b)
delta=lambda a:np.concatenate([a[:1],(a[1:].astype('i4')-a[:-1].astype('i4')).astype(a.dtype)])  # 相鄰相減,比較好壓縮
def cols(n,a,d=False):  # 一個分量一條,分開存
    for c in range(a.shape[1]): put(f'{n}{c}',delta(a[:,c]) if d else a[:,c].copy())
def morton(p):
    q=((p-p.min(0))/np.ptp(p,axis=0).max()*1023).astype('u8'); k=np.zeros(len(p),'u8')
    for b in range(10):
        for c in range(3): k|=((q[:,c]>>np.uint64(b))&np.uint64(1))<<np.uint64(3*b+c)
    return np.argsort(k,kind='stable')
LO,SP=np.array([-1.3,-.3,-1.3]),2.6
qpos=lambda p:np.round((p-LO)/SP*65535).astype('u2')
qn=lambda n:np.round(n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)*127).astype('i1')
qc=lambda c:np.round(np.sqrt(c[:,:3].clip(0,1))*255).astype('u1')
def qw(J,W):
    o=np.argsort(-W,axis=1); J=np.take_along_axis(J,o,1); W=np.take_along_axis(W,o,1); w=np.round(W/W.sum(1,keepdims=True)*255).astype('i4'); w[:,0]+=255-w.sum(1); J=np.where(w>0,J,0); return J.astype('u1'),w.astype('u1')
# ---- 皮膚
s=g.mesh('cat_skin'); nv=len(s['POSITION']); bl=np.linalg.norm(s['blink'],axis=1,keepdims=True)*20
at=np.concatenate([s['NORMAL'],s['COLOR_0'][:,:3],bl],1).astype('f4')
open('t_in.bin','wb').write(s['POSITION'].astype('f4').tobytes()+at.tobytes()+s['idx'].astype('u4').tobytes())
subprocess.run(['node',os.path.join(os.path.dirname(os.path.abspath(__file__)),'cat_simp.mjs'),'t_in.bin',str(nv),str(len(s['idx'])),str(TT),'t_out.bin'],check=True)
ix=np.fromfile('t_out.bin','u4'); u=np.unique(ix); u=u[morton(s['POSITION'][u])]; mp=np.full(nv,-1,'i8'); mp[u]=np.arange(len(u)); ix=mp[ix].reshape(-1,3); ix=ix[np.argsort(ix.min(1),kind='stable')].astype('u2'); print('skin v',len(u),'tri',len(ix)); assert len(u)<65536
J,W=qw(s['JOINTS_0'][u],s['WEIGHTS_0'][u]); HEAD['skin']=len(u)
cols('sp',qpos(s['POSITION'][u]),1); cols('sn',qn(s['NORMAL'][u]),1); cols('sc',qc(s['COLOR_0'][u]),1); cols('sj',J); cols('sw',W); put('si',delta(ix.ravel()))
B=s['blink'][u]; k=np.where(np.abs(B).max(1)>1e-4)[0]; put('sbi',delta(k.astype('u2'))); cols('sb',np.round(B[k]/.05*32767).astype('i2'),1)
# ---- 毛:根部、尖端(相對)、彎曲、法線、顏色、骨頭
f=g.mesh('cat_fur'); N=len(f['POSITION'])//7; P=f['POSITION'].reshape(N,7,3); c0=(P[:,0]+P[:,1])/2; c1=(P[:,2]+P[:,3])/2; c2=(P[:,4]+P[:,5])/2; tip=P[:,6]
L=np.linalg.norm(tip-c0,axis=1); nh=f['NORMAL'][::7]; ok=np.where(L>.002)[0]
from scipy.spatial import cKDTree
# 補毛:在皮膚表面平均撒點,附近沒有毛的地方,照最近那根毛的樣子補一根(顏色用當地皮膚的顏色)
V=s['POSITION']; Fc=s['idx'].reshape(-1,3); ar=np.linalg.norm(np.cross(V[Fc[:,1]]-V[Fc[:,0]],V[Fc[:,2]]-V[Fc[:,0]]),axis=1); body=(V[Fc].mean(1)[:,2]<.47)&(V[Fc].mean(1)[:,1]>.1); ar=ar*body
M=260000; fi=rs.choice(len(Fc),M,p=ar/ar.sum()); r1,r2=np.sqrt(rs.rand(M)),rs.rand(M); bc=np.stack([1-r1,r1*(1-r2),r1*r2],1); sm=lambda A:(A[Fc[fi]]*bc[...,None]).sum(1)
sp,sno=sm(V),sm(s['NORMAL']); sno/=np.linalg.norm(sno,axis=1,keepdims=True)+1e-9; tr=cKDTree(c0[ok]); dd,ii=tr.query(sp,k=6); ho=nh[ok][ii]; same=(ho*sno[:,None]).sum(2)>.3; dens=(np.where(same,dd,9)<.0125).sum(1)
need=np.where(dens<=2)[0]; print('稀疏點',len(need)/M,'body hairs',(c0[ok][:,2]<.47).sum(),'face',(c0[ok][:,2]>=.47).sum())
keep=[]; gr={}
for q in need:  # 撒點不要太擠
    k=tuple((sp[q]/.0068).astype(int)); 
    if gr.get(k,0)<1: gr[k]=1; keep.append(q)
need=np.array(keep); src=ok[ii[need,np.argmax(same[need],axis=1)]]; print('補',len(need))
sh=sp[need]-c0[src]; ln=np.maximum(L[src],.03)/np.maximum(L[src],1e-4); jit=.85+.3*rs.rand(len(need)); ln=(ln*jit)[:,None]; sc=lambda A:sp[need]+(A[src]-c0[src])*ln
face=ok[(c0[ok][:,2]>=.47)]; bod=ok[c0[ok][:,2]<.47]; nb=NH-len(need); nf=min(len(face),int(nb*.42)); pick=np.concatenate([rs.permutation(face)[:nf],rs.permutation(bod)[:nb-nf]]); print('face',nf,'body',len(pick)-nf)
allp=np.concatenate([pick,src]); C0=np.concatenate([c0[pick],sp[need]]); C1=np.concatenate([c1[pick],sc(c1)]); C2=np.concatenate([c2[pick],sc(c2)]); TP=np.concatenate([tip[pick],sc(tip)]); NN=np.concatenate([nh[pick],sno[need]])
CC=np.concatenate([f['COLOR_0'][pick*7+2][:,:3],sm(s['COLOR_0'][:,:3])[need]]); vi=Fc[fi[need],np.argmax(bc[need],axis=1)]; JJ=np.concatenate([f['JOINTS_0'][pick*7],s['JOINTS_0'][vi]]); WW=np.concatenate([f['WEIGHTS_0'][pick*7],s['WEIGHTS_0'][vi]])
o=morton(C0); pick=allp[o]; c0,c1,c2,tip,NN,CC,JJ,WW=C0[o],C1[o],C2[o],TP[o],NN[o],CC[o],JJ[o],WW[o]; L=np.linalg.norm(tip-c0,axis=1)
d=tip-c0; e=((c1-c0-.43*d)/(2*.43*.57)+(c2-c0-.82*d)/(2*.82*.18))/2  # 二次曲線控制點離中點多遠
ctrl=(e/np.maximum(L,1e-4)[:,None]).clip(-1,1); n7=pick*7
J,W=qw(JJ,WW); HEAD['fur']=len(pick); HEAD['src']=N
cols('fp',qpos(c0),1); cols('fd',np.round(d/.25*32767).clip(-32767,32767).astype('i2'),1); cols('fk',np.round(ctrl*127).astype('i1')); cols('fn',qn(NN),1); cols('fc',qc(CC),1); cols('fj',J); cols('fw',W)
put('fz',np.round(np.linalg.norm(P[pick,0]-P[pick,1],axis=1)/.005*255).clip(0,255).astype('u1'))
B=f['blink'][n7+6]; k=np.where(np.abs(B).max(1)>1e-4)[0]; put('fbi',delta(k.astype('u4'))); cols('fb',np.round(B[k]/.05*32767).astype('i2'),1)
# ---- 鬍鬚
w=g.mesh('cat_whiskers'); cols('wp',qpos(w['POSITION']),1); cols('wn',qn(w['NORMAL'])); put('wi',w['idx'].astype('u2')); HEAD['wh']=len(w['POSITION'])
# ---- 骨架和動作
jn=j['skins'][0]['joints']; nm=lambda i:j['nodes'][i]['name']; par={c:i for i,n in enumerate(j['nodes']) for c in n.get('children',[])}
HEAD['joints']=[nm(i) for i in jn]; HEAD['bones']=[[n['name'],nm(par[i]) if i in par and nm(par[i])!='ragdoll_cat' else None,n.get('translation',[0,0,0])] for i,n in enumerate(j['nodes']) if n['name']!='ragdoll_cat' and 'mesh' not in n]
put('ibm',g.acc(j['skins'][0]['inverseBindMatrices']).astype('f4'))
HEAD['anim']={}; q=0
for a in j['animations']:
    A={'t':0,'k':[]}
    for ch in a['channels']:
        sm=a['samplers'][ch['sampler']]; t=g.acc(sm['input']).ravel(); v=g.acc(sm['output']).astype('f8'); pt=ch['target']['path']; nn=nm(ch['target']['node'])
        if pt=='weights':
            if nn!='cat_skin': continue
            nn='blink'; v=v.reshape(len(t),-1)
        A['t']=max(A['t'],float(t[-1]))
        if len(t)>1 and np.ptp(v,axis=0).max()<1e-4: v=v[:1]; t=t[:1]
        if len(t)>1: assert np.allclose(np.diff(t),t[1]-t[0],atol=2e-3)
        z=1. if pt in('rotation','weights') else 4.; v=np.round(v/z*32767).clip(-32767,32767).astype('i2'); put(f'a{q}',delta(v).T.copy() if len(v)>1 else v.T.copy()); A['k'].append([nn,pt[0],len(t),q]); q+=1
    HEAD['anim'][a['name']]=A
h=json.dumps(HEAD,separators=(',',':')).encode(); h+=b' '*(-len(h)%4); raw=struct.pack('<I',len(h))+h+b''.join(BL); z=gzip.compress(raw,9); open(OUT,'wb').write(z); print('raw',len(raw),'gz',len(z))
for k in ('sp','sn','sc','sj','sw','si','sb','fp','fd','fk','fn','fc','fj','fw','fz','a'):
    b=b''.join(BL[i] for i,n in enumerate(HEAD['s']) if n.rstrip('0123456789')==k); print(k,len(b),len(gzip.compress(b)),end=' | ')
