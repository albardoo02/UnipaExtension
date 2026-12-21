const $ = (id) => document.getElementById(id);

globalThis.mountSettings({ root: $('settings'), status: $('status'), full: false });
globalThis.mountPause({ button: $('pause') });
$('open').addEventListener('click', () => chrome.runtime.openOptionsPage());
