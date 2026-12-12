(() => {
  const rail=document.querySelector('.rail');
  const links=[...rail.querySelectorAll('a')];
  const photo=document.getElementById('hero-image');
  const count=document.getElementById('counter');
  const cover=count.textContent;
  const name=document.querySelector('h1').textContent;
  let index=0,start;
  function show(i) {
    links[index].removeAttribute('aria-current');
    index=(i+links.length)%links.length;
    const link=links[index];
    link.setAttribute('aria-current','true');
    rail.scrollLeft=link.offsetLeft-(rail.clientWidth-link.offsetWidth)/2;
    count.textContent=index?'Фото '+index+' из '+(links.length-1):cover;
    photo.alt=name+' — '+count.textContent;
    photo.parentElement.href=photo.src=link.href;
  }
  photo.onerror=()=>{count.textContent='Не удалось загрузить кадр. Попробуйте следующее фото.'};
  links.forEach((link,i)=>link.onclick=e=>{e.preventDefault();show(i)});
  document.querySelector('#back').onclick=()=>show(index-1);
  document.querySelector('#next').onclick=()=>show(index+1);
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.key==='ArrowLeft')show(index-1);
    if(e.key==='ArrowRight')show(index+1);
  });
  photo.addEventListener('touchstart',e=>start=e.touches[0],{passive:true});
  photo.addEventListener('touchend',e=>{
    if(!start)return;
    const dx=e.changedTouches[0].clientX-start.clientX;
    if(Math.abs(dx)>45 && Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-start.clientY))show(index+(dx<0?1:-1));
    start=null;
  },{passive:true});
})();
