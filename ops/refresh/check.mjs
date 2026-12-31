import process from 'node:process';
import assert from 'node:assert/strict';
import {json,tree,sha,dump} from './common.mjs';
const [packet,build]=process.argv.slice(2);
const expected=json(packet+'/evidence/comparison.json');
assert.deepEqual(json(build+'/comparison.json'),expected);
for(const copy of ['a','b'])assert.equal(sha(dump(tree(build+'/'+copy))),expected.packages);
assert.equal(sha(dump(tree(packet+'/input'))),expected.input);
