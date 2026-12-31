import {readFileSync,writeFileSync,renameSync,existsSync,mkdirSync} from 'node:fs';
import {defaults} from './profiles.mjs';
export const root='.wrangler/km02f1b/';
export function read(key,fallback=null){
 const path=root+key+'.json';
 return existsSync(path)?JSON.parse(readFileSync(path,'utf8')):fallback;
}
export function save(key,data){
 mkdirSync(root,{recursive:true});
 const path=root+key+'.json';
 writeFileSync(path+'.tmp',JSON.stringify(data));
 renameSync(path+'.tmp',path);
}
export const prefs=(test=false)=>read(test?'qa-controls':'controls',{v:0,profiles:defaults,decisions:{},history:[]});
export const repoPattern=/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_.-]{1,100}$/;
export const validRepo=name=>typeof name==='string'&&repoPattern.test(name)&&!['.','..'].includes(name.split('/')[1]);
export const date=()=>new Date().toISOString();
