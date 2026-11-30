const DEFAULTS = { backReplace: true, escBack: true, enterKey: true, homeBoard: true, listEnhance: true, attendance: true, bulletin: true, rootFolder: 'カスパ' };
const TOGGLES = Object.keys(DEFAULTS).filter((k) => typeof DEFAULTS[k] === 'boolean');
const $ = (id) => document.getElementById(id);

function flash() {
  $('saved').textContent = '保存しました';
  setTimeout(() => ($('saved').textContent = ''), 1200);
}

chrome.storage.sync.get(DEFAULTS).then((s) => {
  for (const id of TOGGLES) $(id).checked = !!s[id];
  $('rootFolder').value = s.rootFolder;
});

for (const id of TOGGLES) {
  $(id).addEventListener('change', (e) => {
    chrome.storage.sync.set({ [id]: e.target.checked }).then(flash);
  });
}

$('rootFolder').addEventListener('change', (e) => {
  const v = e.target.value.trim() || DEFAULTS.rootFolder;
  e.target.value = v;
  chrome.storage.sync.set({ rootFolder: v }).then(flash);
});
