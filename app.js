import * as pdfjs from './lib/pdf.min.mjs';
import {zip,list,read,crc32} from './zip.js';
import {makeKey} from './key.js';
pdfjs.GlobalWorkerOptions.workerSrc='./lib/pdf.worker.min.mjs';
const $=i=>document.getElementById(i),show=n=>{['pick','work','done'].forEach(x=>$(x).hidden=x!==n);$('zone').hidden=$('f').hidden=n!=='pick';if(n==='pick')blank();scrollTo(0,0)};
const FMT={key:{t:'application/x-iwork-keynote-sffkey',n:'Keynote'},pptx:{t:'application/vnd.openxmlformats-officedocument.presentationml.presentation',n:'PowerPoint'},zip:{t:'application/zip',n:'圖片壓縮檔'}};
class Said extends Error{}class Stop extends Error{}
let file,url,run=0,lock,job; // job：畫好的頁面，換格式時不用重畫
const mb=b=>(b/1048576).toFixed(1)+' MB',sec=t=>t<50?'<0.1 秒':t<60000?(t<9950?(t/1000).toFixed(1):Math.round(t/1000))+' 秒':`${Math.floor(t/60000)} 分 ${Math.round(t%60000/1000)} 秒`;
const tick=()=>new Promise(r=>setTimeout(r)),alive=me=>{if(me!==run)throw new Stop};

// ---- 銀幕：轉換時逐頁放映，完成後點縮圖看任何一頁 ----
let at=0;
const blank=()=>{at=0;$('view').hidden=$('strip').hidden=$('pn').hidden=true;$('view').width=$('view').height=0;$('strip').replaceChildren()};
function slots(n){$('strip').replaceChildren(...Array.from({length:n},(_,i)=>{const b=document.createElement('button');b.disabled=true;b.setAttribute('aria-label',`第 ${i+1} 頁`);b.onclick=()=>look(i);return b}));$('strip').hidden=false}
function thumb(i,g){const m=new Image,b=$('strip').children[i];m.alt='';m.onload=()=>URL.revokeObjectURL(m.src);m.src=URL.createObjectURL(g.thumb);b.replaceChildren(m)}
function paint(src,w,h,i,n){const v=$('view'),k=Math.min(1,1920/Math.max(w,h));v.width=Math.round(w*k);v.height=Math.round(h*k);const c=v.getContext('2d');c.imageSmoothingQuality='high';c.drawImage(src,0,0,v.width,v.height);v.hidden=$('pn').hidden=false;v.setAttribute('aria-label',`第 ${i+1} 頁`);$('pn').textContent=`第 ${i+1} 頁，共 ${n} 頁`;
  const s=$('strip');s.querySelector('[aria-current]')?.removeAttribute('aria-current');const b=s.children[i];b.setAttribute('aria-current','true');s.scrollLeft=b.offsetLeft-s.offsetLeft-(s.clientWidth-b.offsetWidth)/2}
async function look(i){if(!job)return;const j=job,me=++at,g=j.pages[i],m=await createImageBitmap(g.blob);if(me===at&&j===job)paint(m,g.w,g.h,i,j.pages.length);m.close()}

// ---- 進度表 ----
let S,T0,timer,eta;
function table(fmt,skip){
  S=[['讀取 PDF','打開檔案，確認頁數與有沒有密碼'],['逐頁畫成圖片','每頁畫成高解析圖，字型與排版不會跑掉'],[`組成 ${FMT[fmt].n} 檔`,fmt==='zip'?'把圖片依頁序收進一個檔案':'每頁放一張圖，置中並保持原比例'],['檢查成品','重新讀一次檔案，確認每一頁都在']].map(([n,d],i)=>({n,d,s:skip&&i<2?'沿用':'等待',t:0}));
  T0=performance.now();eta=null;$('log').replaceChildren();clearInterval(timer);timer=setInterval(clock,250);bar(0);draw();
}
function draw(){$('steps').replaceChildren(...S.map(s=>{const r=document.createElement('tr'),c=[0,1,2].map(()=>r.insertCell()),b=document.createElement('b'),m=document.createElement('small');b.textContent=s.n;m.textContent=s.d;c[0].append(b,m);c[1].textContent=s.s;c[2].textContent=s.t?sec(s.t):'–';r.className=s.s==='等待'?'wait':s.on?'run':'';return r}))}
function clock(){const n=performance.now();$('el').textContent=n-T0<60000?Math.floor((n-T0)/1000)+' 秒':sec(n-T0);$('eta').textContent=eta===null?'計算中':(e=>e<1500?'快好了':sec(Math.ceil(e/1000)*1000).replace('.0',''))(eta-n);const s=S.find(s=>s.on);if(s){s.t=n-s.a;$('steps').rows[S.indexOf(s)].cells[2].textContent=sec(s.t)}}
const bar=v=>{$('pg').value=v;$('pc').textContent=Math.round(v*100)+'%'};
const begin=i=>{const s=S[i];s.on=true;s.a=performance.now();s.s='進行中';$('live').textContent=s.n;draw()},set=(i,t)=>{S[i].s=t;$('steps').rows[i].cells[1].textContent=t},end=(i,t)=>{const s=S[i];s.on=false;s.t=performance.now()-s.a;s.s=t||'完成';draw()};

// ---- 1、2：PDF → 圖片 ----
const shot=(cv,w,q)=>{const t=document.createElement('canvas'),k=Math.min(1,w/Math.max(cv.width,cv.height));t.width=Math.round(cv.width*k);t.height=Math.round(cv.height*k);const c=t.getContext('2d');c.imageSmoothingQuality='high';c.drawImage(cv,0,0,t.width,t.height);const s=atob(t.toDataURL('image/jpeg',q).split(',')[1]);t.width=t.height=0;return new Blob([Uint8Array.from(s,x=>x.charCodeAt(0))],{type:'image/jpeg'})};
async function render(src,me){
  begin(0);const task=pdfjs.getDocument({data:await src.arrayBuffer(),cMapUrl:'./lib/cmaps/',cMapPacked:true,standardFontDataUrl:'./lib/standard_fonts/',isEvalSupported:false});
  task.onPassword=()=>{task.destroy()};
  let doc;try{doc=await task.promise}catch(e){throw new Said(/password|destroyed/i.test(e.name+e.message)?'這份 PDF 有密碼，請先解鎖再試一次。':'這個檔案打不開，請確認它是 PDF。')}
  const cv=document.createElement('canvas');
  try{
    alive(me);const n=doc.numPages,big=n>40,px=big?2560:3840,cx=cv.getContext('2d',{alpha:false}),pages=[];let total=0,preview;
    end(0,`${n} 頁`);bar(.03);begin(1);slots(n);const t1=performance.now();
    for(let i=1;i<=n;i++){
      set(1,`第 ${i}／${n} 頁`);const a=performance.now(),p=await doc.getPage(i),v1=p.getViewport({scale:1}),v=p.getViewport({scale:px/Math.max(v1.width,v1.height)});
      cv.width=Math.round(v.width);cv.height=Math.round(v.height);cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);
      await p.render({canvasContext:cx,viewport:v,intent:'print'}).promise;alive(me);
      const blob=await new Promise(r=>big?cv.toBlob(r,'image/jpeg',.94):cv.toBlob(r,'image/png'));if(!blob)throw new Said('這台裝置的記憶體不夠，請先關掉其他分頁再試。');
      const g={blob,crc:crc32(new Uint8Array(await blob.arrayBuffer())),w:cv.width,h:cv.height,ext:big?'jpg':'png',thumb:shot(cv,356,.8),small:shot(cv,512,.8)};
      if(i===1)preview=shot(cv,1200,.85);paint(cv,g.w,g.h,i-1,n);thumb(i-1,g);
      pages.push(g);p.cleanup();alive(me);total+=blob.size;$('sz').textContent=mb(total);
      const r=$('log').insertRow();[i,`${g.w} × ${g.h}`,mb(blob.size),sec(performance.now()-a)].forEach(x=>r.insertCell().textContent=x);
      bar(.03+.82*i/n);const now=performance.now();eta=now+(now-t1)/i*(n-i)+n*60+300;
    }
    end(1,`${n} 頁完成`);return{pages,preview,total,name:(src.name||'').replace(/\.pdf$/i,'')||'貼上的簡報'};
  }finally{cv.width=cv.height=0;doc.destroy()}
}
// ---- 3：圖片 → 檔案 ----
async function makePptx(pages,step){
  const o=new PptxGenJS,H=7.5,W=H*pages[0].w/pages[0].h,c=document.createElement('canvas');c.width=c.height=1;o.defineLayout({name:'pdf',width:W,height:H});o.layout='pdf';
  // 先用 1 像素的圖排好版，再換成真正的圖，不必把大圖轉成文字
  pages.forEach((p,i)=>{const s=o.addSlide(),k=Math.min(W/p.w,H/p.h),w=p.w*k,h=p.h*k;s.background={color:'000000'};s.addImage({data:c.toDataURL(p.ext==='png'?'image/png':'image/jpeg'),x:(W-w)/2,y:(H-h)/2,w,h,altText:`第 ${i+1} 頁`})});
  const b=await o.write({outputType:'blob'}),out=[];let n=0;
  for(const e of await list(b)){if(e.name.endsWith('/'))continue;if(e.method)throw new Error('pptx');const m=/^ppt\/media\/image-(\d+)-\d+\.\w+$/.exec(e.name);
    if(m){const p=pages[m[1]-1];out.push({name:e.name,blob:p.blob,crc:p.crc});await step(++n)}else out.push({name:e.name,data:await read(b,e)})}
  if(n!==pages.length)throw new Error('pptx media');return zip(out,FMT.pptx.t);
}
async function build(fmt,me){
  const{pages,preview,name}=job,n=pages.length,step=async i=>{alive(me);set(2,`第 ${i}／${n} 頁`);bar(.85+.12*i/n);await tick()};
  begin(2);await tick();
  const blob=fmt==='key'?await makeKey(pages,preview,step):fmt==='pptx'?await makePptx(pages,step):zip(await(async()=>{const o=[];for(const[i,p]of pages.entries()){await step(i+1);o.push({name:`${name}-${String(i+1).padStart(3,'0')}.${p.ext}`,blob:p.blob,crc:p.crc})}return o})(),FMT.zip.t);
  alive(me);end(2);$('sz').textContent=mb(blob.size);begin(3);
  const re={key:/^Index\/Slide-\d+\.iwa$/,pptx:/^ppt\/slides\/slide\d+\.xml$/,zip:/./}[fmt],got=(await list(blob)).filter(e=>re.test(e.name)).length;
  if(got!==n)throw new Error(`pages ${got}/${n}`);end(3,`${n} 頁都在`);bar(1);return blob;
}
// ---- 流程 ----
const chosen=()=>document.querySelector('[name=fmt]:checked').value;
async function start(src,fmt=chosen()){
  const me=++run;$('err').hidden=true;$('sz').textContent=src?'0 MB':mb(job.total);$('wn').textContent=src?`${src.name||'貼上的 PDF'}，${mb(src.size)}`:job.name;if(src)job=null;table(fmt,!src);show('work');
  try{lock=await navigator.wakeLock?.request('screen')}catch{}
  try{
    if(src){const j=await render(src,me);alive(me);job=j}
    const blob=await build(fmt,me),took=performance.now()-T0;alive(me);done(blob,fmt,took,!!src);
  }catch(e){if(me!==run)return;console.error(e);fail(e instanceof Said?e.message:job&&fmt==='key'?'Keynote 檔沒有組成功，請改選 PowerPoint 再試一次。':'轉換沒有完成，請再試一次。頁數很多時，可以先把 PDF 拆成幾份。')}
  finally{if(me===run)clearInterval(timer);lock?.release?.().catch(()=>{});lock=null}
}
function fail(t){$('err').textContent=t;$('err').hidden=false;show('pick');$('err').scrollIntoView({block:'nearest'})}
function done(blob,fmt,took,first){
  const name=`${job.name}.${fmt}`;file=new File([blob],name,{type:FMT[fmt].t});if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(file);
  for(const b of $('strip').children)b.disabled=false;if(first)look(0);$('nm').textContent=name;$('inf').textContent=`${job.pages.length} 頁，${mb(file.size)}，花了 ${sec(took)}`;
  $('dl').href=url;$('dl').download=name;$('dl').textContent=fmt==='zip'?'下載圖片':'下載簡報';
  $('opn').textContent=fmt==='key'?'點這份簡報，就會用 Keynote 打開。':'點這份簡報就能打開。';$('how').hidden=!touch||fmt==='zip';$('share').hidden=!navigator.canShare?.({files:[file]});
  Object.keys(FMT).filter(x=>x!==fmt).forEach((x,i)=>{const b=$('alt'+(i+1));b.textContent=`改成 .${x}`;b.onclick=()=>start(null,x)});show('done');
}
const take=s=>{if(!$('pick').hidden)start(s)};
$('f').onchange=e=>{const s=e.target.files[0];e.target.value='';if(s)take(s)};
// iPad、iPhone 的 Safari 不會把剪貼簿裡的 PDF 交給網頁（只給圖片），所以只有電腦提供 ⌘V
const touch=matchMedia('(any-pointer:coarse)').matches,idle=()=>{$('zt').textContent='選擇 PDF';$('zs').textContent=touch?'也可以從「檔案」拖到這裡':'也可以拖到這裡，或按 ⌘V 貼上'};idle();
addEventListener('paste',e=>{
  if($('pick').hidden)return;e.preventDefault();const fs=[...e.clipboardData?.files||[]],s=fs.find(f=>f.type==='application/pdf'||/\.pdf$/i.test(f.name));
  if(s)take(s);else fail(touch?'iPad 和 iPhone 不讓網頁讀取拷貝的 PDF。請點「選擇 PDF」，或把檔案拖到畫面上。':fs.length?'貼上的不是 PDF，請拷貝 PDF 檔再試一次。':'沒有收到 PDF 檔，請點「選擇 PDF」。');
});
$('stop').onclick=()=>{run++;clearInterval(timer);show('pick')};
$('again').onclick=()=>{job=file=null;if(url)URL.revokeObjectURL(url);url=null;show('pick')};
$('share').onclick=async()=>{try{await navigator.share({files:[file]})}catch(e){if(e.name!=='AbortError')$('share').hidden=true}};
const over=v=>{$('zone').classList.toggle('on',v);if(v){$('zt').textContent='放開就開始轉';$('zs').textContent='一次一份'}else idle()};let out;
addEventListener('dragover',e=>{e.preventDefault();clearTimeout(out);if(!$('zone').classList.contains('on'))over(true);out=setTimeout(over,600,false)});
addEventListener('drop',e=>{e.preventDefault();clearTimeout(out);over(false);const s=e.dataTransfer.files[0];if(s)take(s)});
const FD={key:'原生 .key 檔，打開就能播放。',pptx:'.pptx 檔，PowerPoint、Google 簡報、Keynote 都能開。',zip:'每頁一張圖，收成一個 .zip 檔。'},tell=()=>{$('fd').textContent=FD[chosen()]};
try{const k=localStorage.fmt;if(FMT[k])document.querySelector(`[value=${k}]`).checked=true}catch{}
document.querySelector('fieldset').onchange=()=>{tell();try{localStorage.fmt=chosen()}catch{}};tell();
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js');
