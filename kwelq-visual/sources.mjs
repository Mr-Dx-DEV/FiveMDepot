// Source-only loopback preview using the existing local adapter and in-memory assets.
// Do not enable catalogue review, inject remote bindings or overwrite dist.
import {local} from '../apps/local.mjs';
import process from 'node:process';
const port=process.argv.includes('--catalogue')?8887:process.argv.includes('--showcase')?8885:
  process.argv.includes('--interactions')?8884:process.argv.includes('--refined')?8883:8802;
const running=await local(port,false);
process.once('SIGINT',()=>running.close());
