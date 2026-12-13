import * as THREE from "three";

const presets = {
  night:{label:"Ночь",sky:0x101933,ground:0x557687,up:0x95b9ff,down:0x8779a6,ambient:.69,sun:0x98bfff,power:.88,position:[-9,12,4]},
  day: {
    label: "День", sky: 0x9ccde5, ground: 0x789774, up: 0xfff8ed, down: 0xb2c5a4,
    ambient: 1.47, sun: 0xfff7e7, power: 2.05, position: [-7, 18, 9],
  },
  evening: {
    label: "Вечер", sky: 0xe3b6bf, ground: 0x627d68, up: 0xffddce, down: 0xb2a6bd,
    ambient: 1.25, sun: 0xffbc7d, power: 2.65, position: [-12, 7, 8],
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
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d");
  draw(context, randomSequence(737));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  texture.anisotropy = 4;
  return texture;
}

export function createSceneDetails(scene, renderer, sun, ambient) {
  const timber = surfaceTexture((ctx, random) => {
    ctx.fillStyle = "#fff9ef";
    ctx.fillRect(0,0,256,256);
    for (let i=0;i<380;i++) {
      const y = random()*256;
      ctx.strokeStyle = `rgba(109,77,56,${.015+random()*.05})`;
      ctx.beginPath();
      ctx.moveTo(0,y);
      ctx.bezierCurveTo(63,y+random()*4,163,y-random()*5,256,y);
      ctx.stroke();
    }
    ctx.fillStyle = "#906e5619";
    for (let y=0;y<256;y+=32) ctx.fillRect(0,y,256,2);
  },[1,1]);
  const grass = surfaceTexture((ctx, random) => {
    ctx.fillStyle = "#d5dcc9";
    ctx.fillRect(0,0,256,256);
    for (let i=0;i<4500;i++) {
      const x=random()*256, y=random()*256;
      ctx.fillStyle = random()>.52?"#536f4c27":"#fffbdd59";
      ctx.fillRect(x,y,1+random()*3,1+random()*4);
    }
  },[58,58]);

  const garden = new THREE.Group();
  scene.add(garden);
  const random=randomSequence(752);
  const marker=new THREE.Object3D();
  // Reuse primitive meshes across the whole landscape.
  function batch(geometry,capacity,shadow=false){
    const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshStandardMaterial({roughness:.94,flatShading:true}),capacity);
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
        pine(x,h*(.423+.175*j),z,r,h*.46,r,c[j],j*.48);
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
    const water=new THREE.Mesh(new THREE.ShapeGeometry(shape),new THREE.MeshStandardMaterial({color,roughness:.36}));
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
    meadow(u,.074,v,.09+random()*.29,.008,.024,0x98dace,.3);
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
    timber, grass, garden,
    apply(mode) {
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
