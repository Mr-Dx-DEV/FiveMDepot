// Three isolated browser contexts, no HTTP listener or mail/calendar integration.
import {chrome} from './enquiry-local.mjs';
import {customerPage,ownerPage,lab} from './recruitment-local.mjs';

const state=lab();
let browser;
try{
  browser=await chrome(false);
  for(const site of state.customers.keys())await customerPage(browser,state,site);
  const owner=await ownerPage(browser,state);
  await owner.locator('a[href="/requests"]').click();
  await owner.waitForEvent('close',{timeout:0});
}finally{state.inbox.close();await browser?.close()}
