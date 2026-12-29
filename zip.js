// 不壓縮的 ZIP：圖片本身已壓縮，再壓一次只會變慢
const T=new Uint32Array(256).map((_,n)=>{for(let k=0;k<8;k++)n=n&1?0xEDB88320^(n>>>1):n>>>1;return n});
export function crc32(b){let c=~0;for(let i=0;i<b.length;i++)c=T[(c^b[i])&255]^(c>>>8);return~c>>>0}
const te=new TextEncoder,td=new TextDecoder;
// entries: {name, data:Uint8Array} 或 {name, blob, crc}
export function zip(entries,type){
  const parts=[],dir=[];let off=0;const d=new Date,tm=d.getHours()<<11|d.getMinutes()<<5|d.getSeconds()>>1,dt=(d.getFullYear()-1980)<<9|(d.getMonth()+1)<<5|d.getDate();
  for(const e of entries){
    const n=te.encode(e.name),size=e.blob?e.blob.size:e.data.length,crc=e.blob?e.crc:crc32(e.data);
    const h=new DataView(new ArrayBuffer(30)),c=new DataView(new ArrayBuffer(46));
    h.setUint32(0,0x04034b50,true);c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);
    for(const[v,o]of[[h,4],[c,6]]){v.setUint16(o,20,true);v.setUint16(o+2,0x800,true);v.setUint16(o+6,tm,true);v.setUint16(o+8,dt,true);v.setUint32(o+10,crc,true);v.setUint32(o+14,size,true);v.setUint32(o+18,size,true);v.setUint16(o+22,n.length,true)}
    c.setUint32(42,off,true);parts.push(h.buffer,n,e.blob||e.data);dir.push(c.buffer,n);off+=30+n.length+size;
  }
  const ds=dir.reduce((a,x)=>a+x.byteLength,0),z=new DataView(new ArrayBuffer(22));z.setUint32(0,0x06054b50,true);z.setUint16(8,entries.length,true);z.setUint16(10,entries.length,true);z.setUint32(12,ds,true);z.setUint32(16,off,true);
  return new Blob([...parts,...dir,z.buffer],{type});
}
// 讀目錄：回傳 [{name,size,crc,start(blob)}]
export async function list(blob){
  const tail=new DataView(await blob.slice(-22).arrayBuffer());if(tail.getUint32(0,true)!==0x06054b50)throw new Error('zip');
  const n=tail.getUint16(10,true),s=tail.getUint32(16,true),b=await blob.slice(s,s+tail.getUint32(12,true)).arrayBuffer(),v=new DataView(b),out=[];let p=0;
  for(let i=0;i<n;i++){const nl=v.getUint16(p+28,true),x=v.getUint16(p+30,true),k=v.getUint16(p+32,true);out.push({name:td.decode(new Uint8Array(b,p+46,nl)),method:v.getUint16(p+10,true),crc:v.getUint32(p+16,true),size:v.getUint32(p+20,true),off:v.getUint32(p+42,true)});p+=46+nl+x+k}
  return out;
}
export async function read(blob,e){const h=new DataView(await blob.slice(e.off,e.off+30).arrayBuffer()),s=e.off+30+h.getUint16(26,true)+h.getUint16(28,true);return new Uint8Array(await blob.slice(s,s+e.size).arrayBuffer())}
