import {escapeHtml as esc} from '../../worker/src/domain/sanitize';
import {draft} from '../forms';

const guidance:Record<string,string>={
  web:'Which task should a visitor complete? Describe the screens and how the task should work on a phone.',
  ai:'Give a sample question, the incorrect answer and the result you expected.',
  automation:'What starts the workflow? List the tools involved and what should happen if it runs twice.',
  cloud:'Describe the current setup, the change you need and how you would check recovery.',
  games:'Name the framework and describe the player action, the issue and the expected result.',
  consulting:'Which decision or issue needs a second look? Include the options and constraints.',
  finish:'What works so far? Describe one unfinished feature and how you would test it.'
};

export function enquiry(services:Record<string,string>){
  const topics=[...Object.values(services),'Developer request','SEO or marketing enquiry','Website performance','Existing project support','Other need or problem'];
  const guides=Object.entries(services).map(([slug,title])=>{
    const hint=guidance[slug];
    if(!hint)throw Error('Missing service brief guidance');
    return `<p id="brief-${esc(slug)}" tabindex="-1"><strong>${esc(title)}</strong>${esc(hint)}</p>`;
  }).join('');
  return `<section class="kq-intake" data-intake="closed" aria-labelledby="intake-title">
  <span class="overline">Agency · Project desk</span><h2 id="intake-title">Tell us what you need</h2>
  <p data-availability>Enquiries are closed. Preview the questions below or use the optional draft checker. Please leave out personal information.</p>
  <a class="draft-jump" href="#draft-check">Go to the local draft checker ↓</a>
  <form autocomplete="off" novalidate>
    <fieldset disabled><legend>Contact details</legend>
      <div class="intake-grid">
      <div><label>Full name<input name="name" required minlength="2" maxlength="100"></label></div>
      <div><label>Email address<input name="email" type="email" required maxlength="160"></label></div>
      <label>Company (optional)<input name="company" maxlength="120"></label>
      <label>Service (optional)<select name="category"><option value="">Open request</option>
      ${topics.map(t=>'<option>'+esc(t)+'</option>').join('')}</select></label></div>
    </fieldset>
    <fieldset disabled><legend>Project details</legend>
      <label>What would you like help with?
      <span>Describe any need, problem or unfinished project in 20–4,000 characters. Leave out passwords, personal records and confidential code.</span>
      <textarea name="description" required minlength="20" maxlength="4000" rows="6"></textarea></label>
      <div class="intake-grid">
      <label>Budget range (optional)<input name="budget" maxlength="100" placeholder="Amount and currency"></label>
      <label>Preferred timeline (optional)<input name="timeline" maxlength="140" placeholder="Dates or flexibility"></label></div>
      <label>Reference links (optional)<span>Up to three public HTTPS links, one per line. No private links, query strings or access codes.</span>
      <textarea name="links" rows="2" maxlength="1502"></textarea></label>
      <label hidden>Leave empty<input name="website" tabindex="-1"></label>
      <label class="acknowledge"><input type="checkbox" name="privacy" required>
      <span>I understand Kwelq will store these details to review and reply to my enquiry. This does not place an order or authorize work.</span></label>
      <button class="button" type="submit">Submit enquiry</button>
    </fieldset>
    <output tabindex="-1" role="status" aria-live="polite"></output>
  </form></section>
  <section class="intake-draft" id="draft-check" tabindex="-1"><h2>Try the draft checker</h2>
  <p>This separate checker only validates a sample description on this device. It does not submit an enquiry.</p>
  <div class="brief-guides" aria-live="polite">${guides}</div>
  ${draft('Sample project brief',topics)}</section>`;
}
