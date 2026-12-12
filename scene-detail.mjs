import * as THREE from "three";

const presets = {
  day: {
    label: "День", sky: 0xd6dfed, ground: 0x789774, up: 0xfff8ed, down: 0xb2c5a4,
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
  },[22,22]);

  const garden = new THREE.Group();
  const leaf = new THREE.IcosahedronGeometry(1,1);
  const crown = new THREE.InstancedMesh(leaf,new THREE.MeshStandardMaterial({roughness:1}),24);
  const trunk = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(.075,.13,1,7),
    new THREE.MeshStandardMaterial({color:0x6d5146,roughness:1}),
    8
  );
  const marker = new THREE.Object3D();
  const random = randomSequence(219);
  const places = [[-11,-7],[-7,-9],[-3,-10],[3,-10],[8,-9],[11,-7],[-11,-3],[11,-3]];
  for (const [i,[x,z]] of places.entries()) {
    const size = .8+random()*.55;
    marker.position.set(x,size*.7,z);
    marker.scale.set(size,size*1.4,size);
    marker.updateMatrix();
    trunk.setMatrixAt(i,marker.matrix);
    for (let j=0;j<3;j++) {
      marker.position.set(x+(j-1)*size*.43,(1.75+j*.4)*size,z+(j%2)*.45);
      marker.scale.set(size*(1-j*.1),size*.92,size);
      marker.updateMatrix();
      crown.setMatrixAt(i*3+j,marker.matrix);
      crown.setColorAt(i*3+j,new THREE.Color([0x426a54,0x62847a,0x779676][j]));
    }
  }
  crown.castShadow = trunk.castShadow = true;
  garden.add(crown,trunk);
  scene.add(garden);

  if (renderer.isWebGLRenderer) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
  }

  return {
    timber, grass, garden,
    apply(mode) {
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
