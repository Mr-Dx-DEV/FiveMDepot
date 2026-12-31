// One synthetic session. Only the existing read-only app preview uses loopback HTTP.
import {pathToFileURL} from 'node:url';
import process from 'node:process';
import {local} from '../apps/local.mjs';
import {chrome} from './enquiry-local.mjs';
import {lab,ownerPage,customerPage,applicantPage} from './recruitment-local.mjs';
import {reviewPage} from './reviews-local.mjs';

export async function preview(browser,state,server,options={}){
  for(const site of ['agency','store']){
    await applicantPage(browser,server,state,site,options);
    await reviewPage(browser,server,state,site,options);
    await customerPage(browser,state,site,options);
  }
  return ownerPage(browser,state,options,'/overview');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const state=lab({seed:false}),server=await local(0,true);
  let browser;
  try{
    browser=await chrome(false);
    const owner=await preview(browser,state,server);
    await owner.waitForEvent('close',{timeout:0});
  }finally{state.inbox.close();await browser?.close();await server.close()}
}
