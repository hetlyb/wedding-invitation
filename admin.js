/* ===== 回执名单 · 逻辑 ===== */
(function () {
  'use strict';

  var cfg = window.__CLOUD_CONFIG__;
  var cloud = null;
  if (cfg && window.WorkBuddyCloud && window.WorkBuddyCloud.createWorkBuddyCloud) {
    cloud = window.WorkBuddyCloud.createWorkBuddyCloud({
      endpoint: cfg.endpoint,
      oauthRelayBaseUrl: cfg.oauthRelayBaseUrl,
      publishableKey: cfg.publishableKey
    });
  }

  var gate = document.getElementById('gate');
  var board = document.getElementById('board');
  var passInput = document.getElementById('pass');
  var passBtn = document.getElementById('pass-btn');
  var passErr = document.getElementById('pass-err');
  var listEl = document.getElementById('list');
  var emptyEl = document.getElementById('empty');

  var allRows = [];
  var filter = 'all';
  var managing = false;   // 管理模式：卡片显示删除按钮
  var curPass = '';       // 当前口令（供删除时校验）

  /* ---------- 口令 ---------- */
  function tryEnter() {
    var p = (passInput.value || '').trim();
    if (!p) { passInput.focus(); return; }

    passBtn.disabled = true;
    passBtn.textContent = '验 证 中…';
    passErr.hidden = true;

    fetchRows(p).then(function (rows) {
      passBtn.disabled = false;
      passBtn.textContent = '进 入';
      if (rows === null) {
        // 口令错误
        passErr.hidden = false;
        passInput.value = '';
        passInput.focus();
        return;
      }
      // 口令正确 → 记住会话（仅本标签页，关闭即失效）
      try { sessionStorage.setItem('wedding_admin_pass', p); } catch (e) {}
      curPass = p;
      showBoard(rows);
    });
  }

  passBtn.addEventListener('click', tryEnter);
  passInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') tryEnter();
  });

  /* ---------- 拉数据 ---------- */
  /**
   * 两步：先校验口令，再取数据。
   * 返回 Promise<rows|null>，null 表示口令错误。
   */
  function fetchRows(p) {
    if (!cloud) return Promise.resolve(null);
    return cloud.database
      .rpc('check_rsvp_pass', { pass: p })
      .then(function (chk) {
        if (chk && chk.error) return null;
        if (chk && chk.data !== true) return null;   // 口令不对
        return cloud.database.rpc('list_rsvp', { pass: p }).then(function (res) {
          if (res && res.error) return null;
          return (res && res.data) || [];
        });
      })
      .catch(function () { return null; });
  }

  /* ---------- 渲染 ---------- */
  function showBoard(rows) {
    gate.hidden = true;
    board.hidden = false;
    allRows = rows || [];
    render();
  }

  function render() {
    var rows = filter === 'all'
      ? allRows
      : allRows.filter(function (r) { return r.attend === filter; });

    // 统计（永远基于全量）
    var yes = allRows.filter(function (r) { return r.attend === 'yes'; });
    var no = allRows.filter(function (r) { return r.attend === 'no'; });
    var people = yes.reduce(function (a, r) { return a + (parseInt(r.guest_count, 10) || 0); }, 0);

    document.getElementById('st-people').textContent = people;
    document.getElementById('st-yes').textContent = yes.length;
    document.getElementById('st-no').textContent = no.length;
    document.getElementById('st-total').textContent = allRows.length;

    // 更新时间
    var now = new Date();
    document.getElementById('updated').textContent =
      '更新于 ' + pad(now.getMonth() + 1) + '月' + pad(now.getDate()) + '日 ' +
      pad(now.getHours()) + ':' + pad(now.getMinutes());

    // 列表
    listEl.innerHTML = '';
    rows.forEach(function (r) {
      listEl.appendChild(card(r));
    });
    emptyEl.hidden = rows.length > 0;
  }

  function card(r) {
    var el = document.createElement('div');
    el.className = 'card';

    var isYes = r.attend === 'yes';
    var tagCls = isYes ? 'card__tag--yes' : 'card__tag--no';
    var tagTxt = isYes ? '出席 ' + (r.guest_count || 1) + ' 人' : '缺席';

    var top = document.createElement('div');
    top.className = 'card__top';
    var nm = document.createElement('span');
    nm.className = 'card__name';
    // 用 textContent 避免 XSS
    nm.textContent = r.name || '（未填写）';
    var tg = document.createElement('span');
    tg.className = 'card__tag ' + tagCls;
    tg.textContent = tagTxt;
    top.appendChild(nm);
    top.appendChild(tg);
    el.appendChild(top);

    var meta = document.createElement('div');
    meta.className = 'card__meta';
    var t = document.createElement('span');
    t.textContent = fmtTime(r.created_at);
    meta.appendChild(t);

    // 删除按钮（仅管理模式显示）
    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'card__del';
    del.textContent = '删除';
    del.hidden = !managing;
    del.addEventListener('click', function () {
      askDelete(r);
    });
    meta.appendChild(del);

    el.appendChild(meta);

    if (r.bless) {
      var b = document.createElement('p');
      b.className = 'card__bless';
      b.textContent = r.bless;
      el.appendChild(b);
    }
    if (managing) el.classList.add('is-managing');
    return el;
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function fmtTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' +
      pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  /* ---------- 筛选 ---------- */
  document.getElementById('tabs').addEventListener('click', function (e) {
    var btn = e.target.closest('.tab');
    if (!btn) return;
    Array.prototype.forEach.call(this.querySelectorAll('.tab'), function (b) {
      b.classList.remove('is-on');
    });
    btn.classList.add('is-on');
    filter = btn.getAttribute('data-filter');
    render();
  });

  /* ---------- 刷新 ---------- */
  document.getElementById('refresh').addEventListener('click', function () {
    var btn = this;
    var p = '';
    try { p = sessionStorage.getItem('wedding_admin_pass') || ''; } catch (e) {}
    if (!p) { location.reload(); return; }
    btn.disabled = true;
    btn.textContent = '刷 新 中…';
    fetchRows(p).then(function (rows) {
      btn.disabled = false;
      btn.textContent = '刷 新';
      if (rows !== null) { allRows = rows; render(); }
    });
  });

  /* ---------- 导出 Excel (.xlsx) ---------- */
  document.getElementById('export').addEventListener('click', function () {
    var btn = this;
    if (!allRows.length) { alert('还没有回执可以导出。'); return; }

    if (!window.XLSX) {
      alert('表格组件未加载完成，请检查网络后重试。');
      return;
    }

    btn.disabled = true;
    var oldTxt = btn.textContent;
    btn.textContent = '导 出 中…';

    try {
      var wb = window.XLSX.utils.book_new();

      /* --- 表 1：回执明细 --- */
      var head = ['序号', '称呼', '是否出席', '到场人数', '祝福语', '提交时间'];
      var aoa = [head];

      // 按提交时间正序
      var rows = allRows.slice().sort(function (a, b) {
        return new Date(a.created_at) - new Date(b.created_at);
      });

      rows.forEach(function (r, i) {
        aoa.push([
          i + 1,
          r.name || '',
          r.attend === 'yes' ? '出席' : '缺席',
          r.attend === 'yes' ? (parseInt(r.guest_count, 10) || 1) : 0,
          r.bless || '',
          fmtFull(r.created_at)
        ]);
      });

      var ws = window.XLSX.utils.aoa_to_sheet(aoa);
      // 列宽
      ws['!cols'] = [
        { wch: 6 },   // 序号
        { wch: 20 },  // 称呼
        { wch: 10 },  // 是否出席
        { wch: 10 },  // 到场人数
        { wch: 34 },  // 祝福语
        { wch: 20 }   // 提交时间
      ];
      window.XLSX.utils.book_append_sheet(wb, ws, '回执明细');

      /* --- 表 2：统计汇总 --- */
      var yes = allRows.filter(function (r) { return r.attend === 'yes'; });
      var no = allRows.filter(function (r) { return r.attend === 'no'; });
      var people = yes.reduce(function (a, r) { return a + (parseInt(r.guest_count, 10) || 0); }, 0);

      var now = new Date();
      var stamp = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) +
        ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes());

      var sum = [
        ['李宇程 ＆ 宋倩婷 · 婚礼回执汇总'],
        ['婚礼时间', '2027年1月6日 18:00'],
        ['导出时间', stamp],
        [],
        ['项目', '数量'],
        ['预计到场总人数', people],
        ['确认出席家庭数', yes.length],
        ['确认缺席家庭数', no.length],
        ['回执总条数', allRows.length]
      ];
      var ws2 = window.XLSX.utils.aoa_to_sheet(sum);
      ws2['!cols'] = [{ wch: 20 }, { wch: 24 }];
      // 标题行合并
      ws2['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }];
      window.XLSX.utils.book_append_sheet(wb, ws2, '统计汇总');

      // 文件名带日期
      var fn = '婚礼回执名单_' + now.getFullYear() +
        pad(now.getMonth() + 1) + pad(now.getDate()) + '.xlsx';
      window.XLSX.writeFile(wb, fn);
    } catch (e) {
      alert('导出失败：' + (e && e.message ? e.message : '未知错误'));
    }

    btn.disabled = false;
    btn.textContent = oldTxt;
  });

  // 完整时间：YYYY-MM-DD HH:MM
  function fmtFull(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  /* ---------- 退出 ---------- */
  document.getElementById('logout').addEventListener('click', function () {
    try { sessionStorage.removeItem('wedding_admin_pass'); } catch (e) {}
    location.reload();
  });

  /* ---------- 管理模式开关 ---------- */
  var manageBtn = document.getElementById('manage');
  manageBtn.addEventListener('click', function () {
    if (!managing) {
      // 进入管理模式前二次确认（防误触）
      openModal({
        title: '进入管理模式？',
        text: '进入后每条记录旁会出现「删除」按钮。删除不可恢复，请谨慎操作。',
        okText: '进 入',
        onOk: function () {
          managing = true;
          manageBtn.textContent = '退 出 管 理';
          manageBtn.classList.remove('act--danger');
          manageBtn.classList.add('act--ghost');
          render();
          closeModal();
        }
      });
    } else {
      managing = false;
      manageBtn.textContent = '管 理（删 除）';
      manageBtn.classList.add('act--danger');
      manageBtn.classList.remove('act--ghost');
      render();
    }
  });

  /* ---------- 删除确认弹层 ---------- */
  var modal = document.getElementById('modal');
  var modalTitle = document.getElementById('modal-title');
  var modalText = document.getElementById('modal-text');
  var modalOk = document.getElementById('modal-ok');
  var modalCancel = document.getElementById('modal-cancel');
  var pendingAction = null;

  function openModal(opt) {
    modalTitle.textContent = opt.title;
    modalText.textContent = opt.text;
    modalOk.textContent = opt.okText || '确 定';
    pendingAction = opt.onOk;
    modal.hidden = false;
  }
  function closeModal() {
    modal.hidden = true;
    pendingAction = null;
  }

  modalOk.addEventListener('click', function () {
    if (typeof pendingAction === 'function') pendingAction();
  });
  modalCancel.addEventListener('click', closeModal);
  document.getElementById('modal-mask').addEventListener('click', closeModal);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !modal.hidden) closeModal();
  });

  /* ---------- 删除单条 ---------- */
  function askDelete(r) {
    var who = r.name || '（未填写）';
    var info = r.attend === 'yes' ? ('出席 ' + (r.guest_count || 1) + ' 人') : '缺席';
    openModal({
      title: '确认删除这条回执？',
      text: '「' + who + '」·' + info + '\n删除后无法恢复。',
      okText: '删 除',
      onOk: function () {
        modalOk.disabled = true;
        modalOk.textContent = '删 除 中…';
        doDelete(r.id).then(function (ok) {
          modalOk.disabled = false;
          modalOk.textContent = '删 除';
          if (ok) {
            // 从本地列表移除并重绘
            allRows = allRows.filter(function (x) { return x.id !== r.id; });
            render();
            closeModal();
          } else {
            closeModal();
            alert('删除失败，请检查网络后重试。');
          }
        });
      }
    });
  }

  function doDelete(id) {
    if (!cloud || !curPass) return Promise.resolve(false);
    return cloud.database
      .rpc('delete_rsvp', { pass: curPass, row_id: id })
      .then(function (res) {
        if (res && res.error) return false;
        // 函数返回：-1=口令错，0=没删到，>0=删除行数
        return typeof res.data === 'number' ? res.data > 0 : false;
      })
      .catch(function () { return false; });
  }

  /* ---------- 自动登录（本标签页内） ---------- */
  (function autoEnter() {
    var p = '';
    try { p = sessionStorage.getItem('wedding_admin_pass') || ''; } catch (e) {}
    if (!p) return;
    fetchRows(p).then(function (rows) {
      if (rows !== null) {
        curPass = p;
        showBoard(rows);
      } else {
        try { sessionStorage.removeItem('wedding_admin_pass'); } catch (e) {}
      }
    });
  })();

})();
