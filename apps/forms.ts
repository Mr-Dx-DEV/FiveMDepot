import { escapeHtml as esc } from '../worker/src/domain/sanitize';

export function draft(label:string, topics:string[]) {
  // No field names, network destination, persistence or submission control.
  return `<form class="draft" autocomplete="off">
    <h2>${label}</h2><p>Local draft only. Nothing is sent or saved. Use sample details and leave out private information, credentials and order numbers.</p>
    <label>Topic<select required><option value="">Choose a topic</option>${topics.map(t=>'<option>'+esc(t)+'</option>').join('')}</select></label>
    <label>Sample reply email (optional)<input type="email" maxlength="160" placeholder="name@example.com"></label>
    <label>Details<textarea required minlength="20" maxlength="1200" rows="5" placeholder="What should happen? What is unfinished or going wrong? Use sample text only, 20 to 1,200 characters."></textarea></label>
    <label hidden>Leave blank<input tabindex="-1" aria-hidden="true"></label>
    <button type="button" disabled>Check draft</button> <button type="reset">Clear</button>
    <output id="draft-feedback" aria-live="polite"></output></form>`;
}
