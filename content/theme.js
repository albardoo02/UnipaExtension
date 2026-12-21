// テーマ・フォント・ヘッダー画像: <html> に kaspa-theme-〈名前〉 / kaspa-font / kaspa-header-image のクラスを付け、
// 見た目は theme.css で変える
// 画面が出る前(document_start)に動かし、設定を変えたらその場で切り替える
(() => {
  const S = globalThis.KASPA_SETTINGS; // settings.js
  if (!S || globalThis.KASPA_THEME_LOADED) return;
  globalThis.KASPA_THEME_LOADED = true;

  // 色替えテーマの差し色
  const PRESETS = { sakura: '#c94f7c', matcha: '#4d7a36', deepsea: '#1d4e89', sunset: '#d0592a' };
  const THEMES = S.FIELDS.find((f) => f.key === 'theme').options.map(([value]) => value);
  const root = document.documentElement;

  // 差し色の上に載せる文字の色(明るい色なら黒、暗い色なら白)
  const textOn = (hex) => {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (!m) return '#fff';
    const lin = (c) => {
      const v = parseInt(c, 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const l = 0.2126 * lin(m[1]) + 0.7152 * lin(m[2]) + 0.0722 * lin(m[3]);
    return l > 0.4 ? '#1f2d3d' : '#fff';
  };

  const apply = (values) => {
    const theme = THEMES.includes(values.theme) ? values.theme : 'none';
    for (const t of THEMES) root.classList.toggle(`kaspa-theme-${t}`, t === theme && t !== 'none');
    const color = theme === 'custom' ? values.themeColor : PRESETS[theme];
    const valid = typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color);
    root.classList.toggle('kaspa-theme-accent', valid);
    if (valid) {
      root.style.setProperty('--kaspa-accent', color);
      const text = textOn(color);
      root.style.setProperty('--kaspa-accent-text', text);
      // 白地のリンクに使う濃い色。明るい差し色はそのままだと読めないので、より暗くする
      root.style.setProperty('--kaspa-accent-ink', `color-mix(in srgb, ${color} ${text === '#fff' ? 80 : 45}%, #000)`);
    } else {
      root.style.removeProperty('--kaspa-accent');
      root.style.removeProperty('--kaspa-accent-text');
      root.style.removeProperty('--kaspa-accent-ink');
    }
  };

  // フォント: 設定ページで PC のフォント一覧から選んだ名前
  const GENERIC = ['sans-serif', 'serif', 'monospace'];
  const applyFont = (name) => {
    const on = typeof name === 'string' && name !== '';
    root.classList.toggle('kaspa-font', on);
    if (on) {
      root.style.setProperty('--kaspa-font', GENERIC.includes(name) ? name : `"${name.replace(/["\\]/g, '')}", sans-serif`);
    } else {
      root.style.removeProperty('--kaspa-font');
    }
  };

  const load = async () => {
    try {
      // 一時停止中は元のカスパの見た目にする
      const values = (await S.isPaused()) ? S.PAUSED : await chrome.storage.sync.get(S.DEFAULTS);
      apply(values);
      applyFont(values.font);
      applyHeight(values.headerHeight);
    } catch (e) {
      // 拡張を更新した直後など。元の見た目に戻す
      apply({});
      applyFont('');
      applyHeight(60);
    }
  };

  // ヘッダー画像: 設定ページで切り抜いた画像(chrome.storage.local。大きいので sync には置かない)
  const applyHeader = (url) => {
    const on = typeof url === 'string' && url.startsWith('data:image/');
    root.classList.toggle('kaspa-header-image', on);
    if (on) root.style.setProperty('--kaspa-header-image', `url("${url}")`);
    else root.style.removeProperty('--kaspa-header-image');
  };
  const loadHeader = async () => {
    try {
      applyHeader((await S.isPaused()) ? null : (await chrome.storage.local.get('headerImage')).headerImage);
    } catch (e) {
      applyHeader(null);
    }
  };

  // ヘッダーの高さ(元は 60px)。中の部品は縦の真ん中に寄せ、下の固定表示もずらす(theme.css)
  const applyHeight = (h) => {
    const height = Math.min(Math.max(Number(h) || 60, 60), 200);
    const tall = height > 60;
    root.classList.toggle('kaspa-header-tall', tall);
    if (tall) {
      root.style.setProperty('--kaspa-header-h', `${height}px`);
      root.style.setProperty('--kaspa-header-extra', `${height - 60}px`);
      root.style.setProperty('--kaspa-header-shift', `${(height - 60) / 2}px`);
    } else {
      for (const k of ['--kaspa-header-h', '--kaspa-header-extra', '--kaspa-header-shift']) root.style.removeProperty(k);
    }
  };

  load();
  loadHeader();
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync' && (changes.theme || changes.themeColor || changes.font || changes.headerHeight)) load();
      if (area === 'local' && changes[S.PAUSE_KEY]) {
        load();
        loadHeader();
      } else if (area === 'local' && changes.headerImage) {
        loadHeader();
      }
    });
  } catch (e) {
    // 拡張の API が使えないときは、読み込み時のテーマのまま
  }
})();
