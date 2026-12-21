// 設定項目の定義(対象サイトの画面・background・ポップアップ・設定ページで共通に使う)
// 項目を増やすときはここに足せば、設定ページに自動で並ぶ
(() => {
  if (globalThis.KASPA_SETTINGS) return;

  // parent: その機能がオンのときだけ意味を持つ / popup: ポップアップにも出す / off: 既定でオフ
  const GROUPS = [
    {
      title: '操作',
      items: [
        {
          key: 'backReplace',
          label: 'ブラウザの「戻る」で戻る',
          note: 'ブラウザの戻るを、{site}の画面内の戻る操作に置き換えます。',
          popup: true
        },
        { key: 'escBack', label: 'Esc キーで戻る', note: '開いているダイアログを閉じる操作にも使えます。', popup: true },
        {
          key: 'enterKey',
          label: 'Enter キーでボタンを押す',
          note: '検索や授業メモの登録、メッセージの OK を Enter で押せます。提出・確定などは入力欄から押しません。',
          popup: true
        }
      ]
    },
    {
      title: '授業資料',
      items: [
        { key: 'bulkDownload', label: '一括ダウンロード', note: '授業資料一覧にダウンロード用のボタンを追加します。', popup: true },
        {
          key: 'rowSelect',
          parent: 'bulkDownload',
          label: '資料を選んでダウンロード',
          note: '各資料の横にチェックボックスを付けます。'
        },
        {
          key: 'confirmDownload',
          parent: 'bulkDownload',
          label: 'ダウンロード前に確認する',
          note: '保存先や注意を確認してから始めます。確認で「次回から表示しない」を選ぶとオフになります。1ページに収まらないなど、ダウンロードされない資料があるときは、オフでも確認します。'
        }
      ]
    },
    {
      title: 'ホーム',
      items: [
        { key: 'homeBoard', label: '締切・お知らせ・時間割のボード', note: 'ホームの上部に表示します。', popup: true },
        { key: 'boardDeadlines', parent: 'homeBoard', label: '締切を表示', note: 'ホームに出ている期限を、近い順に並べます。' },
        {
          key: 'boardNotices',
          parent: 'homeBoard',
          label: 'お知らせを表示',
          note: 'ホームの「重要」の掲示と、インフォメーションの件数を表示します。'
        },
        { key: 'boardTimetable', parent: 'homeBoard', label: '時間割を表示', note: '週の時間割に、教室や出席率を表示します。' },
        {
          key: 'courseColors',
          parent: 'boardTimetable',
          label: '授業を色分け',
          note: '時間割の授業に、授業ごとの色を付けます。'
        },
        {
          key: 'termSplit',
          parent: 'boardTimetable',
          label: 'ターム別に分ける',
          note: '今のタームの授業だけを表示します。学期ごとに一度、学生時間割表を開くと使えます。'
        }
      ]
    },
    {
      title: '不要な欄を隠す',
      items: [
        {
          key: 'hideSupport',
          off: true,
          label: 'ホームの元の「重要・期限あり」欄',
          note: 'ボードを開いて締切とお知らせの両方を表示しているときだけ隠します。読み取れない項目があれば隠しません。'
        },
        { key: 'hideLoginInfo', off: true, label: 'ログイン者名と前回ログイン日時', note: '画面上部の表示を隠します。' },
        { key: 'hideFooter', off: true, label: 'フッター', note: '画面下部のサイトマップや著作権表示を隠します。' }
      ]
    },
    {
      title: '授業の画面',
      items: [
        { key: 'listEnhance', label: '課題・テスト一覧の締切表示', note: '名前の下に、残り日数・未提出・状態を表示します。', popup: true },
        { key: 'attendance', label: '出席の集計', note: '出欠状況確認に、欠席数や「あと休める回数」の目安を表示します。', popup: true },
        { key: 'bulletin', label: '掲示板の絞り込み', note: '件名・差出人、未読、重要で絞り込めます。', popup: true }
      ]
    },
    {
      title: 'カレンダー',
      items: [
        {
          key: 'icsExport',
          label: 'カレンダー書き出し(.ics)',
          note: '締切や授業日を保存するボタンを、ホーム・課題・テスト・出欠の画面に表示します。',
          popup: true
        }
      ]
    },
    {
      title: 'テーマ・フォント',
      items: [],
      // チェックボックス以外の項目。type: select / color / font(PC のフォント一覧から選ぶ)
      fields: [
        {
          key: 'theme',
          type: 'select',
          label: 'テーマ',
          note: '{site}の見た目を変えます。開いている{site}のページにもすぐ反映されます。',
          popup: true,
          default: 'none',
          options: [
            ['none', 'そのまま'],
            ['dark', 'ダークモード'],
            ['sakura', '色替え: 桜'],
            ['matcha', '色替え: 抹茶'],
            ['deepsea', '色替え: 深海'],
            ['sunset', '色替え: 夕焼け'],
            ['custom', '色替え: 好きな色'],
            ['retro', 'ネタ: レトロパソコン'],
            ['notebook', 'ネタ: 手書きノート'],
            ['gaming', 'ネタ: ゲーミング']
          ]
        },
        {
          key: 'themeColor',
          type: 'color',
          label: '好きな色',
          note: 'テーマが「色替え: 好きな色」のときに、見出しやボタンに使う色です。',
          default: '#7b4bb7',
          when: { theme: 'custom' }
        },
        {
          key: 'headerHeight',
          type: 'range',
          label: 'ヘッダーの高さ',
          note: '画面上部のヘッダーを高くして、画像を大きく見せます。元の{site}は 60px です。',
          default: 60,
          min: 60,
          max: 200,
          step: 10,
          unit: 'px'
        },
        {
          key: 'font',
          type: 'font',
          label: 'フォント',
          note: '{site}の文字のフォントを、この PC に入っているものから選べます。レトロパソコンや手書きノートのテーマより優先します。',
          default: ''
        }
      ]
    },
    {
      title: 'おふざけ(なくてもいい機能)',
      items: [
        {
          key: 'funMode',
          off: true,
          label: 'おふざけ機能を使う',
          note: '役に立たない機能をまとめてオンにします。下の項目で一つずつ切り替えられます。',
          popup: true
        },
        { key: 'funLateNight', parent: 'funMode', label: '深夜に「もう寝ろ」', note: '0〜5時に{site}を開くと、寝るよう言われます。' },
        {
          key: 'funFire',
          parent: 'funMode',
          label: '締切が燃える',
          note: '今日までの締切に炎が付き、期限切れには手を合わせます。ボードと課題・テスト一覧の締切表示が対象です。'
        },
        { key: 'funConfetti', parent: 'funMode', label: '提出で紙吹雪', note: '提出・回答が完了したというメッセージが出ると、紙吹雪が舞います。' },
        { key: 'funScream', parent: 'funMode', label: '単位の悲鳴', note: '出席の集計で「あと休める回数」が残りわずかな授業の単位が叫びます。' },
        { key: 'funGreeting', parent: 'funMode', label: '時間帯のあいさつ', note: '画面上部の「前回ログイン」の所に、時間と曜日に合わせた一言を出します。' },
        { key: 'funQuote', parent: 'funMode', label: '今日の格言', note: '画面上部の「前回ログイン」の所に、大学生向けのありがたくない格言を一日一つ出します。' },
        { key: 'funMascot', parent: 'funMode', label: '歩くマスコット', note: '画面の下をひよこが歩きます。押すと何か言います。' },
        { key: 'funKonami', parent: 'funMode', label: '隠しコマンド', note: '↑↑↓↓←→←→BA と押すと、何かが起きます。' }
      ]
    }
  ];

  const ITEMS = GROUPS.flatMap((g) => g.items);
  const FIELDS = GROUPS.flatMap((g) => g.fields || []);
  // off を付けたもの以外は既定でオン
  const DEFAULTS = {
    ...Object.fromEntries(ITEMS.map((i) => [i.key, !i.off])),
    ...Object.fromEntries(FIELDS.map((f) => [f.key, f.default])),
    rootFolder: '' // ダウンロード先(既定のダウンロードフォルダ配下)。空ならサイトの呼び名
  };

  // 親の機能がオフなら、その下の項目もオフとして扱う
  const resolve = (raw) => {
    const values = { ...DEFAULTS, ...raw };
    const out = { ...values };
    for (const item of ITEMS) {
      for (let i = item; i; i = ITEMS.find((x) => x.key === i.parent)) {
        if (!values[i.key]) out[item.key] = false;
      }
    }
    return out;
  };

  // 一時停止: 設定は残したまま、拡張のすべての機能と見た目を止める(この PC だけ。chrome.storage.local)
  const PAUSE_KEY = 'kaspaPaused';
  const PAUSED = {
    ...DEFAULTS,
    ...Object.fromEntries(ITEMS.map((i) => [i.key, false])),
    ...Object.fromEntries(FIELDS.map((f) => [f.key, f.default]))
  };
  const isPaused = async () => {
    try {
      return !!(await chrome.storage.local.get(PAUSE_KEY))[PAUSE_KEY];
    } catch (e) {
      return false;
    }
  };
  const setPaused = (on) => chrome.storage.local.set({ [PAUSE_KEY]: !!on });


  // ---------- 対象のサイト ----------
  // 拡張を動かす UNIVERSAL PASSPORT RX の URL と、画面の文言で使う呼び名。
  // 呼び名はここで一元管理し、文言では {site}(settings.js の中)か KASPA_SITE() で参照する。
  const SITE_DEFAULTS = {
    siteUrl: 'https://ichipol.g.hiroshima-cu.ac.jp/uprx/',
    siteName: 'カスパ'
  };

  // 入力された URL から、スクリプトを動かす範囲と必要な権限を求める。
  // 画面の URL を貼られても動くよう、/uprx/ があればそこまでを対象にする
  const parseSite = (input) => {
    let u;
    try {
      u = new URL(String(input || '').trim());
    } catch (e) {
      return null;
    }
    if (u.protocol !== 'https:' || !u.hostname) return null;
    const i = u.pathname.indexOf('/uprx/');
    const dir = i >= 0 ? u.pathname.slice(0, i + 6) : u.pathname.replace(/[^/]*$/, '');
    return {
      url: `https://${u.hostname}${dir}`,
      host: u.hostname,
      origin: `https://${u.hostname}/*`, // 権限
      match: `https://${u.hostname}${dir}*` // スクリプトを動かす範囲
    };
  };

  let siteName = SITE_DEFAULTS.siteName;
  const nameListeners = [];
  const applyName = (v) => {
    const name = String(v || '').trim() || SITE_DEFAULTS.siteName;
    if (name === siteName) return;
    siteName = name;
    for (const fn of nameListeners) fn(name);
  };
  const site = () => siteName;
  const fill = (text) => String(text || '').replaceAll('{site}', siteName);
  const onSiteName = (fn) => nameListeners.push(fn);
  const siteReady = chrome.storage.sync
    .get(SITE_DEFAULTS)
    .then((v) => applyName(v.siteName))
    .catch(() => {});
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes.siteName) applyName(changes.siteName.newValue);
  });
  globalThis.KASPA_SITE = site;
  // 拡張のページ(設定・ポップアップ)の見出しとタイトルに呼び名を入れる
  const showSiteName = (title) => {
    for (const node of document.querySelectorAll('.site-name')) node.textContent = siteName;
    if (title) document.title = title;
  };

  globalThis.KASPA_SETTINGS = { GROUPS, ITEMS, FIELDS, DEFAULTS, resolve, PAUSE_KEY, PAUSED, isPaused, setPaused,
    SITE_DEFAULTS, parseSite, site, fill, onSiteName, siteReady, showSiteName };
})();
