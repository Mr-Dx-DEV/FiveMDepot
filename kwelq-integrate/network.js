/* global document,window,navigator */
(()=>{
 const message=document.createElement('div');
 message.setAttribute('role','status');message.className='network-state';
 function update(){
  if(navigator.onLine){message.remove();return}
  message.textContent='Offline. Keep this page open and reconnect before searching or saving changes.';
  document.body.append(message);
 }
 window.addEventListener('offline',update);
 window.addEventListener('online',update);
 update();
})();