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
    el.appendChild(meta);

    if (r.bless) {
      var b = document.createElement('p');
      b.className = 'card__bless';
      b.textContent = r.bless;
      el.appendChild(b);
    }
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

  /* ---------- 导出 CSV ---------- */
  document.getElementById('export').addEventListener('click', function () {
    if (!allRows.length) return;
    var head = ['姓名', '是否出席', '到场人数', '祝福语', '提交时间'];
    var lines = [head.join(',')];
    allRows.forEach(function (r) {
      lines.push([
        csv(r.name),
        r.attend === 'yes' ? '出席' : '缺席',
        r.attend === 'yes' ? (r.guest_count || 1) : 0,
        csv(r.bless || ''),
        csv(fmtTime(r.created_at))
      ].join(','));
    });
    // 加 BOM 让 Excel 正确识别 UTF-8 中文
    var blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '婚礼回执名单.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  });

  function csv(s) {
    s = String(s == null ? '' : s);
    if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  /* ---------- 退出 ---------- */
  document.getElementById('logout').addEventListener('click', function () {
    try { sessionStorage.removeItem('wedding_admin_pass'); } catch (e) {}
    location.reload();
  });

  /* ---------- 自动登录（本标签页内） ---------- */
  (function autoEnter() {
    var p = '';
    try { p = sessionStorage.getItem('wedding_admin_pass') || ''; } catch (e) {}
    if (!p) return;
    fetchRows(p).then(function (rows) {
      if (rows !== null) {
        showBoard(rows);
      } else {
        try { sessionStorage.removeItem('wedding_admin_pass'); } catch (e) {}
      }
    });
  })();

})();
