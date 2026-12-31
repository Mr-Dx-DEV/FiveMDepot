// A single decorative layer. The banner stays readable without script or animation.
export const ribbons = `<svg class="kq-ribbons" aria-hidden="true" viewBox="0 0 1500 660" preserveAspectRatio="none">
  <defs>
    <linearGradient id="kq-ray">
      <stop stop-color="#244fff" stop-opacity="0"/>
      <stop offset=".32" stop-color="#366bff" stop-opacity=".28"/>
      <stop offset=".64" stop-color="#74e1ff" stop-opacity=".75"/>
      <stop offset=".84" stop-color="#5b82ff" stop-opacity=".68"/>
      <stop offset="1" stop-color="#2551eb" stop-opacity=".1"/>
    </linearGradient>
  </defs>
  ${Array.from({length:17},(_,i)=>{
    const path = `M-40 ${510+i*9} C460 ${860-i*9} 690 ${250+i*17} 1000 ${315+i*5} S1370 ${90+i*22} 1550 ${75+i*7}`;
    return `<path d="${path}" stroke="url(#kq-ray)"/>`+(i%6===0?`<path class="kq-pulse" d="${path}" pathLength="100"/>`:'');
  }).join('')}
</svg>`;
