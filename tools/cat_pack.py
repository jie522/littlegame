# 把 lin-pycom/ragdoll-pet 的 ragdoll-cat.glb(CC BY 4.0,https://github.com/lin-pycom/ragdoll-pet)減面、挑毛、壓縮成 assets/cat.bin
# 用法:先在工作資料夾 npm i meshoptimizer,再 python tools/cat_pack.py ragdoll-cat.glb cat.bin 150000 60000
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
import bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector
PS=s['POSITION'][u]; NS=s['NORMAL'][u]; bv=BVHTree.FromPolygons(PS.tolist(),ix.astype('i4').tolist()); ga=np.pi*(3-5**.5); K=40; hz=np.sqrt((np.arange(K)+.5)/K); hr=np.sqrt(1-hz*hz); hd=np.stack([hr*np.cos(ga*np.arange(K)),hr*np.sin(ga*np.arange(K)),hz],1); AO=np.empty(len(u),'f4')  # 環境光遮蔽
for q in range(len(u)):
    n=NS[q]/max(np.linalg.norm(NS[q]),1e-6); t=np.cross(n,[0,1,0] if abs(n[1])<.9 else [1,0,0]); t/=np.linalg.norm(t); D=hd@np.stack([t,np.cross(n,t),n]); o=Vector(PS[q]+n*.012); occ=0
    for d in D: h=bv.ray_cast(o,Vector(d),.45); occ+=(1-h[3]/.45) if h[0] is not None else 0
    AO[q]=1-occ/K
from scipy.spatial import cKDTree as KD; kt=KD(PS); _,nb_=kt.query(PS,k=14); AO=AO[nb_].mean(1); AO=AO[nb_].mean(1); print('AO',np.percentile(AO,[1,10,50,90]).round(2)); put('sao',np.round(AO*255).astype('u1'))
B=s['blink'][u]; k=np.where(np.abs(B).max(1)>1e-4)[0]; put('sbi',delta(k.astype('u2'))); cols('sb',np.round(B[k]/.05*32767).astype('i2'),1)
# ---- 毛:根部、尖端(相對)、彎曲、法線、顏色、骨頭
f=g.mesh('cat_fur'); N=len(f['POSITION'])//7; P=f['POSITION'].reshape(N,7,3); c0=(P[:,0]+P[:,1])/2; c1=(P[:,2]+P[:,3])/2; c2=(P[:,4]+P[:,5])/2; tip=P[:,6]
L=np.linalg.norm(tip-c0,axis=1); nh=f['NORMAL'][::7]; ok=np.where(L>.002)[0]
from scipy.spatial import cKDTree
_,q=cKDTree(c0[ok]).query(c0[ok],k=16); odd=L[ok]>np.median(L[ok][q],1)*2.2+.006; odd|=(c0[ok][:,1]>.93)&(L[ok]>.05); odd|=kt.query(c0[ok])[0]>.03; print('太長或懸空的毛',odd.sum()); ok=ok[~odd]
from scipy.spatial import cKDTree
# 姿勢:算出坐、趴、睡……時每根骨頭的矩陣,補毛時每個姿勢都要檢查(膝蓋彎起來皮膚會被拉開)
nds=j['nodes']; jn=j['skins'][0]['joints']; par={c:i for i,n in enumerate(nds) for c in n.get('children',[])}; IBM=g.acc(j['skins'][0]['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1).astype('f8')
def pose(name,at):
    T={i:np.array(n.get('translation',[0,0,0]),'f8') for i,n in enumerate(nds)}; R={i:np.array(n.get('rotation',[0,0,0,1]),'f8') for i,n in enumerate(nds)}
    if name:
        a=[a for a in j['animations'] if a['name']==name][0]
        for ch in a['channels']:
            sm_=a['samplers'][ch['sampler']]; t=g.acc(sm_['input']).ravel(); v=g.acc(sm_['output']); pt=ch['target']['path']
            if pt in('rotation','translation'): (R if pt=='rotation' else T)[ch['target']['node']]=v[min(len(t)-1,int(np.searchsorted(t,at*t[-1])))].astype('f8')
    def M(i):
        x,y,z,w=R[i]/np.linalg.norm(R[i]); m=np.eye(4); m[:3,:3]=[[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]; m[:3,3]=T[i]; return M(par[i])@m if i in par else m
    return np.stack([M(i) for i in jn])@IBM
def skin(B,p,J,W,d=False):
    m=np.einsum('nk,nkab->nab',W,B[J.astype(int)]); q=np.einsum('nab,nb->na',m[:,:3,:3],p); return q if d else q+m[:,:3,3]
face=ok[(c0[ok][:,2]>=.47)]; bod=ok[c0[ok][:,2]<.47]; FILL=int(NH*.27); nb=NH-FILL; nf=min(len(face),int(nb*.42)); pick=np.concatenate([rs.permutation(face)[:nf],rs.permutation(bod)[:nb-nf]]); print('face',nf,'body',len(pick)-nf)
V=s['POSITION']; Fc=s['idx'].reshape(-1,3); fj=f['JOINTS_0'][::7]; fw=f['WEIGHTS_0'][::7]; sJ,sW=s['JOINTS_0'],s['WEIGHTS_0']; ctr=V[Fc].mean(1); body=(ctr[:,2]<.47)&(ctr[:,1]>.1); body|=(ctr[:,1]<=.1)&(ctr[:,1]>.02)
add=[]  # (皮膚三角形, 重心座標, 照哪根毛, 長度倍率)
AP=np.zeros((0,3)); AN=np.zeros((0,3)); AJ=np.zeros((0,4),int); AW=np.zeros((0,4)); ASRC=np.zeros(0,int); AL=np.zeros(0); AC=np.zeros((0,3))
for name,at in ((None,0),('sit',1),('lie',1),('sleep',1),('stretch',.5),('groom',.5),('walk',.25),('walk',.75),('run',.3)):
    B=pose(name,at); PV=skin(B,V,sJ,sW); x=np.cross(PV[Fc[:,1]]-PV[Fc[:,0]],PV[Fc[:,2]]-PV[Fc[:,0]]); ar=np.linalg.norm(x,axis=1)*body; M=300000; fi=rs.choice(len(Fc),M,p=ar/ar.sum()); r1,r2=np.sqrt(rs.rand(M)),rs.rand(M); bc=np.stack([1-r1,r1*(1-r2),r1*r2],1); sm=lambda A:(A[Fc[fi]]*bc[...,None]).sum(1)
    pp=sm(PV); vn=np.zeros_like(PV); [np.add.at(vn,Fc[:,q],x) for q in range(3)]; vn/=np.linalg.norm(vn,axis=1,keepdims=True)+1e-12; pn=sm(vn); paw=sm(V)[:,1]<.1
    RP=np.concatenate([skin(B,c0[pick],fj[pick],fw[pick]),skin(B,AP,AJ,AW)]); RN=np.concatenate([skin(B,nh[pick],fj[pick],fw[pick],1),skin(B,AN,AJ,AW,1)]); RS=np.concatenate([pick,ASRC]); RL=np.concatenate([L[pick],AL])
    tr=cKDTree(RP); dd,ii=tr.query(pp,k=8); same=(RN[ii]*pn[:,None]).sum(2)>.2; rad=np.where(paw,.008,np.clip(RL[ii[:,0]]*.3,.0085,.0125)); need=np.where((np.where(same,dd,9)<rad[:,None]).sum(1)<=2)[0]; gr=set(); keep=[]
    for q in need:
        k=tuple((pp[q]/(.0045 if paw[q] else .0062)).astype(int))
        if k not in gr: gr.add(k); keep.append(q)
    keep=np.array(keep,int); room=FILL-len(AP)
    if len(keep)>room: print('  滿了,少補',len(keep)-room); keep=rs.permutation(keep)[:room]
    if not len(keep): continue
    ne=np.argmax(same[keep],axis=1); hs=ii[keep,ne]; vi=Fc[fi[keep],np.argmax(bc[keep],axis=1)]; nn=sm(s['NORMAL'])[keep]; nn/=np.linalg.norm(nn,axis=1,keepdims=True)
    AP=np.concatenate([AP,sm(V)[keep]]); AN=np.concatenate([AN,nn]); AJ=np.concatenate([AJ,sJ[vi].astype(int)]); AW=np.concatenate([AW,sW[vi]]); ASRC=np.concatenate([ASRC,RS[hs]]); AL=np.concatenate([AL,np.where(paw[keep],RL[hs],np.maximum(RL[hs],.032))*(.85+.3*rs.rand(len(keep)))]); AC=np.concatenate([AC,sm(s['COLOR_0'][:,:3])[keep]]); print(name,'露皮',round(len(need)/M,3),'補',len(keep))
nl=cKDTree(c0[ok]).query(AP,k=8)[1]; AL=np.minimum(AL,np.maximum(np.median(L[ok][nl],1)*1.5,np.where(AP[:,1]>.8,.012,.03)))  # 補的毛不要比旁邊的長太多(耳朵)
src=ASRC; ln=(AL/np.maximum(L[src],1e-4))[:,None]; sc=lambda A:AP+(A[src]-c0[src])*ln
left=NH-len(pick)-len(src); ex=np.setdiff1d(ok,pick); pick=np.concatenate([pick,rs.permutation(ex)[:left]]) if left>0 else pick; print('總數',len(pick)+len(src))
allp=np.concatenate([pick,src]); C0=np.concatenate([c0[pick],AP]); C1=np.concatenate([c1[pick],sc(c1)]); C2=np.concatenate([c2[pick],sc(c2)]); TP=np.concatenate([tip[pick],sc(tip)]); NN=np.concatenate([nh[pick],AN])
CC=np.concatenate([f['COLOR_0'][pick*7+2][:,:3],AC]); JJ=np.concatenate([fj[pick],AJ]); WW=np.concatenate([fw[pick],AW])
o=morton(C0); pick=allp[o]; c0,c1,c2,tip,NN,CC,JJ,WW=C0[o],C1[o],C2[o],TP[o],NN[o],CC[o],JJ[o],WW[o]; L=np.linalg.norm(tip-c0,axis=1)
d=tip-c0; e=((c1-c0-.43*d)/(2*.43*.57)+(c2-c0-.82*d)/(2*.82*.18))/2  # 二次曲線控制點離中點多遠
ctrl=(e/np.maximum(L,1e-4)[:,None]).clip(-1,1); n7=pick*7
J,W=qw(JJ,WW); HEAD['fur']=len(pick); HEAD['src']=N
cols('fp',qpos(c0),1); cols('fd',np.round(d/.25*32767).clip(-32767,32767).astype('i2'),1); cols('fk',np.round(ctrl*127).astype('i1')); cols('fn',qn(NN),1); cols('fc',qc(CC),1); cols('fj',J); cols('fw',W)
put('fao',np.round(AO[kt.query(c0)[1]]*255).astype('u1')); put('fz',np.round(np.linalg.norm(P[pick,0]-P[pick,1],axis=1)/.005*255).clip(0,255).astype('u1'))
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
