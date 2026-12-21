// ダウンロードの待ち受けと保存先の振り分け
//
// content script は、ダウンロードボタンを押す直前に kaspa:arm で「次に来るいちぽるからの
// ダウンロード」を予約し、押した後 kaspa:wait で開始を待つ。
// 予約に一致したダウンロードは「<保存フォルダ>/<授業名>/<元のファイル名>」に保存する。
// 別の資料が同じ名前を使っていれば、ファイル名の前に授業回(授業資料グループ)を付ける。

const KASPA_HOST = 'ichipol.g.hiroshima-cu.ac.jp';
importScripts('settings.js');
const DEFAULT_SETTINGS = { rootFolder: globalThis.KASPA_SETTINGS.DEFAULTS.rootFolder };

/** @type {{token:string, tabId:number|undefined, courseFolder:string, group:string, title:string, owner:string, result:any, waiter:Function|null, timer:any}[]} */
const armed = [];
let seq = 0;

// Windows / macOS で使えない文字を置き換え、長すぎる名前を切り詰める
function sanitize(name, maxLen = 80) {
  let s = String(name || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '');
  if (s.length > maxLen) s = s.slice(0, maxLen).trim();
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s)) s = `_${s}`;
  return s || '_';
}

// 拡張子を残したままファイル名を切り詰める
function sanitizeFileName(name) {
  const clean = sanitize(name, 200);
  const m = clean.match(/^(.*?)(\.[A-Za-z0-9]{1,8})?$/);
  const base = m[1].slice(0, 120 - (m[2] || '').length);
  return (base || '_') + (m[2] || '');
}

// 保存名の候補。前から順に、ほかの資料が使っていないものを選ぶ
function fileNameCandidates(entry, fileName) {
  const prefixes = [entry.group || entry.title, [entry.group, entry.title].filter(Boolean).join('_')];
  return [
    fileName,
    ...prefixes.filter(Boolean).map((p) => `${sanitize(p, 60)}_${fileName}`)
  ];
}

// どの資料がどの保存名を使ったかを覚えておき、後日の別のダウンロードとも名前を取り合わないようにする。
// 同じ資料を取り直したときは同じ名前になり、Chrome が (1) などを付ける。
async function choosePath(entry, dir, fileName) {
  const paths = fileNameCandidates(entry, fileName).map((n) => `${dir}/${n}`);
  const keyOf = (p) => `owner:${p.normalize('NFC').toLowerCase()}`; // Windows は大文字小文字を区別しない
  const owners = await chrome.storage.local.get(paths.map(keyOf));
  const free = (p) => {
    const owner = owners[keyOf(p)];
    return owner === undefined || owner === entry.owner;
  };
  const path = paths.find(free) || paths[paths.length - 1];
  if (free(path)) await chrome.storage.local.set({ [keyOf(path)]: entry.owner });
  return path;
}

function isKaspaDownload(item) {
  try {
    const u = new URL(item.finalUrl || item.url);
    return u.hostname === KASPA_HOST;
  } catch (e) {
    return false;
  }
}

function removeEntry(entry) {
  const i = armed.indexOf(entry);
  if (i >= 0) armed.splice(i, 1);
  if (entry.timer) clearTimeout(entry.timer);
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.type !== 'string' || !msg.type.startsWith('kaspa:')) return false;

  if (msg.type === 'kaspa:arm') {
    const entry = {
      token: `t${Date.now()}_${++seq}`,
      tabId: sender.tab && sender.tab.id,
      courseFolder: msg.courseFolder,
      group: msg.group,
      title: msg.title,
      owner: msg.owner,
      result: null,
      waiter: null,
      timer: null
    };
    armed.push(entry);
    // 待ち受けが放置された場合の掃除
    entry.timer = setTimeout(() => {
      if (entry.waiter) entry.waiter({ ok: false, reason: 'timeout' });
      removeEntry(entry);
    }, 120000);
    sendResponse({ token: entry.token });
    return false;
  }

  if (msg.type === 'kaspa:wait') {
    const entry = armed.find((e) => e.token === msg.token);
    if (!entry) {
      sendResponse({ ok: false, reason: 'unknown token' });
      return false;
    }
    if (entry.result) {
      sendResponse(entry.result);
      removeEntry(entry);
      return false;
    }
    entry.waiter = sendResponse;
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => {
      sendResponse({ ok: false, reason: 'timeout' });
      removeEntry(entry);
    }, msg.timeoutMs || 45000);
    return true; // 非同期で応答する
  }

  // 始まったダウンロードの状態('in_progress' | 'interrupted' | 'complete')
  if (msg.type === 'kaspa:state') {
    chrome.downloads.search({ id: msg.downloadId }).then(
      ([d]) =>
        sendResponse(
          d
            ? { state: d.state, error: d.error, needsUser: !['safe', 'accepted'].includes(d.danger) }
            : { state: 'complete' } // 履歴から消された場合は終わったものとみなす
        ),
      () => sendResponse({ state: 'complete' })
    );
    return true;
  }

  if (msg.type === 'kaspa:disarm') {
    const tabId = sender.tab && sender.tab.id;
    for (const e of armed.slice()) {
      if (e.tabId === tabId) {
        if (e.waiter) e.waiter({ ok: false, reason: 'disarmed' });
        removeEntry(e);
      }
    }
    sendResponse({ ok: true });
    return false;
  }

  return false;
});

chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  if (!isKaspaDownload(item)) {
    suggest();
    return;
  }
  const entry = armed.find((e) => !e.result);
  if (!entry) {
    suggest(); // 一括ダウンロード以外(手動ダウンロード)はそのまま
    return;
  }
  chrome.storage.sync
    .get(DEFAULT_SETTINGS)
    .then((settings) => {
      const original = (item.filename || 'download').split(/[\\/]/).pop();
      const dir = [
        sanitize(settings.rootFolder || DEFAULT_SETTINGS.rootFolder),
        sanitize(entry.courseFolder)
      ].join('/');
      const fileName = sanitizeFileName(original);
      // 記録を読み書きできなくても、保存自体は続ける
      return choosePath(entry, dir, fileName).catch(() => `${dir}/${fileName}`);
    })
    .then((path) => {
      suggest({ filename: path, conflictAction: 'uniquify' });
      entry.result = { ok: true, downloadId: item.id, filename: path };
      if (entry.waiter) {
        entry.waiter(entry.result);
        removeEntry(entry);
      }
    })
    .catch(() => suggest());
  return true; // suggest を非同期で呼ぶ
});
