import * as THREE from "three";

const presets = {
  night:{label:"Ночь",sky:0x101933,ground:0x557687,up:0x95b9ff,down:0x8779a6,ambient:.69,sun:0x98bfff,power:.88,position:[-9,12,4]},
  day: {
    label: "День", sky: 0x9ccde5, ground: 0x80a86c, up: 0xfff8ed, down: 0xb2c5a4,
    ambient: 1.22, sun: 0xfff7e7, power: 2.42, position: [-11, 14, 10],
  },
  evening: {
    label: "Вечер", sky: 0xe3b6bf, ground: 0x627d68, up: 0xffddce, down: 0xb2a6bd,
    ambient: 1.08, sun: 0xffbc7d, power: 2.65, position: [-12, 7, 8],
  },
};

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function surfaceTexture(draw, repeat) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const context = canvas.getContext("2d");
  context.scale(2,2);
  draw(context, randomSequence(737));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  texture.anisotropy = 4;
  return texture;
}

// One shared panorama per lighting preset, generated only on first use.
function landscape(mode){
 const random=randomSequence(989),cv=document.createElement('canvas');
 cv.width=1024;cv.height=512;
 const ctx=cv.getContext('2d'),evening=mode==='evening',night=mode==='night';
 const stops=night?['#03051c','#253862','#627099','#192334','#080b19']:
   evening?['#3d466e','#bd7491','#ffd3a1','#866663','#3c3548']:
   ['#366db0','#85bfe1','#fef4d8','#849678','#47593d'];
 const grad=ctx.createLinearGradient(0,0,0,512);
 [0,.33,.5,.57,1].forEach((pos,i)=>grad.addColorStop(pos,stops[i]));
 ctx.fillStyle=grad;ctx.fillRect(0,0,1024,512);
 if(!night){
  for(let j=0;j<36;j++){
   const x=random()*1024,y=80+random()*155;
   for(let k=0;k<21;k++){
    const px=x+random()*92,py=y-random()*19,r=6+random()*18;
    const cloud=ctx.createRadialGradient(px,py,0,px,py,r);
    cloud.addColorStop(0,evening?'#ffbd952b':'#ffffff42');cloud.addColorStop(1,'#ffffff00');
    ctx.fillStyle=cloud;ctx.fillRect(px-r,py-r,r*2,r*2)
   }
  }
  const sy=evening?211:121,halo=ctx.createRadialGradient(215,sy,3,215,sy,96);
  halo.addColorStop(0,'#fffdea');halo.addColorStop(.13,'#ffecccaa');halo.addColorStop(1,'#ffebc100');
  ctx.fillStyle=halo;ctx.fillRect(115,sy-96,200,192)
 }
 for(let i=0;i<650;i++){
  const x=random()*1024,h=6+random()*25+10*Math.sin(x*.08);
  ctx.fillStyle=night?'#121b31':evening?'#544457':'#637b70';
  ctx.beginPath();ctx.moveTo(x-5,264);ctx.lineTo(x,255-h);ctx.lineTo(x+5,264);ctx.fill()
 }
 const env=new THREE.CanvasTexture(cv);env.mapping=THREE.EquirectangularReflectionMapping;
 env.colorSpace=THREE.SRGBColorSpace;return env
}
function detailedTimber(ctx,rand){
 ctx.fillStyle='#fff9ef';ctx.fillRect(0,0,256,256);
 for(let row=0;row<12;row++){
  const y=row*256/12;
  ctx.fillStyle='rgba(120,78,41,'+rand()*.1+')';ctx.fillRect(0,y,256,22);
  for(let i=0;i<38;i++){
   const line=y+rand()*21,dy=rand()*3;
   ctx.strokeStyle='rgba(112,65,36,'+(.016+rand()*.069)+')';
   ctx.lineWidth=.14+rand()*.52;ctx.beginPath();ctx.moveTo(0,line);
   ctx.bezierCurveTo(76,line+dy,143,line-dy,256,line);ctx.stroke()
  }
  if(rand()>.32){
   const x=24+rand()*208;
   ctx.strokeStyle='#91593336';ctx.lineWidth=.6;
   for(let j=0;j<5;j++){ctx.beginPath();ctx.ellipse(x,y+10,1+j*1.86,.63+j*.68,0,0,Math.PI*2);ctx.stroke()}
  }
  ctx.fillStyle='#774834ac';ctx.fillRect(0,y,256,.96);
  ctx.fillStyle='#fffeed';ctx.fillRect(0,y+1,256,.76)
 }
}
function needles(){
 // Staggered, drooping radial boughs instead of a smooth cone.
 const a=[],c=[],rand=randomSequence(445);
 for(let layer=0;layer<5;layer++){
  const size=1-.174*layer,h=-.43+.194*layer;
  for(let j=0;j<13;j++){
   const t=j*2*Math.PI/13+layer*.71,len=size*(.76+.28*rand());
   const tip=[len*Math.cos(t),h-rand()*.091,len*Math.sin(t)];
   for(const sign of [-1,1]){
    const u=t+sign*.38;
    a.push(0,h+.18,0,...tip,len*.65*Math.cos(u),h+.037,len*.65*Math.sin(u));
    const k=.54+rand()*.38;
    c.push(1,1,1,k,k+.08,k,k*.75,k*.79,k*.76)
   }
  }
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(a,3));
 geo.setAttribute('color',new THREE.Float32BufferAttribute(c,3));geo.computeVertexNormals();return geo
}

export function createSceneDetails(scene, renderer, sun, ambient) {
  const shade=surfaceTexture(ctx=>{
    ctx.shadowColor='#000000de';ctx.shadowBlur=25;ctx.fillStyle='#171716';ctx.fillRect(17,22,222,212)
  },[1,1]);
  const skies={},waterSurfaces=[];
  const timber=surfaceTexture(detailedTimber,[1,1]);
  const ripple=surfaceTexture((ctx,r)=>{
    ctx.fillStyle='#898989';ctx.fillRect(0,0,256,256);
    for(let i=0;i<2800;i++){
      const x=r()*256,y=r()*256;
      ctx.fillStyle=r()>.5?'#fafafa60':'#10101045';
      ctx.fillRect(x,y,1+r()*14,.35+r()*.85)
    }
  },[.48,.79]);
  ripple.colorSpace=THREE.NoColorSpace;
  const steel=surfaceTexture((ctx,r)=>{
   ctx.fillStyle='#e3e6eb';ctx.fillRect(0,0,256,256);
   for(let i=0;i<1400;i++){
    ctx.fillStyle=r()>.5?'#ffffff22':'#343c4812';
    ctx.fillRect(r()*256,r()*256,.25+r()*.68,r()*56)
   }
   for(let i=0;i<4;i++){
    ctx.fillStyle='#34394636';ctx.fillRect(64*i,0,1,256);
    ctx.fillStyle='#ffffffb0';ctx.fillRect(64*i+1,0,1,256)
   }
  },[1,1]);
  const grass = surfaceTexture((ctx, random) => {
    ctx.fillStyle = "#d5dcc9";
    ctx.fillRect(0,0,256,256);
    for(let i=0;i<220;i++){
      const x=random()*256,y=random()*256,r=5+random()*24;
      const tint=ctx.createRadialGradient(x,y,0,x,y,r);
      tint.addColorStop(0,random()>.5?'#a4a83f64':'#47634765');tint.addColorStop(1,'#7b994000');
      ctx.fillStyle=tint;ctx.fillRect(x-r,y-r,2*r,2*r)
    }
    for (let i=0;i<18500;i++) {
      const x=random()*256, y=random()*256;
      ctx.fillStyle = random()>.52?"#38533670":"#fff4ba8a";
      ctx.fillRect(x,y,.42+random()*.83,1+random()*2.6);
    }
  },[58,58]);

  const lawn=grass.clone();lawn.repeat.set(58*16/220,58*12/220);
  lawn.offset.set(.5-lawn.repeat.x/2,.5-lawn.repeat.y/2);lawn.needsUpdate=true;
  const garden = new THREE.Group();
  scene.add(garden);
  const random=randomSequence(752);
  const marker=new THREE.Object3D();
  // Reuse primitive meshes across the whole landscape.
  function batch(geometry,capacity,shadow=false){
    const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshStandardMaterial({roughness:.94,flatShading:!geometry.attributes.color,vertexColors:!!geometry.attributes.color,side:geometry.attributes.color?THREE.DoubleSide:THREE.FrontSide}),capacity);
    mesh.count=0;
    mesh.castShadow=shadow;
    mesh.receiveShadow=true;
    garden.add(mesh);
    return (x,y,z,w,h,d,color,angle=0)=>{
      marker.position.set(x,y,z);marker.scale.set(w,h,d);marker.rotation.y=angle;
      marker.updateMatrix();
      mesh.setMatrixAt(mesh.count,marker.matrix);
      mesh.setColorAt(mesh.count++,new THREE.Color(color));
    };
  }
  const pick=colors=>colors[Math.floor(random()*colors.length)];
  const hill=batch(new THREE.IcosahedronGeometry(1,2),40);
  const pine=batch(new THREE.ConeGeometry(1,1,8),1800,true);
  const branches=batch(needles(),1800,true);
  const wood=batch(new THREE.CylinderGeometry(.6,1,1,7),600,true);
  const leaves=batch(new THREE.IcosahedronGeometry(1,1),1800,true);
  const rock=batch(new THREE.IcosahedronGeometry(1,0),280,true);
  const reed=batch(new THREE.ConeGeometry(1,1,5),650,true);
  const meadow=batch(new THREE.IcosahedronGeometry(1,0),1600);
  for(let i=0;i<40;i++){
    const t=2*Math.PI*i/40,r=49+random()*26;
    hill(Math.cos(t)*r,-2,Math.sin(t)*r,14+random()*13,6+random()*11,14+random()*9,pick([0x779b75,0x6b926e,0x9cac68,0x668875]),t);
  }
  function tree(x,z,h){
    wood(x,h*.24,z,h*.033,h*.48,h*.033,0x715543);
    if(random()<.63){
      const c=pick([[0x244e44,0x37644f,0x4e795d],[0x204944,0x305856,0x477465],[0x344f39,0x456944,0x608350]]);
      for(let j=0;j<3;j++){
        const r=h*(.246-j*.045);
        const plant=Math.hypot(x,z)<24?branches:pine;
        plant(x,h*(.423+.175*j),z,r,h*.46,r,c[j],j*.48);
      }
    }else{
      const c=pick([[0x487443,0x668c4e,0x8cae59],[0x648046,0x84a54c,0xa9bc58],[0x38644e,0x527f54,0x70955a]]);
      for(let j=0;j<3;j++)leaves(x+h*.21*Math.cos(j*2),h*(.54+.1*j),z+h*.13*Math.sin(j*2),h*.25,h*.31,h*.26,c[j],j);
    }
  }
  for(let i=0;i<550;i++){
    const t=random()*Math.PI*2,r=17+random()*35+Math.sin(t*6)*4;
    const x=r*Math.cos(t),z=r*Math.sin(t);
    if(r<18&&(z>0||x< -8))continue;
    tree(x,z,2+random()*Math.min(6,r*.22));
  }
  for(const [x,z,h] of [[-10,-9,4],[-8,-10,3],[-5,-11,4.3],[-1,-10,3],[3,-9,3.8],[4,-10,4.4],[8,-9,2.7],[10,-7,4],[11,-4,3.1],[12,-2,2.4],[-10,5,3.2]])tree(x,z,h);
  // Shallow irregular shore, sand edge, turquoise shallows and deeper water.
  const ox=-11.9,oz=-2.5;
  function shore(t,r){
    const k=r*(1+.055*Math.sin(5*t)+.042*Math.sin(3*t+.8));
    return [ox+3.05*k*Math.cos(t),oz+5.75*k*Math.sin(t)];
  }
  for(const [r,y,color] of [[1.08,.026,0xcbb782],[1,.045,0x65b9ad],[.86,.055,0x459da4],[.67,.062,0x367f91]]){
    const shape=new THREE.Shape();
    for(let i=0;i<96;i++){
      const [x,z]=shore(i*Math.PI/48,r);
      if(i===0)shape.moveTo(x,-z);else shape.lineTo(x,-z);
    }
    shape.closePath();
    const water=new THREE.Mesh(new THREE.ShapeGeometry(shape),new THREE.MeshStandardMaterial(r>1?{color,roughness:.95}:{color,roughness:.19,metalness:.19,bumpMap:ripple,bumpScale:.043,envMapIntensity:.72}));
    if(r<=1)waterSurfaces.push(water.material);
    water.rotation.x=-Math.PI/2;water.position.y=y;water.receiveShadow=true;garden.add(water);
  }
  for(let i=0;i<100;i++){
    const t=random()*Math.PI*2,[x,z]=shore(t,1+random()*.1);
    if(Math.cos(4*t)>.2){
      const s=.08+random()*.26;
      rock(x,.04,z,s,s*.7,s*.78,pick([0x868b7d,0xbbb296,0xa5a18b]),t);
    }else for(let j=0;j<5;j++){
      const h=.16+random()*.47;
      reed(x+random()*.3,.04+h*.5,z+random()*.3,.055,h,.04,pick([0x849344,0x70843d,0x9fa84e]));
    }
    const [u,v]=shore(t,random()*.91);
    meadow(u,.069,v,.045+random()*.18,.004,.012,0x81c4c0,.3);
  }
  for(let i=0;i<260;i++){
    const x=random()*38-19,z=random()*32-16;
    if((Math.abs(x)<8.6&&Math.abs(z)<6.6)||Math.hypot((x-ox)/3.05,(z-oz)/5.75)<1.23)continue;
    const h=.08+random()*.26;
    meadow(x,.02,z,h*1.9,h,h*1.5,pick([0x719044,0x759c55,0x95ad54]),x);
    for(let j=0;j<4;j++)meadow(x+random()*.45,h,z+random()*.36,.052,.068,.055,pick([0xffdf71,0xfff9dc,0xe2b5f5]));
  }
  if (renderer.isWebGLRenderer) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
  }

  const sunset=new THREE.Group(),rng=randomSequence(12345);
  scene.add(sunset);
  for(let i=0;i<14;i++){
    const cloud=document.createElement('canvas');cloud.width=768;cloud.height=320;
    const ctx=cloud.getContext('2d');
    for(let j=0;j<120;j++){
      const x=90+588*rng(),y=229-(1-Math.abs(x-384)/300)*rng()*121,r=25+rng()*60;
      const grad=ctx.createRadialGradient(x-r*.26,y-r*.6,1,x,y,r);
      grad.addColorStop(0,j<56?'#ffbf78':'#ff92a1');
      grad.addColorStop(.38,j<56?'#ff927a':'#cc4268');
      grad.addColorStop(.8,j<56?'#ad3d67':'#534959');
      grad.addColorStop(1,'#53344800');
      ctx.fillStyle=grad;ctx.globalAlpha=j<56?.83:.33;ctx.fillRect(x-r,y-r,2*r,2*r);
    }
    const tex=new THREE.CanvasTexture(cloud);tex.colorSpace=THREE.SRGBColorSpace;
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,fog:false,depthWrite:false,toneMapped:false,opacity:.93}));
    const a=i*Math.PI/7;
    sprite.scale.set(56+20*rng(),21+rng()*11,1);
    sprite.position.set(95*Math.sin(a),13+rng()*12,95*Math.cos(a));sunset.add(sprite)
  }
  return {
    timber,grass,lawn,steel,garden,shade,
    tick(t){ripple.offset.set(t*.000009,t*.000021)},
    get reflections(){return skies[this.mode]},

    apply(mode) {
      this.mode=mode;
      const env=skies[mode]??=landscape(mode);
      scene.background=mode==='night'?null:env;
      for(const water of waterSurfaces){water.envMap=env;water.needsUpdate=true}
      sunset.visible=mode==="evening";
      const choice = presets[mode] || presets.day;
      renderer.setClearColor(choice.sky,1);
      scene.fog.color.setHex(choice.sky);
      ambient.color.setHex(choice.up);
      ambient.groundColor.setHex(choice.down);
      ambient.intensity = choice.ambient;
      sun.color.setHex(choice.sun);
      sun.position.set(...choice.position);
      sun.intensity = choice.power;
      return choice;
    },
  };
}
