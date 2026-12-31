// Add channels only after destination, consent and delivery checks.
// No meeting provider, direct number, messaging account or form action.
export const timeFields=`<fieldset class="kq-time">
  <legend>Proposed time</legend>
  <div><label>Date<input type="date" data-slot="date" required autocomplete="off"></label>
  <label>Local time<input type="time" data-slot="time" required autocomplete="off"></label></div>
  <label>Time zone<select data-slot="zone" required autocomplete="off">
    <option value="">Choose a time zone</option><option>UTC</option>
    <option>Asia/Dhaka</option><option>America/New_York</option><option>Europe/London</option>
  </select></label>
  <label>Duration<select data-slot="minutes" autocomplete="off">
    <option value="15">15 minutes</option><option value="30" selected>30 minutes</option><option value="60">60 minutes</option>
  </select></label>
</fieldset>`;
export const contact = `<section class="wrap kq-contact">
  <a href="/agency/">← Kwelq</a>
  <h1>Agency support</h1>
  <p>Get help with existing work or describe a new project. New enquiries and meeting bookings are closed.</p>
  <div class="kq-enquiry"><div><small>Local draft only</small><h2>What do you need help with?</h2>
    <p>Describe any goal or problem, from finding a developer or SEO marketer to improving a slow website. You can also ask for help finishing a website or application you started with AI.</p></div>
    <a class="button" href="/agency/quote">Prepare an enquiry ↗</a></div>

  <div class="kq-contact-grid">
    <section id="meeting" tabindex="-1"><small>Booking unavailable</small>
      <h2>Plan a call</h2>
      <p>Note the decision you want to make, who needs to join and your time zone. No call or calendar invitation will be scheduled here.</p>
      <details class="kq-proposal"><summary>Preview a meeting request</summary>
        <p>Use fictional details only. Proposals need owner approval. No availability is shown.</p>
        ${timeFields}
        <label>Preferred name<input autocomplete="off" maxlength="70" placeholder="Sample name"></label>
        <label>Reply email<input type="email" autocomplete="off" maxlength="160" placeholder="name@example.com"></label>
        <label>Discussion topic<textarea autocomplete="off" maxlength="1200" rows="3"></textarea></label>
        <button disabled type="button">Booking closed</button>
        <button hidden type="button" data-clear-meeting>Clear sample</button>
      </details>
      <a href="/agency/quote">Prepare a brief ↗</a></section>
    <section><small>New messages closed</small><h2>Project support</h2>
      <p>Reply in your existing project thread. Include the step you tried, what you expected and what happened. Leave out credentials, private links and payment details.</p>
      <a href="/support/agency">Shared help centre ↗</a></section>
  </div>
</section>`;
