// Historical copy retained for review only. This FiveM script is not agency work.
import { article,buttons,link,url,type Pages } from '../ui';
import { switcher } from '../ui';
const shots='https://github.com/Mr-Dx-DEV/Employment-LB-Phone/blob/v1.2.0/docs/images/';
const scenes=[
  ['Jobs','Switch jobs in LB Phone. Secondary jobs on QBCore use snipe-multijob.','job-sheet','Job details'],
  ['Duty','Players clock in and check duty status from the phone interface.','dashboard','Duty dashboard'],
  ['Payslips','The first paycheck starts the countdown to the next payment. Players can filter past payments by status and date.','history','Paycheck history']
] as const;
export const chapters = `<div class="chapters" data-switch="0">
  <span class="overline">Inside the app / v1.2.0</span>
  ${switcher('Explore the app',scenes.map(s=>s[0]))}
  <div aria-live="polite">${scenes.map(([,detail,image,name])=>'<div data-panel><p>'+esc(detail)+'</p>'+link(shots+image+'.png',name+' on GitHub ↗')+'</div>').join('')}</div></div>`;
export const projectCover = '<img class="project-cover" src="/employment.webp" width="960" height="540" loading="lazy" alt="Illustration of a mobile work app against a city skyline">';
export function spotlight(){
  return `<div class="project"><a class="spotlight" href="/portfolio/employment">${projectCover}<div>
    <span class="overline">FiveM / Open source</span><span class="project-name">Employment for LB Phone</span>
    <p>How a phone app brings shifts, job changes and payslips together for roleplay servers.</p>
    <strong>Read the case study ↗</strong></div></a><details><summary>Project notes</summary><p>FiveM · LB Phone · v1.2.0 · MIT</p><p>Tested by the project with qb-core 1.3.0 and LB Phone 2.8.1. QBox runtime verification is pending.</p></details></div>`;
}
export const work:Pages={
  '/portfolio/employment':article('Employment for LB Phone','A FiveM phone app for job switching, clocking in and reviewing payslips.',
    '<div class="study">'+projectCover+chapters+'</div>'+'<h2>Managing a shift</h2><p>Players need to manage shifts and check when their next paycheck is due without leaving the phone interface.</p><h2>Connecting to LB Phone</h2><p>The app brings job switching, duty status and payslips into LB Phone. Its countdown starts after the first paycheck. On QBCore, secondary jobs use snipe-multijob.</p><h2>Tested versions</h2><p>Mr-Dx-DEV published v1.2.0 under MIT. The release reports testing with qb-core 1.3.0 and LB Phone 2.8.1. QBox runtime compatibility remains unconfirmed.</p>'+
    buttons(link(url('store','/resources/employment-lb-phone'),'View resource ↗','button'),link('https://github.com/Mr-Dx-DEV/Employment-LB-Phone/releases/tag/v1.2.0','Release on GitHub ↗')),'phone')
};
