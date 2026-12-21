// おふざけ機能(なくてもいいやつ)。どれも設定の「おふざけ」でオンにしたときだけ動く
// カスパの画面は読むだけで、元の要素は書き換えない(足した部品は kaspa-fun- で始まるクラスで見分ける)
(() => {
  const K = globalThis.KASPA;
  if (!K || !K.T || K.funLoaded) return;
  K.funLoaded = true;
  const T = K.T;

  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  // 同じ日なら同じものを選ぶ(Ajax で描き直すたびに変わらないように)
  const pickDaily = (list, salt = 0) => {
    const d = new Date();
    const n = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate() + salt;
    return list[(n * 2654435761 >>> 0) % list.length];
  };
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const once = (key) => {
    try {
      if (sessionStorage.getItem(key)) return false;
      sessionStorage.setItem(key, '1');
    } catch (e) {
      // 保存できなくても動かす
    }
    return true;
  };

  // ---------- 深夜に「もう寝ろ」 ----------
  const LATE_NIGHT = () => [
    'もう寝ろ',
    'こんな時間に課題？ 寝ろ',
    '明日の1限、起きられる？',
    '夜更かしは単位の敵です',
    `${KASPA_SITE()}は逃げないので寝てください`,
    'その課題、朝やっても同じ出来だよ'
  ];
  const lateNight = () => {
    const h = new Date().getHours();
    if (h >= 5 || !once('kaspaFunNight')) return;
    setTimeout(() => K.toast(`🌙 ${pick(LATE_NIGHT())}(${h}時です)`, 6000), 800);
  };

  // ---------- 提出で紙吹雪 ----------
  const DONE = /(提出|回答|解答|送信)(を|が)?(完了|受け付け|受付|しました)/;
  // 表示中に一度だけ降らせる。閉じたら(同じ要素が使い回されても)次にまた降らせる
  const fired = new Set();
  const confetti = () => {
    if (reducedMotion()) {
      K.toast('🎉 提出おつかれさま！');
      return;
    }
    const colors = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#ec407a'];
    const box = T.el('div', { class: 'kaspa-fun-confetti', 'aria-hidden': 'true' });
    for (let i = 0; i < 120; i++) {
      const p = T.el('i');
      p.style.left = `${Math.random() * 100}%`;
      p.style.background = pick(colors);
      p.style.animationDelay = `${Math.random() * 0.8}s`;
      p.style.animationDuration = `${2.2 + Math.random() * 1.8}s`;
      p.style.setProperty('--drift', `${(Math.random() - 0.5) * 240}px`);
      p.style.setProperty('--spin', `${(Math.random() - 0.5) * 1440}deg`);
      box.append(p);
    }
    document.body.append(box);
    setTimeout(() => box.remove(), 5000);
  };
  // カスパの完了メッセージ(ダイアログ・メッセージ欄)を探す
  const watchSubmit = () => {
    const candidates = document.querySelectorAll(
      '.ui-dialog, .ui-messages-info, .ui-message-info, .ui-growl-item, #infoMessageDialog, .infoMessage'
    );
    for (const el of fired) if (!el.isConnected || !K.isVisible(el) || !DONE.test(el.innerText || '')) fired.delete(el);
    // ダイアログとその中のメッセージ欄の両方に当たることがあるので、まとめて一回にする
    const hits = [...candidates].filter((el) => K.isVisible(el) && DONE.test(el.innerText || ''));
    if (hits.some((el) => !fired.has(el))) confetti();
    for (const el of hits) fired.add(el);
  };

  // ---------- 単位の悲鳴 ----------
  const scream = () => {
    for (const tr of document.querySelectorAll('.kaspa-attendance tbody tr')) {
      const cell = tr.cells[tr.cells.length - 1];
      if (!cell || cell.querySelector('.kaspa-fun-scream')) continue;
      const s = T.text(cell);
      const line = /基準割れ/.test(s)
        ? '単位「さようなら…👋」'
        : s === '0回'
          ? '単位「次休んだら…わかってるよね？😱」'
          : s === '1回'
            ? '単位「そろそろ本気で来て…😭」'
            : null;
      if (line) cell.append(T.el('div', { class: 'kaspa-fun-scream', text: line }));
    }
  };

  // ---------- ヘッダーのあいさつと格言 ----------
  const greeting = (now = new Date()) => {
    const h = now.getHours();
    const m = now.getMinutes();
    const day = now.getDay();
    if (day === 5 && (h > 17 || (h === 17 && m >= 50))) return '🍻 華金！ 今週もおつかれさま';
    if (day === 0 || day === 6) return pick([`休日に${KASPA_SITE()}を開くとはえらい`, '休みの日くらい休んでもいいんですよ']);
    if (day === 1 && h < 12) return `月曜の朝から${KASPA_SITE()}…えらすぎる`;
    if (h < 5) return 'まだ起きてるの？';
    if (h < 9) return pick(['おはよう。1限に間に合いそう？', `朝から${KASPA_SITE()}、えらい`]);
    if (h < 12) return pick([`授業中に${KASPA_SITE()}見てない？`, '午前の部、ファイト']);
    if (h < 13) return '🍙 お昼休み。学食混んでた？';
    if (h < 18) return pick(['午後の授業、眠くない？', 'あと少しで今日の授業もおしまい']);
    if (h < 22) return 'おつかれさま。課題はほどほどに';
    return `夜の${KASPA_SITE()}は課題の香りがする`;
  };
  const QUOTES = [
    '「明日やろう」は、今日やらなかった人の合言葉。',
    '締切は、守るものではなく迫ってくるもの。',
    '出席率は、裏切らない。裏切るのはいつも自分である。',
    '1限を制する者は、学期を制する。なお制した者はいない。',
    'シラバスを読む者は少なく、読まずに困る者は多い。',
    'レポートの文字数は、締切の1時間前に最も増える。',
    '「資料あとで見る」の「あと」は永遠に来ない。',
    '単位は落ちてから、その重さに気づく。',
    '課題の量は、空き時間に比例して増える。',
    'テスト前の部屋は、なぜか一番きれいになる。',
    '休める回数を数え始めたら、黄色信号。',
    '再提出は、二度目のチャンスであり、二度目の試練である。'
  ];
  // ヘッダーの「前回ログイン：日時」の行を、あいさつと格言に置き換える(名前の行はそのまま)
  const headerMessage = (settings) => {
    const info = document.querySelector('#headerForm .loginInfo');
    if (!info) return;
    const lines = [
      settings.funGreeting ? greetingText : null,
      settings.funQuote ? `📜 ${pickDaily(QUOTES)}` : null
    ].filter(Boolean);
    const key = lines.join('\n');
    if (info.dataset.kaspaFun === key && info.querySelector('.kaspa-fun-msg')) return;
    info.dataset.kaspaFun = key;
    for (const old of info.querySelectorAll('.kaspa-fun-msg')) old.remove();
    info.classList.add('kaspa-fun-login');
    info.append(...lines.map((text) => T.el('span', { class: 'kaspa-fun-msg', text, title: text })));
  };
  let greetingText = '';

  // ---------- 歩くマスコット ----------
  const MASCOT_LINES = [
    'ぴよ',
    '課題やった？',
    '出席、だいじょうぶ？',
    'ぴよぴよ(締切が近いらしい)',
    'つつかないで',
    'ぼくも単位ほしい',
    '今日もえらい',
    'ねむい'
  ];
  const mascot = () => {
    if (document.querySelector('.kaspa-fun-mascot')) return;
    const bubble = T.el('span', { class: 'kaspa-fun-bubble', role: 'status' });
    let timer = null;
    const bird = T.el(
      'button',
      {
        type: 'button',
        class: 'kaspa-fun-mascot',
        title: 'ひよこ',
        'aria-label': 'ひよこ',
        onclick: () => {
          bubble.textContent = pick(MASCOT_LINES);
          bubble.classList.add('kaspa-fun-show');
          clearTimeout(timer);
          timer = setTimeout(() => bubble.classList.remove('kaspa-fun-show'), 2500);
        }
      },
      [T.el('span', { class: 'kaspa-fun-body', text: '🐤' }), bubble]
    );
    document.body.append(bird);
  };

  // ---------- 隠しコマンド ----------
  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  const konami = () => {
    let pos = 0;
    document.addEventListener(
      'keydown',
      (e) => {
        const t = e.target;
        if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
        const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        pos = key === KONAMI[pos] ? pos + 1 : key === KONAMI[0] ? 1 : 0;
        if (pos < KONAMI.length) return;
        pos = 0;
        K.toast(`🌀 ${KASPA_SITE()}が回りました。特に意味はありません`, 4000);
        if (reducedMotion()) return;
        const root = document.body;
        root.classList.remove('kaspa-fun-spin');
        void root.offsetWidth; // 連続で押しても毎回回す
        root.classList.add('kaspa-fun-spin');
        root.addEventListener('animationend', () => root.classList.remove('kaspa-fun-spin'), { once: true });
      },
      true
    );
  };

  (async () => {
    const settings = await K.getSettings();
    if (!settings.funMode) return;
    document.documentElement.classList.toggle('kaspa-fun-fire', !!settings.funFire);
    if (settings.funLateNight) lateNight();
    if (settings.funMascot) mascot();
    if (settings.funKonami) konami();
    greetingText = greeting();
    const needWatch = settings.funConfetti || settings.funScream || settings.funGreeting || settings.funQuote;
    if (!needWatch) return;
    T.watch(() => {
      if (settings.funConfetti) watchSubmit();
      if (settings.funScream) scream();
      if (settings.funGreeting || settings.funQuote) headerMessage(settings);
    });
  })();
})();
