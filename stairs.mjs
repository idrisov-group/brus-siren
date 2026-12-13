// The same angular samples drive the tread centres and the walking path.
export const spiralTypes={};
for(const [id,name,width,count,wood,metal] of [
 ['oak','Дуб',1.9,17,0xca9053,0x282930],
 ['snow','Белая',2.1,18,0xe0c399,0xf4eee5],
 ['walnut','Орех',2.3,19,0x71432b,0xc89441]
])for(const dir of [-1,1]){
 spiralTypes['spiral-'+id+(dir===1?'-r':'-l')]={
  name:'Винтовая лестница · '+name+' · '+(dir>0?'вправо':'влево'),w:width,d:width,h:3,snap:false,dir,count,wood,metal
 }
}
export const isStair=o=>o.kind==='stairs'||Object.hasOwn(spiralTypes,o.kind);
export function opening(o){
 const c=Math.abs(Math.cos(o.yaw)),s=Math.abs(Math.sin(o.yaw));
 const x=(o.w*c+o.d*s)/2,z=(o.d*c+o.w*s)/2;
 return [o.x-x,o.x+x,o.z-z,o.z+z]
}
function arc(o,i){
 const {dir,count}=spiralTypes[o.kind];
 return dir*1.5*Math.PI*i/(count-1)
}
export function stairPath(o){
 const points=[];
 function add(x,y,z){
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw);
  points.push({x:o.x+c*x+s*z,y,z:o.z-s*x+c*z})
 }
 if(o.kind==='stairs'){
  add(0,0,o.d/2);add(0,3,-o.d/2);return points
 }
 const {count,dir}=spiralTypes[o.kind],radius=o.w/2;
 add(0,0,radius+.28);
 for(let i=0;i<count;i++){
  const a=arc(o,i);
  add(Math.sin(a)*radius*.67,3*(i+1)/count,Math.cos(a)*radius*.67)
 }
 add(-dir*(radius+.28),3,0);
 return points
}
export function buildSpiral(T,group,o,timber){
 const {count,dir,wood,metal}=spiralTypes[o.kind],radius=o.w/2,step=1.5*Math.PI/(count-1);
 const tread=new T.MeshStandardMaterial({color:wood,map:timber||null,roughness:.63});
 const frame=new T.MeshStandardMaterial({color:metal,roughness:.32,metalness:.48});
 function mesh(geo,material,y){
  const m=new T.Mesh(geo,material);m.position.y=y;m.castShadow=m.receiveShadow=true;group.add(m);return m
 }
 mesh(new T.CylinderGeometry(.062,.08,3.95,24),frame,1.975);
 const path=[];
 for(let i=0;i<count;i++){
  const y=3*(i+1)/count,a=arc(o,i),sector=new T.Shape();
  for(let j=0;j<=10;j++){
   const t=a+step*(j/10-.5),r=i===0||i===count-1?radius/Math.cos(t-a):radius-.015;
   sector[j?'lineTo':'moveTo'](r*Math.sin(t),-r*Math.cos(t))
  }
  for(const t of [a+step/2,a-step/2])sector.lineTo(.055*Math.sin(t),-.055*Math.cos(t));
  sector.closePath();
  const geo=new T.ExtrudeGeometry(sector,{depth:.052,bevelEnabled:true,bevelThickness:.004,bevelSize:.004,bevelSegments:2});
  geo.rotateX(-Math.PI/2);
  const pos=geo.attributes.position,uv=geo.attributes.uv;
  for(let k=0;k<uv.count;k++)uv.setXY(k,pos.getX(k),pos.getZ(k));
  mesh(geo,tread,y-.056);
  mesh(new T.CylinderGeometry(.112,.112,.055,24),frame,y-.083);
  for(const j of [-.5,0,.5]){
   if(j===0&&(i===0||i===count-1)||j===.5&&i<count-1)continue;
   const t=a+j*dir*step,x=(radius-.05)*Math.sin(t),z=(radius-.05)*Math.cos(t);
   const h=.89+j*3/count;
   mesh(new T.CylinderGeometry(.014,.014,h,10),frame,y+h/2).position.set(x,y+h/2,z);
   if(i+j>=.5&&i+j<=count-1.5)path.push(new T.Vector3(x,y+h,z));
  }
 }
 mesh(new T.TubeGeometry(new T.CatmullRomCurve3(path),count*5,.035,12,false),frame,0);
}
