// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so soldiers marching in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, swingKid, soldier, townsfolk, OFFICER, KID, PARENT, fxNote, fxBurst, fxSplash, fxStars, fxCreak, fxRing, fxBlob, fxShadow, fxContact, fxPlank, fxDrum,
  Outfit, Expr, FrontOpts, SideOpts,
} from "./toon";
import {
 FPS, SHOTS, V3,
} from "./story";
import { LIGHTS } from "./lights";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

// ---------------- canvas pool ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216; // metres per design unit: 1000 units = 2.16 m
export const SU_SWING = 2.3 / 1830; // swing canvas: rope of 1830 units = 2.3 m
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);
/** world roots that hold actors (to find the scene's sun when world.ts does not pass it) */
const ROOTS = new Set<THREE.Object3D>();

/** lit flat character: cardShade() material, receives shadows (dims to the bright floor only), casts its silhouette
 *  when world.ts says so (golden). Drawn after the contact blobs (renderOrder 1). */
export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    // rim width is in output pixels: tell the card shader the render height (1920 = 1080 x 1920 frame)
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
    ROOTS.add(parent);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}
/** unlit effect card: hard cut-out (ink drawings), soft see-through (dust, mist) or a multiply ground blob */
export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      // no mipmaps: at grazing views the mip chain averages the blob with its white surround and it fades out
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    }
    else { this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0; }
  }
}


export type Place={key:string;draw:(p:Pen)=>void;x:number;y:number;z:number;scale?:number};
const OUTFITS:Outfit[]=[
 {jacket:'#455977',pants:'#594330',boots:'#32272c',hat:'tophat',skin:'#ffe2c2'},
 {jacket:'#8c3b4a',pants:'#544b49',boots:'#32272c',hat:'bonnet',dress:'#a67639',skin:'#f5c9a0'},
 {jacket:'#b57b3f',pants:'#465b6d',boots:'#40302a',hat:'cap',cap:'#5a4e43',build:'kid'},
 {jacket:'#4f625a',pants:'#594b42',boots:'#362c2c',hat:'cap',cap:'#5b4a38'},
 {jacket:'#b3aaa0',pants:'#344d64',boots:'#382c2c',hat:'cap',cap:'#394f66'},
 {jacket:'#503c49',pants:'#332f3d',boots:'#302830',hat:'hair',hair:'#291e25',buttons:'#bc9956'},
 {jacket:'#6b6950',pants:'#574434',boots:'#30262b',hat:'tophat',skin:'#ecd0b6'}
];
export function stage(id:number,f:number){
 const s=SHOTS[id-1],t=f/FPS,u=(f-s.a)/(s.b-s.a),places:Place[]=[];
 function add(i:number,x:number,z:number,walk=false,sit=false,scale=1,hammer=false){
  const phase=Math.round(((t*(walk?1.12:.38)+i*.13)%1)*24)/24,blink=(f+i*19)%67<4;
  const expr:Expr=id===11?'relief':id>=3?'nervous':'neutral';
  const o=OUTFITS[i%7];
  places.push({key:`${i%7}-${phase}-${blink}-${expr}-${sit}-${hammer}`,x,y:0,z,scale,
   draw:p=>{bodyFront(p,o,{phase,expr,mode:sit?'sit':walk?'stroll':'stand',blink,seed:i%7+2,prop:hammer?['hammer',(Math.sin(t*7)+1)/2]:null,headTilt:0.025*Math.sin(t*.8+i)});
    if(i%7===5){ // white falling collar and long Restoration curls; no crown
      p.poly([[238,480],[300,500],[362,480],[345,530],[300,512],[255,530]],'#eee1c9',5);
      for(const side of [-1,1])for(let j=0;j<3;j++)p.ell(300+side*(100+j%2*7),345+j*37,18,28,'#291e25',5);
    }
   }});
 }
 if(id===1){add(0,-1,0);add(1,.1,-.2);add(2,.7,.1,false,false,.8);add(5,1.0,4);add(6,2.3,4.1)}
 else if(id===2){for(let i=0;i<14;i++)add(i%5,-3+(i%4)*1.8,-17+Math.floor(i/4)*4,true)}
 else if(id===4&&f<552){add(5,60,1);add(6,59.3,-1.6-u*1.8,true)}
 else if(id===3){add(0,-1,3-u*.7,true);add(1,.2,3.3-u*.7,true);add(2,1,2.8-u*.7,true,false,.8);for(let i=3;i<13;i++)add(i%5,-2+(i%4)*1.3,9+Math.floor(i/4)*3-u*1.8,true)}
 else if(id===4||id===5){for(let i=0;i<8;i++)add(i%2?4:3,-2.4+(i%4)*1.4,5+Math.floor(i/4)*4-u*1.4,true);add(0,-1,-1,true);add(1,.2,-.5,true)}
 else if(id===6||id===8){add(0,-.8,-25,false,id===8);add(1,.3,-25,false,id===8);add(2,.9,-25,false,id===8,.8);for(let i=3;i<11;i++)add(i%5,-3+(i%4)*2,-22+Math.floor(i/4)*2,false,id===8)}
 else if(id===11){for(let i=0;i<5;i++)add(3+i%2,-3+(i%2)*6,8+i*4,false,false,1,true);add(0,-.8,3+u*.4,u<.5);add(1,.4,3.5+u*.4,u<.5);add(2,1,3+u*.4,u<.5,false,.8)}
 else {for(let i=0;i<12;i++)add(i%5,-3+(i%4)*2,31+Math.floor(i/4)*2,true)}
 return places;
}
