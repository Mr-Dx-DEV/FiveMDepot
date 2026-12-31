import {readFileSync} from 'node:fs';

// Only the two locally authored static drawings enter the page. Motion is optional CSS.
function drawing(file,cls) {
  return readFileSync('kwelq-visual/brand/'+file+'.svg','utf8')
    .replace('role="img" aria-labelledby="title"','class="'+cls+'" aria-hidden="true" focusable="false"')
    .replace(/<title[^>]*>.*?<\/title>/,'')
    .replace(/(id="|url\(#)(grid|sky|line)/g,'$1kq-$2');
}
const mark=drawing('kq-dark','kq-monogram');
const banner=drawing('kwelq-banner','kq-banner');

export function identity(d,key) {
  const store=key.startsWith('store/');
  for (const brand of d.querySelectorAll('.brand')) {
    if (store) {
      if (brand.closest('header')) {
        const logo=brand.querySelector('svg');
        const dots=Array.from({length:11},(_,i)=>'<circle cx="'+(6+i*11)+'" cy="18" r="3" fill="'+(i<7?'currentColor':'#ff364e')+'"/>');
        logo.insertAdjacentHTML('beforeend','<g class="kq-dots" opacity="0">'+dots.join('')+'</g>');
      }
      brand.insertAdjacentHTML('afterbegin',mark);
    }
    else brand.querySelector('svg').outerHTML=mark;
  }
  if (key!=='agency/' && key!=='store/') return;
  const copy=store ?
    '<h2>Need a custom build?</h2><p>Explore Kwelq’s server and software services. New enquiries are closed.</p><a href="/agency/services">Explore services ↗</a>' :
    '<h2>Plan your project</h2><p>Prepare a brief on this device. New enquiries are closed.</p><a href="/agency/quote">Prepare a brief ↗</a>';
  const section='<section class="kq-signature wrap">'+banner+'<div>'+copy+'</div></section>';
  if (store) d.querySelector('main').insertAdjacentHTML('beforeend',section);
  else d.querySelector('.endnote').outerHTML=section;
}
