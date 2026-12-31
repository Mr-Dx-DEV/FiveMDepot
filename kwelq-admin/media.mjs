import sharp from 'sharp';
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {digest} from '../kwelq-selection/owner.mjs';
import {check} from './engine.mjs';
import {z} from 'zod';

export function localMedia(root){
 const path=root+'media/';mkdirSync(path,{recursive:true});
 const index=path+'map.json';
 const data=new Map(existsSync(index)?JSON.parse(readFileSync(index,'utf8')):[]);
 async function put(site,bytes,type){
  check(bytes.length>0&&bytes.length<=24000000,'Use a file of 24 MB or smaller.');
  let mime=type;
  if(['image/png','image/jpeg','image/webp'].includes(type)){
   const source=sharp(bytes,{failOn:'warning',limitInputPixels:24000000});
   const info=await source.metadata();check(['png','webp','jpeg'].includes(info.format)&&(!info.pages||info.pages===1),'Use a static raster image.');
   bytes=await source.rotate().resize({width:2200,height:2200,fit:'inside',withoutEnlargement:true}).webp({quality:84}).toBuffer();
   mime='image/webp';
  }else{
   const allowed=type==='video/mp4'&&bytes.subarray(4,8).toString()==='ftyp'&&bytes.includes('moov')&&bytes.includes('mdat')||
    type==='video/webm'&&bytes.subarray(0,4).toString('hex')==='1a45dfa3'&&bytes.subarray(0,256).includes('webm')||
    type==='audio/mpeg'&&(bytes.subarray(0,3).toString()==='ID3'||bytes[0]===255&&(bytes[1]&224)===224);
   check(allowed,'Unsupported file or invalid signature.');
  }
  const id=digest(site+':'+mime+':'+digest(bytes)),duplicate=data.has(id);
  if(!duplicate){
   check([...data.values()].reduce((n,x)=>n+x.size,0)+bytes.length<500000000,'Local media quota reached.');
   writeFileSync(path+id,bytes,{flag:'wx'});data.set(id,{site,mime,size:bytes.length});writeFileSync(index,JSON.stringify([...data]));
  }
  return {id,duplicate,...data.get(id)};
 }
 function get(id,site){
  z.string().regex(/^[a-f0-9]{64}$/).parse(id);
  const meta=data.get(id);check(meta?.site===site);
  return [readFileSync(path+id),meta.mime];
 }
 return {data,put,get};
}
// Only local storage is bound. Remote clients must be explicitly provided in a later review.
export const r2Read=binding=>({get:async key=>binding.get(key)});
export const streamPlayback=approved=>id=>{check(approved.has(id));return approved.get(id)};