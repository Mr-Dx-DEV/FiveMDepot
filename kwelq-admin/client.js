/* global window */
import {n,$,icon,api,auth,box,field,p,h,note,btn,toast} from './ui.js';
import {boot} from './desk.js';
async function start(){
 const session=await api('/session');
 if(!session){
  const file=n('input');file.type='file';file.accept='.key';
  const issue=p('');issue.setAttribute('role','status');
  const login=btn('Unlock workspace →',async()=>{
   if(!file.files.length){issue.textContent='Select a local access file.';return}
   try{
    const key=(await file.files[0].text()).trim();
    await api('/login',{key});if(!await api('/session'))throw Error('Use a browser with loopback secure cookies enabled.');
    window.location.reload();
   }catch(e){issue.textContent=e.message}
  },'primary');
  $('#app').replaceChildren(n('div','login',box(n('div','brand',icon('logo'),'Kwelq'),h('Local administration'),p('Select your one-time access file. The owner file rotates after use.'),n('code','','E:\\Project\\FiveMDepot\\.wrangler\\km02f\\owner.key'),field('Access file',file),login,issue,note('Local review only · No production credentials.'))));
  return;
 }
 Object.assign(auth,session);
 await boot();
}
start().catch(e=>toast(e.message));
