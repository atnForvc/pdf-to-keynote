// 產生原生 Keynote 檔：以 Keynote 自己存的一頁範本為底，複製頁面並換上圖片
import {zip,list,read} from './zip.js?v=9';
const te=new TextEncoder,td=new TextDecoder;
const cat=a=>{const o=new Uint8Array(a.reduce((s,x)=>s+x.length,0));let p=0;for(const x of a){o.set(x,p);p+=x.length}return o};
// ---- protobuf ----
function vi(b,p){let r=0n,s=0n,c;do{c=b[p++];if(c===undefined)throw 0;r|=BigInt(c&127)<<s;s+=7n}while(c>127);return[r,p]}
const ev=n=>{n=BigInt(n);const o=[];do{let c=Number(n&127n);n>>=7n;if(n)c|=128;o.push(c)}while(n);return Uint8Array.from(o)};
function dec(b){const r=[];let p=0;while(p<b.length){let k,v;[k,p]=vi(b,p);k=Number(k);const f=k>>>3,w=k&7;if(!f)throw 0;
  if(w===0)[v,p]=vi(b,p);else{let l=w===1?8:w===5?4:0;if(w===2){[l,p]=vi(b,p);l=Number(l)}else if(!l)throw 0;if(p+l>b.length)throw 0;v=b.subarray(p,p+l);p+=l}r.push([f,w,v])}return r}
const enc=r=>cat(r.flatMap(([f,w,v])=>w===0?[ev(f<<3),ev(v)]:w===2?[ev(f<<3|2),ev(v.length),v]:[ev(f<<3|w),v]));
const get=(r,f)=>r.find(x=>x[0]===f)?.[2],packed=b=>{const o=[];let p=0,v;while(p<b.length){[v,p]=vi(b,p);o.push(Number(v))}return o},pack=a=>cat(a.map(ev));
const f32=n=>new Uint8Array(new Float32Array([n]).buffer),pt=(x,y)=>enc([[1,5,f32(x)],[2,5,f32(y)]]);
const ref=id=>enc([[1,0,id]]);
// 在 path 指到的欄位套用 fn，保留其他內容
const edit=(b,[f,...rest],fn)=>enc(dec(b).map(x=>x[0]===f?[f,x[1],rest.length?edit(x[2],rest,fn):fn(x[2])]:x));
// 把 {1: 舊編號} 換成新編號
function remap(b,map){let r;try{r=dec(b)}catch{return b}
  if(r.length===1&&r[0][0]===1&&r[0][1]===0){const n=map.get(Number(r[0][2]));return n===undefined?b:ref(n)}
  let ch=false;r=r.map(x=>{if(x[1]!==2||!x[2].length)return x;const n=remap(x[2],map);if(n!==x[2]){ch=true;return[x[0],2,n]}return x});return ch?enc(r):b}
// ---- iwa（snappy 分塊）----
function unsnap(d){let[n,p]=vi(d,0),q=0;const o=new Uint8Array(Number(n));while(p<d.length){const t=d[p++],k=t&3;let l,off;
  if(!k){l=t>>2;if(l>59){const x=l-59;l=0;for(let i=0;i<x;i++)l+=d[p++]*2**(8*i)}l++;o.set(d.subarray(p,p+l),q);p+=l;q+=l;continue}
  if(k===1){l=((t>>2)&7)+4;off=(t>>5)<<8|d[p++]}else{l=(t>>2)+1;off=d[p]|d[p+1]<<8;p+=2;if(k===3){off+=(d[p]|d[p+1]<<8)*65536;p+=2}}
  for(;l--;q++)o[q]=o[q-off]}return o}
function unpackIwa(d){const a=[];for(let p=0;p<d.length;){const l=d[p+1]|d[p+2]<<8|d[p+3]<<16;a.push(unsnap(d.subarray(p+4,p+4+l)));p+=4+l}return cat(a)}
function packIwa(b){const a=[];for(let p=0;p<b.length;p+=65536){const s=b.subarray(p,p+65536),n=s.length-1,c=cat([ev(s.length),Uint8Array.of(61<<2,n&255,n>>8),s]);a.push(Uint8Array.of(0,c.length&255,c.length>>8&255,c.length>>16),c)}return cat(a)}
function objs(b){const o=[];let p=0,l;while(p<b.length){[l,p]=vi(b,p);l=Number(l);const h=dec(b.subarray(p,p+l));p+=l;const m=h.filter(x=>x[0]===2).map(x=>{const i=dec(x[2]),n=Number(get(i,3)),d=b.subarray(p,p+n);p+=n;return{type:Number(get(i,1)),info:i,data:d}});o.push({id:Number(get(h,1)),head:h,msgs:m})}return o}
function putObjs(os){return cat(os.flatMap(o=>{let k=0;const info=()=>{const m=o.msgs[k++];return enc(m.info.map(y=>y[0]===3?[3,0,m.data.length]:y))};
  const h=enc(o.head.map(x=>x[0]===1?[1,0,o.id]:x[0]===2?[2,2,info()]:x));return[ev(h.length),h,...o.msgs.map(m=>m.data)]}))}
function cloneObj(o,ids,datas){return{id:ids.get(o.id)??o.id,head:o.head,msgs:o.msgs.map(m=>({type:m.type,data:remap(m.data,new Map([...ids,...datas])),info:m.info.map(x=>x[0]===5?[5,2,pack(packed(x[2]).map(i=>ids.get(i)??i))]:x[0]===6?[6,2,pack(packed(x[2]).map(i=>datas.get(i)??i))]:x)}))}}
const uuid=()=>crypto.randomUUID().toUpperCase(),rnd64=()=>crypto.getRandomValues(new BigUint64Array(1))[0];
const sha1=async b=>new Uint8Array(await crypto.subtle.digest('SHA-1',b));

let tpl;
// pages: [{blob,crc,w,h,ext,thumb,small}]；thumb 356 寬 JPEG、small 512 寬 JPEG
export async function makeKey(pages,preview,step){
  if(!tpl){const r=await fetch('./lib/template.bin');if(!r.ok)throw new Error('template');const b=await r.blob();tpl=new Map;for(const e of await list(b))tpl.set(e.name,await read(b,e))}
  const files=new Map(tpl),SH=1080,SW=Math.round(SH*pages[0].w/pages[0].h),SLIDE=4061511,NODE=4061510,OLD=[8056,8057,8038];
  const doc=objs(unpackIwa(files.get('Index/Document.iwa'))),slide=objs(unpackIwa(files.get(`Index/Slide-${SLIDE}.iwa`))),metaF=objs(unpackIwa(files.get('Index/Metadata.iwa')));
  const pm=metaF.find(o=>o.msgs[0].type===11006).msgs[0];let meta=dec(pm.data),next=Number(get(meta,1))+1000,nd=9000;
  const comps=meta.filter(x=>x[0]===3),cid=c=>Number(get(dec(c[2]),1)),slideComp=dec(comps.find(c=>cid(c)===SLIDE)[2]),docComp=comps.find(c=>cid(c)===1),nodeObj=doc.find(o=>o.id===NODE);
  const bigInfo=dec(meta.find(x=>x[0]===4&&Number(get(dec(x[2]),1))===8056)[2]);
  const nodes=[],newComps=[],infos=[],docX=[],media=[],seen=new Set;let docR=dec(docComp[2]);
  files.delete(`Index/Slide-${SLIDE}.iwa`);
  for(let i=0;i<pages.length;i++){
    const p=pages[i],no=String(i+1).padStart(4,'0'),ids=new Map([NODE,...slide.map(o=>o.id)].map(o=>[o,i?next++:o])),datas=new Map(OLD.map(o=>[o,nd++]));
    const sid=ids.get(SLIDE),nid=ids.get(NODE),so=slide.map(o=>cloneObj(o,ids,datas)),im=so.find(o=>o.msgs[0].type===3005).msgs[0];
    const k=Math.min(SW/p.w,SH/p.h),w=p.w*k,h=p.h*k;
    im.data=edit(im.data,[1,1],g=>enc(dec(g).map(x=>x[0]===1?[1,2,pt((SW-w)/2,(SH-h)/2)]:x[0]===2?[2,2,pt(w,h)]:x)));
    im.data=edit(im.data,[4],()=>pt(w,h));im.data=edit(im.data,[9],()=>pt(p.w,p.h));
    let c=0;const cor=[[0,0],[p.w,0],[p.w,p.h],[0,p.h],null,[0,0]];im.data=edit(im.data,[19,1],e=>{const q=cor[c++];return q?enc(dec(e).map(x=>x[0]===2?[2,2,pt(...q)]:x)):e});
    const loc=`Slide-${sid}`;files.set(`Index/${loc}.iwa`,packIwa(putObjs(so)));
    newComps.push([3,2,enc(slideComp.map(([f,t,v])=>f===1?[1,0,sid]:f===3?[3,2,te.encode(loc)]:f===7?[7,2,enc(dec(v).map(x=>x[0]===1?[1,0,datas.get(Number(x[2]))??x[2]]:x[1]===2?[x[0],2,enc(dec(x[2]).map(y=>y[0]===1?[1,0,ids.get(Number(y[2]))??y[2]]:y))]:x))]:f===11?[11,2,enc(dec(v).map(x=>x[0]===1?[1,0,ids.get(Number(x[2]))??x[2]]:i?[2,2,enc([[1,0,rnd64()],[2,0,rnd64()]])]:x))]:[f,t,v]))]);
    nodes.push(cloneObj(nodeObj,ids,datas));
    docX.push([7,2,enc([[1,0,datas.get(8038)],[2,2,enc([[1,0,nid],[2,0,1]])]])]);
    if(i)docX.push([6,2,ref(sid)],[11,2,enc([[1,0,nid],[2,2,enc([[1,0,rnd64()],[2,0,rnd64()]])]])]);
    for(const[old,b,crc,nm,ext,W,H]of[[8056,p.blob,p.crc,no,p.ext,p.w,p.h],[8057,p.small,null,no+'-small','jpg'],[8038,p.thumb,null,'st-'+uuid(),'jpg']]){
      const id=datas.get(old);let raw=new Uint8Array(await b.arrayBuffer()),dg=await sha1(raw),dup=false;
      while(seen.has(String(dg))){raw=cat([raw,Uint8Array.of(0,i&255,i>>8,seen.size&255)]);dg=await sha1(raw);dup=true}seen.add(String(dg));
      const fn=`${nm}-${id}.${ext}`,rec=[[1,0,id],[2,2,dg],[3,2,te.encode(`${nm}.${ext}`)],[4,2,te.encode(fn)]];
      if(W)rec.push([10,2,edit(get(bigInfo,10),[100,1],()=>pt(W,H))]);rec.push([18,0,raw.length]);infos.push([4,2,enc(rec)]);
      media.push(crc===null||dup?{name:'Data/'+fn,data:raw}:{name:'Data/'+fn,blob:b,crc});
    }
    await step?.(i+1);
  }
  // 文件主檔：頁面清單、版面大小
  const di=doc.indexOf(nodeObj);doc.splice(di,1,...nodes);
  const show=doc.find(o=>o.msgs[0].type===2).msgs[0],nids=nodes.map(n=>n.id);
  show.data=enc(dec(show.data).map(x=>x[0]===3?[3,2,enc(dec(x[2]).flatMap(y=>y[0]===2?nids.map(n=>[2,2,ref(n)]):[y]))]:x[0]===4?[4,2,pt(SW,SH)]:x));
  show.info=show.info.map(x=>x[0]===5?[5,2,pack(packed(x[2]).flatMap(n=>n===NODE?nids:[n]))]:x);
  files.set('Index/Document.iwa',packIwa(putObjs(doc)));
  const swap=new Map,re=/[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}/g,l1=b=>{let o='';for(const c of b)o+=String.fromCharCode(c);return o};
  const fresh=b=>Uint8Array.from(l1(b).replace(re,m=>swap.get(m)||(swap.set(m,uuid()),swap.get(m))),c=>c.charCodeAt(0));
  // 套件索引
  docR=docR.map(x=>x[0]===7&&Number(get(dec(x[2]),1))===8038?[7,2,enc(dec(x[2]).filter(y=>!(y[0]===2&&Number(get(dec(y[2]),1))===NODE)))]:x).filter(x=>!(x[0]===7&&dec(x[2]).length===1));docR.push(...docX);docR.sort((a,b)=>a[0]-b[0]);
  const rest=meta.filter(x=>!(x[0]===3&&(cid(x)===SLIDE||cid(x)===1))&&!(x[0]===4&&[8056,8057].includes(Number(get(dec(x[2]),1)))));
  meta=[...rest.map(x=>x[0]===1?[1,0,next+1]:x),[3,2,enc(docR)],...newComps,...infos].sort((a,b)=>a[0]-b[0]);meta=meta.map(x=>x[0]===2?[2,2,fresh(x[2])]:x);pm.data=enc(meta);
  files.set('Index/Metadata.iwa',packIwa(putObjs(metaF)));
  // 每份檔案用新的文件識別碼
  for(const n of['Metadata/Properties.plist','Metadata/DocumentIdentifier'])files.set(n,fresh(files.get(n)));
  files.delete('Data/blank-8056.png');files.delete('Data/blank-small-8057.png');
  const pj=new Uint8Array(await preview.arrayBuffer());for(const n of['preview.jpg','preview-web.jpg','preview-micro.jpg'])files.set(n,pj);
  return zip([...media,...[...files].map(([name,data])=>({name,data}))],'application/vnd.apple.keynote');
}
