(()=>{
  const root=document.documentElement;root.classList.add('js-ready');
  const body=document.body;
  const preloader=document.querySelector('.preloader');
  const finishLoad=()=>{if(preloader)preloader.classList.add('done');body.classList.add('page-enter')};
  window.addEventListener('load',()=>setTimeout(finishLoad,250),{once:true});
  setTimeout(finishLoad,1800);
  const header=document.querySelector('.site-header'),progress=document.querySelector('.progress-bar'),topBtn=document.querySelector('.scroll-top');
  const onScroll=()=>{const y=window.scrollY,max=document.documentElement.scrollHeight-window.innerHeight;if(header)header.classList.toggle('scrolled',y>24);if(progress)progress.style.width=(max>0?y/max*100:0)+'%';if(topBtn)topBtn.classList.toggle('show',y>650);};window.addEventListener('scroll',onScroll,{passive:true});onScroll();
  const menuBtn=document.querySelector('.menu-toggle'),nav=document.querySelector('.main-nav');
  if(menuBtn&&nav){menuBtn.addEventListener('click',()=>{const open=nav.classList.toggle('open');menuBtn.setAttribute('aria-expanded',String(open));menuBtn.setAttribute('aria-label',open?'Close navigation':'Open navigation')});nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{nav.classList.remove('open');menuBtn.setAttribute('aria-expanded','false')}));}
  document.querySelectorAll('.nav-drop>button').forEach(btn=>btn.addEventListener('click',()=>{const p=btn.parentElement;p.classList.toggle('open');btn.setAttribute('aria-expanded',String(p.classList.contains('open')))}));
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if ('IntersectionObserver' in window && !reduceMotion) { const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('is-visible');observer.unobserve(entry.target)}}),{threshold:.12,rootMargin:'0px 0px -35px 0px'}); document.querySelectorAll('.reveal').forEach(el=>observer.observe(el)); } else { document.querySelectorAll('.reveal').forEach(el=>el.classList.add('is-visible')); }
  // Gentle pointer tilt: desktop only; disabled for touch and reduced-motion users.
  if(matchMedia('(hover:hover) and (pointer:fine)').matches&&!matchMedia('(prefers-reduced-motion: reduce)').matches){document.querySelectorAll('[data-tilt]').forEach(card=>{card.addEventListener('pointermove',e=>{const r=card.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;card.style.transform=`perspective(900px) rotateX(${-y*3}deg) rotateY(${x*3}deg) translateY(-3px)`});card.addEventListener('pointerleave',()=>card.style.transform='')});}
  // Custom cursor remains a progressive enhancement.
  const dot=document.querySelector('.cursor-dot'),ring=document.querySelector('.cursor-ring');if(dot&&ring&&matchMedia('(hover:hover) and (pointer:fine)').matches){let x=innerWidth/2,y=innerHeight/2,rx=x,ry=y;addEventListener('pointermove',e=>{x=e.clientX;y=e.clientY;dot.style.left=x+'px';dot.style.top=y+'px'});const loop=()=>{rx+=(x-rx)*.16;ry+=(y-ry)*.16;ring.style.left=rx+'px';ring.style.top=ry+'px';requestAnimationFrame(loop)};loop();document.querySelectorAll('a,button').forEach(el=>{el.addEventListener('pointerenter',()=>ring.classList.add('active'));el.addEventListener('pointerleave',()=>ring.classList.remove('active'))})}
  // Theme toggle (preference stored locally; no account data is sent).
  const themeBtn=document.querySelector('.theme-toggle');let saved=null;try{saved=localStorage.getItem('velostrix-theme')}catch(e){}if(saved==='light')body.dataset.theme='light';if(themeBtn){const setLabel=()=>{themeBtn.setAttribute('aria-label',body.dataset.theme==='light'?'Switch to dark mode':'Switch to light mode');themeBtn.textContent=body.dataset.theme==='light'?'◐':'☼'};setLabel();themeBtn.addEventListener('click',()=>{body.dataset.theme=body.dataset.theme==='light'?'dark':'light';try{localStorage.setItem('velostrix-theme',body.dataset.theme)}catch(e){}setLabel()})}
  if(topBtn)topBtn.addEventListener('click',()=>window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}));
  // Timeline progress.
  const timeline=document.querySelector('.timeline'),fill=document.querySelector('.timeline-fill');if(timeline&&fill){const update=()=>{const r=timeline.getBoundingClientRect(),view=innerHeight;const amount=Math.min(1,Math.max(0,(view*.75-r.top)/(r.height+view*.2)));fill.style.height=(amount*100)+'%'};addEventListener('scroll',update,{passive:true});update()}
})();
