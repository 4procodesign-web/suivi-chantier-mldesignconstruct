// Rejoue une scène trait par trait. prepare(i) puis image(t) avec t en secondes (0–10), dans l'ordre.
const DUREE=10,TRACE=7.4,EFFACE=.7;
let U=[],W,mainG,cache,num,px=2100,py=1250;
window.prepare=i=>{
  num=i;sansMain=true;draw(i);U=[];
  // un sous-tracé par élément, sinon les quatre côtés d'un rectangle se dessinent en même temps
  for(const p of[...svg.querySelectorAll('path')]){
    if(p.getAttribute('stroke')==='none')continue;
    const m=p.getAttribute('d').match(/M[^M]+/g);if(!m||m.length<2)continue;
    for(const d of m){const q=p.cloneNode();q.setAttribute('d',d);p.before(q)}p.remove();
  }
  const defs=el('defs',{});svg.prepend(defs);let n=0,t=0;
  const sc=e=>{const m=svg.getCTM().inverse().multiply(e.getCTM());return[m,Math.hypot(m.a,m.b)]};
  for(const e of svg.querySelectorAll('path,text,image')){
    const[m,k]=sc(e),u={e,m};
    if(e.tagName==='path'){
      if(e.getAttribute('stroke')==='none'){u.k='fond';u.w=0}
      else{u.k='trait';u.l=e.getTotalLength();u.w=.35+Math.pow(u.l*k,.75)/22;e.style.strokeLinecap='round'}
    }else{
      const b=e.getBBox();u.k='bande';u.b=b;const c=el('clipPath',{id:'c'+n});u.r=el('rect',{x:b.x-10,y:b.y-10,width:0,height:b.height+20});c.append(u.r);defs.append(c);e.setAttribute('clip-path',`url(#c${n++})`);
      u.w=e.tagName==='image'?(b.width>400?14:4):1.5+e.textContent.length*.75*Math.sqrt(b.height/80);
    }
    u.t=t;t+=u.w;U.push(u);
  }
  W=t;
  // un fond apparaît quand son contour, tracé juste après, se termine
  U.forEach((u,j)=>{if(u.k==='fond'){let q=j+1;const g=u.e.parentNode;while(U[q+1]&&U[q+1].e.parentNode===g)q++;u.t=U[q]?U[q].t:u.t}});
  // la première scène commence avec le logo ; le voile blanc sert à l'effacement
  cache=el('rect',{x:0,y:0,width:0,height:1080,fill:'#fff'});svg.append(cache);
  sansMain=false;G=mainG=el('g',{});svg.append(mainG);main(0,0,.8);G=svg;
  px=2100;py=1250;
};
window.image=t=>{
  const c=Math.max(0,t-.25)/TRACE*W;let tx=2150,ty=1300;
  for(const u of U){
    const f=Math.min(1,Math.max(0,(c-u.t)/(u.w||.6)));
    if(u.k==='fond')u.e.style.opacity=f;
    else if(u.k==='trait'){u.e.style.visibility=f>0?'visible':'hidden';u.e.style.strokeDasharray=f<1?`${u.l*f} ${u.l+20}`:'none'}
    else u.r.setAttribute('width',(u.b.width+20)*f);
    if(u.k!=='fond'&&f>0&&f<1){
      const q=u.k==='trait'?u.e.getPointAtLength(u.l*f):{x:u.b.x+u.b.width*f,y:u.b.y+u.b.height*(.55+.25*Math.sin(f*u.w*5))};
      const m=u.m;tx=m.a*q.x+m.c*q.y+m.e;ty=m.b*q.x+m.d*q.y+m.f;
    }
  }
  const fin=num<5?t-(DUREE-EFFACE):-1;
  if(fin>=0){const f=Math.min(1,fin/(EFFACE-.1)),x=f*2150;cache.setAttribute('width',Math.max(0,x));tx=x;ty=520+330*Math.sin(f*16);px=tx;py=ty}
  else{const a=tx>2100?.14:.62;px+=(tx-px)*a;py+=(ty-py)*a}
  mainG.setAttribute('transform',`translate(${px} ${py})`);
};
