// Option 02, hand-drawn paths from the owner-provided board. Standalone review files only.
// Generate into an empty output folder. Never replace an existing file.
import {writeFileSync} from 'node:fs';
import {URL} from 'node:url';

const navy='#0B1120',blue='#2563EB',white='#FFFFFF';
const ring='M239 214 A133 134 0 1 0 192 254 L164 223 A94 96 0 1 1 211 185 Z';
const k='M73 201V67H105V124L161 67H198Q204 68 201 74L144 133L118 158H105V201Z';
const tail='M118 158L144 132L274 266H218Z';
const motion=`@media (prefers-reduced-motion:no-preference){
  .orbit{transform-origin:133px 134px;animation:arc .86s cubic-bezier(.2,.76,.21,1) backwards}
  .initial{animation:settle .64s .1s ease-out backwards}
  .tail{animation:join .62s .32s cubic-bezier(.15,.8,.3,1) backwards}
  .pulse{animation:flow 2s .48s ease-in-out 2}
  .pulse.second{animation-delay:.84s}
}
@keyframes arc{from{transform:rotate(-44deg);opacity:.12}}
@keyframes settle{from{transform:translateY(16px);opacity:.18}}
@keyframes join{from{transform:translate(-16px,-16px);opacity:0}}
@keyframes flow{0%{stroke-dashoffset:12;opacity:0}32%,70%{opacity:1}100%{stroke-dashoffset:-100;opacity:0}}`;
const mark=(ink,slash)=>`<path class="orbit" fill="${ink}" d="${ring}"/>
<path class="initial" fill="${ink}" d="${k}"/>
<path class="tail" fill="${slash}" d="${tail}"/>`;
// The banner wordmark is drawn as outlines, with no required font files.
const word=`<path fill="white" fill-rule="evenodd" d="
M0 3H29V54L73 3H106L56 62L108 127H72L36 81L29 89V127H0Z
M93 33H120L136 88L154 33H178L196 88L212 33H239L208 127H184L166 71L147 127H123Z
M326 87H261C264 111 291 114 300 97L324 102C311 142 235 140 235 80C235 15 331 11 326 87Z
M262 69H301C298 45 266 46 262 69Z
M333 0H359V127H333Z
M437 43V33H464V164H437V117C415 145 368 125 368 80C368 33 415 16 437 43Z
M437 80C437 47 394 47 394 80C394 113 437 113 437 80Z"/>`;
function save(name,box,label,art,animated=false) {
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" role="img" aria-labelledby="title">
<title id="title">${label}</title>
${animated?'<style>'+motion+'</style>':''}
${art}
</svg>\n`;
  writeFileSync(new URL(name+'.svg',import.meta.url),svg,{flag:'wx'});
}
for (const [name,ink,slash] of [['light',navy,blue],['dark',white,blue],['ink',navy,navy],['white',white,white]]) {
  save('kq-'+name,'0 0 274 268','Kwelq KQ monogram',mark(ink,slash));
}
save('kq-animated','0 0 274 268','Kwelq KQ monogram',mark(white,blue),true);
const waves=Array.from({length:28},(_,i)=>{
  const curve=`M-20 ${402+i*5} C490 ${580-i*4} 790 ${392+i*6} 1060 ${190+i*7} S1380 ${40+i*10} 1540 ${145-i*5}`;
  return `<path stroke="url(#line)" d="${curve}"/>`+
    (i===4||i===16?`<path d="${curve}" stroke="#98e6ff" opacity="0" stroke-width="3" class="pulse${i===4?'':' second'}" pathLength="100" stroke-dasharray="9 92"/>`:'');
}).join('\n');
const banner=`<defs>
<radialGradient id="sky" cx="76%" cy="54%" r="60%"><stop stop-color="#173c86"/><stop offset=".55" stop-color="#0d2045"/><stop offset="1" stop-color="${navy}"/></radialGradient>
<linearGradient id="line"><stop stop-color="${blue}" stop-opacity="0"/><stop offset=".5" stop-color="${blue}" stop-opacity=".5"/><stop offset=".82" stop-color="#6bd6ff"/><stop offset="1" stop-color="${blue}" stop-opacity=".45"/></linearGradient>
<pattern id="grid" width="42" height="42" patternUnits="userSpaceOnUse"><path d="M42 0H0V42" fill="none" stroke="#86b6ff" stroke-opacity=".1"/></pattern>
</defs>
<rect width="1500" height="500" fill="url(#sky)"/>
<rect x="852" width="648" height="500" fill="url(#grid)"/>
<g fill="none">${waves}</g>
<g transform="translate(125 116)">${mark(white,blue)}</g>
<g transform="translate(436 181)">${word}</g>`;
save('kwelq-banner','0 0 1500 500','Kwelq',banner);
save('kwelq-banner-animated','0 0 1500 500','Kwelq',banner,true);
