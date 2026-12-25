// node rendu.js <scène 1-6> <dossier de sortie> [t1,t2,... pour des images de contrôle]
const {chromium}=require('playwright'),{spawn}=require('child_process'),path=require('path');
const[,,n,out,ts]=process.argv,F=30;
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1920,height:1080}});
p.on('pageerror',e=>{console.error(e);process.exit(1)});
await p.goto('file://'+path.join(__dirname,'animation.html'));await p.evaluate(()=>document.fonts.load('70px PH'));await p.waitForTimeout(300);
await p.evaluate(i=>prepare(i),n-1);
const want=ts&&ts.split(',').map(t=>Math.round(t*F));
const ff=want?null:spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-c:v','mjpeg','-r',F,'-i','-','-vf','scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p','-c:v','libx264','-crf','17','-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',`${out}/s${n}.mp4`],{stdio:['pipe','inherit','inherit']});
for(let f=0;f<10*F;f++){await p.evaluate(t=>image(t),f/F);
 if(want){if(want.includes(f))await p.screenshot({path:`${out}/t${n}-${String(f).padStart(3,'0')}.png`})}
 else if(!ff.stdin.write(await p.screenshot({type:'jpeg',quality:96})))await new Promise(r=>ff.stdin.once('drain',r))}
if(ff){ff.stdin.end();await new Promise(r=>ff.on('close',r))}await b.close()})();
