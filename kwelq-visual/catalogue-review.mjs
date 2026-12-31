// Local-only inspection of held catalogue records. No public Worker uses this launcher.
import {local} from '../apps/local.mjs';
import process from 'node:process';
import console from 'node:console';
const review=await local(8888,true);
console.log('Private catalogue review · transactions disabled',review.origin+'/store/store');
process.once('SIGINT',()=>review.close());
