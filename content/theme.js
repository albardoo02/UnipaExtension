// テーマ: <html> に kaspa-theme-〈名前〉 のクラスを付け、見た目は theme.css で変える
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

  const load = async () => {
    try {
      apply(await chrome.storage.sync.get(S.DEFAULTS));
    } catch (e) {
      apply({}); // 拡張を更新した直後など。元の見た目に戻す
    }
  };

  load();
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync' && (changes.theme || changes.themeColor)) load();
    });
  } catch (e) {
    // 拡張の API が使えないときは、読み込み時のテーマのまま
  }
})();
