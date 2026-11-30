const $ = (id) => document.getElementById(id);

globalThis.mountSettings({ root: $('settings'), status: $('status'), full: false });
$('open').addEventListener('click', () => chrome.runtime.openOptionsPage());
