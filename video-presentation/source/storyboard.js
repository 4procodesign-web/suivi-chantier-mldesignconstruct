// Exporte une image par scène et une planche récapitulative : node storyboard.js
const {chromium}=require('playwright'),path=require('path'),fs=require('fs');
const out=path.join(__dirname,'../storyboard');
const V=[['1. Le problème',"Rénover un bien, c'est souvent dix corps de métier, des délais qui glissent et un budget qui s'envole."],['2. La solution',"ML Design & Construct coordonne votre chantier de A à Z, pour que vous n'ayez qu'un seul interlocuteur."],['3. La conception',"Tout commence par un projet pensé avec vous, de l'aménagement intérieur aux choix techniques."],['4. La coordination','Nous planifions, coordonnons les entreprises et suivons le chantier au quotidien.'],['5. La valorisation','Le résultat : un bien rénové, pensé pour être plus performant énergétiquement, et qui peut prendre de la valeur.'],["6. L'appel à l'action",'ML Design & Construct : votre rénovation, coordonnée. Contactez-nous.']];
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1920,height:1080}});
p.on('pageerror',e=>{console.error(e);process.exitCode=1});
await p.goto('file://'+path.join(__dirname,'scenes.html'));await p.evaluate(()=>document.fonts.load('70px PH'));
for(let i=0;i<6;i++){await p.evaluate(i=>draw(i),i);await p.waitForTimeout(200);await p.screenshot({path:`${out}/scene-${i+1}.png`})}
const h=`<meta charset=utf-8><style>body{margin:0;padding:50px;font:25px/1.4 "Liberation Sans",Arial,sans-serif;color:#1d1d1f;background:#fff;width:1820px}h1{font-size:40px;margin:0 0 30px}main{display:grid;grid-template-columns:1fr 1fr;gap:40px}img{width:100%;border:2px solid #c9d1d9;display:block}b{display:block;margin:14px 0 4px;font-size:28px}</style><h1>Storyboard – ML Design & Construct – 60 s</h1><main>${V.map(([t,v],i)=>`<div><img src="data:image/png;base64,${fs.readFileSync(`${out}/scene-${i+1}.png`,'base64')}"><b>${t} (${i*10}–${i*10+10} s)</b>« ${v} »</div>`).join('')}</main>`;
await p.setContent(h);await p.screenshot({path:out+'/storyboard-complet.png',fullPage:true});await b.close();
fs.writeFileSync(path.join(__dirname,'../voix-off.txt'),'Voix off – ML Design & Construct – 60 secondes\n\n'+V.map(([t,v],i)=>`${t} (${i*10}–${i*10+10} s)\n${v}\n`).join('\n'));
})();
