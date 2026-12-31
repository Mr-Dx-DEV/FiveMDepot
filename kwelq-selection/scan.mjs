// Retain the first, revision-pinned inspection for each owner ID.
import './inspect.mjs';
import {catalogue,metrics} from './catalogue.mjs';
import {folder} from './owner.mjs';
import {writeFileSync} from 'node:fs';
import console from 'node:console';
await import('./lineage.mjs');
const repo=catalogue(),counts=metrics(repo);
writeFileSync(folder+'selection-report.json',JSON.stringify({...repo,counts},null,2),{flag:'wx'});
console.log(counts);
