import math,sys
C,S=math.cos(math.radians(30)),math.sin(math.radians(30))
# the outline of the part: a letter P that is a machined lug: stem with a foot, round head with a bore
def outline(n=64):
    R=32;cx,cz=10,64;w=25;L=-24 # stem from x=L to L+w, z 0..; head centre
    P=[(L,0),(L+w,0)]
    a0=-math.acos(max(-1,min(1,(L+w-cx)/R)))  # where the stem runs into the head
    a0=math.atan2(-math.sqrt(R*R-(L+w-cx)**2),(L+w-cx))
    a1=math.pi/2
    for i in range(n+1): a=a0+(a1-a0)*i/n;P.append((cx+R*math.cos(a),cz+R*math.sin(a)))
    P+=[(L,cz+R)]
    return P,(cx,cz,15)
D=34
pt=lambda x,z,y=0:(x*C+y*C, x*S-z-y*S)
def mix(a,b,t): return tuple(round(a[i]+(b[i]-a[i])*t) for i in range(3))
hx=lambda c:'#%02x%02x%02x'%c
def fit(size,fill):
    P,_=outline();q=[pt(*p) for p in P]+[pt(p[0],p[1],D) for p in P];x0,x1=min(a for a,_ in q),max(a for a,_ in q);y0,y1=min(b for _,b in q),max(b for _,b in q);k=size*fill/max(x1-x0,y1-y0);return k,-(x0+x1)/2*k,-(y0+y1)/2*k
def build(size,pal,scale,dx,dy,ground=True,round_=0,edge=True,simple=False):
    P,(cx,cz,r)=outline();o=[]
    W=size;T=lambda q:(W/2+dx+q[0]*scale,W/2+dy+q[1]*scale);f=lambda q:('%.1f %.1f' if W>100 else '%.2f %.2f')%T(q)
    # quads of the skin that can be seen: outward normal towards +x or up
    Q=[];n=len(P)
    for i in range(n):
        a,b=P[i],P[(i+1)%n];ex,ez=b[0]-a[0],b[1]-a[1];nx,nz=ez,-ex;l=math.hypot(nx,nz) or 1;nx/=l;nz/=l
        # view direction for this drawing: the skin is seen when it looks to the right-front or up
        vis=nx*(-S)*0+0
        A,B,B2,A2=pt(*a),pt(*b),pt(b[0],b[1],D),pt(a[0],a[1],D);area=(B[0]-A[0])*(A2[1]-A[1])-(B[1]-A[1])*(A2[0]-A[0])
        if area>0: Q.append((A,B,B2,A2,nx,nz))
    lit=lambda nx,nz:max(0,min(1,.5+.5*nz-.28*nx))
    body=''
    for A,B,B2,A2,nx,nz in Q:
        c=hx(mix(pal['dark'],pal['top'],lit(nx,nz)));body+=f'<path d="M{f(A)}L{f(B)}L{f(B2)}L{f(A2)}Z" fill="{c}" stroke="{c}" stroke-width="{scale*1.1:.2f}" stroke-linejoin="round"/>'
    N=72;circ=lambda y,rr:[pt(cx+rr*math.cos(2*math.pi*i/N),cz+rr*math.sin(2*math.pi*i/N),y) for i in range(N)]
    path=lambda L:'M'+'L'.join(f(q) for q in L)+'Z'
    front=path([pt(*p) for p in P]);hole=path(circ(0,r)[::-1]);back=path(circ(D,r))
    # inside the bore: its wall, lit from above on the lower side, and what lies behind it
    g=''
    for i in range(N):
        a0,a1=2*math.pi*i/N,2*math.pi*(i+1)/N;q=[pt(cx+r*math.cos(a),cz+r*math.sin(a),y) for a,y in((a0,0),(a1,0),(a1,D),(a0,D))];m=(a0+a1)/2;c=hx(mix(pal['bore0'],pal['bore1'],max(0,min(1,.5-.55*math.sin(m)+.2*math.cos(m)))))
        g+=f'<path d="M{f(q[0])}L{f(q[1])}L{f(q[2])}L{f(q[3])}Z" fill="{c}" stroke="{c}" stroke-width="{scale*1:.2f}"/>'
    # far walls first: the part of the wall that can be seen is the one whose inside looks at us
    s=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {W}" width="{W}" height="{W}"><defs><linearGradient id="g" x1="0" y1="0" x2="0.5" y2="1"><stop offset="0" stop-color="{pal["bg0"]}"/><stop offset="1" stop-color="{pal["bg1"]}"/></linearGradient><linearGradient id="f" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="{pal["f0"]}"/><stop offset="1" stop-color="{pal["f1"]}"/></linearGradient><clipPath id="h"><path d="{path(circ(0,r))}"/></clipPath></defs>'
    if ground: s+=f'<rect width="{W}" height="{W}" rx="{round_}" fill="url(#g)"/>'
    s+=body
    behind=f'<g clip-path="url(#h)"><path d="{path(circ(0,r*1.05))}" fill="{hx(pal["bore0"])}"/>{g}<path d="{back}" fill="{pal["through"] if ground else pal["through"]}"/></g>'
    s+=f'<path d="{front}{hole}" fill="url(#f)" fill-rule="evenodd"/>'+behind
    if edge:
        s+=f'<path d="{front}" fill="none" stroke="{pal["line"]}" stroke-width="{scale*1.5:.2f}" stroke-linejoin="round"/><path d="{path(circ(0,r))}" fill="none" stroke="{pal["ring"]}" stroke-width="{scale*pal.get("rw",3):.2f}"/>'
    return s+'</svg>'
PAL={
 'a':dict(bg0='#23272d',bg1='#111316',f0='#6fb1ff',f1='#2f74d8',top=(168,208,255),dark=(18,52,110),bore0=(12,34,74),bore1=(70,130,215),through='#15181c',line='#a9d0ff',ring='#ffffff',rw=2.2),
 'b':dict(bg0='#2b6fe0',bg1='#123f94',f0='#ffffff',f1='#d6e4f8',top=(240,246,255),dark=(98,132,186),bore0=(60,92,150),bore1=(176,198,232),through='#1a4fae',line='#ffffff',ring='#ff6a3d',rw=4),
 'c':dict(bg0='#20242a',bg1='#0e1012',f0='#e9eef4',f1='#aab6c4',top=(250,252,255),dark=(58,68,82),bore0=(30,36,44),bore1=(140,152,168),through='#14171a',line='#ffffff',ring='#4a95ff',rw=5),
}
def small(pal,rw):
    q=dict(pal);q['rw']=rw;return q
if __name__=='__main__':
    B=PAL['b']
    open('icon.svg','w').write(build(512,B,*fit(512,.74)))
    open('mask.svg','w').write(build(512,B,*fit(512,.58)))
    open('round.svg','w').write(build(512,B,*fit(512,.72),round_=112))
    open('fav.svg','w').write(build(64,small(B,7),*fit(64,.84),round_=13))
