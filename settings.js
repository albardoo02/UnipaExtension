// 設定項目の定義(カスパの画面・background・ポップアップ・設定ページで共通に使う)
// 項目を増やすときはここに足せば、設定ページに自動で並ぶ
(() => {
  if (globalThis.KASPA_SETTINGS) return;

  // parent: その機能がオンのときだけ意味を持つ / popup: ポップアップにも出す
  const GROUPS = [
    {
      title: '操作',
      items: [
        {
          key: 'backReplace',
          label: 'ブラウザの「戻る」で戻る',
          note: 'ブラウザの戻るを、カスパの画面内の戻る操作に置き換えます。',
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
        }
      ]
    },
    {
      title: 'ホーム',
      items: [
        { key: 'homeBoard', label: '締切と時間割のボード', note: 'ホームの上部に表示します。', popup: true },
        { key: 'boardDeadlines', parent: 'homeBoard', label: '締切を表示', note: 'ホームに出ている期限を、近い順に並べます。' },
        { key: 'boardTimetable', parent: 'homeBoard', label: '時間割を表示', note: '週の時間割に、教室や出席率を表示します。' },
        {
          key: 'termSplit',
          parent: 'boardTimetable',
          label: 'ターム別に分ける',
          note: '今のタームの授業だけを表示します。学期ごとに一度、学生時間割表を開くと使えます。'
        }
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
    }
  ];

  const ITEMS = GROUPS.flatMap((g) => g.items);
  // オン/オフはすべて既定でオン
  const DEFAULTS = {
    ...Object.fromEntries(ITEMS.map((i) => [i.key, true])),
    rootFolder: 'カスパ' // ダウンロード先(既定のダウンロードフォルダ配下)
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

  globalThis.KASPA_SETTINGS = { GROUPS, ITEMS, DEFAULTS, resolve };
})();
