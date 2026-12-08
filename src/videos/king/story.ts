// v3 motion rebuild — locked to voice/words.json; scene changes lead the first spoken word by two frames.
// Same eleven beats and the same place per beat as the accepted cut, but the camera layer is rebuilt:
// every shot is a three-key Catmull-Rom glide with a lateral arc (parallax, no dead stop at the keys),
// a continuous push (0.2-0.35 %/f), a roll programme of 3-5 deg swings plus fast roll kicks,
// impact flip-shakes, and two whip pans. Aim: compensated mean residual 5.0-7.5, camera-active >= 0.97,
// roll p95 >= 0.5 deg/f, scale 0.12-0.22 %/f (see projects/king-short/README.md).
export const FPS=30, TOTAL=1905, D0=0;
export type V3=[number,number,number]; export type Light='day'|'golden';
export const clamp01=(n:number)=>Math.max(0,Math.min(1,n)); export const smooth=(n:number)=>{let x=clamp01(n);return x*x*(3-2*x)};
export const glide=(n:number)=>{let x=clamp01(n);return x*x*x*(x*(6*x-15)+10)};
const bounds=[0,150,280,495,628,700,729,848,1059,1244,1476,TOTAL];
export const SHOTS=bounds.slice(0,-1).map((a,i)=>({id:i+1,a,b:bounds[i+1],light:(i>=2&&i<10?'golden':'day') as Light,tau:(t:number)=>t}));
export const FLASH_AT=-100, XFADE:Record<number,number>={11:12};
export const shotAt=(f:number)=>SHOTS.find(s=>f>=s.a&&f<s.b)||SHOTS[10];
export const layersAt=(f:number)=>{if(f>=1470&&f<1482)return [{id:10,alpha:1},{id:11,alpha:(f-1469)/13}];return [{id:shotAt(f).id,alpha:1}]};
export type Cam={pos:V3;look:V3;fov:number;roll:number};
const vMix=(a:V3,b:V3,k:number)=>a.map((v,i)=>v+(b[i]-v)*k) as V3;
const vAdd=(a:V3,b:V3)=>a.map((v,i)=>v+b[i]) as V3;
const norm=(a:V3)=>{const n=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/n,a[1]/n,a[2]/n] as V3};
const DEG=Math.PI/180;

// Start pose, end pose, look start, look end, base fov (degrees of yaw), arc metres, roll swing degrees,
// push strength, whip degrees in the first 10 frames. Town axis runs along +z.
type Beat={p:V3;q:V3;l:V3;m:V3;fov:number;arc:number;roll:number;push:number;whip:number};
const BEAT:Record<number,Beat>={
 1:{p:[3,2.4,-8],q:[2.2,2.3,-6],l:[0,1.45,0],m:[.2,1.55,1],fov:44,arc:1.1,roll:4.5,push:1.0,whip:0},
 2:{p:[10,4,-42],q:[8,9,-36],l:[0,3,-15],m:[0,5,6],fov:48,arc:1.6,roll:3.6,push:.8,whip:0},
 3:{p:[.5,2.3,-10],q:[1.2,2.6,-8],l:[0,1.5,2],m:[0,1.7,4],fov:44,arc:1.4,roll:5.0,push:1.1,whip:0},
 4:{p:[63,2.8,-9],q:[62,2.5,-8],l:[60,1.5,0],m:[60,1.5,.7],fov:42,arc:.8,roll:3.4,push:1.2,whip:0},
 5:{p:[3.2,2.4,-10],q:[2.6,2.5,-8],l:[0,1.4,4],m:[0,1.5,6],fov:44,arc:1.2,roll:4.2,push:1.0,whip:0},
 6:{p:[-1.7,1.8,-30],q:[-1.4,1.9,-29],l:[0,1.6,-26],m:[0,1.6,-26],fov:38,arc:1.0,roll:5.0,push:1.4,whip:0},
 7:{p:[4,21,-8],q:[3,23,-4],l:[0,2,18],m:[0,1,20],fov:52,arc:2.2,roll:3.0,push:.9,whip:0},
 8:{p:[2,2.1,-32],q:[1,2,-30],l:[0,1,-25],m:[0,1.1,-25],fov:40,arc:1.1,roll:4.6,push:1.0,whip:24},
 9:{p:[1,1.1,3],q:[1.8,4.5,6],l:[0,.5,20],m:[0,1.2,23],fov:47,arc:1.5,roll:4.0,push:1.0,whip:0},
 10:{p:[1.8,4.5,6],q:[2.5,7.2,8],l:[0,1.2,23],m:[0,2.5,28],fov:47,arc:1.8,roll:3.8,push:.9,whip:18},
 11:{p:[1.4,2.5,-9],q:[1,4.4,-4],l:[0,2,5],m:[0,2.4,9],fov:44,arc:1.6,roll:4.4,push:1.2,whip:0}
};

// Catmull-Rom (uniform) over three points, u in 0..1 across the two segments: C1 continuous, so speed never dies.
function spline3(a:V3,b:V3,c:V3,u:number):V3{
 const s=clamp01(u)*2; // 0..2
 const i=Math.min(1,Math.floor(s)), t=s-i;
 const t2=t*t, t3=t2*t;
 const f=(p0:V3,p1:V3,p2:V3,p3:V3)=>p0.map((_,k)=>0.5*((2*p1[k])+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t2+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t3)) as V3;
 if(i===0){const p0=a; const p1=a,p2=b,p3=c; const v=f(p0,p1,p2,p3); return v;}
 const p0=a,p1=b,p2=c,p3=c; return f(p0,p1,p2,p3);
}

// per-shot arc midpoint: offset perpendicular to the view direction in XZ
function beatKeys(b:Beat):[V3,V3,V3]{
 const mid=vMix(b.p,b.q,.5), look=vMix(b.l,b.m,.5);
 const dir=norm([look[0]-mid[0],0,look[2]-mid[2]]);
 const perp:V3=[-dir[2],0,dir[0]];
 return [b.p, vAdd(mid,vAdd(perp.map(v=>v*b.arc) as V3,[0,b.arc*.06,0])), b.q];
}
const KEY=Object.fromEntries(Object.entries(BEAT).map(([k,b])=>[Number(k),beatKeys(b)])) as Record<number,[V3,V3,V3]>;

// roll programme: smooth swing through the shot + short kicks that land on impacts
type Kick={f:number;a:number};
const IMPACT:Record<number,Kick[]>={7:[{f:813,a:.085},{f:820,a:.05}],6:[{f:690,a:.04}],9:[{f:1120,a:.06}],3:[{f:470,a:.045}],11:[{f:1700,a:.05}]};

export function camAt(id:number,f:number):Cam{
 const s=SHOTS[id-1], b=BEAT[id], keys=KEY[id];
 const u=clamp01((f-s.a)/Math.max(1,s.b-s.a));
 const pos=spline3(keys[0],keys[1],keys[2],u);
 const look=spline3(b.l,b.m,b.m,u);
 // push: continuous, never zero, slightly stronger late (creep on holds)
 const push=b.push*(.030*u+.022*u*u);
 let fov=b.fov*(1-push);
 // roll programme: two smooth swings through the shot (0 -> +r -> -r*0.55 -> 0)
 const r=b.roll*DEG;
 let roll=r*Math.sin(Math.PI*(u*2.0-0.15))*(1-0.35*u);
 for(const k of IMPACT[id]||[]){const d=f-k.f;if(d>=0&&d<8)roll+=k.a*(1-d/8)*(d%2?-1:1);}
 // horizontal kick at every cut into a new place: a one-frame yaw jolt that dies in 4 frames
 if(u<4/Math.max(1,s.b-s.a)) roll+=0.012*(1-u*Math.max(1,s.b-s.a)/4);
 // whip pan: yaw offset that decays over the first ten frames
 let lookOut=look;
 if(b.whip){const w=b.whip*DEG*Math.max(0,1-(f-s.a)/10);if(w>0){const dx=look[0]-pos[0], dz=look[2]-pos[2];const c=Math.cos(w),sn=Math.sin(w);lookOut=[pos[0]+dx*c-dz*sn,look[1],pos[2]+dx*sn+dz*c];}}
 // shot 4 keeps its messenger beat: the camera holds on the doorway for the two extra frames it had in v2
 if(id===4&&f>551){const k=glide((f-551)/(s.b-551));lookOut=vMix(lookOut,[0,1.5,8],k);}
 // shot 11 lands on the rebuilt street: last 30 frames push to the brick corner
 if(id===11&&f>1710){const k=glide((f-1710)/30);const p2=vMix(pos,[2,2.7,-2.5],k);return {pos:p2,look:vMix(lookOut,[0,1.6,3],k),fov,roll};}
 return {pos,look:lookOut,fov,roll};
}
export const dofAt=(f:number)=>({cInf:([1,3,5,6,8].includes(shotAt(f).id)?12:0)});
export const FOREGROUND=[];
