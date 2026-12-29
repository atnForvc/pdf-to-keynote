import * as pdfjs from './lib/pdf.min.mjs';
pdfjs.GlobalWorkerOptions.workerSrc='./lib/pdf.worker.min.mjs';
const $=i=>document.getElementById(i),show=n=>['pick','work','done'].forEach(x=>$(x).hidden=x!==n);
const TYPE='application/vnd.openxmlformats-officedocument.presentationml.presentation';
let file,url,run=0,lock;
const data=b=>new Promise((ok,no)=>{const r=new FileReader;r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(b)});
class Said extends Error{}
async function convert(src,me){
  const task=pdfjs.getDocument({data:await src.arrayBuffer(),cMapUrl:'./lib/cmaps/',cMapPacked:true,standardFontDataUrl:'./lib/standard_fonts/',isEvalSupported:false});
  task.onPassword=()=>{task.destroy();};
  let doc;try{doc=await task.promise}catch(e){throw new Said(/password|destroyed/i.test(e.name+e.message)?'這份 PDF 有密碼，請先解鎖再選一次。':'這個檔案打不開，請確認它是 PDF。')}
  const n=doc.numPages,px=n>40?2560:3840,cv=document.createElement('canvas'),cx=cv.getContext('2d',{alpha:false}),out=new PptxGenJS;let SW,SH=7.5;
  for(let i=1;i<=n;i++){
    if(me!==run)break;
    $('st').textContent=`第 ${i} 頁，共 ${n} 頁`;$('pg').value=(i-1)/n;
    const p=await doc.getPage(i),v1=p.getViewport({scale:1}),k=px/Math.max(v1.width,v1.height),v=p.getViewport({scale:k});
    if(i===1){SW=SH*v1.width/v1.height;out.defineLayout({name:'pdf',width:SW,height:SH});out.layout='pdf'}
    cv.width=Math.round(v.width);cv.height=Math.round(v.height);cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);
    await p.render({canvasContext:cx,viewport:v,intent:'print'}).promise;
    const b=await new Promise(r=>n>40?cv.toBlob(r,'image/jpeg',.94):cv.toBlob(r,'image/png'));if(!b)throw new Said('這台裝置的記憶體不夠，請先關掉其他分頁再試。');
    const s=out.addSlide();s.background={color:'000000'};
    const f=Math.min(SW/v1.width,SH/v1.height),w=v1.width*f,h=v1.height*f;
    s.addImage({data:await data(b),x:(SW-w)/2,y:(SH-h)/2,w,h,altText:`第 ${i} 頁`});
    if(i===1){const t=document.createElement('canvas');t.width=1200;t.height=Math.round(1200*cv.height/cv.width);t.getContext('2d').drawImage(cv,0,0,t.width,t.height);$('prev').src=t.toDataURL('image/jpeg',.85)}
    p.cleanup();
  }
  cv.width=cv.height=0;await doc.destroy();if(me!==run)return null;
  $('st').textContent='正在整理簡報檔';$('pg').value=1;
  return{n,blob:await out.write({outputType:'blob'})};
}
async function start(src){
  const me=++run;$('err').hidden=true;$('st').textContent='正在讀取';$('pg').value=0;show('work');
  try{lock=await navigator.wakeLock?.request('screen')}catch{}
  try{
    const r=await convert(src,me);if(!r||me!==run)return;
    const name=src.name.replace(/\.pdf$/i,'')+'.pptx';file=new File([r.blob],name,{type:TYPE});if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(file);
    $('nm').textContent=name;$('inf').textContent=`${r.n} 頁，${(file.size/1048576).toFixed(1)} MB`;
    for(const a of[$('dl'),$('dl2')]){a.href=url;a.download=name}
    const can=!!navigator.canShare?.({files:[file]});$('share').hidden=$('dl2').hidden=$('how').hidden=!can;$('dl').hidden=can;show('done');
  }catch(e){if(me!==run)return;console.error(e);$('err').textContent=e instanceof Said?e.message:'轉換沒有完成，請再試一次。頁數很多時，可以先把 PDF 拆成幾份。';$('err').hidden=false;show('pick')}
  finally{lock?.release?.();lock=null}
}
$('f').onchange=e=>{const s=e.target.files[0];e.target.value='';if(s)start(s)};
$('stop').onclick=()=>{run++;show('pick')};
$('again').onclick=()=>{file=null;if(url)URL.revokeObjectURL(url);url=null;show('pick')};
$('share').onclick=async()=>{try{await navigator.share({files:[file]})}catch(e){if(e.name!=='AbortError'){$('share').hidden=$('dl2').hidden=true;$('dl').hidden=false}}};
addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',e=>{e.preventDefault();const s=e.dataTransfer.files[0];if(s&&$('work').hidden)start(s)});
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js');
