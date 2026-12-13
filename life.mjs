import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import * as T from "three";
import {planRoute} from "./routes.mjs";
const V=(...p)=>new T.Vector3(...p), clamp=v=>Math.min(1,Math.max(0,v)),smooth=t=>clamp(t)**2*(3-2*clamp(t)),mix=(a,b,t)=>a+(b-a)*t;
const rnd=a=>a[Math.floor(Math.random()*a.length)], $=id=>document.getElementById(id);
const cube=new T.BoxGeometry(),orb=new T.SphereGeometry(1,14,10),tube=new T.CylinderGeometry(.5,.5,1,16),inks=new Map();
function group(parent,x=0,y=0,z=0){let g=new T.Group();parent.add(g);g.position.set(x,y,z);return g}
function part(g,c,x,y,z,w,h,d,shape=cube){
 if(!inks.has(c))inks.set(c,new T.MeshStandardMaterial({color:c,roughness:.7}));
 let m=new T.Mesh(shape,inks.get(c));m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=true;g.add(m);return m
}
function ball(g,c,x,y,z,w,h,d){return part(g,c,x,y,z,w,h,d,orb)}
// Normalised knee, pelvis and shoulder heights measured on Anny MPFB2 macrodetail targets.
const sizes={baby:[.225,.455,.718,.74],child:[.272,.539,.78,1.18],teen:[.277,.53,.787,1.52],young:[.28,.519,.794,1.73],old:[.283,.523,.789,1.62]};
// Key poses sampled by phase from En3D StandardWalk (36 frames), slowed for indoor walking.
const stride=[0,.47,.92,.78,.43,.08,-.34,-.8,-1,-.83,-.45,-.12];
// Cache each rig independently across inspections.
const rigs=new Map();
function loadVisitor(role){
 if(!rigs.has(role))rigs.set(role,new GLTFLoader().loadAsync('./'+role+'-13.glb').then(({scene:root})=>{
  const bones={};
  root.traverse(o=>{
   if(o.isBone)bones[o.name]=o;
   if(o.isMesh){
    o.castShadow=true;o.receiveShadow=false;o.frustumCulled=false;
    const mat=o.material;
    if(mat.name.endsWith('_Likeness')){
     mat.emissiveMap=mat.map;mat.emissive.setRGB(.42,.39,.36);
    }
    if(mat.name.endsWith('_Catchlight'))mat.emissive.setRGB(.6,.6,.6);
   }
  });
  for(const key of ['head','spine_02','pelvis','thigh_l','thigh_r','calf_l','calf_r','upperarm_l','upperarm_r','lowerarm_l','lowerarm_r'])
   if(!bones[key])throw Error('Missing joint '+key);
  return {root,pose(action,t){
   const walk=action==='walk',think=action==='think',wave=action==='wave',tap=action==='tap';
   const phase=t*5.95,swing=walk?Math.sin(phase):0;
   bones.pelvis.position.y=.9+(walk?.032*Math.abs(swing):.004*Math.sin(2*t));
   bones.spine_02.rotation.y=swing*.09;
   bones.head.rotation.set(think?.14:wave?0:-.08,Math.sin(t*1.6)*(action==='look'?.52:.09),think?.09:0);
   for(const side of ['l','r']){
    const sign=side==='l'?1:-1,reach=side==='r',step=sign*swing;
    bones['thigh_'+side].rotation.x=-step*.43-(tap&&reach?.09*(1+Math.sin(t*6)):0);
    bones['calf_'+side].rotation.x=walk?.58*Math.max(0,sign*Math.cos(phase)):0;
    bones['upperarm_'+side].rotation.set(reach&&wave?-1.25:reach&&think?-.46:step*.31,0,sign*(reach&&wave?.78:.045));
    bones['lowerarm_'+side].rotation.set(reach&&wave?-1.33:reach&&think?-1.88:-.08-Math.abs(step)*.13,0,reach&&wave?.32*Math.sin(t*6):reach&&think?.64:0);
    if(action==='door'&&!reach){
     bones.upperarm_l.rotation.set(-1.0,0,.22);
     bones.lowerarm_l.rotation.set(-.58,0,.24);
     bones.head.rotation.x=.16
    }
   }
  }};
 }).catch(error=>{rigs.delete(role);throw error}));
 return rigs.get(role)
}
function person(parent,p){
 const {age,female,color,boss,driver}=p,[k,hip,shoulder,h]=sizes[age],suit=boss||driver,
 skin=boss?0xb97552:0xe6a67f,hair=age==='old'?0xbeb7ac:boss?0x291c19:female?0x593328:0x382625,
 root=group(parent),body=group(root),head=group(body,0,.904,0),dark=0x24202a,legs=[],arms=[];
 root.scale.setScalar(h+(female?0:.08));
 const r=age==='baby'?.137:age==='child'?.11:.094;
 head.position.y=1-r;
 ball(head,skin,0,0,0,r*.87,r,r*.86);
 ball(head,hair,0,r*.48,-.012,r*.91,r*.62,r*.84);
 if(female)ball(head,hair,0,-.017,-r*.6,r,.124,.05);
 if(age==='old'&&female)ball(head,hair,0,r*.94,-.052,.046,.045,.045);
 if(boss){ball(head,hair,0,-.052,.013,.075,.05,.07);ball(head,skin,0,-.009,.035,.071,.061,.051)}
 for(const i of [-1,1]){
  ball(head,skin,i*r*.85,-.009,0,.013,.02,.013);
  ball(head,0xfff6eb,i*.032,0,r*.8,.012,.008,.006);
  ball(head,boss?0x34221c:0x473732,i*.032,0,r*.842,.007,.008,.005);
  ball(head,0xfff9ed,i*.032-.002,.003,r*.89,.0022,.0022,.0022);
  if(age==='old'){
   ball(head,0x594747,i*.032,-.013,r*.85,.026,.0025,.003);
   ball(head,0x594747,i*.057,0,r*.83,.002,.015,.004);
  }
  if(female&&age!=='baby')ball(head,hair,i*r*.82,.004,-.01,.021,.079,.052);
  if(boss)ball(head,hair,i*.062,-.023,.031,.012,.045,.023).rotation.x=-.28;
  part(head,hair,i*.032,.016,r*.8,.031,.006,.007).rotation.z=i*.025;
 }
 ball(head,skin,0,-.014,r*.86,.011,.012,.012);
 for(let j=-3;j<=3;j++)ball(head,0x783f3a,j*.006,-.036+j*j*.00078,r*.81,.004,.0028,.005);
 part(body,skin,0,shoulder+.037,0,.084,.09,.083,tube);
 const width=boss?.147:.123;
 ball(body,color,0,(hip+shoulder)/2,0,width,(shoulder-hip)*.69,.081);
 part(body,color,0,hip+.08,0,width*1.75,.18,.141,tube);
 if(suit){part(body,0xfffaf8,0,shoulder-.065,.077,.068,.167,.012);for(let i of [-1,1])part(body,color,.043*i,shoulder-.077,.086,.038,.187,.013).rotation.z=i*.31}
 for(const i of [-1,1]){
  let leg=group(body,i*.052,hip,0),shin=group(leg,0,k-hip,0),arm=group(body,i*width,shoulder-.01),fore=group(arm,0,-.145,0);
  legs.push([leg,shin]);arms.push([arm,fore]);
  part(leg,dark,0,(k-hip)/2,0,.094,hip-k+.033,.10,tube);
  part(shin,dark,0,-k*.45,0,.082,k*.93,.083,tube);
  ball(shin,suit?0x171622:0xf4eade,0,-k+.032,.022,.048,.033,.078);
  ball(arm,color,0,-.062,0,.046,.109,.049);
  part(fore,color,0,-.052,0,.073,.13,.075,tube);
  ball(fore,skin,0,-.139,0,.034,.044,.035);
 }
 // Tailoring, collars, cuffs and ankle details.
 for(const i of [-1,1]){
  ball(body,color,i*width*.69,shoulder-.019,0,width*.52,.05,.072);
  ball(body,suit?0xfffbef:0xf1d9b4,i*.031,shoulder+.002,.062,.032,.013,.022).rotation.z=i*.46;
  const [leg,shin]=legs[i<0?0:1],fore=arms[i<0?0:1][1];
  ball(leg,dark,0,k-hip,0,.044,.048,.047);
  ball(fore,color,0,0,0,.038,.039,.04);
  part(fore,suit?0xfff7e9:color,0,-.111,0,.078,.02,.08,tube);
  ball(shin,0x332a34,0,-k+.014,.022,.049,.013,.078);
  ball(fore,skin,-i*.027,-.14,.024,.012,.021,.012);
 }
 if(suit){
  ball(body,boss?0x782834:0x1d2937,0,shoulder-.054,.09,.013,.073,.007);
  part(body,0xfaf3e4,.081,shoulder-.07,.076,.032,.009,.009).rotation.z=.13;
  for(let i=0;i<2;i++)ball(body,0xbda77b,0,hip+.13-i*.045,.083,.005,.005,.005);
 }else if(age!=='baby')part(body,0x574454,0,hip+.034,0,width*1.79,.021,.15,tube);
 const bag=group(body,.218,0,0),book=group(body,0,hip+.098,.207),phone=group(arms[0][1],0,-.16,0);
 part(bag,0x392c40,0,.128,0,.14,.237,.19);part(bag,color,0,.126,0,.147,.202,.16);part(bag,dark,0,.24,0,.026,.114,.023);
 part(book,0xf2cd83,0,0,0,.223,.016,.133);book.rotation.x=.54;
 part(phone,dark,0,0,0,.067,.019,.112);
 function pose(action,t){
  const phase=t*10%12,i=Math.floor(phase),s=mix(stride[i],stride[(i+1)%12],phase-i),walk=action==='walk'||action==='bag',sit=['sit','bath','wc','tvSit'].includes(action),read=action==='read';
  bag.visible=action==='bag';book.visible=read;phone.visible=action==='self';
  body.position.y=walk?-.054*s*s:sit?.45/root.scale.y-hip:.004*Math.sin(3*t);
  body.rotation.y=walk?.092*s:0;
  body.rotation.z=walk?.021*s:action==='think'?.035:0;
  head.rotation.y=action==='look'?.76*Math.sin(t*2):.08*Math.sin(t*2);
  head.rotation.x=read?.43:action==='think'?-.18:.02;
  legs.forEach(([a,b],j)=>{
   const v=j?-s:s,[u,f]=arms[j];
   a.rotation.x=sit?-1.53:walk?v*.44:action==='tap'&&j?.1*Math.sin(t*12):0;
   b.rotation.x=sit?1.53:walk?.62*Math.max(0,(j?1:-1)*Math.cos(phase*Math.PI/6)):0;
   u.rotation.z=j? .13:-.13;
   u.rotation.x=walk?-v*.42:read?-.81:sit?-.48:-.04;
   f.rotation.x=read?-1.05:-.14;
   if(action==='bag'&&j)u.rotation.x=f.rotation.x=0;
   if(action==='think'&&!j){u.rotation.x=-.77;f.rotation.x=-1.94+.12*Math.sin(9*t);f.rotation.z=.59}else f.rotation.z=0;
   if(action==='self'&&!j){u.rotation.x=-2.08;u.rotation.z=-.48}
   if(action==='wave'&&j){u.rotation.z=2.65+.3*Math.sin(t*6)}
   if(['use','bath','door'].includes(action)){u.rotation.x=-1.15+.23*Math.sin(5*t+j);f.rotation.x=-.45}
  });
 }
 pose('idle',0);return {root,pose,p,route:[],wait:0,act:'idle'}
}
// Cross-sections along the wheelbase. Radii taper in both axes at each end.
const carParts=new Map();
function shell(parent,key,sections,color,shine=.26){
 let geo=carParts.get(key);
 if(!geo){
  const curve=new T.CatmullRomCurve3(sections.map(([x,y,h])=>V(x,y,h)));
  const widths=new T.CatmullRomCurve3(sections.map(([x,,,w])=>V(x,w,0)));
  const vertices=[],indices=[],n=56,rings=72;
  const round=x=>Math.sign(x)*Math.pow(Math.abs(x),.58);
  for(let i=0;i<=rings;i++){
   const a=curve.getPoint(i/rings),w=widths.getPoint(i/rings).y;
   for(let j=0;j<n;j++){
    const t=j*2*Math.PI/n,s=round(Math.sin(t));
    vertices.push(a.x,a.y+a.z*s,w*round(Math.cos(t))*(1-.065*s));
    if(i){const b=i*n+j,c=i*n+(j+1)%n;indices.push(b-n,b,c,c,c-n,b-n)}
   }
  }
  geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();
  carParts.set(key,geo)
 }
 if(!carParts.has(color))carParts.set(color,new T.MeshStandardMaterial({color,roughness:shine,metalness:.36,side:T.DoubleSide}));
 const m=new T.Mesh(geo,carParts.get(color));parent.add(m);m.castShadow=m.receiveShadow=true;return m
}
let sedanLoad;
function loadSedan(){
 return sedanLoad??=new GLTFLoader().loadAsync('./sedan-13.glb').then(({scene})=>{
  const wheels=scene.children.filter(o=>o.name.startsWith('Wheel')),door=scene.getObjectByName('Door');
  if(!door||wheels.length!==4)throw Error('Incomplete W223');
  // Soft bands of sky and trees for the paint and glazing, without an external HDR map.
  const sky=document.createElement('canvas');sky.width=512;sky.height=256;
  const ctx=sky.getContext('2d'),grad=ctx.createLinearGradient(0,0,0,256);
  for(const [y,c] of [[0,'#282a30'],[.39,'#555962'],[.48,'#182720'],[.52,'#f8f3de'],[.64,'#a0c8e6'],[.85,'#f6fbff'],[1,'#637f9a']])grad.addColorStop(y,c);
  ctx.fillStyle=grad;ctx.fillRect(0,0,512,256);
  const env=new T.CanvasTexture(sky);env.mapping=T.EquirectangularReflectionMapping;env.colorSpace=T.SRGBColorSpace;
  scene.traverse(o=>{
   if(!o.isMesh)return;
   o.castShadow=true;
   const m=o.material;
   if(/Onyx|Glass|Chrome|Alloy/.test(m.name)){m.envMap=env;m.envMapIntensity=.78}
   if(m.name.endsWith('_Glass')){m.color.setHex(0x294058);m.roughness=.21}
   if(m.name.endsWith('_LED'))m.emissiveIntensity=2;
  });
  scene.rotation.y=Math.PI;
  // Dark interior behind the opening on the passenger side.
  part(scene,0x101116,.66,.68,.54,1.16,1.04,.08);
  part(scene,0x181a20,.79,.62,.61,.66,.53,.24);
  return {scene,wheels,door}
 }).catch(error=>{sedanLoad=null;throw error})
}
function vehicle(parent,van,sedan){
 const g=group(parent),ink=van?0x245268:0x101521,glass=0x293c50,chrome=0xcad4db,wheels=[];
 if(!carParts.has('shade')){
  const cv=document.createElement('canvas');cv.width=cv.height=96;
  const ctx=cv.getContext('2d'),fade=ctx.createRadialGradient(48,48,3,48,48,48);
  fade.addColorStop(0,'rgba(10,9,17,.83)');fade.addColorStop(.67,'rgba(10,9,17,.52)');fade.addColorStop(1,'rgba(10,9,17,0)');
  ctx.fillStyle=fade;ctx.fillRect(0,0,96,96);
  carParts.set('shade',new T.MeshBasicMaterial({map:new T.CanvasTexture(cv),transparent:true,depthWrite:false}));
  carParts.set('footprint',new T.PlaneGeometry(7.1,3.08));
 }
 const shade=new T.Mesh(carParts.get('footprint'),carParts.get('shade'));shade.rotation.x=-Math.PI/2;shade.position.y=.006;g.add(shade);
 if(sedan){g.add(sedan.scene);return {g,wheels:sedan.wheels,door:sedan.door,sedan}}
 shell(g,'lower',[
 [-2.63,.62,.001,.001],[-2.57,.62,.24,.71],[-2.4,.66,.39,.91],[-1.85,.66,.43,.95],
 [-1,.63,.415,.96],[.3,.62,.408,.96],[1.5,.62,.4,.956],[2.17,.61,.355,.92],
 [2.52,.58,.29,.77],[2.59,.58,.21,.52],[2.61,.58,.001,.001]],ink);
 shell(g,van?'van':'saloon',van?[
 [-2.43,1,.01,.01],[-2.32,1.32,.42,.83],[-2,1.37,.51,.91],[.62,1.37,.52,.9],
 [1.01,1.29,.43,.86],[1.74,.97,.09,.81],[1.81,.91,.01,.01]]:[
 [-2.15,.97,.01,.01],[-1.76,1.054,.13,.804],[-1.12,1.18,.292,.857],[-.61,1.21,.317,.861],
 [.19,1.2,.307,.855],[.65,1.14,.245,.84],[1.38,.977,.069,.78],[1.52,.94,.01,.01]],glass,.16);
 const roof=van?1.87:1.508;
 ball(g,ink,van?-.62:-.35,roof,0,van?1.65:1,.056,.75);
 for(const side of [-1,1]){
  for(const end of [-1,1]){
   const wheel=group(g,end*1.61,.37,side*.975);wheels.push(wheel);
   for(const [c,r,z,thick] of [[0x14141b,.74,0,.215],[chrome,.54,.108,.019],[0x313745,.466,.12,.014],[chrome,.135,.14,.024]]){
    part(wheel,c,0,0,side*z,r,thick,r,tube).rotation.x=Math.PI/2;
   }
   for(let i=0;i<10;i++){
    const a=i*Math.PI/5;
    ball(wheel,chrome,.143*Math.cos(a),.143*Math.sin(a),side*.136,.112,.017,.012).rotation.z=a+.17;
   }
   const lamp=ball(g,end>0?0xf2faff:0xda1e37,end*2.49,.765,.648*side,.121,.053,.263);
   lamp.rotation.y=-side*end*.38;
   const k=end>0?'led':'stop';
   if(!carParts.has(k))carParts.set(k,new T.MeshStandardMaterial({color:lamp.material.color,emissive:lamp.material.color,emissiveIntensity:1.6}));
   lamp.material=carParts.get(k);
  }
  ball(g,chrome,-.1,.994,side*.904,1.71,.017,.03);
  ball(g,chrome,0,.312,side*.973,1.35,.018,.019);
  ball(g,ink,.91,1.07,side*1.008,.159,.069,.134);
  ball(g,chrome,.91,1.062,side*1.12,.1,.011,.013);
  ball(g,ink,-.22,(roof+1)/2,side*(van?.885:.847),.064,(roof-1)/2,.052).rotation.x=-side*.19;
  ball(g,ink,van?-1.56:-1.28,van?1.4:1.18,side*(van?.89:.81),.062,van?.47:.23,.048).rotation.z=van?0:-.37;
  const pillar=ball(g,ink,van?1.19:.901,van?1.32:1.179,side*(van?.818:.8),.048,van?.45:.355,.054);
  pillar.rotation.z=van?.69:.97;
  ball(g,chrome,van?-.63:-.38,roof-.048,side*.703,van?1.52:.95,.015,.021);
  ball(g,chrome,.14,.879,side*.952,.115,.016,.027);
  if(side===1)ball(g,chrome,-1.09,.879,.952,.115,.016,.027);
 }
 // Rounded radiator surround and horizontal chrome blades.
 ball(g,chrome,2.588,.61,0,.053,.203,.51);
 ball(g,0x0b111b,2.6,.61,0,.048,.185,.49);
 for(let i=-2;i<=2;i++)ball(g,chrome,2.65-.004*i*i,.61+i*.056,0,.01,.009,.463-.026*i*i);
 ball(g,chrome,2.66,.61,0,.011,.183,.012);
 const door=group(g,-.2,0,-.93);
 ball(door,ink,-.565,.658,0,.62,.35,.058);
 ball(door,glass,-.565,1+(roof-1)*.43,.101,.59,(roof-1)*.49,.036).rotation.x=.19;
 ball(door,chrome,-.91,.87,-.056,.112,.016,.018);
 return {g,door,wheels}
}
function street(scene,garden){
 const road=group(scene),patch=(c,x,y,z,w,h,d)=>{const m=part(road,c,x,y,z,w,h,d);m.castShadow=false;m.receiveShadow=true};
 patch(0x999286,0,.002,1.6,116,.038,7.8);
 patch(0x44484e,0,.019,1.6,116,.038,6.8);
 for(const edge of [-1.56,4.76])patch(0xece5ce,0,.04,edge,116,.005,.085);
 for(let x=-55;x<56;x+=5)patch(0xf6efdf,x,.041,1.6,2.5,.005,.116);
 for(const side of [-1,1])for(let x=-40;x<=40;x+=10){
  if(!x)continue;
  patch(0xecebe1,x,.36,1.6+side*3.8,.106,.74,.106);
  patch(0x35383d,x,.617,1.6+side*3.8,.111,.142,.111);
  patch(0xffb45e,x,.62,1.6+side*3.8,.116,.065,.116)
 }
 // Restore original vegetation before clearing a new approach.
 const batches=garden.children.filter(m=>m.isInstancedMesh).map(m=>[m,m.instanceMatrix.array.slice()]);
 let last='';
 return (cx,cz,angle,d)=>{
  const z=d+10;
  const key=[cx,cz,angle,z].join('/');
  if(key===last)return;last=key;
  road.position.set(cx+z*Math.sin(angle),0,cz+z*Math.cos(angle));road.rotation.y=angle;
  road.updateMatrixWorld(true);
  const toRoad=road.matrixWorld.clone().invert(),v=V(),m=new T.Matrix4();
  for(const [mesh,raw] of batches){
   mesh.instanceMatrix.array.set(raw);
   for(let i=0;i<mesh.count;i++){
    m.fromArray(raw,i*16);v.setFromMatrixPosition(m).applyMatrix4(toRoad);
    if(Math.abs(v.z-1.6)<4.25+Math.min(3,m.getMaxScaleOnAxis()*.6)||
      (v.z<0&&v.z>-z+d&&Math.abs(v.x)<5))mesh.setMatrixAt(i,m.makeTranslation(0,-60,0))
   }
   mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere()
  }
  for(const m of garden.children)if(!m.isInstancedMesh)m.visible=!(Math.sin(angle)<-.9&&z-cx<18)
 }
}
function heavens(scene){
 const g=group(scene),c=document.createElement('canvas');c.width=4096;c.height=2048;
 const ctx=c.getContext('2d'),grad=ctx.createLinearGradient(0,0,0,1060);
 grad.addColorStop(0,'#030719');grad.addColorStop(.7,'#101635');grad.addColorStop(1,'#28345e');
 ctx.fillStyle=grad;ctx.fillRect(0,0,4096,2048);
 function dot(x,y,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill()}
 for(let i=0;i<40000;i++){
  const x=Math.random()*4096,y=556+420*Math.sin(x*Math.PI/2048)+160*(Math.random()+Math.random()+Math.random()-1.5);
  dot(x,y,i%4?Math.random()*1.4:Math.random()*24,i%4?'#dad6ff43':'#a38cff05')
 }
 for(let i=0;i<11500;i++)dot(Math.random()*4096,Math.random()*1040,Math.random()**4*1.7+.4,'#e2edffbb');
 for(const [x,y,points] of [[2900,793,[[0,0],[25,-16],[54,-11],[86,0],[103,36],[155,31],[164,-6],[86,0]]],[3210,849,[[0,0],[-34,4],[-57,24],[-70,48],[-99,40],[-116,67],[-87,78],[-70,48]]]]){
  ctx.beginPath();for(let [u,v] of points)ctx.lineTo(x+u,y+v);ctx.strokeStyle='#abd4ff66';ctx.stroke();
  for(let [u,v] of points){dot(x+u,y+v,7,'#d0eaff28');dot(x+u,y+v,2.8,'white')}
 }
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
 let dome=new T.Mesh(new T.SphereGeometry(140,64,32),new T.MeshBasicMaterial({map:tex,side:T.BackSide,fog:false,depthWrite:false}));dome.renderOrder=-20;g.add(dome);
 const trail=new T.Line(new T.BufferGeometry().setFromPoints([V(),V(-8,4,0)]),new T.LineBasicMaterial({color:0xcfeaff,fog:false,transparent:true}));g.add(trail);
 const update=(cam,t)=>{g.position.copy(cam.position);const a=t%3.3;
  trail.visible=a<1;trail.material.opacity=Math.sin(Math.PI*a);
  trail.position.set(-24+48*a,24-20*a,-72);trail.position.applyAxisAngle(V(0,1,0),cam.rotation.clone().reorder('YXZ').y);
  trail.rotation.y=cam.rotation.clone().reorder('YXZ').y;
 };update.node=g;return update
}

function obstacles(level){
 const obs=[],bounds=[-12,-10,12,10],add=b=>obs.push({bounds:b,bottom:0,top:2});
 for(let w of level.walls){
  let dx=w.x2-w.x1,dz=w.z2-w.z1,len=Math.hypot(dx,dz),start=0;
  function span(end){
   let n=dx&&dz?Math.ceil((end-start)*len/.13):1;
   for(let j=0;j<n;j++){
    let a=mix(start,end,j/n),b=mix(start,end,(j+1)/n);
    add([w.x1+Math.min(dx*a,dx*b)-.07,w.z1+Math.min(dz*a,dz*b)-.07,w.x1+Math.max(dx*a,dx*b)+.07,w.z1+Math.max(dz*a,dz*b)+.07])
   }
  }
  for(let h of w.openings.filter(o=>o.kind==='door').sort((a,b)=>a.t-b.t)){span(h.t-h.width/2/len);start=h.t+h.width/2/len}
  span(1)
 }
 for(let o of level.furniture){
  if(o.h<.15||['stairs','terrace'].includes(o.kind))continue;
  const c=Math.abs(Math.cos(o.yaw)),s=Math.abs(Math.sin(o.yaw)),x=(o.w*c+o.d*s)/2,z=(o.w*s+o.d*c)/2;
  add([o.x-x,o.z-z,o.x+x,o.z+z])
 }
 return {bounds,land:{bounds},obstacles:obs,water:[]}
}
export function createLife(api){
 const {canvas,scene,camera,controls,world,renderer,openings,library,CATALOG,highestFloor,boundsOf,setStatus:status}=api;
 const alignRoad=api.garden?street(scene,api.garden):null;
 const stage=canvas.parentElement;
 stage.insertAdjacentHTML('beforeend',`
 <div class="lifeBar">
 <button id="moveIn">Заселить вашу семью</button><button id="editKin" hidden>Состав семьи</button><button id="photo" hidden>Фотография</button><button id="houseCmd" hidden>Управление домом</button>
 <button id="visit" aria-label="Нажмите на эту кнопку, чтобы приехал Идрисов и оценил ваш дом"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M2 12 12 3l10 9M5 10v11h14V10M8 14l3 3 5-6"/></svg></button>
 <button id="skip" hidden>Пропустить</button></div>
 <div class="lifeCmd" hidden id="orders"></div>
 <div id="marquee" hidden></div><div id="eraseCmd" class="eraseCmd" hidden><button id="eraseAll"></button><button id="eraseCancel">Отмена</button></div>`);
 document.body.insertAdjacentHTML('beforeend',`
 <dialog class="life" id="kin"><form id="kinForm"><h2>Кто будет жить в доме?</h2><p>Выберите членов семьи и цвет одежды каждого. Можно добавить до пяти детей.</p><div id="adults"></div><label>Дети <select id="kids"></select></label><div id="children"></div><p role="alert" id="kinError"></p><footer><button type="button" id="cancelKin">Отмена</button><button class="primary">Заселить семью</button></footer></form></dialog>
 <dialog class="life" id="picture"><h2>Наше новоселье</h2><img id="print" alt="Семья перед своим домом"><footer><button>Закрыть</button><a download="Сирень-новоселье.png" id="savePic">Сохранить фото</a></footer></dialog>
 <dialog class="life" id="verdict"><h2>Мнение Идрисова</h2><p id="rating"></p><small>Игровая оценка эскиза</small><footer><button class="primary">Вернуться</button></footer></dialog>`);
 for(const id of ['picture','verdict'])$(id).querySelector('button').onclick=()=>$(id).close();
 const roles=['Мама','Папа','Бабушки','Дедушки'],colors=['#ba4869','#376786','#9969a6','#408377','#d58442','#557a57','#e29066','#6b67b9','#458f9e','#ba6086','#5f9a79'];
 const options=n=>Array.from({length:n+1},(_,i)=>'<option>'+i+'</option>').join('');
 $('adults').innerHTML=roles.map((r,i)=>`<label>${r}<select id="count${i}">${options(i<2?1:2)}</select></label><div id="dye${i}"></div>`).join('');
 $('kids').innerHTML=options(5);
 function rows(id,n,child=false){
  const dest=$(id);
  while(dest.children.length>n)dest.lastChild.remove();
  while(dest.children.length<n){
   let i=dest.children.length,j=child?6+i:[0,1,2,4][+id.slice(-1)]+i;
   dest.insertAdjacentHTML('beforeend',`<div class="person">${child?`<span>${i+1}</span><select aria-label="Пол ребёнка ${i+1}"><option>Девочка</option><option>Мальчик</option></select><select aria-label="Возраст ребёнка ${i+1}"><option value="baby">Лялька</option><option value="child" selected>Маленький ребёнок</option><option value="teen">Подросток</option></select>`:'<small>Одежда '+(i+1)+'</small>'}<input aria-label="Цвет одежды" type="color" value="${colors[j]}"></div>`)
  }
 }
 roles.forEach((r,i)=>{const c=$('count'+i);c.value=i<2?1:0;c.onchange=()=>rows('dye'+i,+c.value);c.onchange()});
 $('kids').value=1;$('kids').onchange=()=>rows('children',+$('kids').value,true);$('kids').onchange();
 $('cancelKin').onclick=()=>$('kin').close();
 $('editKin').onclick=()=>$('kin').showModal();
 $('photo').onclick=()=>$('picture').showModal();
 let family=[],mode='build',movie=null,prior,sky,lights=group(scene),last=performance.now(),clock=0,marks=[],screens=[],hinges=[],maps=[],jobs=[],shots=false;
 const fill=new T.DirectionalLight(0xffead1,1.7);fill.visible=false;scene.add(fill);
 const residents=group(scene),box=$('marquee');
 if(api.flat)stage.querySelector('.lifeBar').hidden=true;
 function clearBox(){marks=[];box.hidden=$('eraseCmd').hidden=true}
 $('eraseCancel').onclick=clearBox;
 $('eraseAll').onclick=()=>{
  if(!marks.length)return;
  api.remember();for(let m of marks)api.deletePick(m,true,true);
  const n=marks.length;clearBox();api.publish();status('Удалено объектов — '+n+'. Отмена вернёт всю группу.')
 };
 function selectBox(p,e,done){
  let x=Math.min(p.x,e.clientX),y=Math.min(p.y,e.clientY),w=Math.abs(p.x-e.clientX),h=Math.abs(p.y-e.clientY);
  box.hidden=false;Object.assign(box.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
  if(!done)return;
  const rect=canvas.getBoundingClientRect(),unique=new Map(),point=V();
  world.traverseVisible(m=>{
   const pick=m.userData.pick;if(!m.isMesh||!pick||(api.view===0&&pick.type!=='furniture'))return;
   new T.Box3().setFromObject(m).getCenter(point).project(camera);
   let X=rect.left+(point.x+1)*rect.width/2,Y=rect.top+(1-point.y)*rect.height/2;
   if(X<x||X>x+w||Y<y||Y>y+h)return;
   const hit=api.firstHit({clientX:X,clientY:Y});
   if(hit?.pick.id===pick.id)unique.set(pick.id,pick)
  });
  marks=[...unique.values()];
  if(!marks.length){clearBox();status('В рамке нет доступных объектов');return}
  $('eraseAll').textContent='Снести · '+marks.length;$('eraseCmd').hidden=false
 }
 document.addEventListener('click',e=>{if(!e.target.closest('#eraseCmd,#view'))clearBox()},true);

 function sync(){
  clearBox();screens=[];hinges=[];jobs=[];lights.clear();maps=api.state.floors.map(obstacles);
  world.traverse(m=>{
   if(m.userData.screen)screens.push(m);
   if(m.userData.opening)hinges.push(m);
   if(api.night&&m.userData.itemId){
    const item=api.state.floors.flatMap(f=>f.furniture).find(o=>o.id===m.userData.itemId);
    if(item&&lights.children.length<4&&(item.kind==='lamp'||library.category(item.kind)==='Свет')){
     const l=new T.PointLight(0xffb16b,6,4,1.7);l.position.copy(m.position);l.position.y+=Math.max(.55,item.h*.85);lights.add(l)
    }
    if(item&&library.category(item.kind)==='Свет')m.traverse(x=>{if(x.material?.emissive&&!x.material.map){x.material.emissive.setHex(0xffaa49);x.material.emissiveIntensity=.7}})
   }
  });
  api.state.floors.forEach((f,i)=>{
   let b=boundsOf(f.walls);if(!b)return;
   if(api.night&&(api.view===3||i<=api.state.floorIndex)){
    const l=new T.PointLight(0xffb260,33,11,1.6);l.position.set((b.minX+b.maxX)/2,3*i+2.27,(b.minZ+b.maxZ)/2);lights.add(l)
   }
   for(let w of f.walls)for(let o of w.openings)jobs.push({o,x:mix(w.x1,w.x2,o.t),z:mix(w.z1,w.z2,o.t),i,action:'door',name:o.kind==='door'?'Дверь':'Окно'});
   for(let o of f.furniture){
    if(['stairs','terrace'].includes(o.kind))continue;
    const name=CATALOG[o.kind]?.name||o.kind,key=name+' '+o.kind,category=library.category(o.kind);
    const action=/телевиз|tv\b|television/i.test(key)?'tv':/унитаз|toilet/i.test(key)?'wc':/ванна|bath|душ/i.test(key)?'bath':/книж|шкаф|book|полк/i.test(key)?'read':/диван|стул|кресл|sofa|chair/i.test(key)||['Диваны','Стулья'].includes(category)?'sit':['Техника','Кухня','Ванная','Свет'].includes(category)?'use':'look';
    jobs.push({i,o,x:o.x,z:o.z,name,action})
   }
  });
  if(alignRoad){const f=frontage();alignRoad(f.cx,f.cz,f.angle,f.d)}
  if(api.night&&!sky)sky=heavens(scene);
  if(sky)sky.node.visible=api.night;
  if(mode==='build')for(const a of family){a.route=[];a.job=null;a.wait=.3}
 }
 const labels={sit:'Отдыхает',read:'Читает книгу',use:'Пользуется техникой',tv:'Смотрит телевизор',tvSit:'Смотрит телевизор',wc:'В уборной',bath:'В ванной',look:'Осматривает комнату',door:'У двери',idle:'Отдыхает',walk:'В пути'};
 function isOpen(o){return openings.get(o.id)??(o.kind==='door')}
 function route(a,j){
  let pos=a.root.position,level=Math.round(pos.y/3),points=[];
  function leg(to,exact=false){
   const path=planRoute(maps[level],pos,to,{clearance:.16,exactGoal:exact});
   if(!path)return false;
   for(let p of path.points.slice(1))points.push(V(p.x,3*level+.065,p.z));
   pos=points.at(-1)||pos;return true
  }
  while(level!==j.i){
   const up=level<j.i,stair=api.state.floors[up?level:level-1].furniture.find(o=>o.kind==='stairs');
   if(!stair)return false;
   const d=stair.d*(up?.5:-.5),dx=Math.sin(stair.yaw)*d,dz=Math.cos(stair.yaw)*d;
   if(!leg({x:stair.x+dx,z:stair.z+dz}))return false;
   level+=up?1:-1;pos=V(stair.x-dx,level*3+.065,stair.z-dz);points.push(pos)
  }
  const seat=['sit','wc','bath','tvSit'].includes(j.action);
  if(!leg(j,seat))return false;
  a.route=points;a.job=j;a.wait=0;return true
 }
 function move(a,dt,speed=1.34){
  const p=a.root.position,q=a.route[0];if(!q)return false;
  let d=p.distanceTo(q);
  if(d>.01)a.root.rotation.y=Math.atan2(q.x-p.x,q.z-p.z);
  p.lerp(q,Math.min(1,dt*speed/(d||.001)));
  if(d<=dt*speed)a.route.shift();
  a.act='walk';return true
 }
 function live(a,i,dt){
  const p=a.root.position;
  a.root.visible=api.view===3||p.y<3*(api.state.floorIndex+1);
  if(move(a,dt,a.p.age==='baby'?.65:1.36)){
   for(const j of jobs)if(j.o.kind==='door'&&j.i===Math.round(p.y/3)&&Math.hypot(j.x-p.x,j.z-p.z)<.45)openings.set(j.o.id,true)
  }else if(a.job){
   let j=a.job;a.using=j;a.act=j.action;a.wait=4+Math.random()*6;a.job=null;
   if(j.action==='door'){openings.set(j.o.id,j.open??!isOpen(j.o));a.wait=1.5}
   a.root.rotation.y=j.action==='sit'?j.o.yaw:Math.atan2((j.tv||j).x-p.x,(j.tv||j).z-p.z);
   if(j.manual)status(a.p.name+' · '+(j.action==='door'?j.name+(j.o.kind==='door'?(isOpen(j.o)?' открыта':' закрыта'):(isOpen(j.o)?' открыто':' закрыто')):labels[a.act]))
  }else if((a.wait-=dt)<=0){
   a.act='idle';a.wait=1.3+Math.random()*2;
   let j=rnd(jobs.filter(j=>j.action!=='door'&&!family.some(b=>b.job?.o===j.o||b.using?.o===j.o&&b.act!=='idle')));
   if(!j||Math.random()<.18){
    const f=rnd(api.state.floors.filter(f=>f.walls.length));if(f){const b=boundsOf(f.walls);j={x:(b.minX+b.maxX)/2,z:(b.minZ+b.maxZ)/2,i:api.state.floors.indexOf(f),action:'look',o:{}}}
   }
   if(j?.action==='tv'&&Math.random()<.6){let seat=jobs.find(s=>s.action==='sit'&&s.i===j.i);if(seat)j={...seat,tv:j,action:'tvSit'}}
   if(j)route(a,j)
  }
  a.pose(a.act,clock+i*.23)
 }
 const orders=$('orders');
 function commands(j){
  orders.hidden=false;orders.replaceChildren();
  function btn(label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=()=>{orders.hidden=true;fn()};orders.append(b)}
  if(j){
   const who=document.createElement('select');who.ariaLabel='Член семьи';family.forEach(a=>who.add(new Option(a.p.name)));orders.append(who);
   const action=j.action==='door'?(isOpen(j.o)?'Закрыть ':'Открыть ')+j.name.toLowerCase():({tv:'Смотреть',sit:'Сесть',read:'Почитать',bath:'Помыться',wc:'В туалет',use:'Воспользоваться',look:'Осмотреть'})[j.action];
   btn(action,()=>{const a=family[who.selectedIndex];status(route(a,{...j,manual:true,open:!isOpen(j.o)})?a.p.name+' · '+action:'Нет прохода. Проверьте двери и лестницы.')})
  }else{
   for(let [kind,n] of [['door','двери'],['window','окна']])for(let open of [true,false]){
    btn((open?'Открыть ':'Закрыть ')+'все '+n,()=>{for(let j of jobs)if(j.o.kind===kind)openings.set(j.o.id,open);status((kind==='door'?'Двери':'Окна')+(open?' открыты':' закрыты'))})
   }
   api.state.floors.forEach((f,i)=>{if(f.walls.length)btn('Этаж '+(i+1),()=>{api.state.floorIndex=i;api.changeView(1,false);overhead()})})
  }
  btn('✕',()=>{})
 }
 $('houseCmd').onclick=()=>orders.hidden?commands():orders.hidden=true;
 let down;
 canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY]});
 canvas.addEventListener('pointerup',e=>{
  if(mode!=='live'||!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return;
  const hit=api.firstHit(e),j=jobs.find(j=>j.o.id===hit?.pick.id);
  if(j)commands(j);else orders.hidden=true
 });
 function bar(){
  const active=mode!=='build';document.body.classList.toggle('living',active);document.body.classList.toggle('movie',!!movie);
  $('skip').hidden=!movie;$('houseCmd').hidden=mode!=='live';$('editKin').hidden=!family.length||active;
  $('moveIn').textContent=active?'Вернуться к стройке':family.length?'Вернуться к семье':'Заселить вашу семью';
  $('photo').hidden=!shots;orders.hidden=true;api.resize()
 }
 function overhead(){
  controls.enabled=true;controls.target.set(0,1+3*api.state.floorIndex,0);camera.position.copy(controls.target).add(V(6,15,12).multiplyScalar(Math.max(1,1/camera.aspect)));controls.update()
 }
 function enter(){
  if(mode==='build')prior={tool:api.tool,view:api.view,floor:api.state.floorIndex,eye:camera.position.clone(),target:controls.target.clone()};
  api.cancel();api.setTool('camera');mode='live';bar();api.changeView(1,false);overhead();status('Выберите предмет, дверь или окно, чтобы дать поручение.')
 }
 function leave(){
  mode='build';bar();controls.enabled=true;api.state.floorIndex=prior.floor;api.changeView(prior.view,false);api.setTool(prior.tool);
  controls.target.copy(prior.target);camera.position.copy(prior.eye);controls.update();residents.visible=true;
  status('Семья на паузе. Можно продолжить стройку.')
 }
 $('moveIn').onclick=()=>mode==='live'?leave():family.length?enter():$('kin').showModal();
 $('kinForm').onsubmit=e=>{
  e.preventDefault();const list=[];
  roles.forEach((r,i)=>Array.from($('dye'+i).querySelectorAll('input')).forEach((input,k)=>list.push({name:i<2?r:(i===2?'Бабушка ':'Дедушка ')+(k+1),age:i<2?'young':'old',female:i%2===0,color:input.value})));
  for(const row of $('children').children){const [sex,age]=row.querySelectorAll('select');list.push({name:sex.value+' '+row.firstChild.textContent,age:age.value,female:!sex.selectedIndex,color:row.querySelector('input').value})}
  if(!list.length){$('kinError').textContent='Добавьте хотя бы одного члена семьи.';return}
  residents.clear();family=list.map(p=>person(residents,p));$('kin').close();start(false)
 };

 function frontage(){
  const b=boundsOf(api.state.floors[0].walls)||{minX:-4,maxX:4,minZ:-3,maxZ:3};
  const cx=(b.minX+b.maxX)/2,cz=(b.minZ+b.maxZ)/2;
  const sides=[b.maxZ,b.maxX,-b.minZ,-b.minX];
  let facing=0,door;
  for(let j of jobs.filter(j=>!j.i&&j.o.kind==='door')){
   let side=[j.z,j.x,-j.z,-j.x].findIndex((v,i)=>Math.abs(v-sides[i])<.15);
   if(side>=0){door=j;facing=side;break}
  }
  const angle=facing*Math.PI/2;
  const w=(facing%2?b.maxZ-b.minZ:b.maxX-b.minX)/2,d=(facing%2?b.maxX-b.minX:b.maxZ-b.minZ)/2;
  const entry=door?(door.x-cx)*Math.cos(angle)-(door.z-cz)*Math.sin(angle):0;
  return {cx,cz,w,d,entry,door,angle};
 }
 function start(visit,[boss,driver,sedan]=[]){
  const back=mode;
  if(back==='build')enter();
  mode='film';api.state.floorIndex=0;api.changeView(3,false);controls.enabled=false;
  const {cx,cz,w,d,entry,door,angle}=frontage();
  const local=group(scene,cx,0,cz);local.rotation.y=angle;
  let car=vehicle(local,!visit,sedan);
  movie={visit,back,local,w,d,entry,door,angle,car,time:0,captured:false,inside:false};
  if(visit){
   movie.boss=boss||person(local,{boss:true,color:0x20202a,age:'young'});
   movie.driver=driver||person(local,{driver:true,color:0x30384b,age:'young'});
   if(boss)local.add(boss.root);
   if(driver)local.add(driver.root);
  }else for(let a of family)local.add(a.root);
  fill.visible=true;
  fill.position.set(Math.sin(angle)*7,6,Math.cos(angle)*7);
  bar();film(0);status(visit?'Идрисов · осмотр дома':'Новоселье')
 }
 function prepareVisit(){
  return [loadVisitor('visitor'),loadVisitor('driver'),loadSedan()].map(p=>p.catch(e=>{console.warn('Резервная модель визита',e);return null}))
 }
 $('visit').addEventListener('pointerenter',()=>prepareVisit(),{once:true});
 $('visit').onclick=async()=>{
  if(movie||$('visit').disabled)return;
  $('visit').disabled=true;status('Готовим приезд Идрисова…');
  const assets=[],before=mode;
  let timer;
  try{
   const ready=Promise.all(prepareVisit().map((p,i)=>p.then(model=>{assets[i]=model})));
   await Promise.race([ready,new Promise(resolve=>{timer=setTimeout(resolve,12000)})]);
   if(!movie&&before===mode&&!document.querySelector('dialog[open]'))start(true,assets)
  }finally{clearTimeout(timer);$('visit').disabled=false}
 };
 $('skip').onclick=()=>{if(!movie.visit&&!movie.captured)film(14+Math.max(0,family.length-3)*.49);finish()};
 function takePhoto(){
  const out=document.createElement('canvas'),ctx=out.getContext('2d'),aspect=1.6;
  out.width=1600;out.height=1000;
  const eye=camera.clone();eye.aspect=aspect;eye.updateProjectionMatrix();
  const width=canvas.clientWidth,height=canvas.clientHeight;
  renderer.setSize(1600/renderer.getPixelRatio(),1000/renderer.getPixelRatio(),false);
  if(sky&&api.night)sky(eye,clock);
  renderer.render(scene,eye);ctx.drawImage(canvas,0,0,1600,1000);
  renderer.setSize(width,height,false);
  ctx.save();ctx.translate(...(Math.random()<.5?[1270,54]:[45,797]));
  ctx.globalAlpha=.66;ctx.shadowColor='#260e39';ctx.shadowBlur=5;ctx.lineWidth=5;ctx.strokeStyle='#fff';
  ctx.beginPath();ctx.moveTo(0,32);ctx.lineTo(107,0);ctx.lineTo(214,32);ctx.stroke();
  ctx.fillStyle='white';ctx.font='italic 1000 47px Arial';ctx.textAlign='center';
  ctx.fillText('ИДРИСОВ',107,78,212);ctx.fillText('ГРУПП',107,122,178);
  ctx.translate(207,137);ctx.rotate(-.14);ctx.fillStyle='#ff78c2';ctx.font='40px Pacifico,cursive';ctx.fillText('Сирень',0,0);
  ctx.restore();$('savePic').href=$('print').src=out.toDataURL();shots=true
 }
 function film(t){
  const m=movie,{w,d,entry,angle,local,car,visit}=m,road=d+10;
  // Allow every passenger time to clear the door, including a full family.
  const extra=visit?0:Math.max(0,family.length-3)*.49;
  const frame=(x,y,z,u,v,r)=>{
   camera.position.copy(local.localToWorld(V(x,y,z)));
   camera.lookAt(local.localToWorld(V(u,v,r)))
  };
  car.g.position.set(-16*(1-clamp(t/3))**2+20*clamp((t-(visit?10:7+extra))/3)**2,.04,road);
  for(const wheel of car.wheels)wheel.rotation.z=(car.sedan?1:-1)*car.g.position.x/.37;
  car.g.visible=t<(visit?13:10+extra);
  car.door.rotation.y=-1.2*(smooth((t-(visit?4.45:3))/.8)-smooth((t-(visit?7.7:6+extra))/.8));
  const ratio=Math.max(1,1.45/camera.aspect);

  const cx=car.g.position.x;
  if(t<3)frame(cx+6.25*ratio,1.45+.68*smooth(t/3),road+(5.4+t*.32)*ratio,cx,.88,road);
  else frame(5.4*ratio,2.1,road-4.3*ratio,-.35,1,road-1.1);
  if(visit&&t>=3&&t<=6.4)frame(1.05*ratio,1.7,road-5.32*ratio,-.43,1.02,road-1.12);
  if(!visit){
   t-=extra;
   const n=family.length,dist=Math.max(7.45,n*.6+1.2),photo=t>=11&&t<16;
   family.forEach((a,i)=>{
    const elapsed=t+extra-3.75-i*.49,u=clamp(elapsed/5.25),q=.86*u+.14*smooth(u),exit=smooth((t-16-i*.28)/2.9),offset=(i-(n-1)/2)*.62;
    a.root.visible=elapsed>=0;
    a.root.position.set(mix(mix(-1.08,offset,q),entry,exit),.016,mix(road-1.67,d+1.3-.11*Math.abs(offset),q)-exit*1.65);
    if(exit>0){a.root.position.x=mix(offset,entry,clamp(exit*1.55));a.root.position.z=d+1.3-1.65*exit}
    const foot=local.localToWorld(a.root.position.clone());
    for(const deck of api.state.floors[0].furniture)if(deck.kind==='terrace'){
     const dx=foot.x-deck.x,dz=foot.z-deck.z,c=Math.cos(deck.yaw),s=Math.sin(deck.yaw);
     if(Math.abs(dx*c-dz*s)<=deck.w/2&&Math.abs(dx*s+dz*c)<=deck.d/2)a.root.position.y=deck.h*.65+.025
    }
    a.root.rotation.y=exit>0?Math.PI:q<1?Math.atan2(offset+1.08,-7.03):-.08*offset;
    a.pose(exit>0?'bag':q<1?'bag':photo?(i===Math.floor(n/2)?'self':'wave'):'idle',clock+i*.12)
   });
   if(t+extra>4.9){
    const follow=smooth((t+extra-4.9)/(6+extra));
    frame(6.4*ratio*(1-follow),2.45,road+5*ratio-6*follow,0,1.13,mix(road-1.6,d+1,follow));
   }
   if(t>=16)frame(-3*ratio,2.4,d+8*ratio,entry*.6,1,d+.45);
   if(photo){
    frame(.35,1.3,d+1.3+dist*(m.captured||t<13?ratio:1),0,1.3+.137*dist,d+1.3);
    if(t>=13&&!m.captured){m.captured=true;family[Math.floor(n/2)].pose("idle",clock);takePhoto();status('Снимок готов!')}
   }
   if(t>=16&&!m.exiting){m.exiting=true;status("Добро пожаловать домой!")}
   if(t>=16&&m.door)openings.set(m.door.o.id,true);
   if(t>19+n*.28)finish();
   return
  }
  const {boss,driver}=m;
  const chapter=t<10?'Приезд':t<63?'Осмотр фасадов':t<76?'Осмотр внутри':'Итоги осмотра';
  if(m.chapter!==chapter){m.chapter=chapter;status('Идрисов · '+chapter)}
  const approach=smooth((t-3)/1.55)-smooth((t-8.75)/1.25);
  driver.root.visible=t>3&&t<10;driver.root.position.set(.78-2.27*approach,.032,road-1.23-.59*approach);
  driver.root.rotation.y=t<4.55?-1.85:t>8.75?1.28:1.08;
  driver.pose(t<4.55||t>8.75?'walk':'door',clock);
  boss.root.visible=t>=5;
  const path=[[5,-.83,road-2.11],[10,0,d+2],[12,0,d+2],[17,w+1.6,d+1.6],[21,w+1.6,d+1.6],[29,w+1.6,-d-1.6],[33,w+1.6,-d-1.6],[42,-w-1.6,-d-1.6],[46,-w-1.6,-d-1.6],[54,-w-1.6,d+1.6],[57,-w-1.6,d+1.6],[63,entry,d+1],[65,entry,d-.5],[68,entry*.5,0],[72,entry*.5,0],[75,entry,d-.5],[77,entry,d+1],[80,entry,d+1]];
  const k=Math.max(1,path.findIndex(a=>a[0]>=Math.min(t,80))),[t0,x0,z0]=path[k-1],[t1,x1,z1]=path[k],s=smooth((t-t0)/(t1-t0)),x=mix(x0,x1,s),z=mix(z0,z1,s),moving=x0!==x1||z0!==z1;
  boss.root.position.set(x,.016,z);boss.root.rotation.set(0,moving?Math.atan2(x1-x0,z1-z0):t>=77?0:Math.atan2(-x,-z),0);
  boss.pose(moving?'walk':t>=77?'wave':['think','tap','look'][k%3],clock);
  if(t>6.4&&t<10){
   const pull=smooth((t-8.65)/1.35);
   frame(x+.48+1.75*pull,1.66+.42*pull,Math.max(d+.88,z-1.52*ratio),x,1.43-.22*pull,z)
  }
  if(t>=10){
   let len=Math.hypot(x,z)||1;
   frame(x+x/len*7*ratio+2,3.6,z+z/len*7*ratio,x*.72,1.5,z*.72)
  }
  if(t>=63&&m.door)openings.set(m.door.o.id,true);
  const inside=t>64&&t<76;
  if(inside!==m.inside){m.inside=inside;api.changeView(inside?1:3,false);status('Идрисов · '+chapter)}
  if(inside)frame(x+2,7*ratio,z+3,x,.7,z);
  if(t>=77)frame(x+.32,1.61,z+1.62*ratio,x,1.41,z);
  if(t>=80)finish()
 }
 function finish(){
  const m=movie;movie=null;
  if(!m.visit){
   if(!m.captured){movie=m;film(14+Math.max(0,family.length-3)*.49);movie=null}
   m.local.updateMatrixWorld(true);
   family.forEach((a,i)=>{
    a.root.position.set(m.entry+(i%3-1)*.24,.07,m.d-.39-Math.floor(i/3)*.32);
    residents.attach(a.root);a.root.visible=true;a.pose('idle',0);a.wait=i*.35;
   })
  }
  if(m.visit){m.boss.root.removeFromParent();m.driver.root.removeFromParent();m.car.sedan?.scene.removeFromParent()}
  fill.visible=false;scene.remove(m.local);mode='live';
  if(m.visit&&m.back==='build')leave();else enter();
  if(m.visit){
   const count=jobs.filter(j=>j.o.kind==='window').length,seats=jobs.some(j=>j.action==='sit');
   const tips=[count>=4?'Особенно понравился ритм окон. Я бы выделил место для чтения рядом с одним из них.':'Я бы ещё посмотрел, где добавить естественного света.',seats?'Зона отдыха уже намечена. Хорошее место для семейных вечеров.':'Есть простор для идей. Я бы начал с уютного места для всей семьи.',highestFloor()?'Интересный объём. Давайте ещё посмотрим, насколько удобно ходить между этажами.':'Мне близка идея жизни на одном уровне. Теперь можно поиграть с планировкой.'];
   $('rating').textContent=api.state.floors[0].walls.length?rnd(['Хорошее начало! ','Мне нравится направление. ','Есть характер! '])+rnd(tips):'Участок осмотрел. Давайте наметим стены и выберем место для входа.';
   $('verdict').showModal()
  }
 }
 function tick(){
  const now=performance.now(),dt=Math.min(.1,(now-last)/1000);last=now;clock+=dt;
  if(movie){movie.time+=(now-(movie.prev??now))/1000;movie.prev=now;film(movie.time)}
  else if(mode==='live')family.forEach((a,i)=>live(a,i,dt));
  else for(let a of family)a.root.visible=api.view===3||a.root.position.y<3*(api.state.floorIndex+1);
  for(let h of hinges)h.rotation.y=mix(h.rotation.y,isOpen(h.userData.opening)?-1.18:0,1-Math.exp(-9*dt));
  for(const screen of screens){
   if(family.some(a=>['tv','tvSit'].includes(a.act)&&(a.using.tv||a.using).o.id===screen.userData.screen))
    screen.material.emissive.setHSL(.56+.08*Math.sin(clock),.72,.52+.08*Math.sin(5*clock));
   else screen.material.emissive.setHex(0x081526)
  }
  if(api.night)sky(camera,clock)
 }
 return {sync,tick,clearBox,box:selectBox,swept:false,get active(){return mode!=='build'}}
}
