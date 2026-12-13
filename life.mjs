import {isStair,stairPath,opening as stairOpening} from './stairs.mjs';
import {wardrobe,applyChoice} from './wardrobe.mjs';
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
  let prev=0;
  return {root,pose(action,t,elapsed=0){
   const blend=1-Math.exp(-10*Math.max(.008,t-prev));prev=t;
   const old=Object.values(bones).map(b=>b.quaternion.clone());
   bones.spine_02.rotation.set(0,0,0);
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
   const listen=action==='inspect'?smooth((elapsed-.2)/.85)-smooth((elapsed-1.7)/.65)+smooth((elapsed-3.9)/.76)-smooth((elapsed-5.32)/.65):0;
   const knock=action==='inspect'?smooth((elapsed-1.98)/.6)-smooth((elapsed-3.9)/.5):0;
   const rub=think||action==='inspect'&&elapsed>5.7;
   bones.spine_02.rotation.x=.47*listen;
   bones.head.rotation.y+=-1.32*listen;
   bones.head.rotation.z-=.21*listen;
   if(knock){
    const beat=Math.pow(.5+.5*Math.cos((elapsed-2.74)*Math.PI*4),2);
    bones.upperarm_r.rotation.set(-.21*knock,0,-.09);
    bones.lowerarm_r.rotation.set(-(1.08+1.26*(1-beat))*knock,0,.16);
    bones.head.rotation.x=.21;
   }
   if(rub){
    bones.head.rotation.set(.14,.12*Math.sin(2*t),.065);
    bones.upperarm_r.rotation.set(-.67,0,.26);
    bones.lowerarm_r.rotation.set(-2.12+.09*Math.sin(10*t),0,.44);
   }
   Object.values(bones).forEach((b,i)=>b.quaternion.copy(old[i].slerp(b.quaternion,blend)));
  }};
 }).catch(error=>{rigs.delete(role);throw error}));
 return rigs.get(role)
}
let faces,faceLoad;
function loadFaces(){
 return faceLoad??=new GLTFLoader().loadAsync('./family-heads.glb').then(({scene})=>{
  faces={};scene.traverse(m=>{if(m.isMesh)faces[m.material.name.split('_').pop()]=m})
 }).catch(e=>{faceLoad=null;throw e})
}
function portrait(head,p,r){
 const pivot=group(head);pivot.scale.set(r/.074*Number(p.shape)*(p.years<13?1.1:1),r/.074,r/.074);
 for(const key of ['Skin','Eye',p.style]){
  if(!faces[key])continue;
  const mesh=faces[key].clone(),tone=key==='Eye'?'#e7ddd4':key==='Skin'?p.skin:p.hair;
  if(key==='Skin'){
   const profile=(p.female?'female-':'male-')+(p.age==='teen'?'young':p.age);
   if(faces[profile])mesh.geometry=faces[profile].geometry
  }
  const id=key+tone;
  if(!inks.has(id)){
   const m=mesh.material.clone();m.color.set(tone);
   if(key===p.style){m.alphaTest=.37;m.color.multiplyScalar(2.8)}
   inks.set(id,m)
  }
  if(key==='bob01'){mesh.rotation.x=-.33;mesh.position.y=.005}
  mesh.material=inks.get(id);mesh.castShadow=true;pivot.add(mesh)
 }
 for(const i of [-1,1]){
  ball(pivot,p.eyes,i*.0176,0,.0604,.0041,.0041,.0016);
  ball(pivot,0x16141b,i*.0176,0,.0617,.002,.002,.001);
  if(p.glasses){
   const frame=part(pivot,0x39313a,i*.021,0,.066,.021,.016,.019,spectacles);
   frame.rotation.y=i*.12
  }
 }
 if(p.glasses)part(pivot,0x39313a,0,.004,.067,.009,.002,.002)
}
const spectacles=new T.TorusGeometry(1,.069,6,32),skirt=new T.CylinderGeometry(.099,.162,.26,28);
// Elliptical cross sections with a separate front and back profile.
const cuts=new Map();
function cut(key,rings){
 if(cuts.has(key))return cuts.get(key);
 const vertices=[],indices=[],uv=[],n=48;
 const spline=new T.CatmullRomCurve3(rings.map(([y,x,z])=>V(x,y,z)),false,'catmullrom',.34);
 const back=rings[0].length===4?new T.CatmullRomCurve3(rings.map(([y,x,z,b])=>V(x,y,b)),false,'catmullrom',.34):null;
 const steps=3*(rings.length-1);
 for(let j=0;j<=steps;j++){
  const {x,y,z}=spline.getPoint(j/steps);
  const rear=back?back.getPoint(j/steps).z:z;
  for(let i=0;i<n;i++){
   const angle=i*2*Math.PI/n,s=Math.sin(angle),c=Math.cos(angle);
   const fold=1+.009*Math.sin(angle*10+y*8)+.006*Math.cos(angle*6-y*14);
   const depth=c<0?rear:z;
   const contour=back?1+.24*s*s*c*c:1;
   const squared=key.startsWith('shirtEdge');
   const curve=v=>squared?Math.sign(v)*Math.pow(Math.abs(v),.57):v;
   vertices.push(curve(s)*x*fold*contour,y,curve(c)*depth*fold*contour);uv.push(.5+s*.49,y);
   if(j){const a=j*n+i,b=j*n+(i+1)%n;indices.push(a-n,b-n,a,a,b-n,b)}
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();
 geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
 cuts.set(key,geo);return geo
}
let weave;
function garment(mesh,finish){
 if(!weave){
  const pixels=new Uint8Array(128*128*4);
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
   const value=245+((x+y)%4===0?6:-3)+Math.floor(4*Math.sin(x*63+y*27));
   pixels.set([value,value,value,255],4*(128*y+x))
  }
  weave=new T.DataTexture(pixels,128,128);
  weave.wrapS=weave.wrapT=T.RepeatWrapping;
  weave.generateMipmaps=true;weave.minFilter=T.LinearMipmapLinearFilter;weave.magFilter=T.LinearFilter;
  weave.needsUpdate=true
 }
 const id='cloth-'+mesh.material.color.getHex()+'-'+finish;
 if(!inks.has(id)){
  const mat=mesh.material.clone();
  mat.map=mat.bumpMap=weave;mat.bumpScale=.002;
  mat.roughness=finish==='biker'?.39:finish==='gown'?.48:finish==='jeans'?.93:.8;
  inks.set(id,mat)
 }
 mesh.material=inks.get(id)
}
function dressAvatar(body,head,p,hip,shoulder,k,r,skin,legs,arms){
 const {female,coat:top='jumper',lower='jeans',hat='none',shoe='trainers',color,pants,shoes,hatColor=color}=p;
 const kid=p.years<13,heavy=['parka','coat','trench','puffer'].includes(top),dress=['dress','gown'].includes(top),formal=['tux','jacket','coat','trench','biker'].includes(top);
 const white=0xf6f0e7,black=0x292333,button=0xc8a777;
 // Front and back depths sampled independently from Visitor_Wool in visitor-13.glb.
 // Cross sections run from the hip seam to the neck. Adapt the shoulder line to the arm joints.
 const baby=p.age==='baby',senior=p.age==='old',youth=p.age==='teen';
 const shoulders=(baby?.095:kid?.098:youth?.103:female?.105:.115)+(heavy?.009:0);
 const pelvis=baby?.115:kid?.097:female?.111:.103;
 const waist=heavy?.108:baby?.111:kid?.092:senior?.098:female?.085:.094;
 const height=shoulder-hip,thick=heavy?1.16:1;
 const belly=baby?.016:kid?.004:senior?.007:0;
 const rings=[
  [-.12,0,0,0],[-.11,pelvis*.83,.058,.082],[-.055,pelvis,.066,.091],
  [.06,pelvis,.071,.084],[.19,(pelvis+waist)/2,.071+belly,.077],
  [.32,waist,.069+belly,.076],[.45,waist*1.025,.07+belly*.6,.078],
  [.62,shoulders*.92,.072,.081],[.74,shoulders*.95,.072,.081],
  [.85,shoulders,.068,.078],[.95,shoulders*1.05,.06,.074],
  [1.006,shoulders*.99,.051,.067],[1.052,shoulders*.76,.044,.057],
  [1.105,.044,.039,.04],[1.12,0,0,0]
 ];
 const torso=cut('visitorFit'+[waist,shoulders,pelvis,belly],rings);
  garment(part(body,color,0,hip,0,1,height,thick,torso),top);
 part(body,skin,0,shoulder+.041,0,.071,.092,.074,tube);
 // Join both articulated thighs at the seat without bridging the knees in a seated pose.
 garment(part(body,dress||heavy?color:pants,0,hip-.018,-.012,pelvis,.051,.069,orb),lower);
 if(!dress&&!heavy){
  const hemWidth=Math.max(pelvis*1.07,pelvis*.48+.066);
  const hem=cut('shirtEdge'+pelvis,[[-.033,0,0],[-.032,hemWidth,.078],[-.024,hemWidth,.081],[.006,pelvis*1.04,.08],[.036,pelvis*.95,.071]]);
  garment(part(body,color,0,hip,-.004,1,1,1,hem),top)
 }
 const collar=top==='turtle'||heavy?.052:.016;
 part(body,top==='sailor'?white:color,0,shoulder+.028,0,.094,collar,.09,tube);
 const band=(y,rx,rz,h,c)=>part(body,c,0,y,0,rx*2,h,rz*2,tube);
 if(top==='sailor'||top==='puffer'){
  for(let i=0;i<6;i++){
   const t=.04+i*.162;
   const rx=[pelvis,waist+.007,waist,shoulders*.93,shoulders*.95,shoulders][i];
   const rz=[.073,.07,.063,.073,.081,.078][i]*thick;
   band(hip+t*height,rx+.003,rz+.003,top==='puffer'?.034:.014,top==='puffer'?color:white)
  }
 }
 if(['hood','parka','puffer'].includes(top)){
  ball(body,color,0,shoulder+.023,-.046,.096,.057,.064);
  for(const sign of [-1,1])part(body,white,.024*sign,shoulder-.026,.077*thick,.004,.085,.004,tube)
 }
 if(formal||['shirt','pj','track','parka','puffer'].includes(top)){
  if(formal){
   part(body,white,0,shoulder-.035,.076*thick,.058,.14,.007);
   for(const side of [-1,1])part(body,top==='tux'?black:color,side*.04,shoulder-.055,.084*thick,.032,.164,.012).rotation.z=-side*.29;
   if(top==='tux')for(const sign of [-1,1])ball(body,black,sign*.012,shoulder+.001,.087,.015,.012,.008)
  }
  if(['track','parka','biker','puffer'].includes(top))part(body,white,0,hip+.127,.082*thick,.005,.245,.005).rotation.z=top==='biker'?-.24:0;
  else for(let i=0;i<4;i++)ball(body,top==='shirt'?white:button,0,hip+.025+i*.046,[.074,.066,.066,.079][i]*thick,.005,.005,.005)
 }
 if(top==='hood')ball(body,color,0,hip+.06,.061,.078,.044,.019);
 if(dress||heavy&&top!=='puffer'||top==='robe'||['skirt','long'].includes(lower)){
  const length=top==='gown'||lower==='long'?.449:top==='parka'?.137:top==='coat'?.31:.234;
  const hem=top==='gown'?.205:top==='trench'?.155:.144;
  const cloth=dress||heavy||top==='robe'?color:pants;
  garment(part(body,cloth,0,hip,0,1,length,1,cut('hem'+hem,[[-1,0,0],[-.998,hem,.113],[-.45,.133,.096],[0,.118,.085],[.2,.107,.071],[.21,0,0]])),top);
  band(hip+.047,.111,.077,.016,top==='gown'?button:top==='robe'?color:black)
 }
 for(const sign of [-1,1]){
  const x=sign*pelvis*.48,leg=group(body,x,hip,0),shin=group(leg,0,k-hip,0);
  const arm=group(body,sign*shoulders*.94,shoulder-.013),fore=group(arm,0,-.155,0);
  arms.push([arm,fore]);legs.push([leg,shin]);
  const short=lower==='shorts',loose=['sleep','cargo','formal'].includes(lower),tight=lower==='leggings';
  const width=loose?1.12:tight?.91:1;
  garment(part(leg,pants,0,0,0,width,(hip-k)*(short?.84:1),width,cut('upperLeg',[[-1.06,0,0],[-1.02,.041,.043],[-.64,.047,.055],[-.27,.055,.065],[-.04,.056,.066],[.12,.04,.046],[.13,0,0]])),lower);
  if(lower==='cargo')part(leg,pants,.05*sign,-.12,0,.021,.086,.089);
  const fabric=short?skin:pants;
  ball(leg,fabric,0,k-hip,0,.041,.042,.044);
  if(short)part(leg,skin,0,(k-hip)*.91,0,.082,.06,.088,tube);
  const legWidth=short?.84:width;
  const calfMesh=part(shin,fabric,0,0,0,legWidth,k,legWidth,cut('calf'+loose,[[-.88,0,0],[-.875,loose?.041:.031,.037],[-.63,loose?.04:.033,.039],[-.29,.044,.051],[-.1,.039,.042],[.015,.04,.043],[.02,0,0]]));
  if(!short)garment(calfMesh,lower);
  if(lower==='joggers')part(shin,pants,0,-k*.81,0,.071,.033,.077,tube);
  if(top==='track')part(leg,white,sign*.046,-.1,.026,.008,.18,.009);
  const boot=shoe==='high'?.175:shoe==='boots'?.087:.048;
  part(shin,shoes,0,-k+boot/2+.018,0,boot>.05?.093:.075,boot,boot>.05?.107:.084,tube);
  ball(shin,shoes,0,-k+.031,.026,.042,shoe==='slippers'?.021:.031,.081);
  ball(shin,shoe==='trainers'?white:black,0,-k+.012,.027,.043,.012,.081);
  if(shoe==='trainers')for(let j=0;j<3;j++)part(shin,white,0,-k+.062-j*.004,.038+j*.012,.049,.004,.006);
  if(shoe==='heels')part(shin,black,0,-k+.02,-.032,.023,.04,.023,tube);
  const shortSleeve=['tee','sailor','dress','gown'].includes(top),sleeveTone=shortSleeve?skin:color;
  garment(part(arm,color,0,0,0,thick,shortSleeve?.093:.155,thick,cut('upperArm',[[-1.06,0,0],[-1.04,.034,.037],[-.48,.039,.048],[0,.041,.052],[.14,.031,.041],[.2,.008,.014],[.21,0,0]])),top);
  // A rounded sleeve cap keeps the shoulder connected as the upper arm turns.
  garment(ball(arm,color,0,-.004,-.005,.036*thick,.038,.05*thick),top);
  if(shortSleeve)part(arm,skin,0,-.085,0,1,.082,1,cut('bareBicep',[[-1,0,0],[-.91,.028,.031],[-.69,.03,.032],[-.38,.034,.04],[.04,.033,.038],[.1,0,0]]));
  ball(fore,sleeveTone,0,0,0,.032*thick,.034,.035*thick);
  const armWidth=shortSleeve?.84:thick;
  const foreMesh=part(fore,sleeveTone,0,0,0,armWidth,.128,armWidth,cut('foreArm',[[-1,0,0],[-.99,.022,.024],[-.65,.026,.032],[-.21,.033,.037],[0,.032,.033],[.02,0,0]]));
  if(!shortSleeve)garment(foreMesh,top);
  if(!shortSleeve)part(fore,top==='track'||top==='pj'||formal?white:color,0,-.118,0,.053*thick,.019,.058*thick,tube);
  ball(fore,skin,0,-.142,0,.018,.031,.025);
  for(let j=0;j<4;j++)ball(fore,skin,0,-.168,.011*j-.017,.009,.019-Math.abs(j-1)*.002,.006);
  ball(fore,skin,-sign*.011,-.15,.022,.009,.02,.009).rotation.x=-.35
 }
 if(hat!=='none'){
  const cap=group(head,0,r*.6,0);cap.scale.setScalar(r/.108);
  ball(cap,hatColor,hat==='beret'?-.012:0,.007,0,hat==='beret'?.109:.092,hat==='beret'?.045:.057,.102);
  if(hat==='cap')ball(cap,hatColor,0,-.019,.084,.079,.008,.064);
  if(['bucket','brim'].includes(hat))ball(cap,hatColor,0,-.009,0,hat==='brim'?.153:.116,.013,hat==='brim'?.16:.122);
  if(['beanie','pom'].includes(hat))part(cap,hatColor,0,-.009,0,.187,.033,.207,tube);
  if(hat==='pom')ball(cap,white,0,.079,0,.031,.031,.031);
  if(hat==='night'){ball(cap,hatColor,.05,.046,0,.072,.046,.067);ball(cap,white,.11,.027,0,.024,.024,.024)}
 }
}
function person(parent,p){
 const {age,female,color,boss,driver}=p,[k,hip,shoulder,h]=sizes[age],suit=boss||driver,
 skin=p.skin|| (boss?0xb97552:0xe6a67f),hair=age==='old'?0xbeb7ac:boss?0x291c19:female?0x593328:0x382625,
 root=group(parent),body=group(root),head=group(body,0,.904,0),dark=p.pants||0x24202a,legs=[],arms=[];
 root.scale.setScalar(p.years<3?.69+p.years*.1:p.years<13?.91+p.years*.049:p.years<18?1.49+(p.years-13)*.045:h+(female?0:.08));
 body.scale.x=Number(p.build||1)*(female?.94:1);body.scale.z=Number(p.build||1);head.scale.set(1/body.scale.x,1,1/body.scale.z);
 const r=age==='baby'?.133:age==='child'?.104:.079;
 head.position.y=.99-r;
 if(faces&&p.style)portrait(head,p,r);else{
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
 }
 dressAvatar(body,head,{pants:dark,shoes:'#302934',...p,coat:suit?'jacket':p.coat},hip,shoulder,k,r,skin,legs,arms);
 const bag=group(body,.218,0,0),book=group(body,0,hip+.098,.207),phone=group(arms[0][1],0,-.16,0);
 part(bag,0x392c40,0,.128,0,.14,.237,.19);part(bag,color,0,.126,0,.147,.202,.16);part(bag,dark,0,.24,0,.026,.114,.023);
 part(book,0xf2cd83,0,0,0,.223,.016,.133);book.rotation.x=.54;
 part(phone,dark,0,0,0,.067,.019,.112);
 function pose(action,t){
  if(p.years===0&&action==='bag')action='idle';
  const phase=t*10%12,i=Math.floor(phase),s=mix(stride[i],stride[(i+1)%12],phase-i),walk=action==='walk'||action==='bag'||action==='carryWalk',sit=['sit','bath','wc','tvSit'].includes(action),read=action==='read';
  bag.visible=action==='bag'&&age!=='baby';book.visible=read;phone.visible=action==='self';
  body.position.y=walk?-.054*s*s:sit?.45/root.scale.y-hip:.004*Math.sin(3*t);
  body.rotation.y=walk?.075*s:.014*Math.sin(1.65*t);
  body.scale.z=Number(p.build||1)*(1+.005*Math.sin(2.1*t));
  body.rotation.z=walk?.021*s:action==='think'?.035:0;
  head.rotation.y=action==='look'?.76*Math.sin(t*2):.08*Math.sin(t*2);
  head.rotation.x=read?.43:action==='think'?-.18:.02;
  legs.forEach(([a,b],j)=>{
   const v=j?-s:s,[u,f]=arms[j];
   const side=j?1:-1;
   a.rotation.z=side*(sit?.035:walk?.018:.053);
   a.rotation.y=side*(walk?.035:.095);
   a.rotation.x=sit?-1.53:walk?v*.44:action==='tap'&&j?.1*Math.sin(t*12):0;
   b.rotation.x=sit?1.53:walk?.62*Math.max(0,(j?1:-1)*Math.cos(phase*Math.PI/6)):0;
   u.rotation.z=side*(p.coat==='puffer'?.19:.115)+.013*Math.sin(2*t+j);
   u.rotation.x=walk?-v*.42:read?-.81:sit?-.48:-.04;
   f.rotation.x=read?-1.05:walk?-.22:-.18;
   if(action==='bag'&&j)u.rotation.x=f.rotation.x=0;
   if(action==='think'&&!j){u.rotation.x=-.77;f.rotation.x=-1.94+.12*Math.sin(9*t);f.rotation.z=.59}else f.rotation.z=0;
   if(action==='self'&&!j){u.rotation.x=-2.08;u.rotation.z=-.48}
   if(action==='wave'&&j){u.rotation.z=2.65+.3*Math.sin(t*6)}
   if(action==='carry'||action==='carryWalk'){u.rotation.x=-.59;f.rotation.x=-1.45;u.rotation.z=j?.43:.8}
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
  const env=finishMap();
  scene.traverse(o=>{
   if(!o.isMesh)return;
   o.castShadow=true;
   const m=o.material;
   if(/Onyx|Glass|Chrome|Alloy/.test(m.name)){m.envMap=env;m.envMapIntensity=.78}
   if(m.name.endsWith('_Onyx')){
    o.material=new T.MeshPhysicalMaterial({name:m.name,color:0x161922,metalness:.84,roughness:.205,clearcoat:1,clearcoatRoughness:.077,envMap:env,envMapIntensity:1.32,side:m.side});
   }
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
 if(van)return shuttle(g);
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
  if(o.h<.15||isStair(o)||o.kind==='terrace')continue;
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
 <div id="remark" hidden></div><div class="lifeBar">
 <button id="moveIn" aria-label="Заселить вашу семью" data-tip="Создайте членов семьи, выберите внешность и одежду каждого и заселите их в дом."><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="6.5" cy="6" r="3"/><circle cx="17.5" cy="6" r="3"/><circle cx="12" cy="13.5" r="2.4"/><path d="M2 19v-4a4.6 4.6 0 0 1 6-4M22 19v-4a4.6 4.6 0 0 0-6-4M8 21a4 4 0 0 1 8 0"/></svg></button><button id="editKin" hidden>Состав семьи</button><button id="photo" hidden>Фотография</button><button id="houseCmd" hidden>Управление домом</button>
 <button id="visit" aria-label="Нажмите на эту кнопку, чтобы приехал Идрисов и оценил ваш дом"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M2 12 12 3l10 9M5 10v11h14V10M8 14l3 3 5-6"/></svg></button>
 <button id="skip" hidden>Пропустить</button></div>
 <div class="lifeCmd" hidden id="orders"></div>
 <div id="marquee" hidden></div><div id="eraseCmd" class="eraseCmd" hidden><button id="eraseAll"></button><button id="eraseCancel">Отмена</button></div>`);
 document.body.insertAdjacentHTML('beforeend',`
 <dialog class="life" id="kin"><form id="kinForm"><h2>Ваша семья</h2><div id="kinTabs"></div>
 <div class="kinGrid"><div class="kinView"><canvas id="kinCanvas"></canvas><input aria-label="Поворот персонажа" id="turnKin" type="range" min="-3.14" max="3.14" step=".02" value=".24"><button type="button" id="zoomKin">Лицо</button></div>
 <div class="fitting"><div id="kinCategories" aria-label="Разделы гардероба"></div>
 <div id="kinSections"></div><div class="railWrap"><button id="prevRack" type="button" aria-label="Назад по ленте">‹</button><div id="kinRail"></div><button id="nextRack" type="button" aria-label="Вперёд по ленте">›</button></div>
 <div id="kinFields"></div><button type="button" id="dropKin">Убрать из семьи</button></div></div>
 <div class="kinAdd"><select aria-label="Новый член семьи" id="addRole"></select><button type="button" id="addKin">+ Добавить</button></div><p role="alert" id="kinError"></p><footer><button type="button" id="cancelKin">Отмена</button><button class="primary">Заселить семью</button></footer></form></dialog>
 <dialog class="life" id="picture"><h2>Наше новоселье</h2><img id="print" alt="Семья перед своим домом"><footer><button>Закрыть</button><a download="Сирень-новоселье.png" id="savePic">Сохранить фото</a></footer></dialog>
 <dialog class="life" id="verdict"><h2>Мнение Идрисова</h2><p id="rating"></p><small>Игровая оценка эскиза</small><footer><button class="primary">Вернуться</button></footer></dialog>`);
 for(const id of ['picture','verdict'])$(id).querySelector('button').onclick=()=>$(id).close();
 const roles=['Мама','Папа','Бабушка','Дедушка','Взрослый','Подросток','Ребёнок','Малыш'];
 const makeMember=i=>({role:i,name:roles[i],female:!(i%2),years:[34,36,65,67,25,15,8,0][i],
   skin:'#ffebdb',eyes:'#4a3726',hair:[2,3].includes(i)?'#ded8d1':'#633d2c',style:i===7?'none':i%2?'short02':'ponytail01',
   lower:'jeans',hat:'none',hatColor:'#785071',shoe:'trainers',shape:'1',build:'1',glasses:i===2||i===3,coat:'jumper',color:i%2?'#386388':'#b34e72',pants:'#303142',shoes:'#d1b69a'});
 const fields=$('kinFields'),selects={role:roles,female:['Мужской','Женский'],style:{short02:'Короткая',short04:'С пробором',bob01:'Каре',ponytail01:'Хвост',none:'Без волос'},shape:{'1':'Овальное','1.13':'Круглое','0.91':'Узкое'},build:{'1':'Среднее','0.86':'Стройное','1.19':'Плотное'},coat:{jumper:'Джемпер',jacket:'Пиджак',dress:'Платье',tee:'Футболка'}};
 const kinLabels={role:'Кто в семье',name:'Имя',years:'Возраст, лет',female:'Пол',build:'Телосложение',skin:'Тон кожи',eyes:'Глаза',hair:'Цвет волос',color:'Верх',pants:'Низ',shoes:'Обувь',hatColor:'Головной убор'};
 const inputs={};
 let draft,index,preview,focusFace=false,yaw=.24;
 for(const [key,title] of Object.entries(kinLabels)){
  const label=document.createElement('label'),el=document.createElement(selects[key]?'select':'input');
  inputs[key]=el;label.textContent=title;label.append(el);fields.append(label);
  if(selects[key])for(const [k,v] of Object.entries(selects[key]))el.add(new Option(v,k));
  else if(key==='name'){el.type='text';el.maxLength=22}
  else if(key==='years'){el.type='number';el.min=0;el.max=100;el.required=true}
  else el.type=key==='glasses'?'checkbox':'color';
  el.oninput=()=>{
   const p=draft[index];
   if(key==='role'){
    const def=makeMember(+el.value);
    if(p.name===roles[p.role])p.name=def.name;
    Object.assign(p,{role:def.role,years:def.years,female:def.female});choose(index);return
   }
   p[key]=key==='years'?Math.max(0,Math.min(100,Math.round(+el.value))):key==='female'?!!+el.value:key==='glasses'?el.checked:el.value;
   if(key==='name'){tabs();return}
   drawKin();refreshRack()
  };
 }
 let category='Образы',filter='На каждый день',revision=0;
 const rail=$('kinRail'),categories=$('kinCategories'),sections=$('kinSections');
 function chip(label,selected,click){
  const b=document.createElement('button');b.type='button';b.textContent=label;
  b.setAttribute('aria-pressed',selected);b.onclick=click;return b
 }
 function switchRack(name){
  category=name;filter=wardrobe[name][0].section;
  focusFace=['Лицо','Головные уборы','Причёски'].includes(name);
  $('zoomKin').textContent=focusFace?'В полный рост':'Лицо';
  rail.scrollLeft=0;sections.scrollLeft=0;choose(index)
 }
 for(const name of Object.keys(wardrobe))categories.append(chip(name,false,()=>switchRack(name)));
 function refreshRack(){
  const rev=++revision;
  const p=draft[index],options=wardrobe[category];
  const groups=[...new Set(options.map(o=>o.section))];
  for(const el of categories.children)el.setAttribute('aria-pressed',el.textContent===category);
  sections.hidden=groups.length<2;
  const old=sections.scrollLeft;
  sections.replaceChildren(...groups.map(sub=>chip(sub,filter===sub,()=>{filter=sub;rail.scrollLeft=0;refreshRack()})));
  sections.scrollLeft=old;
  const queue=[],pos=rail.scrollLeft;
  rail.replaceChildren(...options.filter(o=>o.section===filter).map(choice=>{
    const next=applyChoice(p,choice);
    const b=chip(choice.name,Object.keys(choice.patch).every(k=>next[k]===p[k]),()=>{draft[index]=next;choose(index)});
    const cv=document.createElement('canvas');cv.width=180;cv.height=208;b.prepend(cv);
    queue.push([cv,next]);return b
  }));
  rail.scrollLeft=pos;
  for(const [k,el] of Object.entries(inputs)){
    el.parentElement.hidden=!['role','name','female','years','build',...({'Образы':['color','pants','shoes','hatColor'],'Лицо':['skin','eyes'],'Причёски':['hair'],'Обувь':['shoes'],'Брюки и юбки':['pants'],'Головные уборы':['hatColor']}[category]||['color'])].includes(k)
  }
  function tiles(){
   if(rev!==revision||!$('kin').open||!queue.length||!preview)return;
   const {r,sc,model,cam}=preview;
   const [cv,next]=queue.shift(),ctx=cv.getContext('2d');
   const [y,dist]=({'Образы':[.51,2.49],'Верх':[.676,1.13],'Верхняя одежда':[.573,1.64],'Брюки и юбки':[.3,1.39],'Обувь':[.119,.65]}[category]||[.913,.71]);
   const wearer=model.children[0];model.remove(wearer);
   const a=person(model,member(next)),h=a.root.scale.y;
   model.rotation.y=category==='Обувь'?.98:.24;
   const aspect=r.domElement.width/r.domElement.height,view=cam.clone();
   view.position.set(0,h*y,h*dist*Math.max(1,.86/aspect));view.aspect=aspect;view.updateProjectionMatrix();
   r.render(sc,view);
   const ratio=Math.max(cv.width/r.domElement.width,cv.height/r.domElement.height);
   const w=r.domElement.width*ratio,hh=r.domElement.height*ratio;
   ctx.drawImage(r.domElement,(cv.width-w)/2,(cv.height-hh)/2,w,hh);
   model.remove(a.root);model.add(wearer);model.rotation.y=yaw;r.render(sc,cam);
   if(queue.length)requestAnimationFrame(tiles)
  }
  requestAnimationFrame(tiles)
 }
 for(const [id,dir] of [['prevRack',-1],['nextRack',1]])$(id).onclick=()=>rail.scrollBy({left:dir*rail.clientWidth*.85,behavior:'smooth'});
 function tabs(){
  $('kinTabs').replaceChildren(...draft.map((p,i)=>{
   const b=document.createElement('button');b.type='button';b.textContent=p.name||roles[p.role];b.setAttribute('aria-pressed',i===index);b.onclick=()=>choose(i);return b
  }));
  $('dropKin').disabled=draft.length===1;$('addKin').disabled=draft.length>=11
 }
 function choose(i){
  index=i;tabs();
  for(const [k,el] of Object.entries(inputs)){
   if(k==='glasses')el.checked=draft[i][k];else el.value=k==='female'?+draft[i][k]:draft[i][k]
  }
  refreshRack();drawKin()
 }
 function member(p){
  const y=p.years;
  return {...p,name:p.name.trim()||roles[p.role],age:y<3?'baby':y<13?'child':y<18?'teen':y>=60?'old':'young'}
 }
 function drawKin(){
  if(!$('kin').open)return;
  if(!preview){
   const r=new T.WebGLRenderer({canvas:$('kinCanvas'),antialias:true,alpha:true}),sc=new T.Scene(),cam=new T.PerspectiveCamera(28,1,.01,18);
   const key=new T.DirectionalLight(0xfff2dd,2.1);key.position.set(3,4,3);
   const rim=new T.DirectionalLight(0xcde9ff,1.65);rim.position.set(-3,2,-3);
   sc.add(new T.HemisphereLight(0xfffaff,0xffd8da,1.42),key,rim);
   preview={r,sc,cam,model:group(sc)}
  }
  const {r,sc,cam,model}=preview,cv=r.domElement;
  model.clear();const a=person(model,member(draft[index])),h=a.root.scale.y;
  const aspect=cv.clientWidth/Math.max(1,cv.clientHeight);
  r.setSize(cv.clientWidth*1.6,cv.clientHeight*1.6,false);cam.aspect=aspect;cam.updateProjectionMatrix();
  cam.position.set(0,h*(focusFace?.92:.515),h*(focusFace?.88:2.52)*Math.max(1,.55/aspect));
  model.rotation.y=yaw;r.render(sc,cam)
 }
 $('zoomKin').onclick=()=>{focusFace=!focusFace;$('zoomKin').textContent=focusFace?'В полный рост':'Лицо';drawKin()};
 $('turnKin').oninput=e=>{yaw=+e.target.value;drawKin()};
 $('dropKin').onclick=()=>{draft.splice(index,1);choose(Math.max(0,index-1))};
 roles.forEach((r,i)=>$('addRole').add(new Option(r,i)));$('addRole').value=6;
 $('addKin').onclick=()=>{draft.push(makeMember(+$('addRole').value));choose(draft.length-1)};
 let saved=[0,1,6].map(makeMember);
 try{const stored=JSON.parse(localStorage.getItem('siren.household.1'));if(stored?.length&&stored.length<=11&&stored.every(p=>roles[p.role]&&typeof p.name==='string'))saved=stored}catch{}
 function editFamily(){
  draft=saved.map(p=>({...makeMember(p.role),...p}));$('kin').showModal();choose(0);
  loadFaces().then(()=>{drawKin();refreshRack()}).catch(()=>{$('kinError').textContent='Детальные лица пока недоступны. Показаны упрощённые модели.'})
 }
 $('cancelKin').onclick=()=>$('kin').close();
 $('editKin').onclick=editFamily;
 window.addEventListener('resize',drawKin);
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
  clearBox();screens=[];hinges=[];jobs=[];lights.clear();maps=api.state.floors.map((level,index)=>{
   const map=obstacles(level),hole=api.galleryVoid(level);
   if(hole)map.obstacles.push({bounds:hole,bottom:0,top:3});
   for(const stair of api.state.floors[index-1]?.furniture||[])if(isStair(stair)&&stair.kind!=='stairs'){
    const [l,r,f,b]=stairOpening(stair);
    map.obstacles.push({bounds:[l,f,r,b],bottom:0,top:3})
   }
   return map
  });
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
    if(isStair(o)||o.kind==='terrace')continue;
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
   const up=level<j.i,lower=up?level:level-1;
   const paths=api.state.floors[lower].furniture.filter(isStair).map(stair=>{
    const path=stairPath(stair);
    return up?path:path.reverse()
   });
   const distance=path=>Math.hypot(path[0].x-pos.x,path[0].z-pos.z);
   const path=paths.sort((a,b)=>distance(a)-distance(b)).find(path=>leg(path[0]));
   if(!path)return false;
   for(const p of path.slice(1))points.push(V(p.x,lower*3+.065+p.y,p.z));
   level+=up?1:-1;pos=points.at(-1)
  }
  const seat=['sit','wc','bath','tvSit'].includes(j.action);
  if(!leg(j,seat))return false;
  a.route=points;a.job=j;a.wait=0;return true
 }
 function move(a,dt,speed=1.34){
  const p=a.root.position,q=a.route[0];if(!q)return false;
  let d=p.distanceTo(q);
  if(d>.01){
   const delta=Math.atan2(q.x-p.x,q.z-p.z)-a.root.rotation.y;
   a.root.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-15*dt))
  }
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
   if(a.p.years===0){a.pose('idle',clock);return}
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
   api.state.floors.forEach((f,i)=>{if(f.walls.length)btn('Этаж '+(i+1),()=>goLevel(i))})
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
 function floorList(){
  const list=api.state.floors.flatMap((f,i)=>f.walls.length?[i]:[]);
  return list.length?list:[0]
 }
 function updateLevel(){
  const i=api.state.floorIndex,levels=floorList();
  $('levelDown').disabled=!levels.some(n=>n<i);
  $('levelUp').disabled=!levels.some(n=>n>i);
  $('levelReadout').textContent=i+1;
  $('levelReadout').setAttribute('aria-label','Этаж '+(i+1))
 }
 function goLevel(i){
  if(mode!=='live'||i===undefined||!floorList().includes(i))return;
  const delta=3*(i-api.state.floorIndex);
  orders.hidden=true;api.state.floorIndex=i;
  camera.position.y+=delta;controls.target.y+=delta;controls.update();
  api.changeView(api.view===3?1:api.view,false);
  updateLevel();status('Этаж '+(i+1))
 }
 $('levelDown').onclick=()=>goLevel(floorList().filter(i=>i<api.state.floorIndex).at(-1));
 $('levelUp').onclick=()=>goLevel(floorList().find(i=>i>api.state.floorIndex));
 function bar(){
  if(mode==='live'){
   if(!floorList().includes(api.state.floorIndex))api.state.floorIndex=floorList()[0];
   updateLevel()
  }
  const active=mode!=='build';document.body.classList.toggle('living',active);document.body.classList.toggle('movie',!!movie);
  $('skip').hidden=!movie;$('houseCmd').hidden=mode!=='live';$('editKin').hidden=!family.length||active;
  $('moveIn').setAttribute('aria-label',active?'Вернуться к стройке':family.length?'Вернуться к семье':'Заселить вашу семью');
  $('moveIn').dataset.tip=active?'Приостановить жизнь семьи и вернуться к стройке':family.length?'Продолжить жизнь семьи в доме':'Создать персонажей, выбрать одежду и заселить семью в дом';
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
 $('moveIn').onclick=()=>mode==='live'?leave():family.length?enter():editFamily();
 $('kinForm').onsubmit=e=>{
  e.preventDefault();saved=draft.map(member);const list=saved;
  try{localStorage.setItem('siren.household.1',JSON.stringify(saved))}catch{}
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
 let audio;
 function knockSound(){
  if(audio?.state!=="running")return;
  const now=audio.currentTime;
  for(const hz of [168,391,712]){
   const tone=audio.createOscillator(),gain=audio.createGain();
   tone.frequency.value=hz;gain.gain.setValueAtTime(.052,now);
   gain.gain.exponentialRampToValueAtTime(.0001,now+.105);
   tone.connect(gain).connect(audio.destination);tone.start(now);tone.stop(now+.12)
  }
 }
 function survey(cx,cz,angle,w,d,entry){
  // Sample only unglazed stretches of the perimeter in the arrival camera's coordinates.
  const spots=[[],[],[]],c=Math.cos(angle),s=Math.sin(angle);
  for(const wall of api.state.floors[0].walls){
   const dx=wall.x2-wall.x1,dz=wall.z2-wall.z1,len=Math.hypot(dx,dz);
   for(let a=.56;a<len-.55;a+=.1){
    if(wall.openings.some(o=>Math.abs(o.t*len-a)<o.width/2+.43))continue;
    const X=wall.x1+dx*a/len-cx,Z=wall.z1+dz*a/len-cz,x=X*c-Z*s,z=X*s+Z*c;
    if(Math.abs(x-w)<.04)spots[0].push([w+.38,z,-Math.PI/2]);
    if(Math.abs(z+d)<.04)spots[1].push([x,-d-.38,0]);
    if(Math.abs(x+w)<.04)spots[2].push([-w-.38,z,Math.PI/2])
   }
  }
  const stop=(t,i,fallback)=>{
   const hit=spots[i][Math.floor(spots[i].length/2)];
   const [x,z,yaw]=hit||fallback;
   return [[t,x,z],[t+7,x,z,yaw,hit?'inspect':'think',i]]
  };
  return [[5,-.83,d+7.89],[10,0,d+2],[13,0,d+2,Math.PI,'think'],[17,w+1,d+1],
   ...stop(21,0,[w+1,0,-Math.PI/2]),[32,w+1,-d-1],...stop(36,1,[0,-d-1,0]),
   [47,-w-1,-d-1],...stop(51,2,[-w-1,0,Math.PI/2]),[62,-w-1,d+1.6],
   [68,entry,d+1.6],[70,entry,d-.5],[73,entry*.5,0],[77,entry*.5,0,0,'think'],
   [80,entry,d-.5],[82,entry,d+1.6],[85,entry,d+1.6,0,'wave']]
 }
 const quotes=[
 ['Вот она, наша строжка. Приятно провести ладонью!','Какой ровный звук! Узнаю наш брус.'],
 ['Посмотрите, как плотно мастера подогнали венцы!','Слышите? Вот за что я люблю дерево с нашего производства.'],
 ['Как красиво легли волокна. Наши ребята умеют выбирать древесину!','Отличная работа сборщиков. Всё на своём месте!']
 ];
 function start(visit,[boss,driver,sedan]=[]){
  const back=mode;
  if(back==='build')enter();
  mode='film';api.state.floorIndex=0;api.changeView(3,false);controls.enabled=false;
  const {cx,cz,w,d,entry,door,angle}=frontage();
  const local=group(scene,cx,0,cz);local.rotation.y=angle;
  let car=vehicle(local,!visit,sedan);
  movie={visit,back,local,w,d,entry,door,angle,car,time:0,captured:false,inside:false};
  if(visit){
   movie.path=survey(cx,cz,angle,w,d,entry);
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
  try{audio??=new AudioContext();audio.resume().catch(()=>{})}catch{}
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
  const openingAmount=(smooth((t-(visit?4.45:3))/.8)-smooth((t-(visit?7.7:6+extra))/.8));
  if(car.sliding)car.door.position.set(-1.14*smooth((openingAmount-.16)/.84),0,-.17*smooth(openingAmount/.22));
  else car.door.rotation.y=-1.2*openingAmount;
  const ratio=Math.max(1,1.45/camera.aspect);

  const cx=car.g.position.x;
  if(t<3)frame(cx+(visit?6.25:5.35)*ratio,1.45+.68*smooth(t/3),road+(5.4+t*.32)*ratio,cx,.88,road);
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
   const guardians=family.filter(a=>a.p.years>=18);
   for(const [i,baby] of family.filter(a=>a.p.years===0).entries()){
    const guardian=guardians[i];if(!guardian)break;
    baby.root.visible=guardian.root.visible;
    const direction=guardian.root.rotation.y;
    baby.root.position.copy(guardian.root.position).add(V(.28*Math.cos(direction)+.24*Math.sin(direction),.77,.24*Math.cos(direction)-.28*Math.sin(direction)));
    baby.root.rotation.y=direction;baby.pose('idle',clock);
    guardian.pose(t<10||t>16?'carryWalk':'carry',clock)
   }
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
  const chapter=t<10?'Приезд':t<68?'Осмотр фасадов':t<81?'Осмотр внутри':'Итоги осмотра';
  if(m.chapter!==chapter){m.chapter=chapter;status('Идрисов · '+chapter)}
  const approach=smooth((t-3)/1.55)-smooth((t-8.75)/1.25);
  driver.root.visible=t>3&&t<10;driver.root.position.set(.78-2.27*approach,.032,road-1.23-.59*approach);
  driver.root.rotation.y=t<4.55?-1.85:t>8.75?1.28:1.08;
  driver.pose(t<4.55||t>8.75?'walk':'door',clock);
  boss.root.visible=t>=5;
  const path=m.path;
  const k=Math.max(1,path.findIndex(a=>a[0]>=Math.min(t,85))),[t0,x0,z0]=path[k-1],[t1,x1,z1,yaw,action,side]=path[k];
  const u=clamp((t-t0)/(t1-t0)),s=.66*u+.34*smooth(u),x=mix(x0,x1,s),z=mix(z0,z1,s),dt=t-t0;
  const face=yaw??Math.atan2(x1-x0,z1-z0),delta=face-boss.root.rotation.y;
  boss.root.position.set(x,.016,z);
  boss.root.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-9*(t-(m.lastPose??t-.1))));m.lastPose=t;
  boss.pose(action||'walk',clock,dt);
  if(t>6.4&&t<10){
   const pull=smooth((t-8.65)/1.35);
   frame(x+.48+1.75*pull,1.66+.42*pull,Math.max(d+.88,z-1.52*ratio),x,1.43-.22*pull,z)
  }
  if(t>=10){
   let len=Math.hypot(x,z)||1;
   frame(x+x/len*7*ratio+2,3.6,z+z/len*7*ratio,x*.72,1.5,z*.72)
  }
  const bubble=$('remark');bubble.hidden=true;
  if(action==='inspect'){
   if(dt>=2.8&&dt<4.12){const tick=k*10+Math.floor((dt-2.8)*2);if(tick!==m.tick){m.tick=tick;knockSound()}}
   const zoom=smooth(dt/.85)*smooth((7-dt)/.85);
   const eye=local.localToWorld(V(x-2.65*ratio*Math.cos(face)-.72*Math.sin(face),1.58,z+2.65*ratio*Math.sin(face)-.72*Math.cos(face)));
   const toward=local.localToWorld(V(x,1.23,z));
   camera.position.lerp(eye,zoom);camera.lookAt(toward);
  }
  if(t>=68&&m.door)openings.set(m.door.o.id,true);
  const inside=t>69&&t<81;
  if(inside!==m.inside){m.inside=inside;api.changeView(inside?1:3,false);status('Идрисов · '+chapter)}
  if(inside)frame(x+2,7*ratio,z+3,x,.7,z);
  if(t>=82)frame(x+.32,1.61,z+1.98*ratio,x,1.41,z);
  if(action&&dt>.45&&t1-t>.35){
   bubble.hidden=false;
   bubble.textContent=action==='inspect'?quotes[side][dt>3.5?1:0]:action==='wave'?'Наши мастера могут гордиться таким домом!':inside?'Как пахнет деревом! Сразу узнаю наш брус.':'Красиво собрали! Сразу видна рука наших мастеров.';
   camera.updateMatrixWorld();const pt=local.localToWorld(V(x,1.95,z)).project(camera);
   const edge=bubble.offsetWidth/2+8;
   bubble.style.left=Math.max(edge,Math.min(stage.clientWidth-edge,(pt.x+1)*stage.clientWidth/2))+'px';
   bubble.style.top=Math.max(bubble.offsetHeight+10,(1-pt.y)*stage.clientHeight/2)+'px';
   bubble.style.opacity=Math.min(smooth((dt-.45)/.21),smooth((t1-t-.35)/.21))
  }
  if(t>=85)finish()
 }
 function finish(){
  $('remark').hidden=true;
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

function finishMap(){
  if(carParts.has("reflection"))return carParts.get("reflection");
  // Soft bands of sky and trees for the paint and glazing, without an external HDR map.
  const sky=document.createElement('canvas');sky.width=2048;sky.height=1024;
  const ctx=sky.getContext('2d');ctx.scale(4,4);const grad=ctx.createLinearGradient(0,0,0,256);
  for(const [y,c] of [[0,'#282a30'],[.39,'#555962'],[.48,'#182720'],[.52,'#f8f3de'],[.64,'#a0c8e6'],[.85,'#f6fbff'],[1,'#637f9a']])grad.addColorStop(y,c);
  ctx.fillStyle=grad;ctx.fillRect(0,0,512,256);
  for(let x=0;x<512;x+=1.4){
   const h=8+5*Math.sin(.14*x)+14*Math.random();
   ctx.fillStyle='#18232a';ctx.beginPath();ctx.moveTo(x-5,121);ctx.lineTo(x,121+h);ctx.lineTo(x+5,121);ctx.fill()
  }
  for(const x of [34,165,345,410]){
   const glow=ctx.createRadialGradient(x,162,1,x,162,39);
   glow.addColorStop(0,'white');glow.addColorStop(1,'#ffffff00');ctx.fillStyle=glow;ctx.fillRect(x-39,123,78,78);
   ctx.fillStyle='#ffffff';ctx.fillRect(x-27,153,53,3)
  }
  const env=new T.CanvasTexture(sky);env.mapping=T.EquirectangularReflectionMapping;env.colorSpace=T.SRGBColorSpace;
  carParts.set("reflection",env);return env
}
// Long-wheelbase family shuttle. +X points forward. Passenger door slides along -X.
function shuttle(g){
 const wheels=[],door=group(g),env=finishMap();
 function lacquer(key,color,metalness,roughness,coat=0){
  if(!carParts.has(key))carParts.set(key,new T.MeshPhysicalMaterial({color,metalness,roughness,clearcoat:coat,clearcoatRoughness:.085,envMap:env,envMapIntensity:1.05,side:T.DoubleSide}));
  return carParts.get(key)
 }
 const paint=lacquer('ocean',0x173347,.73,.24,1),glass=lacquer('tint',0x102035,.47,.13,.65),chrome=lacquer('nickel',0xcad5df,.91,.17),graphite=lacquer('black',0x12171f,.46,.34),rubber=lacquer('rubber',0x13151a,.04,.83);
 const lamp=lacquer('daylight',0xe1f7ff,.18,.2),red=lacquer('taillamp',0xbe1628,.32,.24);
 lamp.emissive.setHex(0xc5eaff);red.emissive.setHex(0xbc1020);
 function mesh(parent,mat,x,y,z,geo){
  const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m
 }
 function panel(parent,mat,x,y,z,w,h,d,r=.015){
  const key='panel'+[w,h,d,r];
  if(!carParts.has(key)){
   const b=Math.min(r,w*.45,h*.45,d*.45);
   const shape=new T.Shape(),a=w/2-b,c=h/2-b;
   shape.moveTo(-a,-c);shape.lineTo(a,-c);shape.lineTo(a,c);shape.lineTo(-a,c);shape.closePath();
   const geo=new T.ExtrudeGeometry(shape,{depth:d-2*b,bevelThickness:b,bevelSize:b,bevelSegments:4});
   geo.center();carParts.set(key,geo)
  }
  return mesh(parent,mat,x,y,z,carParts.get(key))
 }
 const lower=shell(g,'shuttle-body',[[-2.71,.78,.01,.025],[-2.68,.78,.38,.86],[-2.51,.77,.49,.974],[-1.2,.773,.5,.998],[.9,.77,.5,.995],[2.2,.75,.46,.986],[2.57,.74,.424,.937],[2.64,.73,.36,.88],[2.65,.73,.01,.02]],0x163346);
 lower.material=paint;
 shell(g,'shuttle-cabin',[[-2.66,1.42,.02,.02],[-2.59,1.45,.411,.845],[-2.46,1.48,.493,.916],[-1.62,1.49,.52,.932],[.65,1.49,.51,.932],[.91,1.48,.46,.906],[1.58,1.14,.11,.892],[1.66,1.13,.01,.02]],0x13293b).material=glass;
 shell(g,'vanTop',[[-2.6,1.95,.003,.05],[-2.48,1.956,.065,.8],[-1.3,1.964,.072,.855],[.61,1.96,.072,.832],[.92,1.907,.044,.74],[.98,1.867,.002,.007]],0x173347).material=paint;
 shell(g,'bonnet',[ [1.36,1.19,.015,.19],[1.57,1.185,.08,.88],[2.32,1.16,.074,.94],[2.59,1.134,.061,.91],[2.65,1.117,.015,.69] ],0x173347).material=paint;
 panel(g,graphite,2.606,.508,0,.175,.319,1.91,.068);
 panel(g,chrome,2.68,.405,0,.115,.09,1.82,.04);
 panel(g,chrome,2.644,.862,0,.106,.665,1.257,.052);
 panel(g,graphite,2.682,.862,0,.065,.587,1.164,.031);
 for(let j=-8;j<=8;j++)panel(g,graphite,2.72,.85,j*.065,.027,.547,.021,.008);
 for(let i=-3;i<=3;i++){
  panel(g,chrome,2.741,.86+i*.078,0,.033,.029,1.133-.009*i*i,.012);
  panel(g,graphite,2.756,.85+i*.078,0,.013,.009,1.1-.009*i*i,.004)
 }
 panel(g,chrome,2.764,.86,0,.048,.176,.386,.022);
 panel(g,graphite,2.783,.86,0,.035,.145,.352);
 for(const side of [-1,1]){
  panel(g,red,2.802,.86,side*.079,.018,.104,.036,.008).rotation.x=side*.49;
  panel(g,graphite,2.605,.959,side*.779,.17,.369,.328,.05);
  for(const y of [.808,1.103])panel(g,lamp,2.699,y,side*.782,.028,.035,.27);
  panel(g,lamp,2.699,.953,side*.912,.028,.31,.036);
  for(const y of [.9,1.01])panel(g,chrome,2.697,y,side*.768,.042,.068,.146);
  panel(g,lamp,2.693,.511,side*.76,.028,.039,.182);
  panel(g,red,-2.642,1.19,side*.897,.098,.885,.094,.04);
  panel(g,chrome,-.79,2.051,side*.693,3.01,.046,.05);
  panel(g,graphite,-.07,.278,side*.983,2.51,.089,.18);
  panel(g,chrome,-.07,.297,side*1.067,2.46,.027,.026);
  panel(g,paint,1.213,1.366,side*.904,.09,1.01,.095,.04).rotation.z=.688;
  for(const x of [-2.455,-1.31,-.12])panel(g,x< -2?paint:graphite,x,1.532,side*.914,.126,.794,.087,.04).rotation.x=-side*.11;
  panel(g,chrome,-.532,1.203,side*.978,3.987,.031,.045);
  panel(g,paint,1.128,1.373,side*1.076,.263,.165,.235,.065);
  panel(g,lamp,1.164,1.364,side*1.192,.172,.017,.019);
  panel(g,chrome,.14,1.031,side*.997,.19,.037,.051);
  const sliding=side===-1?door:g;
  panel(g,graphite,-.71,1.04,side*1.003,1.19,1.346,.032);
  panel(sliding,paint,-.71,.784,side*1.021,1.17,.852,.045);
  panel(sliding,glass,-.71,1.556,side*.972,1.15,.68,.052).rotation.x=-side*.175;
  panel(sliding,chrome,-.71,1.203,side*1.042,1.17,.027,.035);
  panel(sliding,chrome,-.323,1.033,side*1.052,.189,.032,.045);
  for(const x of [-1.72,1.743]){
   const wheel=group(g,x,.398,side*.985);wheels.push(wheel);
   for(const [m,diam,offset,depth] of [[rubber,.795,.015,.226],[chrome,.586,.132,.028],[graphite,.528,.151,.019],[chrome,.164,.178,.043]]){
    if(!carParts.has('rim48'))carParts.set('rim48',new T.CylinderGeometry(.5,.5,1,56));
    const rim=mesh(wheel,m,0,0,offset*side,carParts.get('rim48'));rim.scale.set(diam,depth,diam);rim.rotation.x=Math.PI/2
   }
   for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    panel(wheel,chrome,.17*Math.cos(a),.17*Math.sin(a),side*.174,.207,.034,.026,.011).rotation.z=a+.145
   }
  }
 }
 return {g,door,wheels,sliding:true}
}
