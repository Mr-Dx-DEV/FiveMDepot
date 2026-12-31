// Procedural editorial covers. No remote artwork, game maps or project logos.
export function cover(r){
 let seed=Number(r.id)>>>0;
 const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 const range=(count,fn)=>Array.from({length:count},(_,i)=>fn(i)).join('');
 const pick=a=>a[Math.floor(rand()*a.length)];
 const ink=pick(['#113ca6','#0a535c','#2a309f','#072978']);
 const store=r.site==='N3X',pending=r.site==='Review';
 const [sky,accent]=store?pick([['#300f3a','#fa3740'],['#141c47','#fe7352'],['#380f2a','#ff2653'],['#0e3552','#f85444']]):pending?['#572c09','#ffac35']:[ink,pick(['#4169fc','#2286ef','#199cba'])];
 const backdrop=store?'#100e22':pending?'#ffecca':'#e9effc';
 const start=180+Math.floor(rand()*330);
 const city=()=>`
 <rect width="720" height="400" fill="url(#sky)"/>
 <circle cx="${start}" cy="178" r="${65+Math.floor(rand()*78)}" fill="url(#sun)"/>
 ${range(9,i=>`<path d="M0 ${135+i*13}h720" stroke="${sky}" opacity=".24" stroke-width="${1+i*.7}"/>`)}
 ${range(3,j=>`<g fill="${backdrop}" opacity="${.3+j*.35}">${range(31,i=>{
 const h=Math.floor(rand()*120)+Math.floor(Math.abs(i-15)*(4+j))+30;
 return `<g transform="translate(${i*24-6} ${325-h+j*34})"><path d="M0 250V0h${12+i%9}v10h6v240Z"/><path d="M8 0v-${i%4*8}" stroke="#100e22"/>
 ${i%4===1?`<path stroke="${accent}" stroke-width="2" stroke-dasharray="2 6" d="M5 6v90M10 6v50"/>`:''}</g>`;
 })}</g>`)}
 <path fill="#0a0b1a" d="M0 280H720V400H0Z"/>
 ${range(12,i=>`<path d="M${start} 281 Q ${start-110} 315 ${i*108-190} 407" fill="none" stroke="${i%3?'#a84465':'#ff9979'}" stroke-width="${i%3?1:3}" opacity=".8"/>`)}
 <path d="M0 282h720" stroke="${accent}" stroke-width="3"/>`;
 const emblem=()=>{
  const shape={
   'Vehicle controls':'M-64 18a64 64 0 0 1 128 0M-45 18a45 45 0 0 1 90 0M0 18l34-48M-32 36h64',
   'Vehicle assets':'M-86 10l18-25 28-4 25-22h50l29 26 20 4v25H66a14 14 0 0 0-28 0h-76a14 14 0 0 0-28 0z',
   'Character systems':'M0-59a23 23 0 1 1-1 0M-55 48q0-48 55-48t55 48z',
   'Inventory systems':'M0-55l52 26v58L0 55l-52-26v-58zM-52-29L0 0l52-29M0 0v55M-26-42L26-15v28',
   'Access systems':'M-28-10v-18a28 28 0 0 1 56 0v18M-40-10h80v60h-80zM0 11v20',
   'Interface':'M-62-42h124v84h-124zM-62-13h124M-20-13v55',
   'Props':'M-54 0h108M-45 0a45 45 0 0 1 90 0M0-45v-10M-52 16h104',
  }[r.group]||'M-32-35l-37 35 37 35M32-35l37 35-37 35M13-53l-26 106';
  return `<circle cx="360" cy="167" r="105" fill="${backdrop}" stroke="${accent}" stroke-width="3"/><circle cx="360" cy="167" r="95" fill="none" stroke="#ffd9ae" stroke-dasharray="1 8"/><path d="${shape}" fill="none" stroke="#fff3db" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" transform="translate(360 171)"/>`;
 };
 const sculpture=()=>{
 const rows=3+Math.floor(rand()*3),unit=260/rows;
 const blocks=[];
 for(let y=0;y<rows;y++)for(let x=0;x<rows;x++){
 const height=1+Math.floor(rand()*3),gap=Math.floor(rand()*30);
 if(rand()<.19&&x!==y)continue;
 const a=360+(x-y)*unit*.94,b=190+(x+y-rows+1)*unit*.44;
 const z=height*unit*.48;
 blocks.push(`<g transform="translate(${a} ${b-z-gap+45}) scale(${unit/50})" stroke="${sky}" stroke-width=".7" stroke-linejoin="round">
 <path d="M-42 0L0 21V${height*24+21}l-42 -21Z" fill="${accent}"/>
 <path d="M42 0L0 21V${height*24+21}l42 -21Z" fill="${sky}"/>
 <path d="M0 -21L42 0 0 21 -42 0Z" fill="${rand()<.3?accent:'#fbfdff'}"/>
 </g>`);
 }
 return `<rect width="720" height="400" fill="${backdrop}"/><g opacity=".18" stroke="${sky}">${range(34,i=>`<path d="M${i*60-920} 0l800 400M${i*60-180} 0l-800 400"/>`)}</g>
 <circle cx="360" cy="200" r="176" stroke-dasharray="4 6" fill="none" stroke="${sky}" opacity=".6"/>${blocks.join('')}`;
 };
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 400"><defs>
 <linearGradient id="sky" x2="0%" y2="100%"><stop stop-color="${backdrop}"/><stop offset=".3" stop-color="${sky}"/><stop offset=".72" stop-color="${accent}"/></linearGradient>
 <linearGradient id="sun" x2="0%" y2="100%"><stop stop-color="#fff5c8"/><stop offset="1" stop-color="${accent}"/></linearGradient>
 </defs>${store?city()+(r.server?'':emblem()):sculpture()}<path d="M26 48V26h22M672 26h22v22M26 352v22h22M672 374h22v-22" stroke="${store?'#fff':ink}" fill="none" stroke-width="2"/></svg>`;
}
