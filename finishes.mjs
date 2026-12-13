import * as T from 'three';
const patterns=['Матовая краска','Известь','Штукатурка','Лён','Рогожка','Тонкая полоса','Широкая полоса','Клетка','Ромбы','Ёлочка','Шеврон','Горошек','Волна','Арки','Веер','Соты','Кирпич','Плитка','Листья','Цветы'];
const tones={'Сливки':'#fff3da','Песок':'#e6c39c','Терракота':'#cf8067','Пудра':'#ebb9bf','Сирень':'#c3acdf','Небо':'#a6cde5','Шалфей':'#a3beac','Хвоя':'#42786e','Индиго':'#52618c','Графит':'#57565f'};
const textures=new Map();
function sample(id){
 const c=document.createElement('canvas');c.width=c.height=256;
 const g=c.getContext('2d');
 g.fillStyle='white';g.fillRect(0,0,256,256);
 g.fillStyle=g.strokeStyle='#a29b9a';g.lineWidth=3;
 function path(...p){g.beginPath();g.moveTo(...p[0]);for(const xy of p.slice(1))g.lineTo(...xy);g.stroke()}
 function arc(x,y,r,a=0,b=2*Math.PI,fill=false){g.beginPath();g.arc(x,y,r,a,b);fill?g.fill():g.stroke()}
 if(id===1||id===2){
  let s=23;const rand=()=>((s=s*16807%2147483647)/2147483647);
  g.globalAlpha=id===1?.046:.26;
  for(let i=0;i<(id===1?1300:18000);i++){
   const x=rand()*256,y=rand()*256,r=rand()*(id===1?25:2);
   for(const u of [x,x>128?x-256:x+256])for(const v of [y,y>128?y-256:y+256])arc(u,v,r,0,7,true);
  }
 }
 for(let x=-64;x<=256;x+=64)for(let y=-64;y<=256;y+=64){
  g.save();g.translate(x,y);
  switch(id){
   case 3: case 4:
    g.globalAlpha=.47;
    for(let i=0;i<64;i+=id===3?4:8){g.fillRect(i,0,1,64);g.fillRect(0,i,64,id===3?1:3)}break;
   case 5:for(let i=0;i<64;i+=16)g.fillRect(i,0,2,64);break;
   case 6:g.fillRect(0,0,27,64);break;
   case 7:g.globalAlpha=.58;g.fillRect(0,0,12,64);g.fillRect(0,0,64,12);break;
   case 8:path([0,32],[32,0],[64,32],[32,64],[0,32]);break;
   case 9:for(let i=0;i<64;i+=16)path([0,i],[32,i+24],[64,i]);path([32,0],[32,64]);break;
   case 10:g.lineWidth=13;path([0,0],[32,32],[64,0]);break;
   case 11:arc(12,12,6,0,7,true);arc(44,44,6,0,7,true);break;
   case 12:for(let i=0;i<64;i+=32){arc(16,i,16,0,Math.PI);arc(48,i,16,Math.PI,Math.PI*2)}break;
   case 13:for(const r of [15,22,29]){arc(32,32,r,Math.PI,2*Math.PI);for(const a of [-r,r])path([32+a,32],[32+a,64])}break;
   case 14:for(let i=0;i<10;i++){const a=i*Math.PI/9;path([32,48],[32+31*Math.cos(a),48-31*Math.sin(a)])}arc(32,48,31,Math.PI,2*Math.PI);break;
   case 15:path([0,16],[16,0],[48,0],[64,16],[64,48],[48,64],[16,64],[0,48],[0,16]);break;
   case 16:g.lineWidth=2;for(let i=0;i<64;i+=32){path([0,i],[64,i]);path([i,i],[i,i+32])}break;
   case 17:g.strokeRect(1,1,62,62);break;
   case 18:path([32,0],[32,64]);for(let i=0;i<4;i++){g.beginPath();g.ellipse(i%2?21:43,8+i*16,14,5,i%2?.65:-.65,0,7);g.fill()}break;
   case 19:g.translate(32,32);for(let i=0;i<6;i++){g.rotate(Math.PI/3);arc(16,0,7)}arc(0,0,5,0,7,true);
  }
  g.restore()
 }
 return c
}
export function surface(code){
 const [key,color]=code.split(':');
 if(!textures.has(key)){
  const map=new T.CanvasTexture(sample(+key));map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;textures.set(key,map)
 }
 const map=textures.get(key);
 return new T.MeshStandardMaterial({color:'#'+color,map,roughness:.9,bumpMap:map,bumpScale:.003})
}
export function palette(select){
 const dlg=document.createElement('dialog');dlg.className='finishes';dlg.setAttribute('aria-label','Отделка стен');
 dlg.innerHTML='<header><h2>Отделка стен</h2><button aria-label="Закрыть">✕</button></header><div class="swatches"></div><div class="patterns"></div><footer><button>Снять отделку</button><button></button></footer>';
 document.body.append(dlg);
 const [close,clear,apply]=dlg.querySelectorAll('button'),list=dlg.querySelector('.patterns'),colors=dlg.querySelector('.swatches');
 let current=6,color=tones.Шалфей;
 const chip=document.createElement('button');chip.id='finishChip';chip.hidden=true;document.querySelector('.stage').append(chip);
 const open=()=>dlg.showModal();chip.onclick=open;
 close.onclick=()=>dlg.close();dlg.onkeydown=e=>e.stopPropagation();
 function update(){
  for(const b of colors.querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.hex===color);
  for(const [i,b] of Array.from(list.children).entries()){
   b.setAttribute('aria-pressed',i===current);b.firstChild.style.backgroundColor=color;
  }
  apply.textContent='Выбрать · '+patterns[current]
 }
 for(const [name,hex] of Object.entries(tones)){
  const b=document.createElement('button');b.style.background=hex;b.dataset.hex=hex;b.title=name;b.setAttribute('aria-label',name);
  b.onclick=()=>{color=hex;update()};colors.append(b)
 }
 const custom=document.createElement('input');custom.type='color';custom.value=color;custom.setAttribute('aria-label','Свой цвет');
 custom.oninput=()=>{color=custom.value;update()};colors.append(custom);
 patterns.forEach((label,i)=>{
  const b=document.createElement('button'),tile=document.createElement('span');
  tile.style.backgroundImage='url('+sample(i).toDataURL()+')';b.append(tile,label);list.append(b);
  b.onclick=()=>{current=i;update()}
 });
 function choose(remove){
  dlg.close();chip.textContent=remove?'Снять отделку':patterns[current];chip.style.setProperty('--tone',remove?'white':color);
  select(remove?null:current+':'+color.slice(1))
 }
 clear.onclick=()=>choose(true);apply.onclick=()=>choose(false);update();
 return {open,chip}
}
