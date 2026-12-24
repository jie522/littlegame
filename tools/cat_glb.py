import json,struct,numpy as np
CT={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class G:
    def __init__(s,p):
        b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; s.j=json.loads(b[20:20+n]); s.b=b[28+n:]
    def acc(s,i):
        a=s.j['accessors'][i]
        if 'sparse' in a:
            q=a['sparse']; n=q['count']; c=NC[a['type']]; r=np.zeros((a['count'],c),'f4') if 'bufferView' not in a else None; vi=s.j['bufferViews'][q['indices']['bufferView']]; vv=s.j['bufferViews'][q['values']['bufferView']]
            ii=np.frombuffer(s.b,CT[q['indices']['componentType']],n,vi.get('byteOffset',0)+q['indices'].get('byteOffset',0)); r[ii]=np.frombuffer(s.b,CT[a['componentType']],n*c,vv.get('byteOffset',0)+q['values'].get('byteOffset',0)).reshape(n,c); return r
        v=s.j['bufferViews'][a['bufferView']]; c=NC[a['type']]; dt=np.dtype(CT[a['componentType']]); o=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride') or c*dt.itemsize
        r=np.ndarray((a['count'],c),dt,s.b,o,(st,dt.itemsize)).copy()
        if a.get('normalized'): r=r.astype('f4')/np.iinfo(dt).max
        return r
    def mesh(s,name):
        p=[m for m in s.j['meshes'] if m['name']==name][0]['primitives'][0]
        d={k:s.acc(v) for k,v in p['attributes'].items()}; d['idx']=s.acc(p['indices']).ravel()
        if p.get('targets'): d['blink']=s.acc(p['targets'][0]['POSITION'])
        return d
