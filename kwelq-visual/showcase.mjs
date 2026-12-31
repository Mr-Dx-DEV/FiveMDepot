// Original scenic illustrations for this preview. No game assets or game logos.
export function scene(west) {
  const id=west?'mesa':'frost';
  const sky=west?['#381845','#da4643','#ffbd65']:['#0b1243','#3262ad','#74ede9'];
  const terrain=west?['#bf513f','#862e3c','#481f37','#22162c']:['#577abd','#314d91','#193260','#0b1936'];
  const ridge=west?
    'M0 254 77 214H166L185 205 196 147 250 143 259 159 279 168 292 224 346 246 355 271H483L504 207H526L534 154 552 150 562 109 611 105 622 176 649 184 656 228 788 250 833 211 864 213 874 168H960':
    'M0 193 90 123 190 216 265 175 320 201 473 64 505 109 527 112 617 234 668 180 700 199 778 133 897 227 960 192';
  let trees='';
  for(let i=0;i<37;i++) {
    const x=i*27,y=425+Math.sin(i*.45)*22,scale=(west ? .28 : .55)+Math.cos(i*3.7)*.25+Math.abs(x-490)/760;
    if (west && i%6!==0 || x>360 && x<580) continue;
    trees+='<path transform="translate('+x+' '+y+') scale('+scale+')" d="'+(west?
      'M-7 0V-70Q-35-70-35-95V-128Q-30-140-23-127V-98Q-23-81-7-82V-191Q0-209 8-190V-115Q27-115 27-130V-146Q34-158 40-146V-127Q40-101 8-101V0Z':
      'M0-180-22-122-11-125-34-83-19-86-47-39-28-45-55-7-5-15-5 28H5V-15L55-7 28-45 47-39 19-86 34-83 11-125 22-122Z')+'"/>';
  }
  return `<div hidden class="kq-landscape"><svg viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${west?'Desert towers and cacti at sunset':'Snow peaks and a pine forest in moonlight'}">
    <defs><linearGradient id="${id}" x2="0" y2="1">${sky.map((c,i)=>'<stop offset="'+i*.32+'" stop-color="'+c+'"/>').join('')}</linearGradient>
    <radialGradient id="${id}Glow"><stop stop-color="#ffefd8" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
    <rect width="960" height="540" fill="url(#${id})"/>
    ${Array.from({length:75},(_,i)=>'<circle cx="'+(i*131%960)+'" cy="'+(i*i*29%155)+'" r="'+(i%3*.5+.4)+'" fill="white" opacity=".6"/>').join('')}
    <circle cx="711" cy="156" r="188" fill="url(#${id}Glow)"/><circle cx="711" cy="156" r="68" fill="${west?'#ffecae':'#d7ffff'}"/>
    <path d="M0 133L400 157 210 160 80 150H0M960 86 632 88 758 94H960M960 210 534 190 755 210Z" fill="white" opacity=".23"/>
    <path fill="${terrain[0]}" d="${ridge}V540H0Z"/>
    ${west?'<path d="M611 105 602 160 604 240 645 262 622 176Z M250 143 230 202 280 255Z" fill="#e97041"/>':'<path d="M473 64 373 154 439 117 430 149 475 103 539 194 528 153 562 163 527 112 505 109Z" fill="#cdf1ff"/>'}
    <path fill="${terrain[1]}" d="M0 203 287 281 454 270 591 318 960 217V540H0Z"/>
    <path fill="${terrain[2]}" d="M0 225 130 235 265 351 487 337 633 372 824 308 960 302V540H0Z"/>
    <path fill="${sky[2]}" opacity=".74" d="M417 332Q741 332 476 385T622 540H343Q174 430 445 379T417 332"/>
    <g fill="${terrain[3]}">${trees}<path d="M0 366 Q315 362 501 540H0M960 350Q616 372 527 540H960Z"/></g>
  </svg></div>`;
}

export function showcase(hero) {
  const art=hero.querySelector('.classic-shot');
  const display=hero.querySelector('.classic-display');
  display.setAttribute('role','group');
  display.setAttribute('aria-label','Concept artwork and example code');
  const actions=display.querySelector('.motion-actions');
  display.querySelector('.modes button').innerHTML='Artwork';
  const image=art.querySelector('img');
  art.replaceChildren(image);
  art.insertAdjacentHTML('beforeend',scene(true)+scene(false));
  hero.querySelector('.motion-actions').innerHTML='<span class="kq-still">Manual</span><button class="hold" type="button" hidden>Pause</button>';
  hero.querySelector('.caption-bar').innerHTML=`<span class="art-caption">City drive · Illustration</span>
    <div class="kq-steppers" hidden><button type="button" aria-label="Previous illustration">←</button>
    <span>1 / 3</span><button type="button" aria-label="Next illustration">→</button></div>`;
  hero.querySelector('.kq-steppers').before(actions);
  hero.querySelector('.art-caption').insertAdjacentHTML('beforebegin','<div class="n3-ticks" aria-hidden="true"><i></i><i></i><i></i></div>');
  const pre=hero.querySelector('pre');
  pre.tabIndex=0;
  pre.setAttribute('role','region');
  pre.setAttribute('aria-label','Lua example, scroll to read');
  pre.querySelector('code').insertAdjacentHTML('beforeend',[
    '', '-- Build labels locally', 'local names = {}', 'for i, tag in ipairs(tags) do',
    '  names[i] = label(tag)', 'end', '', '-- Preview both labels', 'for _, name in ipairs(names) do',
    '  print(name)', 'end'
  ].map((line,i)=>'<span class="lua-line"><small aria-hidden="true">'+(10+i)+'</small>'+line+'</span>').join(''));
}
