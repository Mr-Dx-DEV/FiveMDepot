// Shared option vocabulary. No public application endpoint or file handler.
export const tracks={
  agency:['Web applications','Automation','Infrastructure','Other agency work'],
  store:['FiveM scripting','Game interfaces','Server tooling','Other game development']
};
export const availability=['Under 10 hours','10–20 hours','Over 20 hours','Varies by project'];
function choices(field,label,items){
  return `<label>${label}<select data-field="${field}" required autocomplete="off"><option value="">Choose one</option>
    ${items.map(value=>`<option>${value}</option>`).join('')}</select></label>`;
}
export function developers(site) {
  const agency=site==='agency';
  const scope=agency?'Kwelq Agency':'Kwelq Store · N3X gaming';
  const examples=agency?'Web apps, automation, infrastructure':'Lua, NUI, game server tooling';
  return `<section class="wrap kq-developers" id="developers" tabindex="-1">
    <div><span class="overline">${scope}</span><h2>Developer applications</h2>
    <p>${agency?'Show how you turn a client brief into a working tool. Describe your role and the outcome.':'Share how you build for players and server teams. Describe a game mechanic, interface or integration.'}</p>
    <p class="kq-closed">Applications are closed. Preview with fictional details only.</p></div>
    <div>
      <details class="kq-application"><summary>Preview application <span>Closed</span></summary>
        <p data-privacy>Nothing is sent or stored by Kwelq. This preview is for ${scope} developers only. It is not a seller registration.</p>
        <fieldset>
          <legend>01 &nbsp; About you</legend>
          <div class="kq-fields">
          <label>Preferred name<input data-field="name" required autocomplete="off" maxlength="70" placeholder="Sample name"></label>
          <label>Reply email<input data-field="email" required type="email" autocomplete="off" maxlength="160" placeholder="name@example.com"></label>
          ${choices('specialization','Preferred specialization',tracks[site])}
          ${choices('availability','Weekly availability',availability)}
          </div>
          <label>Personal introduction<textarea data-field="introduction" required rows="2" maxlength="600" autocomplete="off" placeholder="What would you like to build with this team?"></textarea></label>
        </fieldset>
        <fieldset>
          <legend>02 &nbsp; Your work</legend>
          <label>Professional skills<input data-field="skills" required autocomplete="off" maxlength="240" placeholder="${examples}"></label>
          <label>Experience<textarea data-field="experience" required rows="3" maxlength="800" autocomplete="off" placeholder="Describe a sample project, your role and the tools you used."></textarea></label>
          <div class="kq-fields">
          <label>Portfolio (optional)<input data-field="portfolio" type="url" autocomplete="off" maxlength="500" placeholder="https://"></label>
          <label>GitHub (optional)<input data-field="github" type="url" autocomplete="off" maxlength="500" placeholder="https://"></label>
          </div>
        </fieldset>
        <fieldset>
          <legend>03 &nbsp; Private review</legend>
          <label>CV link (optional)<input data-field="cv" type="url" autocomplete="off" maxlength="500" placeholder="https://"></label>
          <label>Or a CV document (optional, unavailable)<input type="file" accept=".pdf,application/pdf" disabled></label>
          <p data-policy>Uploads are closed. Links are never opened automatically. Only the owner would review your application and decide on roster membership.</p>
          <label class="kq-check"><input data-field="rosterConsent" type="checkbox" autocomplete="off" required>I understand the privacy terms and agree to private review and roster inclusion if accepted.</label>
        </fieldset>
        <button type="button" disabled>Submit application</button>
        <button type="button" data-clear-sample hidden>Clear sample</button>
      </details>
      <details><summary>How projects would be assigned</summary>
        <p>The owner would review each application and decide who joins a private roster for possible future work. Acceptance would not guarantee a project.</p>
        <p>The owner would review the client brief separately, enter the price and currency, then choose whether to assign the project. No storage, assignments, payments or sharing are active.</p>
      </details>
    </div></section>`;
}
