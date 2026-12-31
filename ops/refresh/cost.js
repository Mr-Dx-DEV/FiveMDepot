/* global document */
(() => {
 const lines=document.getElementById('lines'),out=document.querySelector('output');
 const fields=['Monthly units','Included','Rate per unit'],rows=[];
 for(const title of ['Plan fees','Worker requests','CPU milliseconds','D1 rows read','D1 rows written','D1 storage','Access seats','R2 storage','R2 operations A','R2 operations B','Stream storage','Stream delivery','CI minutes','Other']){
  const box=document.createElement('fieldset'),name=document.createElement('legend');name.textContent=title;
  box.append(name);lines.append(box);
  rows.push(fields.map(label=>{
   const l=document.createElement('label'),input=document.createElement('input');
   l.textContent=label;input.type='number';input.min='0';input.step='any';l.append(input);box.append(l);return input;
  }));
 }
 lines.addEventListener('input',()=>{
  let total=0,n=0;
  for(const row of rows){
   if(row.every(i=>i.validity.valid&&i.value===''))continue;
   if(row.some(i=>!i.validity.valid||i.value==='')){out.value='Complete each started row with nonnegative values.';return}
   const [units,included,rate]=row.map(i=>i.valueAsNumber);
   total+=Math.max(0,units-included)*rate;n++;
  }
  out.value=n&&Number.isFinite(total)?'Monthly subtotal · '+total.toFixed(2)+' from '+n+' rows':'No valid rates supplied';
 });
})();