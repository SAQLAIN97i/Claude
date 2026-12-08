import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {lam,Batch,V} from './build';
import {facadeHD,roofHD,beamHD,cobbleHD,stoneHD,brick,rep,ctex} from './paint';
import {NOINK} from './ink';
export function london(root:T.Group){
 const b=new Batch(),timber=lam('london-timber',()=>({map:beamHD(),color:'#78533d'})),roof=lam('london-roof',()=>({map:roofHD('#8e6656')})),ground=lam('london-cobbles',()=>({map:rep(cobbleHD(),12,30)})),stone=lam('london-stone',()=>({map:stoneHD()})),dark=lam('london-window',()=>({color:'#344352'})),ochre=lam('london-brick',()=>({map:brick(),color:'#b67959'}));
 function box(parent:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material){let a=new T.Mesh(new T.BoxGeometry(w,h,d),m);a.position.set(x,y,z);a.castShadow=true;a.receiveShadow=true;parent.add(a);return a}
 function beam(parent:T.Object3D,a:T.Vector3,c:T.Vector3,w:number,m=timber){let o=new T.Mesh(new T.BoxGeometry(w,a.distanceTo(c),w),m);o.position.copy(a).add(c).multiplyScalar(.5);o.quaternion.setFromUnitVectors(V(0,1,0),c.clone().sub(a).normalize());o.castShadow=true;parent.add(o);return o}
 const groundMesh=box(root,0,-.2,50,150,.4,140,ground);
 // Three interchangeable City states: close timber street, irregular firebreak, brick rebuilding.
 const city=new T.Group(),cleared=new T.Group(),rebuilt=new T.Group();root.add(city,cleared,rebuilt);
 const falling:T.Group[]=[];
 function house(parent:T.Group,side:number,z:number,n:number,isBrick=false){
  const g=new T.Group(),x=side*7.7,w=6.2,h=[7,8.4,9.8][n%3],depth=6.5;g.position.set(x,0,z);parent.add(g);
  let wall=lam(`london-facade-${isBrick}-${n%3}`,()=>({map:facadeHD(`ldn-${isBrick}-${n%3}`,6.2,h,{wall:['#cab89e','#d4c6ad','#baaa91'][n%3],shutter:'#596570',timber:!isBrick,brick:isBrick})}));
  box(g,0,h/2,0,w,h,depth,wall);
  // Jettied upper storeys, structural exposed dark timber, and gabled tile roof.
  if(!isBrick){box(g,-side*.22,h*.72,0,w+.45,h*.46,depth+.15,wall);for(const yy of [.18,2.8,5.5,h-.05])box(g,0,yy,0,w+.52,.19,depth+.3,timber);
   for(const zz of [-depth/2-.12,depth/2+.12]){for(const xx of [-w/2,0,w/2])box(g,xx,h/2,zz,.16,h,.15,timber);for(const xx of [-w/2,w/2])beam(g,V(xx,2.9,zz),V(0,5.4,zz),.14)}}
  const verts=new Float32Array([-w/2-.35,h,-3.6,w/2+.35,h,-3.6,0,h+2.2,-3.6,-w/2-.35,h,3.6,0,h+2.2,3.6,w/2+.35,h,3.6]);let geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(verts,3));geo.setIndex([0,1,2,3,4,5,0,2,4,0,4,3,1,5,4,1,4,2]);geo.computeVertexNormals();let rr=new T.Mesh(geo,roof);rr.castShadow=true;g.add(rr);
  box(g,1.6,h+1.9,1, .65,2,.7,isBrick?ochre:stone);
  // Windows on lane-facing side, wooden mullions even in rebuilt variant.
  for(let yy=1.65;yy<h-.5;yy+=2.6)for(let zz=-1.8;zz<=1.8;zz+=3.6){let wx=-side*(w/2+.28);box(g,wx,yy,zz,.08,1.15,.85,dark);box(g,wx-side*.05,yy,zz,.1,1.2,.07,timber);box(g,wx-side*.05,yy,zz,.1,.07,.9,timber)}
  return g;
 }
 for(let k=0;k<11;k++)for(const side of [-1,1]){
  const z=-12+k*7.0;let a=house(city,side,z,k+ (side===1?1:0));
  if(z<9||z>30)house(cleared,side,z,k+(side===1?1:0));
  else if(k===4){let g=house(cleared,side,z,k);falling.push(g)}
  house(rebuilt,side,z,k+(side===1?1:0),true);
 }
 // Parallel blocks give the City depth and keep an adjacent unburnt lane visible beyond the clearance.
 for(let k=0;k<14;k++)for(const side of [-1,1])for(const target of [city,cleared,rebuilt]){
  const g=house(target,side,-12+k*7,k,target===rebuilt);g.position.x+=side*13;
 }

 for(const target of [city,cleared,rebuilt])for(let j=-2;j<=2;j++){
  const g=house(target,1,83,j+3,target===rebuilt);g.position.x=j*6.4;
 }
 // Quay and Thames; landing stairs, three independent animated rowing boats.
 box(root,0,-1,-21,60,2,4,stone);box(root,0,-.3,-26,12,.6,8,stone);
 for(let i=0;i<5;i++)box(root,0,-.2-i*.24,-23-i*.45,4,.22,1,stone);
 const water=new T.Mesh(new T.PlaneGeometry(300,90,1,1),new T.MeshLambertMaterial({color:'#378ca5'}));water.rotation.x=-Math.PI/2;water.position.set(0,-1.45,-68);root.add(water);
 const ripples:T.Mesh[]=[];for(let i=0;i<50;i++){let r=box(root,-60+(i*17.31)%120,-1.42,-26-(i*7.7)%65,1+(i%3),.025,.06,new T.MeshBasicMaterial({color:i%3?'#63afbd':'#b0d4d4'}));r.layers.set(NOINK);ripples.push(r)}
 const boats:T.Group[]=[];for(let i=0;i<4;i++){let g=new T.Group();g.position.set(-13+i*9,-.9,-29-i%2*7);g.rotation.y=.3+i*.4;root.add(g);box(g,0,0,0,2,.35,4.6,timber);for(const s of [-1,1])box(g,s*.94,.3,0,.12,.65,4.7,timber);for(const z of [-1.2,.2,1.3])box(g,0,.27,z,1.9,.13,.22,timber);beam(g,V(-2.2,.7,-.2),V(2.2,.7,.6),.1);boats.push(g)}
 // Whitehall chamber: camera sees open fourth wall, warm panelling, tall unlettered windows.
 const room=new T.Group();root.add(room);box(room,60,-.05,0,13,.1,15,timber);box(room,60,3.6,6,13,7.2,.4,stone);box(room,66.3,3.6,0,.4,7.2,12,stone);
 for(let x=55;x<66;x+=2){box(room,x,1.2,5.7,1.8,2.3,.1,timber);box(room,x,4.5,5.7,1.2,2.7,.1,dark)}
 const table=new T.Group();room.add(table);box(table,62,1.1,2,2.6,.15,1.4,timber);for(const x of [61,63])for(const z of [1.5,2.5])box(table,x,.5,z,.1,1,.1,timber);
 // Saved belongings, cart, plain chair and closed barrel.
 const cart=new T.Group();root.add(cart);box(cart,-1.8,.65,-2.8,1.8,.25,2.5,timber);box(cart,-1.8,1,-2.6,1.2,.65,1,timber);
 for(const x of [-2.8,-.8]){let wheel=new T.Mesh(new T.TorusGeometry(.48,.085,6,20),timber);wheel.rotation.y=Math.PI/2;wheel.position.set(x,.5,-2.8);cart.add(wheel)}
 beam(cart,V(-2.4,.7,-4),V(-2.4,1,-6),.1);beam(cart,V(-1.2,.7,-4),V(-1.2,1,-6),.1);
 cart.position.set(2,0,1);
 const chest=new T.Group();root.add(chest);box(chest,0,.7,3.8,1.5,.9,.8,timber);for(const x of [-.5,.5])box(chest,x,.7,3.35,.08,.95,.05,dark);
 const chair=new T.Group();root.add(chair);box(chair,-1.7,.55,-25.4,.6,.12,.6,timber);box(chair,-1.7,1,-25.1,.6,.9,.12,timber);for(const x of [-1.95,-1.45])for(const z of [-25.65,-25.15])box(chair,x,.25,z,.06,.5,.06,timber);
 const barrel=box(root,3.2,.45,11,.65,.9,.65,timber);
 // Rubble strip stays irregular; no magical barrier.
 const rubble=new T.Group();root.add(rubble);for(let i=0;i<90;i++){let xx=-9+(i*4.73)%18,zz=8+(i*1.37)%22;let a=box(rubble,xx,.1+(i%3)*.08,zz,.4+(i%3)*.18,.25+(i%4)*.1,.4, i%4?stone:timber);a.rotation.set(.1*(i%3),i*.8,.15*(i%4))}
 // New brick piles and scaffold keep construction active in ending.
 const works=new T.Group();root.add(works);for(let i=0;i<18;i++)box(works,3+(i%3)*.3,.15+Math.floor(i/6)*.17,5+Math.floor(i%6/3)*.35,.28,.15,.32,ochre);
 for(const x of [-4.1,-3.1])for(const z of [27,32])beam(works,V(x,0,z),V(x,5.3,z),.1);for(const yy of [1.2])box(works,-3.6,yy,29.5,1.4,.12,6,timber);

 // Static meshes share material batches; retain the two folding wall groups separately.
 function mergeGroup(g:T.Group,skip:T.Object3D[]=[]){g.updateMatrixWorld(true);const inv=g.matrixWorld.clone().invert(),groups=new Map<T.Material,T.BufferGeometry[]>(),remove:T.Mesh[]=[];g.traverse(a=>{if(!(a instanceof T.Mesh)||skip.some(q=>{let p:T.Object3D|null=a;while(p){if(p===q)return true;p=p.parent}return false}))return;let m=a.material as T.Material,geo=a.geometry.clone().applyMatrix4(inv.clone().multiply(a.matrixWorld));if(!geo.attributes.uv)geo.setAttribute('uv',new T.BufferAttribute(new Float32Array(geo.attributes.position.count*2),2));if(geo.index)geo=geo.toNonIndexed();let l=groups.get(m)||[];l.push(geo);groups.set(m,l);remove.push(a)});for(const a of remove)a.removeFromParent();for(const [m,gs] of groups){let geo=mergeGeometries(gs,false);if(geo){let mesh=new T.Mesh(geo,m);mesh.castShadow=true;mesh.receiveShadow=true;g.add(mesh)}}}
 for(const g of [city,cleared,rebuilt,room,cart,chest,chair,rubble,works])mergeGroup(g,g===cleared?falling:[]);
 b.build(root);
 return {city,cleared,rebuilt,room,cart,chest,chair,barrel,rubble,works,falling,boats,ripples,water};
}
