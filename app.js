const statusLine = document.querySelector('#status');

function showReady() {
  if (navigator.serviceWorker.controller) {
    statusLine.textContent = 'Offline copy ready. An update may require reloading.';
  }
}

async function enableOffline() {
  if (!('serviceWorker' in navigator)) {
    statusLine.textContent = 'Offline access needs HTTPS or localhost and a compatible browser.';
    return;
  }
  navigator.serviceWorker.addEventListener('controllerchange', showReady);
  try {
    const registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    if (!navigator.serviceWorker.controller && registration.active) {
      statusLine.textContent = 'Reload once to start using the offline copy.';
    }
    showReady();
  } catch {
    statusLine.textContent = 'Offline setup could not start. The online page is still available.';
  }
}

enableOffline();
