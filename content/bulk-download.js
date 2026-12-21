// 授業資料の一括ダウンロード
//
// カスパは画面の操作順をサーバー側で追跡しているため、通信を直接再現せず、
// 画面上のボタンを人と同じ順番でクリックして進める(UI駆動方式)。
//   一覧 → 資料を開く → 添付資料を確認 → ファイルを1件ずつダウンロード
//   → パンくず「授業資料一覧」で戻る(ページ再読み込み) → 次の資料
// ページ再読み込みをまたぐので、進行状況は sessionStorage に保存して続きから再開する。
(() => {
  const K = globalThis.KASPA;
  if (!K || K.bulkLoaded) return;
  K.bulkLoaded = true;

  const SEL = {
    table: '[id="funcForm:jgdocList"]',
    rows: '[id="funcForm:jgdocList"] tbody tr[data-ri]',
    paginatorCurrent: '[id="funcForm:jgdocList"] .ui-paginator-current',
    rpp: '[id="funcForm:jgdocList"] select[id$="_rppDD"]',
    attachBtn: 'button[title="登録されている添付資料を表示します。"]',
    dialog: '[id="jga02303:dialog"]',
    fileRow: '.tableDownloadRow',
    fileName: '.downLoadCellFilNm',
    breadcrumbLink: '[id="functionHeaderForm:breadCrumb"] a.ui-menuitem-link:not(.ui-state-disabled)'
  };

  // ---------- 進行状況の保存 ----------
  const loadJob = () => {
    try {
      return JSON.parse(sessionStorage.getItem(K.JOB_KEY));
    } catch (e) {
      return null;
    }
  };
  const saveJob = (job) => {
    if (stopRequested) job.stopRequested = true; // 再読み込み後も中止を引き継ぐ
    sessionStorage.setItem(K.JOB_KEY, JSON.stringify(job));
  };
  const clearJob = () => sessionStorage.removeItem(K.JOB_KEY);

  // エラーで中断したジョブ(一覧を開き直したときに続きから再開するため)
  const PAUSED_KEY = 'kaspaBulkPaused';
  const loadPaused = () => {
    try {
      return JSON.parse(sessionStorage.getItem(PAUSED_KEY));
    } catch (e) {
      return null;
    }
  };
  const clearPaused = () => sessionStorage.removeItem(PAUSED_KEY);

  // ---------- 通信エラー ----------
  const MAX_RETRIES = 2;
  // 少し待ってやり直せば直る見込みのあるエラー
  const recoverable = (message) => Object.assign(new Error(message), { recoverable: true });
  const throwIfServerError = () => {
    if (K.getServerError()) throw recoverable(`${KASPA_SITE()}の画面に通信エラーが表示されました`);
  };
  // 条件が満たされるのを待つ。途中で通信エラーが出たらすぐ諦める
  const waitOk = (fn, timeout) =>
    K.waitFor(() => {
      throwIfServerError();
      return fn();
    }, timeout, 200);

  // ---------- 一覧画面の読み取り ----------
  const isListPage = () => !!document.querySelector(SEL.rows);

  // 見出しの文字から列番号を探す(見つからなければ既定の位置)
  const columnIndex = (label, fallback) => {
    const ths = [...document.querySelectorAll(`${SEL.table} thead th`)];
    const i = ths.findIndex((th) => th.innerText.trim() === label);
    return i >= 0 ? i : fallback;
  };

  // 行の中の「授業資料名」リンク
  const titleLink = (tr) => {
    const cell = tr.cells[columnIndex('授業資料名', 1)];
    return cell ? cell.querySelector('a.ui-commandlink') : null;
  };

  const readRows = () => {
    const cGroup = columnIndex('授業資料グループ', 0);
    const cUnread = columnIndex('未確認', 4);
    return [...document.querySelectorAll(SEL.rows)]
      .map((tr) => {
        const link = titleLink(tr);
        if (!link) return null;
        const text = (i) => (tr.cells[i] ? tr.cells[i].innerText.trim() : '');
        return {
          tr,
          ri: Number(tr.dataset.ri),
          group: text(cGroup),
          title: link.innerText.trim(),
          unread: text(cUnread) !== ''
        };
      })
      .filter(Boolean);
  };

  // "7件 (1 / 1)" → { total: 7, page: 1, pages: 1 }
  const readPaginator = () => {
    const el = document.querySelector(SEL.paginatorCurrent);
    const m = el && el.innerText.match(/(\d+)\s*件.*?\(\s*(\d+)\s*\/\s*(\d+)\s*\)/);
    return m ? { total: +m[1], page: +m[2], pages: +m[3] } : null;
  };

  // 全件が1ページに収まるよう表示件数を最大にする
  const ensureAllRowsShown = async () => {
    const p = readPaginator();
    if (!p || p.pages <= 1) return;
    const sel = document.querySelector(SEL.rpp);
    if (!sel) return;
    const max = Math.max(...[...sel.options].map((o) => Number(o.value) || 0));
    if (Number(sel.value) >= max) return;
    sel.value = String(max);
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    await K.waitAjaxIdle();
    await K.sleep(500);
  };

  // ---------- 保存先の名前 ----------
  const courseFolderName = (course) => (course || '授業').replace(/^\d+\s*/, '').trim() || course;

  // ---------- UI ----------
  let panel = null;
  let stopRequested = false;

  const ensurePanel = () => {
    if (panel && document.body.contains(panel)) return panel;
    panel = document.createElement('div');
    panel.className = 'kaspa-panel';
    panel.innerHTML = `
      <div class="kaspa-panel-title">授業資料の一括ダウンロード</div>
      <div class="kaspa-progress" hidden>
        <div class="kaspa-progress-track" role="progressbar" aria-label="ダウンロードの進み具合" aria-valuemin="0" aria-valuemax="100">
          <div class="kaspa-progress-bar"></div>
        </div>
        <span class="kaspa-progress-text"></span>
      </div>
      <div class="kaspa-panel-body"></div>
      <div class="kaspa-panel-actions"></div>`;
    document.body.appendChild(panel);
    return panel;
  };

  const setPanel = (text, buttons = []) => {
    const p = ensurePanel();
    p.querySelector('.kaspa-panel-body').textContent = text;
    const actions = p.querySelector('.kaspa-panel-actions');
    actions.textContent = '';
    for (const b of buttons) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = b.label;
      btn.className = b.primary ? 'kaspa-btn kaspa-btn-primary' : 'kaspa-btn';
      btn.addEventListener('click', b.onClick);
      actions.appendChild(btn);
    }
  };

  // プログレスバー。ファイル総数は資料を開くまで分からないので、
  // 終わった資料数 + 処理中の資料のファイルの進み(0〜1)で割合を出す
  const setProgress = (job, inItem = 0) => {
    const box = ensurePanel().querySelector('.kaspa-progress');
    const total = job.items.length;
    const ratio = total ? Math.min(1, (job.idx + inItem) / total) : 0;
    const pct = Math.floor(ratio * 100);
    box.hidden = false;
    box.querySelector('.kaspa-progress-bar').style.width = `${ratio * 100}%`;
    box.querySelector('.kaspa-progress-track').setAttribute('aria-valuenow', String(pct));
    box.querySelector('.kaspa-progress-text').textContent = `${pct}%`;
  };

  const hideProgress = () => {
    ensurePanel().querySelector('.kaspa-progress').hidden = true;
  };

  // 中止ボタンを押した後は、その表示を上書きしない
  const setRunningPanel = (job, text, inItem = 0) => {
    setProgress(job, inItem);
    if (stopRequested || (loadJob() || {}).stopRequested) return;
    setPanel(text, [stopButton]);
  };

  // ダウンロード前の確認。confirm() と違い「次回から表示しない」を付けられる。
  // resolve: { ok: 開始するか, askNext: 次回も確認するか }
  const askDownload = (message, alreadyOff) =>
    new Promise((resolve) => {
      if (document.querySelector('.kaspa-modal')) return resolve({ ok: false }); // 二度押し
      const box = document.createElement('input');
      box.type = 'checkbox';
      const ok = Object.assign(document.createElement('button'), {
        type: 'button',
        className: 'kaspa-btn kaspa-btn-primary',
        textContent: 'ダウンロードを始める'
      });
      const cancel = Object.assign(document.createElement('button'), {
        type: 'button',
        className: 'kaspa-btn',
        textContent: 'キャンセル'
      });
      const dialog = document.createElement('div');
      dialog.className = 'kaspa-modal-box';
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-modal', 'true');
      dialog.setAttribute('aria-label', '授業資料の一括ダウンロード');
      const title = Object.assign(document.createElement('div'), {
        className: 'kaspa-panel-title',
        textContent: '授業資料の一括ダウンロード'
      });
      const body = Object.assign(document.createElement('div'), { className: 'kaspa-panel-body', textContent: message });
      const check = document.createElement('label');
      check.className = 'kaspa-check kaspa-modal-check';
      check.append(box, alreadyOff ? ' 次回からも表示しない(今回は注意があるため表示しています)' : ' 次回から表示しない');
      box.checked = alreadyOff;
      const actions = Object.assign(document.createElement('div'), { className: 'kaspa-panel-actions' });
      actions.append(cancel, ok);
      dialog.append(title, body, check, actions);
      const overlay = Object.assign(document.createElement('div'), { className: 'kaspa-modal' });
      overlay.append(dialog);

      const done = (yes) => {
        overlay.remove();
        document.removeEventListener('keydown', onKey, true);
        resolve({ ok: yes, askNext: !box.checked });
      };
      const onKey = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          done(false);
        } else if (e.key === 'Tab') {
          // ダイアログの外へフォーカスを出さない
          const items = [box, cancel, ok];
          const i = items.indexOf(document.activeElement);
          e.preventDefault();
          items[(i + (e.shiftKey ? items.length - 1 : 1)) % items.length].focus();
        }
      };
      ok.addEventListener('click', () => done(true));
      cancel.addEventListener('click', () => done(false));
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) done(false);
      });
      document.addEventListener('keydown', onKey, true);
      document.body.append(overlay);
      ok.focus();
    });

  const removePanel = () => {
    if (panel) panel.remove();
    panel = null;
  };

  const stopButton = {
    label: '中止',
    onClick: () => {
      stopRequested = true;
      const job = loadJob();
      if (job) {
        job.stopRequested = true;
        saveJob(job);
      }
      setPanel('現在の処理が終わり次第、中止します…');
    }
  };

  // ---------- 資料の選択(チェックボックス) ----------
  // 行番号(data-ri。ページをまたいだ通し番号) → { group, title }
  const selected = new Map();
  let selectedCourse = null;

  const isSelected = (item) => {
    const s = selected.get(item.ri);
    return !!s && s.group === item.group && s.title === item.title;
  };

  const setSelected = (item, on) => {
    if (on) selected.set(item.ri, { group: item.group, title: item.title });
    else selected.delete(item.ri);
  };

  // 授業が変わった・並び順が変わったときは、別の資料を選んだことにならないよう選択を捨てる
  const dropStaleSelection = (rows) => {
    const course = K.getCourse();
    const courseChanged = course !== selectedCourse;
    selectedCourse = course;
    if (selected.size === 0) return;
    if (courseChanged) {
      selected.clear();
    } else if (rows.some((item) => selected.has(item.ri) && !isSelected(item))) {
      selected.clear();
      K.toast('資料の並びが変わったため、選択を解除しました');
    }
  };

  // チェックの表示と件数を選択状態に合わせる
  // (監視で無限に呼ばれないよう、変わったときだけ DOM を書き換える)
  const syncSelectionUi = () => {
    const rows = readRows();
    dropStaleSelection(rows);
    for (const item of rows) {
      const box = item.tr.querySelector('.kaspa-row-check input');
      if (box) box.checked = isSelected(item);
    }
    const btn = document.querySelector('.kaspa-toolbar [data-act="start-selected"]');
    if (btn) {
      const label = `選択した資料をダウンロード(${selected.size}件)`;
      if (btn.textContent !== label) btn.textContent = label;
      btn.disabled = selected.size === 0;
    }
  };

  // 各行の資料名の左にチェックボックスを差し込む
  // name を付けないので、カスパのフォーム送信には含まれない
  const injectRowChecks = () => {
    for (const { tr, title } of readRows()) {
      if (tr.querySelector('.kaspa-row-check')) continue;
      const label = document.createElement('label');
      label.className = 'kaspa-row-check';
      label.title = '一括ダウンロードの対象に選ぶ';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.setAttribute('aria-label', `${title} をダウンロード対象に選ぶ`);
      box.addEventListener('change', () => {
        const item = readRows().find((i) => i.tr === tr);
        if (item) setSelected(item, box.checked);
        syncSelectionUi();
      });
      label.appendChild(box);
      // カスパ側の行クリックや入力変更の処理を動かさない
      for (const type of ['click', 'mousedown', 'change', 'input']) {
        label.addEventListener(type, (e) => e.stopPropagation());
      }
      titleLink(tr).before(label);
    }
  };

  let rowSelect = true;
  const injectListUi = () => {
    injectToolbar();
    if (!rowSelect) return;
    injectRowChecks();
    syncSelectionUi();
  };

  // 一覧の上にツールバーを差し込む
  const injectToolbar = () => {
    const table = document.querySelector(SEL.table);
    if (!table || document.querySelector('.kaspa-toolbar')) return;
    const bar = document.createElement('div');
    bar.className = 'kaspa-toolbar';
    bar.innerHTML = `
      <div class="kaspa-toolbar-group">
        <button type="button" class="kaspa-btn kaspa-btn-primary" data-act="start-selected" disabled></button>
        <button type="button" class="kaspa-btn" data-act="select-all">表示中をすべて選択</button>
        <button type="button" class="kaspa-btn" data-act="select-none">選択を解除</button>
      </div>
      <div class="kaspa-toolbar-group">
        <button type="button" class="kaspa-btn kaspa-btn-primary" data-act="start">授業資料を一括ダウンロード</button>
        <label class="kaspa-check"><input type="checkbox" data-act="unread"> 未確認(○)の資料だけ</label>
      </div>`;
    const on = (act, fn) => bar.querySelector(`[data-act="${act}"]`).addEventListener('click', fn);
    on('start-selected', () => start({ selectedOnly: true }).catch((e) => fail(e)));
    on('select-all', () => {
      for (const item of readRows()) setSelected(item, true);
      syncSelectionUi();
    });
    on('select-none', () => {
      selected.clear();
      syncSelectionUi();
    });
    on('start', () => {
      const unreadOnly = bar.querySelector('[data-act="unread"]').checked;
      start({ unreadOnly }).catch((e) => fail(e));
    });
    if (!rowSelect) bar.querySelector('[data-act="start-selected"]').parentElement.remove();
    table.parentElement.insertBefore(bar, table);
  };

  // ---------- 開始 ----------
  const start = async ({ unreadOnly = false, selectedOnly = false }) => {
    if (loadJob()) {
      alert('すでに一括ダウンロードを実行中です。');
      return;
    }
    const course = K.getCourse();
    if (!course) throw new Error('授業名を読み取れませんでした');

    await ensureAllRowsShown();
    const p = readPaginator();
    const rows = readRows();
    if (selectedOnly) dropStaleSelection(rows);
    const items = rows
      .filter((i) => (!unreadOnly || i.unread) && (!selectedOnly || isSelected(i)))
      .map(({ tr, ...item }) => item); // job は JSON で保存するので行要素は除く
    if (items.length === 0) {
      alert(
        selectedOnly
          ? '選択した資料が表示中の一覧にありません。選び直してください。'
          : unreadOnly
            ? '未確認の資料はありません。'
            : '資料がありません。'
      );
      return;
    }

    let note = '';
    if (selectedOnly) {
      const missing = selected.size - items.length;
      if (missing > 0) note = `※ 選択した資料のうち ${missing} 件は表示中のページにないため、ダウンロードされません。`;
    } else if (p && p.pages > 1) {
      note = `※ 資料が ${p.total} 件あり1ページに収まらないため、表示中のページの分だけ処理します。`;
    }
    const settings = await K.getSettings();
    const msg =
      `「${course}」の${selectedOnly ? '選択した' : ''}授業資料 ${items.length} 件の添付ファイルをダウンロードします。\n\n` +
      `・保存先: ダウンロードフォルダ/${settings.rootFolder || KASPA_SITE()}/${courseFolderName(course)}/\n` +
      '・開いた資料は既読(未確認が消える)になります。\n' +
      `・終わるまで、このタブや別のタブで${KASPA_SITE()}を操作しないでください。` +
      (note ? `\n\n${note}` : '');
    // 「次回から表示しない」を選んでいても、ダウンロードされない資料があるときは確認する
    if (settings.confirmDownload || note) {
      const answer = await askDownload(msg, !settings.confirmDownload);
      // 始めたときだけ、チェックの状態を設定に残す(外せば次回からまた確認する)
      if (answer.ok && answer.askNext !== settings.confirmDownload) {
        try {
          await chrome.storage.sync.set({ confirmDownload: answer.askNext });
        } catch (e) {
          // 保存できなくても、今回のダウンロードは続ける
        }
      }
      if (!answer.ok) return;
    }

    stopRequested = false;
    const job = {
      course,
      courseFolder: courseFolderName(course),
      items,
      idx: 0,
      stats: { items: 0, files: 0, noAttach: 0, skipped: 0 },
      startedAt: Date.now()
    };
    clearPaused();
    saveJob(job);
    await runStep(job);
  };

  // ---------- 1資料分の処理 ----------
  const findRow = (item) => {
    const rows = [...document.querySelectorAll(SEL.rows)];
    const titleOf = (tr) => {
      const a = titleLink(tr);
      return a ? a.innerText.trim() : null;
    };
    // 同じ資料名が別のグループにもあり得るので、グループまで一致するものだけを対象にする
    const cGroup = columnIndex('授業資料グループ', 0);
    const matches = rows.filter(
      (tr) =>
        titleOf(tr) === item.title &&
        (tr.cells[cGroup] ? tr.cells[cGroup].innerText.trim() : '') === item.group
    );
    return matches.find((tr) => Number(tr.dataset.ri) === item.ri) || matches[0] || null;
  };

  const checkAlive = (job) => {
    if (K.isErrorPage()) throw new Error(`${KASPA_SITE()}がエラー画面になりました`);
    throwIfServerError();
    const course = K.getCourse();
    if (course !== job.course) {
      throw new Error(`表示中の授業が変わりました(「${course || '不明'}」)。別の画面で${KASPA_SITE()}を操作しませんでしたか？`);
    }
    if (stopRequested || (loadJob() || {}).stopRequested) {
      const e = new Error('ユーザーが中止しました');
      e.userStop = true;
      throw e;
    }
  };

  const downloadFile = async (job, item, fileIdx, label) => {
    const dlg = document.querySelector(SEL.dialog);
    const btn = dlg && dlg.querySelector(`[id="jga02303:ch:appendList:${fileIdx}:j_idt506"]`);
    // ID が変わっていた場合に備え、行の中の「表示されているボタン」でも探す
    const row = dlg && dlg.querySelectorAll(SEL.fileRow)[fileIdx];
    const target = btn || (row && [...row.querySelectorAll('button')].find((b) => !b.classList.contains('dispNone')));
    if (!target) throw new Error(`ダウンロードボタンが見つかりません: ${label}`);

    // ダウンロードを待ち受けてもらってからクリックする
    const { token } = await K.send({
      type: 'kaspa:arm',
      courseFolder: job.courseFolder,
      group: item.group,
      title: item.title,
      owner: JSON.stringify([job.course, item.group, item.title])
    });
    target.click();
    // 待っている間に通信エラーが出たら、時間切れを待たずに切り上げる
    let waiting = true;
    const watchError = async () => {
      while (waiting) {
        await K.sleep(500);
        if (waiting) throwIfServerError();
      }
    };
    let res;
    try {
      const wait = K.send({ type: 'kaspa:wait', token, timeoutMs: 45000 });
      wait.catch(() => {}); // 先に通信エラーで抜けた場合に、後からの失敗を騒がせない
      res = await Promise.race([wait, watchError().then(() => wait)]);
    } finally {
      waiting = false;
    }
    if (!res || !res.ok) {
      const msgs = K.getMessages();
      throw new Error(
        `「${label}」のダウンロードが始まりませんでした` +
          (msgs.length ? `(${KASPA_SITE()}: ${msgs.join(' / ')})` : '') +
          '。Chrome が「複数ファイルのダウンロード」をブロックしていないか確認してください。'
      );
    }
    if (res.downloadId !== undefined) await waitDownloadDone(res.downloadId, label);
    await K.waitAjaxIdle();
    await K.sleep(800);
  };

  // ファイルの受信が終わるまで待つ(受信中に次の操作をしてカスパへの要求が重なるのを避ける)
  const waitDownloadDone = async (downloadId, label) => {
    const end = Date.now() + 10 * 60 * 1000;
    while (Date.now() < end) {
      const { state, error, needsUser } = await K.send({ type: 'kaspa:state', downloadId });
      if (state === 'complete' || needsUser) return; // 確認待ちのファイルは Chrome 側に任せて進む
      if (state === 'interrupted') {
        const message = `「${label}」のダウンロードが途中で止まりました(${error || '不明'})`;
        throw /^(NETWORK|SERVER)_/.test(error || '') ? recoverable(message) : new Error(message);
      }
      await K.sleep(500);
    }
    throw new Error(`「${label}」のダウンロードが終わりませんでした`);
  };

  const processItem = async (job, item) => {
    const row = findRow(item);
    if (!row) {
      job.stats.skipped++;
      return false; // 一覧のまま次へ
    }
    titleLink(row).click();
    await K.waitAjaxIdle();
    // 詳細表示になる(一覧が消える)のを待つ
    const shown = await waitOk(() => !isListPage() || document.querySelector(SEL.attachBtn), 15000);
    if (!shown) throw recoverable(`資料を開けませんでした: ${item.title}`);
    await K.sleep(300);
    checkAlive(job);

    const attach = document.querySelector(SEL.attachBtn);
    if (!attach) {
      job.stats.noAttach++;
    } else {
      attach.click();
      await K.waitAjaxIdle();
      const dlg = await waitOk(() => {
        const d = document.querySelector(SEL.dialog);
        return K.isDialogOpen(d) ? d : null;
      }, 15000);
      if (!dlg) throw recoverable(`添付ファイル一覧が開きませんでした: ${item.title}`);
      await K.sleep(500);

      const files = [...dlg.querySelectorAll(SEL.fileRow)].map((r) =>
        (r.querySelector(SEL.fileName) || r).innerText.trim().replace(/\s+/g, ' ')
      );
      // やり直し・再開のときは、保存済みのファイルを飛ばす
      for (let f = job.fileIdx || 0; f < files.length; f++) {
        checkAlive(job);
        setRunningPanel(
          job,
          `${job.idx + 1} / ${job.items.length} 件目: ${item.title}\n` +
            `ファイル ${f + 1} / ${files.length}: ${files[f]}`,
          f / files.length
        );
        await downloadFile(job, item, f, files[f]);
        job.stats.files++;
        job.fileIdx = f + 1;
        setProgress(job, (f + 1) / files.length);
        saveJob(job);
      }
      const close = dlg.querySelector('.ui-dialog-titlebar-close');
      if (close) {
        // × はカスパのサーバー側処理を呼ぶ。終わる前に画面を移ると通信エラーになるので待つ
        close.click();
        await K.waitAjaxIdle();
        await waitOk(() => !K.isDialogOpen(document.querySelector(SEL.dialog)), 10000);
      }
      await K.sleep(300);
    }
    job.stats.items++;
    return true; // 詳細を開いたので一覧へ戻る必要あり
  };

  const findListLink = () => {
    const links = [...document.querySelectorAll(SEL.breadcrumbLink)];
    return links.find((a) => a.innerText.trim() === '授業資料一覧') || links[links.length - 1];
  };

  const backToList = async () => {
    await K.waitAjaxIdle(); // 通信中に移ると通信エラーになる
    const link = await waitOk(findListLink, 10000);
    if (!link) throw new Error('「授業資料一覧」へ戻るリンクが見つかりません');
    link.click(); // ページ全体が再読み込みされ、読み込み後に resume() から続きを行う
    // 再読み込みされればここから先は動かない。エラーで移れなかった場合に備えて見張る
    // 画面が移る間際に通信エラーが一瞬出ることがあるので、すぐには押し直さず猶予を置く
    // (早まって二重に押すと、カスパのエラー画面になるおそれがある)
    let errorSince = 0;
    const listed = await K.waitFor(() => {
      if (isListPage()) return 'list';
      if (!K.getServerError()) errorSince = 0;
      else if (!errorSince) errorSince = Date.now();
      return errorSince && Date.now() - errorSince > 10000 ? 'error' : null;
    }, 45000, 200);
    if (listed !== 'list') throw recoverable('授業資料一覧に戻れませんでした');
    await K.waitAjaxIdle();
  };

  // 通信エラーの後始末。やり直せる状態に戻せたら true
  const recover = async (e, job) => {
    if (!e || !e.recoverable || (job.retries || 0) >= MAX_RETRIES) return false;
    job.retries = (job.retries || 0) + 1;
    saveJob(job);
    setRunningPanel(job, `${e.message}\n少し待ってやり直します…(${job.retries} / ${MAX_RETRIES})`);
    await K.send({ type: 'kaspa:disarm' }).catch(() => {});
    K.dismissServerError();
    await K.sleep(3000);
    try {
      await K.waitAjaxIdle();
    } catch (err) {
      return false;
    }
    if (K.isErrorPage() || K.getServerError()) return false;
    return isListPage() || !!findListLink();
  };

  // 一覧画面で、job.idx の資料を処理して一覧へ戻る(戻ったページで次を処理)
  const runStep = async (job) => {
    let needBack = false;
    for (;;) {
      try {
        if (needBack) {
          await backToList();
          needBack = false;
        }
        checkAlive(job);
        if (job.idx >= job.items.length) break;
        const item = job.items[job.idx];
        setRunningPanel(job, `${job.idx + 1} / ${job.items.length} 件目: ${item.title}`);
        needBack = await processItem(job, item);
        job.idx++;
        job.fileIdx = 0;
        job.retries = 0;
        setProgress(job);
        saveJob(job);
      } catch (e) {
        if (!(await recover(e, job))) {
          fail(e, job);
          return;
        }
        needBack = !isListPage();
      }
    }
    finish(job);
  };

  const summary = (job) =>
    `資料 ${job.stats.items} 件 / ファイル ${job.stats.files} 件をダウンロードしました。` +
    (job.stats.noAttach ? `\n添付なし: ${job.stats.noAttach} 件` : '') +
    (job.stats.skipped ? `\n一覧で見つからずスキップ: ${job.stats.skipped} 件` : '') +
    `\n保存先: ダウンロードフォルダ内「${job.courseFolder}」`;

  const finish = (job) => {
    clearJob();
    setProgress(job);
    setPanel(`完了しました。\n${summary(job)}`, [{ label: '閉じる', onClick: removePanel }]);
  };

  const fail = (e, job) => {
    clearJob();
    K.send({ type: 'kaspa:disarm' }).catch(() => {});
    if (!job) hideProgress();
    if (job && !(e && e.userStop)) {
      pause(job, e && e.message ? e.message : String(e));
      return;
    }
    const head = e && e.userStop ? '中止しました。' : `中断しました: ${e && e.message ? e.message : e}`;
    setPanel(job ? `${head}\n${summary(job)}` : head, [{ label: '閉じる', onClick: removePanel }]);
  };

  // エラーで止まったジョブを残しておき、続きから再開できるようにする
  const pause = (job, message) => {
    const paused = { ...job, retries: 0 };
    delete paused.stopRequested;
    sessionStorage.setItem(PAUSED_KEY, JSON.stringify(paused));
    if (isListPage() && K.getCourse() === job.course) {
      showPaused(paused, `中断しました: ${message}\n${summary(job)}`);
    } else {
      setProgress(job);
      setPanel(
        `中断しました: ${message}\n${summary(job)}\n\nこのタブで「${job.course}」の授業資料一覧を開き直すと、続きから再開できます。`,
        [{ label: '閉じる', onClick: removePanel }]
      );
    }
  };

  const showPaused = (job, text) => {
    setProgress(job);
    setPanel(text, [
      {
        label: '破棄',
        onClick: () => {
          clearPaused();
          removePanel();
        }
      },
      {
        label: '続きから再開',
        primary: true,
        onClick: () => {
          if (loadJob() || !isListPage() || K.getCourse() !== job.course) return;
          clearPaused();
          stopRequested = false;
          K.dismissServerError();
          saveJob(job);
          runStep(job);
        }
      }
    ]);
  };

  // 中断したジョブと同じ授業の一覧を開いていれば、再開を案内する
  const offerResume = () => {
    if (loadJob() || (panel && document.body.contains(panel))) return;
    const job = loadPaused();
    if (!job || K.getCourse() !== job.course) return;
    showPaused(job, `中断した一括ダウンロードがあります(${job.idx} / ${job.items.length} 件まで完了)。`);
  };

  // ---------- ページ読み込み時 ----------
  const resume = async () => {
    const job = loadJob();
    if (!job) return;
    if (K.isErrorPage()) {
      fail(new Error(`${KASPA_SITE()}がエラー画面になりました`), job);
      return;
    }
    setProgress(job); // 再読み込みでパネルが消えるので、すぐ出し直す
    if (job.stopRequested) {
      fail({ userStop: true }, job);
      return;
    }
    setRunningPanel(job, `${Math.min(job.idx + 1, job.items.length)} / ${job.items.length} 件目を準備しています…`);
    // ページの描画と初期化が落ち着くのを待つ
    await K.waitFor(() => document.readyState === 'complete', 30000);
    await K.waitFor(() => isListPage() || K.getServerError(), 15000);
    await K.waitAjaxIdle().catch(() => {});
    await K.sleep(800);
    if (!isListPage()) {
      fail(
        new Error(K.getServerError() ? `${KASPA_SITE()}の画面に通信エラーが表示されました` : '授業資料一覧に戻れませんでした'),
        job
      );
      return;
    }
    await runStep(job);
  };

  const init = async () => {
    const settings = await K.getSettings();
    rowSelect = settings.rowSelect;
    if (!settings.bulkDownload) {
      resume(); // 途中でオフにされても、実行中の分は最後まで進める
      return;
    }
    if (isListPage()) {
      injectListUi();
      offerResume();
    }
    // 一覧は Ajax で描き直されることがあるので監視して差し込み直す
    let timer = null;
    new MutationObserver(() => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        if (isListPage() && !loadJob()) {
          injectListUi();
          offerResume();
        }
      }, 300);
    }).observe(document.body, { childList: true, subtree: true });
    resume();
  };

  K.bulk = { start, resume, readRows, readPaginator, loadJob, clearJob };
  init();
})();
