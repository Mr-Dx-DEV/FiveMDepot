/* global document, window */
// Shared entrance effects run in apps/site.js. Keep the local sample ephemeral.
(() => {
  const clear = document.querySelector('[data-clear-sample]');
  if (clear) {
    const fields = clear.closest('details').querySelectorAll('input,textarea,select');
    const empty = () => {
      for (const field of fields) {
        if(field.type==='checkbox') field.checked=false;
        else field.value='';
      }
    };
    clear.hidden = false;
    clear.addEventListener('click',()=>{empty();fields[0].focus()});
    window.addEventListener('pagehide',empty);
    window.addEventListener('pageshow',empty);
  }
  const meeting=document.querySelector('.kq-proposal');
  if(meeting){
    const zone=meeting.querySelector('[data-slot=zone]');
    const knownZones=new Set([...zone.options].map(option=>option.value));
    for(const name of Intl.supportedValuesOf?.('timeZone')||[]){
      if(!knownZones.has(name)){
        const option=document.createElement('option');
        option.textContent=name;zone.append(option);
      }
    }
    const clearMeeting=meeting.querySelector('[data-clear-meeting]');
    const reset=()=>{
      for(const field of meeting.querySelectorAll('input,textarea,select'))field.value=field.dataset.slot==='minutes'?'30':'';
    };
    clearMeeting.hidden=false;
    clearMeeting.onclick=()=>{reset();meeting.querySelector('input').focus()};
    window.addEventListener('pagehide',reset);
    window.addEventListener('pageshow',reset);
  }
  const panel=document.querySelector('.kq-submit');
  if(panel){
    const output=panel.querySelector('output');
    const selection=document.createElement('small');
    selection.dataset.selection='';
    const topic=panel.querySelector('[data-topic]');
    topic.parentElement.after(selection);
    const showTopic=()=>{
      selection.textContent=topic.value?topic.selectedOptions[0].textContent:'';
    };
    topic.addEventListener('change',showTopic);
    const reset=()=>{
      for(const field of panel.querySelectorAll('input,select,textarea')){
        if(field.type==='radio'||field.type==='checkbox')field.checked=false;
        else field.value='';
      }
      output.textContent='Choose 1 to 5 stars';
      showTopic();
      panel.querySelector('[role=status]').textContent='';
    };
    const button=panel.querySelector('[data-clear-review]');
    button.hidden=false;
    button.addEventListener('click',()=>{
      reset();
      panel.querySelector('select:enabled,input[type=radio]').focus();
    });
    panel.addEventListener('change',event=>{
      if(event.target.type==='radio')output.textContent=event.target.value+' out of 5 stars';
    });
    window.addEventListener('pagehide',reset);
    window.addEventListener('pageshow',reset);
  }
})();
