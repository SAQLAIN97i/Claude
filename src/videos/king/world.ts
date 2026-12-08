import * as THREE from "three";
import {Kit,V} from './build'; import {ctex,cloudHD} from './paint'; import {Pen,fxBlob} from './toon';
import {LIGHTS,LOOK,LightPreset} from './lights'; import {TONE,CHAR,untone} from './shade'; import {NOINK} from './ink';
import {Pool,Actor,stage} from './cast'; import {london} from './london';
import {FPS,SHOTS,camAt,V3,smooth} from './story';
type ShotDef=typeof SHOTS[number];
export const loadKit=()=>Promise.resolve({} as Kit);
/** sun disc (solid, soft rim) and the flat golden halo (lighting.md 6 / depth.md 6.4: r50 13-26 % of the frame width) */
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});
/** per-shot sun override (lighting.md 9.1 notes: front-light the town wide); story.ts ShotDef sunAz/sunEl win if present */
// shot 12: the park is ringed by trees and houses, so a low sun ahead-right puts the whole lawn in their shadow
const SUN_SHOT: Record<number, { az?: number; el?: number }> = { 2: { az: 120 }, 11: { az: -70, el: 8 }, 12: { az: -30, el: 18 } };
const smokeTex = () => ctex("smoke", 256, 256, (g) => {
  const p = new Pen(g);
  for (const [x, y, r, c] of [[90, 150, 60, "#8f8d96"], [150, 120, 70, "#a3a1aa"], [170, 165, 55, "#8f8d96"], [120, 100, 50, "#b4b2ba"]] as const) p.ell(x, y, r, r * 0.85, c, 0);
});

export class World {
 root=new THREE.Group(); private pool=new Pool();private actors:Actor[]=[];
 private hemi:THREE.HemisphereLight;private sun:THREE.DirectionalLight;private fill:THREE.DirectionalLight;
 private sky:THREE.Mesh;private skyMat:THREE.ShaderMaterial;
 private fog=new THREE.Fog('#bccbec',25,420);private sunDisc:THREE.Sprite;private sunHalo:THREE.Sprite;
 private sunCache=new Map<number,THREE.Vector3>();private cloudMaps:any;private clouds:THREE.Mesh[]=[];
 private city:ReturnType<typeof london>;private fires:THREE.Mesh[]=[];private smoke:THREE.Sprite[]=[];private embers:THREE.Mesh[]=[];private shadows:THREE.Mesh[]=[];
 constructor(kit:Kit){const R=this.root;
    // ---- sky + light ----
    // sky: 5 colour stops by elevation (textures.md 5.2 #5 + depth.md 2/6.5), written as tone-map-inverted linear values
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, depthTest: true,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)) };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK);
      this.clouds.push(m); R.add(m);
    }


 this.city=london(R);
 const flame=ctex('fire',128,256,g=>{let gr=g.createLinearGradient(0,0,0,256);gr.addColorStop(0,'#ff772c');gr.addColorStop(.6,'#ffb738');gr.addColorStop(1,'#fff2b0');g.fillStyle=gr;g.beginPath();g.moveTo(64,0);g.bezierCurveTo(110,100,30,110,122,210);g.quadraticCurveTo(64,290,5,210);g.bezierCurveTo(15,110,70,110,64,0);g.fill()});
 for(let i=0;i<24;i++){let m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:flame,color:new THREE.Color(2.2,1.4,.8),transparent:true,alphaTest:.05,depthWrite:false,side:THREE.DoubleSide}));m.layers.set(NOINK);m.position.set((i%2?-1:1)*(4.9+(i%3)*.9),2+(i%3),14+Math.floor(i/2)*3);R.add(m);this.fires.push(m)}
 const smokeMap=ctex('londonSmoke',128,128,g=>{let gr=g.createRadialGradient(64,64,12,64,64,64);gr.addColorStop(0,'rgba(74,62,83,.75)');gr.addColorStop(1,'rgba(74,62,83,0)');g.fillStyle=gr;g.fillRect(0,0,128,128)});
 for(let i=0;i<18;i++){let a=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeMap,transparent:true,depthWrite:false}));a.layers.set(NOINK);R.add(a);this.smoke.push(a)}
 for(let i=0;i<35;i++){let m=new THREE.Mesh(new THREE.SphereGeometry(.025+(i%3)*.012,4,3),new THREE.MeshBasicMaterial({color:new THREE.Color(2.8,1,.15)}));m.layers.set(NOINK);R.add(m);this.embers.push(m)}
 const sh=ctex('contactLondon',64,64,g=>{let gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(31,25,40,.5)');gr.addColorStop(1,'rgba(31,25,40,0)');g.fillStyle=gr;g.fillRect(0,0,64,64)});
 for(let i=0;i<24;i++){let m=new THREE.Mesh(new THREE.PlaneGeometry(.9,.6),new THREE.MeshBasicMaterial({map:sh,transparent:true,depthWrite:false}));m.rotation.x=-Math.PI/2;m.layers.set(NOINK);R.add(m);this.shadows.push(m)}
 }
  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const ss = s as ShotDef & { sunAz?: number; sunEl?: number };
    const az = THREE.MathUtils.degToRad(ss.sunAz ?? SUN_SHOT[id]?.az ?? L.az), el = THREE.MathUtils.degToRad(ss.sunEl ?? SUN_SHOT[id]?.el ?? L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az); // screen right = (-fz, fx)
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }

 update(id:number,f:number,cam:THREE.PerspectiveCamera,scene:THREE.Scene){const t=f/FPS,s=SHOTS[id-1],L=LIGHTS[s.light];
    // ---- camera ----
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK); // sky, clouds, smoke and sun sprites live on the no-ink layer but are still rendered
    // ---- light rig (lighting.md 9.4): camera-relative sun frozen per shot, two-tone uniforms, shadow fit ----
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
    if (s.light === "golden") Rr = Math.max(Rr, 30); // el 7: 2 m cards throw ~16 m shadows, houses much longer
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0; // not used by the two-tone shading
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...LOOK[s.light].bounce); TONE.uSat.value = LOOK[s.light].sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    // ---- sky, fog (colour = horizon colour, linear fogNear -> fogFar), sun disc + halo, clouds ----
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;
    const showSun = s.light === "golden";
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[s.light][i % 4];
    }

 const o=this.city,late=id>=7&&id<=10;
 o.city.visible=!late&&id!==11;o.cleared.visible=late;o.rebuilt.visible=id===11;o.rubble.visible=late;o.works.visible=id===11;
 o.room.visible=id===4&&f<552;o.cart.visible=id===1;o.chest.visible=id===3;o.chair.visible=id===8;o.barrel.visible=id===5;
 const collapse=id===7?smooth((f-813)/25):1;
 for(let i=0;i<o.falling.length;i++){let g=o.falling[i];g.visible=id===7&&collapse<.999;g.rotation.z=(i?-1:1)*collapse*1.45;g.position.y=-collapse*5}
 for(let i=0;i<o.boats.length;i++){let a=o.boats[i];a.position.y=-.9+.07*Math.sin(t*1.5+i);a.rotation.z=.025*Math.sin(t+i);a.position.x=-13+i*9+Math.sin(t*.15+i)*.8}
 for(let i=0;i<o.ripples.length;i++)o.ripples[i].position.x=-60+(i*17.31+t*.35)%120;
 const burning=id>=3&&id<=10;
 for(let i=0;i<this.fires.length;i++){let a=this.fires[i];const zz=late?-5+Math.floor(i/2)*3:14+Math.floor(i/2)*3;a.position.z=zz;a.visible=burning&&(!late||zz<8);a.quaternion.copy(cam.quaternion);let k=1+.22*Math.sin(t*9+i*1.7);a.scale.set((1.3+i%3*.3)*k,(2.3+i%4*.6)*(2-k),1)}
 for(let i=0;i<this.smoke.length;i++){let a=this.smoke[i],v=(t*.07+i*.071)%1;a.visible=burning;a.position.set(-7+(i%4)*4+v*12,7+v*17,16+Math.floor(i/4)*7);a.scale.setScalar(5+v*10);(a.material as THREE.SpriteMaterial).opacity=.6*(1-v)}
 for(let i=0;i<this.embers.length;i++){let a=this.embers[i],v=(t*.22+i*.113)%1;a.visible=burning&&id!==8;a.position.set(-7+v*15,1+v*7,10+i%8*3);a.scale.setScalar(.6+.5*Math.sin(t*8+i))}
 const places=stage(id,f);let ai=0;
 for(const p of places){while(this.actors.length<=ai)this.actors.push(new Actor(this.root));let a=this.actors[ai];
 const sc=p.scale??1;a.r=this.pool.req(p.key,600,1000,1,p.draw);a.mesh.visible=true;a.mesh.position.set(p.x,p.y,p.z);a.mesh.rotation.set(0,Math.atan2(cam.position.x-p.x,cam.position.z-p.z),0);a.mesh.scale.setScalar(sc);a.mesh.castShadow=L.actorShadow;
 let sh=this.shadows[ai];if(sh){sh.visible=true;sh.position.set(p.x,.012,p.z);sh.scale.setScalar(sc)}ai++}
 for(let i=ai;i<this.actors.length;i++)this.actors[i].mesh.visible=false;for(let i=ai;i<this.shadows.length;i++)this.shadows[i].visible=false;
 this.pool.flush();for(let i=0;i<ai;i++)this.actors[i].bind();
 return focus;
 }
}
