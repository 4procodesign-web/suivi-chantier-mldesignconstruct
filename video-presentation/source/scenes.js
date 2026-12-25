// Six scènes dessinées au trait. Chaque appel ajoute un élément dans l'ordre où la main le trace.
const svg=document.getElementById('s'),rc=rough.svg(svg);
const N='#1d1d1f',B='#4a6785',BC='#dbe4ed',RO='#c0392b',VE='#2e8b57';
// Coordonnées affichées en scène 6 : laisser vide ce qui ne doit pas apparaître
const CONTACT={tel:'',mail:'',web:''};
let seed=1,G=svg,sansMain=false;
const o=(x={})=>({stroke:N,strokeWidth:5,roughness:1.1,bowing:1,seed:seed++,disableMultiStroke:true,fillStyle:'solid',...x});
const add=n=>(G.appendChild(n),n);
const L=(a,b,c,d,x)=>add(rc.line(a,b,c,d,o(x)));
const R=(a,b,w,h,x)=>add(rc.rectangle(a,b,w,h,o(x)));
const C=(a,b,d,x)=>add(rc.circle(a,b,d,o(x)));
const P=(d,x)=>add(rc.path(d,o({roughness:.6,...x})));
const Y=(p,x)=>add(rc.polygon(p,o(x)));
const el=(t,a)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',t);for(const k in a)e.setAttribute(k,a[k]);return e};
const T=(x,y,t,s=70,c=N,a='middle',r=0)=>{const e=el('text',{x,y,'font-size':s,fill:c,'text-anchor':a,transform:`rotate(${r} ${x} ${y})`});e.textContent=t;return add(e)};
const at=(x,y,k,f)=>{const p=G,g=el('g',{transform:`translate(${x} ${y}) scale(${k})`});p.appendChild(g);G=g;f();G=p};
const ar=(x1,y1,x2,y2,x={},h=26)=>{L(x1,y1,x2,y2,{roughness:.7,...x});const a=Math.atan2(y2-y1,x2-x1);for(const d of[2.6,-2.6])L(x2,y2,x2+h*Math.cos(a+d),y2+h*Math.sin(a+d),{roughness:.4,...x})};
const logo=(x,y,w)=>add(el('image',{href:'logo.png',x,y,width:w,height:w*141/464}));
// Personnage casqué, pieds en (0,0), hauteur ~270 ; prop = outil tenu
const ouvrier=(x,y,k,dir=1,prop)=>at(x,y,k,()=>{
  C(0,-215,62,{fill:'#fff'});P('M-40 -226 C-36 -276 36 -276 40 -226 Z',{fill:BC,stroke:B});L(dir*30,-226,dir*56,-226,{stroke:B});
  C(dir*12,-212,4,{fill:N});P(`M${dir*4} -198 q${dir*9} 6 ${dir*16} -1`,{strokeWidth:3});
  P('M-32 -180 L32 -180 L27 -82 L-27 -82 Z',{fill:'#fff'});
  L(-14,-82,-34,0);L(14,-82,34,0);L(-34,0,-34+dir*20,0);L(34,0,34+dir*20,0);
  L(-dir*30,-172,-dir*50,-112);L(dir*30,-172,dir*66,-128);
  if(prop==='marteau'){L(dir*66,-108,dir*78,-196);R(dir*78-24,-214,48,20,{fill:BC})}
  if(prop==='echelle'){L(-105,-150,125,-132);L(-105,-118,125,-100);for(let i=0;i<6;i++)L(-85+i*38,-148+i*3,-85+i*38,-117+i*3)}
  if(prop==='seau'){L(dir*66,-128,dir*66,-104);Y([[dir*66-26,-104],[dir*66+26,-104],[dir*66+18,-56],[dir*66-18,-56]],{fill:BC})}
});
const fen=(x,y,w,h,x2)=>{R(x,y,w,h,{fill:'#fff',...x2});L(x+w/2,y,x+w/2,y+h,{strokeWidth:3});L(x,y+h/2,x+w,y+h/2,{strokeWidth:3})};
// Main tenant un feutre, pointe en (0,0)
const main=(x,y,k=1)=>sansMain||at(x,y,k,()=>{
  const S={roughness:.25,strokeWidth:4.5,bowing:.3};
  P('M150 200 C190 160 262 168 300 214 L470 392 L356 500 L214 356 C160 330 132 262 150 200 Z',{...S,fill:'#fff'});
  Y([[338,518],[490,374],[560,446],[408,590]],{...S,fill:BC,stroke:B});
  Y([[0,0],[34,16],[18,34]],{...S,fill:N});
  Y([[34,16],[262,222],[232,254],[18,34]],{...S,fill:B});
  P('M96 142 C74 112 112 84 140 108 L236 188 C262 214 232 250 202 230 Z',{...S,fill:'#fff'});
  P('M84 160 C62 176 74 208 104 206 L196 236 C226 240 232 204 206 194 L126 158 C112 150 96 150 84 160 Z',{...S,fill:'#fff'});
  P('M134 218 C118 240 134 264 160 262 L222 274',{...S});P('M160 264 C150 288 168 308 194 304 L240 310',{...S});
});
const plante=(x,y)=>{L(x,y,x,y-60);C(x,y-95,95,{fill:BC,stroke:B})};

const scenes=[
()=>{ // 1. Le problème
  L(90,900,1830,900);
  R(520,480,560,420);Y([[470,480],[800,240],[1130,480]]);
  P('M600 384 L640 356 M690 320 L735 288',{strokeWidth:3});Y([[850,400],[935,400],[905,350],[840,330]],{stroke:B,fill:BC});
  R(740,700,120,200);fen(580,560,120,110);R(900,560,120,110);L(900,560,1020,670);L(1020,560,900,670);
  P('M560 720 l40 30 l-14 34 l36 30 M960 740 l-20 34 l30 26',{strokeWidth:3});
  for(const x of[1095,1215])L(x,900,x,400,{stroke:B});for(const y of[440,600,760])L(1075,y,1240,y,{stroke:B,strokeWidth:8});
  L(1095,600,1215,440,{stroke:B,strokeWidth:3});L(1095,760,1215,600,{stroke:B,strokeWidth:3});
  ouvrier(200,900,1.05,1,'marteau');ouvrier(410,900,1.05,-1,'echelle');ouvrier(1010,900,.95,-1,'seau');
  ar(150,590,330,590,{stroke:B});ar(470,545,290,545,{stroke:B});
  R(1390,330,370,360,{fill:'#fff'});R(1390,330,370,74,{fill:B,stroke:B});for(const x of[1460,1690])L(x,305,x,355,{strokeWidth:9});
  for(let r=0;r<4;r++)for(let c=0;c<5;c++){const x=1412+c*68,y=424+r*64;R(x,y,54,48,{strokeWidth:3,roughness:.7});if((r+c)%2===0||r>1){L(x+10,y+9,x+44,y+39,{stroke:B,strokeWidth:4});L(x+44,y+9,x+10,y+39,{stroke:B,strokeWidth:4})}}
  at(0,0,1,()=>{for(const[x,y,a]of[[1330,745,-18],[1530,770,10],[1725,740,24],[1430,835,8],[1640,838,-12]]){const g=el('g',{transform:`rotate(${a} ${x} ${y})`});G.appendChild(g);const p=G;G=g;R(x-38,y-32,76,64,{fill:'#fff',strokeWidth:4});L(x-20,y-4,x+20,y-4,{strokeWidth:3});L(x-20,y+12,x+8,y+12,{strokeWidth:3});G=p}});
  T(1575,265,'Délais ?',92,B);T(800,180,'Budget ?',92,B);
},
()=>{ // 2. La solution
  logo(460,200,1000);
  T(960,690,'ML Design & Construct',130);
  P('M560 738 C760 722 1100 752 1360 730',{stroke:B,strokeWidth:9});
  T(960,870,'Un seul interlocuteur',84,B);
  main(1364,734,.62);
},
()=>{ // 3. La conception
  R(260,200,960,640,{strokeWidth:11});
  L(740,200,740,580,{strokeWidth:9});L(740,700,740,840,{strokeWidth:9});L(740,520,1000,520,{strokeWidth:9});L(1110,520,1220,520,{strokeWidth:9});
  P('M740 580 A120 120 0 0 1 860 700',{strokeWidth:3});P('M1000 520 A110 110 0 0 1 1110 410',{strokeWidth:3});L(1110,410,1110,520,{strokeWidth:4});L(740,700,860,700,{strokeWidth:4});
  for(const x of[380,860])R(x,190,200,20,{fill:'#fff',strokeWidth:4});
  R(300,570,90,220,{fill:BC,stroke:B});L(325,570,325,790,{stroke:B});R(460,630,130,100);
  C(500,350,150);for(const[x,y]of[[500,250],[500,450],[400,350],[600,350]])C(x,y,44,{strokeWidth:4});
  R(950,235,230,150,{fill:BC,stroke:B});R(1125,250,42,120,{fill:'#fff',strokeWidth:3});
  R(770,770,420,56,{strokeWidth:4});C(830,798,28,{strokeWidth:3});C(880,798,28,{strokeWidth:3});R(1020,782,90,32,{strokeWidth:3});
  T(1060,680,'Cuisine',58);T(610,560,'Séjour',58);T(850,325,'Chambre',50);
  L(260,900,1220,900,{strokeWidth:3});L(260,882,260,918,{strokeWidth:3});L(1220,882,1220,918,{strokeWidth:3});
  const g=el('g',{transform:'translate(70 -60) rotate(-72 1500 640)'});G.appendChild(g);G=g;R(1160,600,640,84,{fill:'#fff'});for(let i=1;i<32;i++)L(1160+i*20,600,1160+i*20,600+(i%5?20:38),{strokeWidth:3,roughness:.2});G=svg;
  T(1560,215,'Conception',100,B);
  main(1224,846,.55);
},
()=>{ // 4. La coordination
  T(480,205,'Planning',92,B);
  R(130,260,760,560);L(130,340,890,340);L(330,260,330,820);
  for(let i=1;i<7;i++)L(330+i*80,340,330+i*80,820,{strokeWidth:1.5,roughness:.5});
  ['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'].forEach(()=>0);for(let i=0;i<7;i++)T(370+i*80,318,'S'+(i+1),40);
  [['Démolition',340,120],['Gros œuvre',430,190],['Électricité',580,150],['Plomberie',640,140],['Finitions',750,130]].forEach(([t,x,w],i)=>{const y=365+i*92;T(230,y+44,t,40);R(x,y,w,54,{fill:i%2?BC:B,stroke:B})});
  const cx=1400,cy=540;
  const m=[['Maçon',1130,390],['Électricien',1670,390],['Plombier',1130,860],['Menuisier',1670,860]];
  for(const[,x,y]of m){const X=x<cx?x+75:x-75,Y0=y-130;const a=Math.atan2(cy-Y0,cx-X);ar(cx-Math.cos(a)*145,cy-Math.sin(a)*145,X,Y0,{stroke:B,strokeWidth:6})}
  m.forEach(([t,x,y],i)=>{ouvrier(x,y,.85,x<cx?1:-1);T(x,y+58,t,52)});
  C(cx,cy,250,{fill:'#fff',stroke:B,strokeWidth:8});logo(cx-95,cy-42,200);
},
()=>{ // 5. La valorisation
  L(90,880,1830,880);
  R(250,480,560,400);R(660,270,60,110,{fill:'#fff'});Y([[195,480],[530,240],[865,480]],{fill:BC,stroke:B});
  R(470,680,120,200,{fill:B,stroke:B});C(570,785,10,{fill:'#fff',stroke:'#fff'});fen(300,550,130,120);fen(630,550,130,120);fen(300,720,130,110);fen(630,720,130,110);
  for(let i=0;i<3;i++)Y([[330+i*62,452-0],[382+i*62,452],[412+i*62,400],[360+i*62,400]],{strokeWidth:3,fill:'#fff'});
  plante(150,880);plante(910,880);
  P('M1000 800 L1100 700 L1180 730 L1330 540',{stroke:B,strokeWidth:12});ar(1180,730,1370,490,{stroke:B,strokeWidth:12},50);
  T(1130,440,'Valeur',92,B);
  R(1450,250,330,500,{fill:'#fff'});T(1615,350,'PEB',100);
  R(1500,395,120,56,{fill:RO,stroke:RO});R(1500,640,230,56,{fill:VE,stroke:VE});ar(1560,475,1560,615,{strokeWidth:7});
  P('M1640 545 l28 32 l56 -72',{stroke:VE,strokeWidth:10});
},
()=>{ // 6. L'appel à l'action
  logo(610,110,700);
  T(960,460,'ML Design & Construct',110);
  T(960,560,'Votre rénovation, coordonnée.',72,B);
  if(!CONTACT.tel&&!CONTACT.mail&&!CONTACT.web){T(960,760,'Contactez-nous',120);P('M690 800 C820 786 1050 812 1230 794',{stroke:B,strokeWidth:9});return main(1234,798,.62)}
  const ic=510;
  if(CONTACT.tel){P(`M${ic-26} 650 c-8 44 30 84 74 78 l6 -24 l-26 -14 l-13 11 c-13 -5 -23 -15 -27 -28 l12 -12 l-12 -26 Z`,{fill:BC,stroke:B,strokeWidth:4});}
  if(CONTACT.mail){R(ic-32,775,72,50,{fill:BC,stroke:B,strokeWidth:4});P(`M${ic-32} 775 l36 30 l36 -30`,{stroke:B,strokeWidth:4});}
  if(CONTACT.web){C(ic+4,900,66,{fill:BC,stroke:B,strokeWidth:4});P(`M${ic-29} 900 h66 M${ic+4} 867 c-22 18 -22 48 0 66 c22 -18 22 -48 0 -66`,{stroke:B,strokeWidth:3});}
  if(CONTACT.tel)T(600,712,CONTACT.tel,72,N,'start');if(CONTACT.mail)T(600,824,CONTACT.mail,72,N,'start');if(CONTACT.web)T(600,922,CONTACT.web,72,N,'start');
}];
window.draw=i=>{svg.innerHTML='';G=svg;seed=1+i*1000;scenes[i]()};
draw(+(location.hash.slice(1)||1)-1);
