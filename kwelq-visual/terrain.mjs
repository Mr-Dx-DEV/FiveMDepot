// Procedural contour drawings. These decorative landscapes are not game marks.
const round=n=>Math.round(n*10)/10;
export function terrain(index) {
  const seed=index*2.37+.6;
  const height=(x,z)=>{
    const u=x/320;
    const ridge=Math.sin(u*11+seed+z*1.6)*17+Math.cos(u*21+seed*1.7+z)*8+
      Math.sin(u*39+seed*2-z*2)*4+Math.cos(u*73+seed)*1.8;
    const peak=Math.exp(-(((u-.68-.11*Math.cos(seed+z*4))*5)**2))*42;
    return Math.round(85+z*76+(ridge-peak)*(1-z*.87));
  };
  let paths='';
  for(let i=0;i<19;i++){
    const z=i/18;
    // Relative segments avoid repeating hundreds of absolute coordinates.
    let y=height(0,z);
    let line='M0 '+y+'l';
    for(let x=8;x<=320;x+=8) {
      const next=height(x,z);
      line+='8'+(next<y?'':' ')+(next-y)+' ';
      y=next;
    }
    paths+='<path d="'+line+'V170H0Z" fill="#0c0d13" stroke="currentColor" stroke-opacity="'+round(.85-z*.6)+'"/>';
  }
  const sun=round(212+Math.sin(seed)*51);
  return `<svg class="n3-terrain" aria-hidden="true" viewBox="0 0 320 160" preserveAspectRatio="xMaxYMid slice">
    <circle cx="${sun}" cy="56" r="31" fill="currentColor" opacity=".85"/>
    <circle cx="${sun}" cy="56" r="44" stroke="currentColor" fill="none" opacity=".25"/>
    <g stroke-width=".8">${paths}</g></svg>`;
}
