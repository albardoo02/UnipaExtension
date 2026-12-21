// カスパのヘッダー右上(setting の左)に「拡張」ボタンを足し、押すと拡張の設定をその場のパネルで開く
// 一時停止中も出す(ここから再開できるように)
(() => {
  const K = globalThis.KASPA;
  if (!K || K.headerMenuLoaded) return;
  K.headerMenuLoaded = true;
  const S = globalThis.KASPA_SETTINGS;

  // 20px で表示するアイコン(パズルのピース)。色だけ変えて 2 枚作る
  const icon = (color) =>
    'data:image/svg+xml,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${color}"><path d="M20.5 11H19V7a2 2 0 0 0-2-2h-4V3.5a2.5 2.5 0 0 0-5 0V5H4a2 2 0 0 0-2 2v3.8h1.5a2.7 2.7 0 0 1 0 5.4H2V20a2 2 0 0 0 2 2h3.8v-1.5a2.7 2.7 0 0 1 5.4 0V22H17a2 2 0 0 0 2-2v-4h1.5a2.5 2.5 0 0 0 0-5z"/></svg>`
    );

  const el = (tag, props = {}, children = []) => {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...children.filter(Boolean));
    return e;
  };

  let paused = false;
  let panel = null;

  // ---------- 設定パネル ----------
  const optionsUrl = (embed) => chrome.runtime.getURL(`options.html${embed ? '?embed=1' : ''}`);
  const closePanel = () => {
    if (!panel) return;
    panel.remove();
    panel = null;
    document.querySelector('.kaspa-ext-btn')?.focus();
  };
  const openPanel = () => {
    if (panel) return closePanel();
    const close = el('button', { type: 'button', className: 'kaspa-ext-close', textContent: '×', title: '閉じる(Esc)' });
    close.addEventListener('click', closePanel);
    panel = el('div', { className: 'kaspa-ext-panel', role: 'dialog', ariaLabel: `${KASPA_SITE()}拡張の設定` }, [
      el('div', { className: 'kaspa-ext-head' }, [
        el('b', { textContent: `${KASPA_SITE()}拡張の設定` }),
        el('a', { href: optionsUrl(false), target: '_blank', rel: 'noopener', textContent: '新しいタブで開く' }),
        close
      ]),
      el('iframe', { src: optionsUrl(true), title: `${KASPA_SITE()}拡張の設定` })
    ]);
    document.body.append(panel);
    close.focus();
  };

  // Esc で閉じる(パネルの中で押したときは、設定ページから知らせが来る)
  document.addEventListener(
    'keydown',
    (e) => {
      if (panel && e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closePanel();
      }
    },
    true
  );
  window.addEventListener('message', (e) => {
    if (e.origin === new URL(chrome.runtime.getURL('')).origin && e.data && e.data.kaspa === 'closePanel') closePanel();
  });
  // パネルの外を押したら閉じる
  document.addEventListener('pointerdown', (e) => {
    if (panel && !panel.contains(e.target) && !e.target.closest('.kaspa-ext-btn')) closePanel();
  });

  // ---------- ヘッダーのボタン ----------
  // カスパのボタンと同じ作り(2 枚の面が回る)にして、カスパの CSS で見た目を揃える
  const face = (color, text) => el('span', {}, [el('img', { src: icon(color), alt: '' }), el('br'), text]);
  const button = () => {
    const label = paused ? '停止中' : '拡張';
    const a = el('a', {
      href: '#',
      className: `headerBtn kaspa-ext-btn${paused ? ' kaspa-ext-paused' : ''}`,
      role: 'button',
      title: paused ? `${KASPA_SITE()}拡張は一時停止中です。押すと設定を開きます` : `${KASPA_SITE()}拡張の設定を開く`
    }, [face('#fff', label), face(paused ? '#b3261e' : '#2b6cb0', label)]);
    a.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openPanel();
    });
    return el('li', { className: 'kaspa-ext-li' }, [a]);
  };

  const place = () => {
    const nav = document.querySelector('#headerForm > header > nav ul');
    if (!nav) return;
    const old = nav.querySelector('.kaspa-ext-li');
    const shownPaused = !!(old && old.querySelector('.kaspa-ext-paused'));
    if (old && shownPaused === paused) return;
    const li = button();
    if (old) {
      old.replaceWith(li);
      return;
    }
    // setting のすぐ左に置く(見つからなければ右上のボタンの先頭)
    const setting = nav.querySelector('a.headerBtn[onclick*="headerForm:setting"]');
    const at = setting ? setting.closest('li') : nav.querySelector('li');
    if (at) at.before(li);
    else nav.prepend(li);
  };

  const refresh = async () => {
    await S.siteReady;
    paused = await S.isPaused();
    place();
  };
  // 呼び名が変わったらボタンを作り直す(説明の文言に入っている)
  S.onSiteName(() => {
    const old = document.querySelector('#headerForm .kaspa-ext-li');
    if (old) old.remove();
    place();
  });
  refresh();
  // カスパがヘッダーを描き直したときに付け直す
  new MutationObserver(() => {
    if (!document.querySelector('#headerForm .kaspa-ext-li')) place();
  }).observe(document.body, { childList: true, subtree: true });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[S.PAUSE_KEY]) refresh();
  });
})();
