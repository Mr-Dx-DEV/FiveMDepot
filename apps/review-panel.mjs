// Public Workers supply no records. Render only a trusted moderation projection.
export const serviceNames={
  ai:'AI development & repair',web:'Websites & web apps',cloud:'Cloud, VPS & DevOps',
  automation:'n8n & business automation',games:'FiveM & RedM development',consulting:'Consulting & IT support'
};
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const stars=[1,2,3,4,5];
export function reviewList({page=1,pages=1,items=[],total=0,average=null,counts=[]}={}){
  if(items.length>5||![page,pages].every(Number.isSafeInteger)||page<1||page>pages)throw Error('Invalid page');
  if(!items.length)return '<p>No verified reviews have been published yet. Ratings will appear after the first approved review.</p>';
  const cards=items.map(row=>{
    if(row.state!=='approved'||row.eligible!==true||typeof row.text!=='string'||!row.text.trim()||row.text.length>800)throw Error('Invalid review');
    if(!stars.includes(row.score)||!row.title||!row.display)throw Error('Missing review fields');
    return `<article class="kq-opinion">
      <h3>${esc(row.display)}</h3><span>${esc(row.title)}</span>
      <p class="kq-rating"><span aria-hidden="true">${'★'.repeat(row.score)+'☆'.repeat(5-row.score)}</span> ${row.score} / 5</p>
      <blockquote>${esc(row.text)}</blockquote>
      ${row.response?`<div class="kq-reply"><strong>Owner response</strong><p>${esc(row.response)}</p></div>`:''}
    </article>`;
  }).join('');
  if(counts.length!==5||counts.some(n=>!Number.isSafeInteger(n)||n<0)||
    counts.reduce((a,b)=>a+b,0)!==total||total<items.length||
    counts.reduce((a,b,i)=>a+b*(i+1),0)/total!==average)throw Error('Invalid rating summary');
  const stats=`<div class="kq-stats"><div><strong>${Number(average.toFixed(2))} / 5</strong>
    <span>${total} approved review${total===1?'':'s'}</span></div>
    <ol aria-label="Rating distribution">${[5,4,3,2,1].map(n=>`<li><span>${n} star${n===1?'':'s'}</span>
    <meter aria-hidden="true" min="0" max="${total}" value="${counts[n-1]}"></meter> ${counts[n-1]}</li>`).join('')}</ol></div>`;
  const nav=pages>1?`<nav aria-label="Review pages">
    ${page>1?'<a href="?reviews='+(page-1)+'#reviews" data-page="'+(page-1)+'">← Previous</a>':''}
    <span>Page ${page} of ${pages}</span>
    ${page<pages?'<a href="?reviews='+(page+1)+'#reviews" data-page="'+(page+1)+'">Next →</a>':''}</nav>`:'';
  return stats+cards+nav;
}
export function reviewPanel({site='agency',subjects=site==='agency'?serviceNames:{},...page}={}){
  const agency=site==='agency',noun=agency?'Service':'Product';
  const choices=Object.entries(subjects);
  return `<section class="kq-reviews" id="reviews" aria-labelledby="reviews-title">
    <h2 id="reviews-title">${noun} reviews</h2>
    <div class="kq-review-body">
      <div class="kq-review-list" tabindex="-1">${reviewList(page)}</div>
      <details class="kq-submit"><summary>Write a review <span>Closed</span></summary>
        <p data-review-policy>Preview with fictional details only. Nothing is sent or saved. The same privacy and authenticity checks apply to all ratings.</p>
        <label>${noun} reviewed<select autocomplete="off" data-topic required${choices.length?'':' disabled'}>
          <option value="">${choices.length?'Choose a '+noun.toLowerCase():'No published products'}</option>
          ${choices.map(([id,name])=>`<option value="${esc(id)}">${esc(name)}</option>`).join('')}</select></label>
        <fieldset><legend>Your rating</legend>
          <div class="kq-stars">${stars.map(n=>`<label><input type="radio" name="rating" required autocomplete="off" value="${n}" aria-label="${n} star${n===1?'':'s'}"><span aria-hidden="true">★</span></label>`).join('')}</div>
          <output>Choose 1 to 5 stars</output>
        </fieldset>
        <label>Display name<input data-display maxlength="50" required autocomplete="off" placeholder="Public alias"></label>
        <label>Written feedback<textarea data-text rows="4" required minlength="20" maxlength="800" autocomplete="off" placeholder="Describe your experience in 20–800 characters."></textarea></label>
        <label hidden>Leave empty<input data-trap tabindex="-1" autocomplete="off"></label>
        <label class="kq-permission"><input type="checkbox" data-privacy-ok required autocomplete="off">I have left out contact details, private links and order information.</label>
        <label class="kq-permission"><input type="checkbox" data-consent required autocomplete="off">I agree to publication of my display name, rating and feedback after manual review.</label>
        <button type="button" disabled data-submit-review>Submit review</button>
        <button type="button" data-clear-review hidden>Clear</button>
        <div role="status" tabindex="-1"></div>
      </details>
    </div>
  </section>`;
}
