try {
  if (window.opener) {
    window.opener.postMessage('digilocker-done', window.location.origin);
  }
} catch {
  // Ignore opener messaging failures across restricted windows
}
setTimeout(function () {
  try {
    window.close();
  } catch {
    // Ignore close block when window was not script-opened
  }
}, 800);
