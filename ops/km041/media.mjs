// Local ingestion only. FFmpeg is a local, unprivileged decoder, never a hosted Worker dependency.
import {execFile} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync,renameSync,mkdirSync,lstatSync} from 'node:fs';
import {join,isAbsolute} from 'node:path';
import {Buffer} from 'node:buffer';
import process from 'node:process';
import sharp from 'sharp';

const max=24000000;
const sites=new Set(['agency','store','docs','support']);
const sha=b=>createHash('sha256').update(b).digest('hex');
const idOf=(site,type,b)=>sha(site+':'+type+':'+sha(b));
const requireValid=ok=>{if(!ok)throw Error('Invalid, unavailable or unauthorized media')};
const formats={'video/mp4':'mov','video/webm':'matroska','audio/mpeg':'mp3'};
const raster={'image/webp':'webp','image/jpeg':'jpeg','image/png':'png'};
let decoding=0;
function decode(tool,opts,input,limit){
 const exe=process.env[tool];
 requireValid(exe&&isAbsolute(exe)&&lstatSync(exe).isFile());
 return new Promise((resolve,reject)=>{
  const p=execFile(exe,opts,{windowsHide:true,encoding:'buffer',timeout:45000,maxBuffer:limit,
   env:{SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP}},(error,b)=>{
   if(error||!b.length||b.length>limit)reject(Error('Local decoder rejected media'));else resolve(b);
  });
  p.stdin.on('error',()=>{});p.stdin.end(input);
 });
}
async function sanitize(mime,b){
 requireValid(Buffer.isBuffer(b)&&b.length>0&&b.length<=max);
 if(Object.hasOwn(raster,mime)){
  const image=sharp(b,{failOn:'warning',limitInputPixels:24000000});
  const meta=await image.metadata();
  requireValid(meta.format===raster[mime]&&(meta.pages||1)===1&&meta.width<=12000&&meta.height<=12000);
  return [await image.rotate().resize({width:2200,height:2200,fit:'inside',withoutEnlargement:true}).webp({quality:84}).toBuffer(),'image/webp'];
 }
 requireValid(Object.hasOwn(formats,mime));
 const audio=mime==='audio/mpeg',webm=mime==='video/webm';
 const input=['-v','error','-max_alloc','67108864','-protocol_whitelist','pipe','-f',formats[mime],'-threads','1'];
 if(webm)requireValid(b.subarray(0,4).toString('hex')==='1a45dfa3'&&b.subarray(0,256).includes('webm'));
 if(mime==='video/mp4')requireValid(b.subarray(4,8).toString()==='ftyp'&&['isom','iso2','iso5','iso6','mp41','mp42','avc1','dash'].includes(b.subarray(8,12).toString()));
 const info=JSON.parse(await decode('KQ_PROBE',[...input,'-show_entries','stream=codec_type,codec_name,width,height,channels,sample_rate,avg_frame_rate,duration:format=duration','-of','json','pipe:0'],b,65536));
 const v=info.streams.filter(x=>x.codec_type==='video'),a=info.streams.filter(x=>x.codec_type==='audio');
 requireValid(v.length===(audio?0:1)&&a.length<2&&v.length+a.length===info.streams.length);
 if(a.length)requireValid(a[0].channels<=2&&+a[0].sample_rate<=96000);
 if(audio)requireValid(a.length===1&&a[0].codec_name==='mp3');
 else{
  const {width,height,codec_name,avg_frame_rate}=v[0];
  const [n,d]=avg_frame_rate.split('/').map(Number);
  requireValid(width>0&&height>0&&width<=4096&&height<=4096&&width*height<=8294400&&d>0&&n/d<=60);
  requireValid((webm?['vp8','vp9','av1']:['h264','hevc','av1','mpeg4']).includes(codec_name));
 }
 for(const entry of [info.format,...info.streams])if(entry?.duration!==undefined)requireValid(Number(entry.duration)>0&&Number(entry.duration)<=300);
 // Re-encode only the approved tracks. No metadata, subtitles, attachments, or original container survives.
 const out=audio?['-map','0:a:0','-c:a','libmp3lame','-b:a','160k','-f','mp3']:
  ['-map','0:v:0','-map','0:a:0?','-vf','scale=w=min(1920\\,iw):h=min(1080\\,ih):force_original_aspect_ratio=decrease:force_divisible_by=2','-pix_fmt','yuv420p',
   ...(webm?['-c:v','libvpx-vp9','-deadline','realtime','-cpu-used','6','-c:a','libopus','-f','webm']:
   ['-c:v','libx264','-preset','veryfast','-c:a','aac','-movflags','frag_keyframe+empty_moov','-f','mp4'])];
 const clean=await decode('KQ_TRANSCODE',['-nostdin','-xerror',...input,'-i','pipe:0','-map_metadata','-1','-map_chapters','-1','-threads','2','-t','300',...out,'pipe:1'],b,max);
 requireValid(clean.length>128);
 return [clean,mime];
}
export function localMedia(root){
 const path=join(root,'media');mkdirSync(path,{recursive:true});
 requireValid(!lstatSync(path).isSymbolicLink());
 const index=join(path,'map.json');
 const data=new Map(existsSync(index)?JSON.parse(readFileSync(index,'utf8')):[]);
 function get(id,site){
  requireValid(sites.has(site)&&/^[a-f0-9]{64}$/.test(id));
  const meta=data.get(id);requireValid(meta?.site===site&&meta.validated===1);
  const file=join(path,id),stat=lstatSync(file);
  requireValid(stat.isFile()&&stat.nlink===1&&stat.size===meta.size&&stat.size<=max);
  const bytes=readFileSync(file);requireValid(id===idOf(site,meta.mime,bytes));
  return [bytes,meta.mime];
 }
 async function put(site,input,type){
  requireValid(sites.has(site)&&decoding<2);
  decoding++;
  try{
   const [bytes,mime]=await sanitize(type,input);
   requireValid(bytes.length<=max);
   const id=idOf(site,mime,bytes),duplicate=data.has(id);
   if(duplicate)get(id,site);
   else{
    requireValid([...data.values()].reduce((n,x)=>n+x.size,0)+bytes.length<500000000);
    const file=join(path,id),temp=join(path,randomUUID()+'.pending');
    const meta={site,mime,size:bytes.length,validated:1};
    if(existsSync(file)){
     const st=lstatSync(file);
     requireValid(st.isFile()&&st.nlink===1&&st.size===bytes.length&&readFileSync(file).equals(bytes));
    }else writeFileSync(file,bytes,{flag:'wx',mode:0o600,flush:true});
    writeFileSync(temp,JSON.stringify([...data,[id,meta]]),{flag:'wx',mode:0o600,flush:true});
    renameSync(temp,index);data.set(id,meta);
   }
   return {id,duplicate,...data.get(id)};
  }finally{decoding--}
 }
 return {data,put,get};
}
