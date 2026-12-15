/* ===== 婚礼请帖 · 交互 ===== */
(function () {
  'use strict';

  /* ---------- 1. 封面进入 ---------- */
  var cover = document.getElementById('cover');
  var page = document.getElementById('page');
  var blocks = Array.prototype.slice.call(document.querySelectorAll('.block'));
  document.body.classList.add('locked');

  function enter() {
    if (!cover || cover.classList.contains('is-out')) return;
    cover.classList.add('is-out');
    page.classList.add('is-in');
    document.body.classList.remove('locked');
    window.scrollTo(0, 0);
    revealBlocks();
    startCountdown();
    // 点击封面 = 用户手势 → 此刻先静音解锁音频（抢播放许可），并启动花瓣
    unlockMusic();
    if (window.__startPetals) window.__startPetals();
    // 等相片加载完成后再正式出声（避免与图片抢带宽）
    waitImagesThenMusic();
    // 检查本机是否已提交过回执（决定显示表单还是「已提交」卡片）
    if (window.__initRsvpState) window.__initRsvpState();
    setTimeout(function () {
      if (cover && cover.parentNode) cover.parentNode.removeChild(cover);
    }, 800);
  }

  cover.addEventListener('click', enter);
  cover.addEventListener('touchstart', function (e) {
    if (e.cancelable) e.preventDefault();
    enter();
  }, { passive: false });

  // 调试用：?preview=1 直接跳过封面，便于在模拟器/长图中检查内页
  if (/[?&]preview=1/.test(location.search)) {
    enter();
  }

  /* ---------- 2. 滚动入场 ---------- */

  function revealBlocks() {
    if (!('IntersectionObserver' in window)) {
      blocks.forEach(function (b) { b.classList.add('show'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('show');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    blocks.forEach(function (b) { io.observe(b); });

    // 兜底：若 1.6 秒内仍未显示任何区块（旧版 WebView / 无头渲染），强制全部展示
    setTimeout(function () {
      if (!document.querySelector('.block.show')) {
        blocks.forEach(function (b) { b.classList.add('show'); });
      }
    }, 1600);
  }

  /* ---------- 3. 倒计时 ---------- */
  var WEDDING = new Date(2027, 0, 6, 18, 0, 0); // 2027-01-06 18:00 本地时间
  var cdD = document.getElementById('cd-d');
  var cdH = document.getElementById('cd-h');
  var cdM = document.getElementById('cd-m');
  var cdS = document.getElementById('cd-s');
  var timer = null;

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function tick() {
    var diff = WEDDING.getTime() - Date.now();
    if (diff <= 0) {
      cdD.textContent = '0'; cdH.textContent = '00';
      cdM.textContent = '00'; cdS.textContent = '00';
      if (timer) { clearInterval(timer); timer = null; }
      return;
    }
    var sec = Math.floor(diff / 1000);
    cdD.textContent = String(Math.floor(sec / 86400));
    cdH.textContent = pad(Math.floor(sec % 86400 / 3600));
    cdM.textContent = pad(Math.floor(sec % 3600 / 60));
    cdS.textContent = pad(sec % 60);
  }

  function startCountdown() {
    if (!cdD) return;
    tick();
    if (!timer) timer = setInterval(tick, 1000);
  }

  /* ---------- 4. 出席选择 ---------- */
  var choice = document.getElementById('choice');
  var fieldCount = document.getElementById('field-count');
  var attend = 'yes';

  if (choice) {
    choice.addEventListener('click', function (e) {
      var btn = e.target.closest('.choice__btn');
      if (!btn) return;
      Array.prototype.forEach.call(choice.querySelectorAll('.choice__btn'), function (b) {
        b.classList.remove('is-on');
      });
      btn.classList.add('is-on');
      attend = btn.dataset.val;
      if (fieldCount) fieldCount.style.display = attend === 'yes' ? '' : 'none';
    });
  }

  /* ---------- 4b. 云服务（回执自动提交） ---------- */
  var cloud = null;
  var cloudReady = false;

  (function initCloud() {
    try {
      var cfg = window.__CLOUD_CONFIG__;
      if (!cfg || !window.WorkBuddyCloud || !window.WorkBuddyCloud.createWorkBuddyCloud) return;
      cloud = window.WorkBuddyCloud.createWorkBuddyCloud({
        endpoint: cfg.endpoint,
        oauthRelayBaseUrl: cfg.oauthRelayBaseUrl,
        publishableKey: cfg.publishableKey
      });
      cloudReady = true;
    } catch (e) {
      cloudReady = false;
    }
  })();

  /* ---------- 4c. 设备标识 & 截止时间 ---------- */
  // 「一个微信只能提交一次」：纯网页没有微信身份接口，
  // 用本机持久化的随机设备 ID 作为身份，服务端按 device_id 去重。
  var DEVICE_KEY = 'wedding_device_id';

  function makeDeviceId() {
    try {
      if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    } catch (e) { /* ignore */ }
    // 兜底：时间戳 + 随机串
    return 'd' + Date.now().toString(36) + '-' +
      Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
  }

  function getDeviceId() {
    try {
      var id = localStorage.getItem(DEVICE_KEY);
      if (!id) {
        id = makeDeviceId();
        localStorage.setItem(DEVICE_KEY, id);
      }
      return id;
    } catch (e) {
      // 隐私模式：退化为会话级 ID（关掉标签页即失效，只能保证本次会话内唯一）
      if (!window.__wdSessionId) window.__wdSessionId = makeDeviceId();
      return window.__wdSessionId;
    }
  }

  var DEVICE_ID = getDeviceId();

  // 修改截止：2027-01-05 23:59:59（本地时区，即婚礼前一天结束）
  var EDIT_DEADLINE = new Date(2027, 0, 5, 23, 59, 59);
  var EDIT_DEADLINE_STR = '2027年1月5日';

  function isDeadlinePassed() {
    return Date.now() > EDIT_DEADLINE.getTime();
  }

  /**
   * 提交/修改回执（同一设备覆盖原记录）。
   * 返回 Promise<{ok:boolean, mode?:'created'|'updated', msg?:string, deadline?:boolean}>
   */
  function submitRsvp(data) {
    if (!cloudReady || !cloud) {
      return Promise.resolve({ ok: false, msg: 'offline' });
    }
    if (isDeadlinePassed()) {
      return Promise.resolve({ ok: false, deadline: true, msg: 'deadline' });
    }
    return cloud.database
      .rpc('upsert_rsvp', {
        p_device_id: DEVICE_ID,
        p_name: data.name,
        p_attend: data.attend,
        p_guest_count: parseInt(data.count, 10) || 1,
        p_bless: data.bless || '',
        p_deadline: '2027-01-05T23:59:59+08:00'
      })
      .then(function (res) {
        if (res && res.error) {
          var m = res.error.message || 'error';
          if (/deadline/i.test(m)) return { ok: false, deadline: true, msg: m };
          return { ok: false, msg: m };
        }
        var row = res && res.data;
        if (Array.isArray(row)) row = row[0];
        return { ok: true, mode: (row && row.mode) || 'created' };
      })
      .catch(function (err) {
        var m = (err && err.message) || 'network';
        if (/deadline/i.test(m)) return { ok: false, deadline: true, msg: m };
        return { ok: false, msg: m };
      });
  }

  /**
   * 读取本设备已提交的回执。返回 Promise<row|null>
   */
  function fetchMyRsvp() {
    if (!cloudReady || !cloud) return Promise.resolve(null);
    return cloud.database
      .rpc('get_rsvp_by_device', { p_device_id: DEVICE_ID })
      .then(function (res) {
        if (res && res.error) return null;
        var row = res && res.data;
        if (Array.isArray(row)) row = row[0];
        return row || null;
      })
      .catch(function () { return null; });
  }

  /* ---------- 5. 回执提交 / 修改 ---------- */
  var form = document.getElementById('rsvp');
  var done = document.getElementById('rsvp-done');
  var again = document.getElementById('rsvp-again');
  var copyBtn = document.getElementById('rsvp-copy');
  var savedBox = document.getElementById('rsvp-saved');
  var editBtn = document.getElementById('rsvp-edit');
  var lastText = '';
  var myRsvp = null;        // 本设备已提交的回执（对象或 null）

  function copyText(text, cb) {
    // 微信内置浏览器对 clipboard API 支持不完整，降级到 execCommand
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      document.body.removeChild(ta);
      cb(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { cb(true); }, fallback);
    } else {
      fallback();
    }
  }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function fmtTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  /* 把表单填充为指定回执内容 */
  function fillForm(row) {
    if (!row) return;
    document.getElementById('f-name').value = row.name || '';
    document.getElementById('f-count').value = row.guest_count || 1;
    document.getElementById('f-bless').value = row.bless || '';
    attend = row.attend === 'no' ? 'no' : 'yes';
    if (fieldCount) fieldCount.style.display = attend === 'yes' ? '' : 'none';
    if (choice) {
      Array.prototype.forEach.call(choice.querySelectorAll('.choice__btn'), function (b) {
        b.classList.toggle('is-on', b.dataset.val === attend);
      });
    }
  }

  /* 显示「已提交」摘要卡片（隐藏表单） */
  function showSavedCard(row) {
    myRsvp = row;
    if (savedBox) savedBox.hidden = false;
    if (form) form.hidden = true;
    if (done) done.hidden = true;

    var nameEl = document.getElementById('rsvp-saved-name');
    var attendEl = document.getElementById('rsvp-saved-attend');
    var blessEl = document.getElementById('rsvp-saved-bless');
    var blessLine = document.getElementById('rsvp-saved-bless-line');
    var timeEl = document.getElementById('rsvp-saved-time');
    var noteEl = document.getElementById('rsvp-saved-note');
    var subEl = document.getElementById('rsvp-sub');

    if (nameEl) nameEl.textContent = row.name || '—';
    if (attendEl) {
      attendEl.textContent = row.attend === 'no'
        ? '抱歉缺席'
        : ('如期赴约 · ' + (parseInt(row.guest_count, 10) || 1) + ' 人');
    }
    if (blessEl && blessLine) {
      if (row.bless) { blessEl.textContent = row.bless; blessLine.hidden = false; }
      else { blessLine.hidden = true; }
    }
    if (timeEl) timeEl.textContent = fmtTime(row.created_at) ? '提交于 ' + fmtTime(row.created_at) : '';

    // 截止后：不能再改
    if (isDeadlinePassed()) {
      if (editBtn) editBtn.style.display = 'none';
      if (noteEl) noteEl.textContent = '修改已于 ' + EDIT_DEADLINE_STR + ' 截止';
      if (subEl) subEl.innerHTML = '回执修改已截止<br>如需变更请联系新人';
    } else {
      if (editBtn) editBtn.style.display = '';
      if (noteEl) noteEl.textContent = '每台手机只能提交一次，可随时修改';
      if (subEl) subEl.innerHTML = '便于我们为您安排席位<br>修改截止 ' + EDIT_DEADLINE_STR;
    }

    lastText =
      '【婚礼出席回执】\n' +
      '来宾：' + (row.name || '') + '\n' +
      (row.attend === 'no' ? '出席：抱歉缺席' : '出席：如期赴约，共 ' + (parseInt(row.guest_count, 10) || 1) + ' 人') +
      (row.bless ? '\n祝福：' + row.bless : '') +
      '\n—— 李宇程 ＆ 宋倩婷 婚礼';
  }

  /* 进入编辑态：显示表单并填入原内容 */
  function enterEdit(row) {
    if (savedBox) savedBox.hidden = true;
    if (done) done.hidden = true;
    if (form) form.hidden = false;

    fillForm(row || myRsvp);

    var submitBtn = document.getElementById('rsvp-submit');
    var noteEl = document.getElementById('rsvp-note');
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = row ? '保 存 修 改' : '提 交 回 执';
    }
    if (noteEl) {
      noteEl.textContent = row
        ? '将覆盖您之前的回执，修改截止 ' + EDIT_DEADLINE_STR
        : '提交后我们将在后台收到，谢谢您的回复';
    }
  }

  /* 提交 */
  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();

      var name = (document.getElementById('f-name').value || '').trim();
      if (!name) {
        document.getElementById('f-name').focus();
        return;
      }
      var count = document.getElementById('f-count').value || '1';
      var bless = (document.getElementById('f-bless').value || '').trim();

      lastText =
        '【婚礼出席回执】\n' +
        '来宾：' + name + '\n' +
        (attend === 'yes' ? '出席：如期赴约，共 ' + count + ' 人' : '出席：抱歉缺席') +
        (bless ? '\n祝福：' + bless : '') +
        '\n—— 李宇程 ＆ 宋倩婷 婚礼';

      var submitBtn = document.getElementById('rsvp-submit');
      var isEditing = !!myRsvp;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = '提 交 中…';
      }

      // 先提交到云端，再显示结果（失败也不阻塞，由"复制文本"兜底）
      submitRsvp({ name: name, attend: attend, count: count, bless: bless }).then(function (r) {
        if (r.ok) {
          // 覆盖成功：回到「已提交」卡片，展示最新内容
          var row = myRsvp || {};
          row.name = name;
          row.attend = attend;
          row.guest_count = parseInt(count, 10) || 1;
          row.bless = bless || null;
          if (!row.created_at) row.created_at = new Date().toISOString();
          showSavedCard(row);

          var rsvpBlock = document.querySelector('.block--rsvp');
          if (rsvpBlock) rsvpBlock.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }

        // 失败
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = isEditing ? '保 存 修 改' : '提 交 回 执';
        }

        if (r.deadline) {
          // 已过截止：直接给出提示，不再展示表单
          myRsvp = myRsvp || { name: name, attend: attend, guest_count: parseInt(count, 10) || 1, bless: bless };
          showSavedCard(myRsvp);
          var timeEl = document.getElementById('rsvp-saved-time');
          if (timeEl) timeEl.textContent = '修改已于 ' + EDIT_DEADLINE_STR + ' 截止';
          return;
        }

        // 网络/服务异常：仍给宾客正反馈，并引导复制发送
        form.hidden = true;
        done.hidden = false;
        var titleEl = done.querySelector('.rsvp__done-title');
        var textEl = done.querySelector('.rsvp__done-text');
        if (titleEl) titleEl.textContent = '回执已生成';
        if (textEl) textEl.innerHTML = '网络似乎不太稳定，<br>请点击下方复制回执，微信发给新人。';
        var copyLink = document.getElementById('rsvp-copy');
        if (copyLink) copyLink.style.fontWeight = '700';
        var rsvpBlock2 = document.querySelector('.block--rsvp');
        if (rsvpBlock2) rsvpBlock2.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      copyText(lastText, function (ok) {
        copyBtn.textContent = ok ? '已复制 ✓' : '请长按下方文字复制';
        if (!ok) {
          var box = document.getElementById('rsvp-fallback');
          if (box) { box.textContent = lastText; box.hidden = false; }
        }
        setTimeout(function () {
          copyBtn.textContent = '复制回执文本';
        }, 2400);
      });
    });
  }

  /* 「修改回执」按钮（卡片上） */
  if (editBtn) {
    editBtn.addEventListener('click', function () {
      if (isDeadlinePassed()) return;
      enterEdit(myRsvp);
      var rsvpBlock = document.querySelector('.block--rsvp');
      if (rsvpBlock) rsvpBlock.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  /* 「修改回执」按钮（提交成功页上） */
  if (again) {
    again.addEventListener('click', function () {
      if (isDeadlinePassed()) {
        var note = document.getElementById('rsvp-deadline-note');
        if (note) note.textContent = '修改已于 ' + EDIT_DEADLINE_STR + ' 截止';
        return;
      }
      enterEdit(myRsvp);
    });
  }

  /* 首次进入时，检查本机是否已提交过回执 */
  function initRsvpState() {
    if (!form) return;
    if (isDeadlinePassed()) {
      // 已过截止：若本机有记录则只读展示，否则直接锁定表单
      fetchMyRsvp().then(function (row) {
        if (row) { showSavedCard(row); }
        else {
          var subEl = document.getElementById('rsvp-sub');
          if (subEl) subEl.innerHTML = '回执提交已截止<br>如需变更请联系新人';
          form.hidden = true;
        }
      });
      return;
    }

    // 未过截止：尝试拉取本机回执 → 有则显示「已提交」卡片
    fetchMyRsvp().then(function (row) {
      if (row) {
        showSavedCard(row);
      } else {
        // 没有历史回执 → 正常显示空表单
        if (form) form.hidden = false;
        if (savedBox) savedBox.hidden = true;
      }
    });
  }

  // 暴露给 enter() 调用（enter 可能在更早的时机触发）
  window.__initRsvpState = initRsvpState;

  // 若进场已完成（用户已点过封面 / preview 模式），立即初始化回执状态
  if (document.body.classList.contains('is-entered') || page.classList.contains('is-in')) {
    initRsvpState();
  }

  /* ---------- 6. 背景音乐 ---------- */
  var bgm = document.getElementById('bgm');
  var musicBtn = document.getElementById('music-btn');

  function setMusicUI(playing) {
    if (!musicBtn) return;
    musicBtn.classList.toggle('is-playing', playing);
    musicBtn.setAttribute('aria-label', playing ? '暂停背景音乐' : '播放背景音乐');
  }

  function tryPlay() {
    if (!bgm) return;
    // 微信/iOS 需在用户手势中调用 play()，返回 Promise 可能被拒绝
    var p = bgm.play();
    if (p && typeof p.catch === 'function') {
      p.then(function () {
        setMusicUI(true);
      }).catch(function () {
        // 自动播放被拦：显示按钮，等用户手动点击
        setMusicUI(false);
      });
    } else {
      setMusicUI(true);
    }
  }

  // 标记：用户已进场（点击封面），有播放意愿
  var musicWanted = false;

  /**
   * 在用户手势的同步调用栈内「静音预解锁」音频。
   * 微信 / iOS Safari 要求 play() 必须发生在用户手势内，否则被拦截。
   * 我们先静音播放（几乎瞬时返回），抢到播放许可；等相片加载完再取消静音。
   */
  function unlockMusic() {
    if (!bgm) return;
    bgm.muted = true;
    var p = bgm.play();
    if (p && typeof p.catch === 'function') {
      p.catch(function () { /* 预解锁失败也无妨，后续仍会尝试 */ });
    }
  }

  function startMusic() {
    if (!bgm) return;
    musicWanted = true;
    if (musicBtn) musicBtn.classList.add('is-on');
    bgm.muted = false;   // 取消静音，正式出声
    if (!bgm.paused && bgm.readyState >= 2) {
      // 预解锁的播放仍在进行 → 已经在响，只需同步 UI
      setMusicUI(true);
      return;
    }
    tryPlay();
  }

  /**
   * 等待相片加载完成后再播放音乐（避免与图片抢带宽）。
   * 策略：
   *   1. 已全部加载 → 立即出声
   *   2. 否则监听首张（首屏可见的那张）的 load 事件 → 加载完就出声
   *   3. 兜底：最多等 6 秒，超时后无论是否加载完都出声
   */
  function waitImagesThenMusic() {
    if (!bgm) return;
    musicWanted = true;   // 进场即标记播放意图（否则同步 fire 时会被误判为"未想播放"）
    var pics = Array.prototype.slice.call(document.querySelectorAll('.portrait__img > img'));
    if (!pics.length) { startMusic(); return; }

    var done = false;
    function fire() {
      if (done) return;
      done = true;
      startMusic();
    }

    // 优先级：首张（is-active 或第 1 张）加载完即出声
    var first = pics[0];
    var active = document.querySelector('.portrait__img.is-active > img');
    if (active) first = active;

    var allLoaded = pics.every(function (im) { return im.complete && im.naturalWidth > 0; });
    if (allLoaded) { fire(); return; }

    first.addEventListener('load', fire, { once: true });
    first.addEventListener('error', fire, { once: true });
    // 兜底超时
    setTimeout(fire, 6000);
  }

  if (musicBtn) {
    musicBtn.addEventListener('click', function () {
      if (!bgm) return;
      if (bgm.paused) {
        var p = bgm.play();
        if (p && typeof p.catch === 'function') {
          p.then(function(){ setMusicUI(true); }).catch(function(){ setMusicUI(false); });
        } else {
          setMusicUI(true);
        }
      } else {
        bgm.pause();
        setMusicUI(false);
      }
    });
  }

  // 音频加载失败时隐藏按钮，避免出现无效控件
  if (bgm) {
    bgm.addEventListener('error', function () {
      if (musicBtn) musicBtn.style.display = 'none';
    });
  }

  /* ---------- 6. 地图导航（多级降级） ----------
   * 背景：微信内置浏览器（X5 内核）会拦截第三方地图 App 的 URL Scheme
   * （iosamap:// / androidamap:// / amapuri:// 等），这是微信平台策略，
   * 无法通过改代码绕过。高德官方文档亦明确说明 callnative 在微信、QQ 内
   * 置浏览器中可能无法成功调起。
   *
   * 因此采用智能分流 + 多级降级：
   *   1. 微信内  → 直接走高德官方 HTTPS 链接（打开高德 H5，由其引导进 App）
   *   2. 微信外  → 先试 App Scheme 唤起，1.2 秒内未切走则判定失败
   *   3. 全部失败 → 展开兜底面板（网页版地图 / 复制地址）
   */
  (function initMapNav() {
    var card = document.getElementById('map-card');
    if (!card) return;

    // 目的地：高德/腾讯均为 GCJ-02 坐标系，可直接使用
    // 来源：腾讯地图 POI「阳山金枫叶酒店有限公司」，标注为可信
    var DEST_LAT = 24.472385;
    var DEST_LON = 112.627244;
    var DEST_NAME = '阳山金枫叶酒店';
    var DEST_ADDR = '广东省清远市阳山县工业大道193号（金枫叶酒店）';

    // 高德官方 HTTPS 链接：微信内唯一可行路径（lon,lat,name）
    var AMAP_WEB = 'https://uri.amap.com/navigation' +
      '?to=' + DEST_LON + ',' + DEST_LAT + ',' + encodeURIComponent(DEST_NAME) +
      '&mode=car&policy=1&src=wedding_invite&callnative=1';

    // 高德标记点（仅定位、不直接导航），用于"网页版地图"兜底
    var AMAP_MARKER = 'https://uri.amap.com/marker' +
      '?position=' + DEST_LON + ',' + DEST_LAT +
      '&name=' + encodeURIComponent(DEST_NAME) +
      '&src=wedding_invite&callnative=1';

    var ua = navigator.userAgent || '';
    var isWeChat = /MicroMessenger/i.test(ua);
    var isIOS = /iPhone|iPad|iPod/i.test(ua);
    var isAndroid = /Android|Adr/i.test(ua);
    var isMobile = isIOS || isAndroid || /Mobile/i.test(ua);

    var fallback = document.getElementById('map-fallback');
    var fallbackTip = document.getElementById('map-fallback-tip');
    var addrText = document.getElementById('map-addr-text');
    var goLabel = document.getElementById('map-go');

    if (addrText) addrText.textContent = DEST_ADDR;

    /* 展示兜底面板 */
    function showFallback(tip) {
      if (!fallback) return;
      if (tip && fallbackTip) fallbackTip.textContent = tip;
      fallback.hidden = false;
    }

    /* 复制地址 */
    function copyAddr() {
      var text = DEST_NAME + '\n' + DEST_ADDR;
      function fallbackCopy() {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        return ok;
      }
      var btn = document.getElementById('map-copy');
      function done(ok) {
        if (!btn) return;
        btn.textContent = ok ? '已复制 ✓' : '请长按下方地址复制';
        setTimeout(function () { btn.textContent = '复制地址'; }, 2400);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); },
          function () { done(fallbackCopy()); });
      } else {
        done(fallbackCopy());
      }
    }

    /* 打开网页版地图 */
    function openWebMap() {
      window.open(isWeChat ? AMAP_WEB : AMAP_MARKER, '_blank');
    }

    /* 尝试用 App Scheme 唤起（仅在微信外使用） */
    function tryAppScheme() {
      var scheme;
      if (isIOS) {
        // iOS 高德：iosamap:// 需要 lat/lon 参数
        scheme = 'iosamap://navi?sourceApplication=wedding_invite' +
          '&lat=' + DEST_LAT + '&lon=' + DEST_LON +
          '&name=' + encodeURIComponent(DEST_NAME) + '&dev=0&style=2';
      } else {
        // Android 高德
        scheme = 'androidamap://navi?sourceApplication=wedding_invite' +
          '&lat=' + DEST_LAT + '&lon=' + DEST_LON +
          '&name=' + encodeURIComponent(DEST_NAME) + '&dev=0&style=2';
      }

      var hidden = false;
      function onHide() { hidden = true; }
      document.addEventListener('visibilitychange', onHide);
      window.addEventListener('pagehide', onHide);
      window.addEventListener('blur', onHide);

      try {
        // 用隐藏 iframe 触发，避免某些 WebView 直接报错
        var iframe = document.createElement('iframe');
        iframe.style.display = 'none';
        iframe.src = scheme;
        document.body.appendChild(iframe);
        setTimeout(function () {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 1500);
      } catch (e) {
        window.location.href = scheme;
      }

      // 1.2 秒后仍在当前页 → 判定唤起失败，降级
      setTimeout(function () {
        document.removeEventListener('visibilitychange', onHide);
        window.removeEventListener('pagehide', onHide);
        window.removeEventListener('blur', onHide);
        if (!hidden && !document.hidden) {
          window.open(AMAP_MARKER, '_blank');
          showFallback('未能直接唤起地图 App，已为您打开网页版地图；也可复制地址后手动导航。');
        }
      }, 1200);
    }

    /* 主点击处理 */
    function onNavigate() {
      if (!isMobile) {
        // PC 端：直接开网页版
        window.open(AMAP_WEB, '_blank');
        return;
      }
      if (isWeChat) {
        // 微信内：Scheme 必失败，直接走高德官方 HTTPS 链接。
        // 跳转后 1.5 秒若仍停留本页 → 说明跳转未生效 → 展开兜底面板。
        var left = false;
        function markLeft() { left = true; }
        document.addEventListener('visibilitychange', markLeft);
        window.addEventListener('pagehide', markLeft);
        window.location.href = AMAP_WEB;
        setTimeout(function () {
          document.removeEventListener('visibilitychange', markLeft);
          window.removeEventListener('pagehide', markLeft);
          if (!left && !document.hidden) {
            showFallback('未能自动打开地图，可点「网页版地图」，或复制地址后在手机地图中搜索。');
          }
        }, 1500);
        return;
      }
      // 微信外：先试 App Scheme
      tryAppScheme();
    }

    card.addEventListener('click', onNavigate);
    card.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onNavigate();
      }
    });

    var webBtn = document.getElementById('map-web');
    if (webBtn) webBtn.addEventListener('click', openWebMap);
    var copyBtn = document.getElementById('map-copy');
    if (copyBtn) copyBtn.addEventListener('click', copyAddr);

    // 微信内提前提示（不强制展开面板，保持页面整洁）
    if (isWeChat && goLabel) goLabel.textContent = '导航 ›';
    if (!isMobile && goLabel) goLabel.textContent = '查看地图 ›';
  })();

  /* ---------- 7. 双人相片轮播 ---------- */
  (function () {
    var stage = document.getElementById('portrait');
    if (!stage) return;
    var imgs = Array.prototype.slice.call(stage.querySelectorAll('.portrait__img'));
    var dots = Array.prototype.slice.call(document.querySelectorAll('#portrait-dots .portrait__dot'));
    if (imgs.length < 2) return;

    var cur = 0;
    var timer = null;
    var INTERVAL = 4500;   // 每张停留 4.5 秒（含 1.1 秒过渡）

    function show(i) {
      i = (i + imgs.length) % imgs.length;
      if (i === cur) return;
      imgs[cur].classList.remove('is-active');
      imgs[i].classList.add('is-active');
      dots.forEach(function (d, k) { d.classList.toggle('is-on', k === i); });
      cur = i;
    }

    function start() {
      stop();
      timer = setInterval(function () { show(cur + 1); }, INTERVAL);
    }
    function stop() {
      if (timer) { clearInterval(timer); timer = null; }
    }

    // 圆点点击：跳转并重启计时
    dots.forEach(function (d) {
      d.addEventListener('click', function () {
        var target = parseInt(d.getAttribute('data-goto'), 10) || 0;
        show(target);
        start();
      });
    });

    // 页面不可见时暂停切换，节省资源
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { stop(); } else { start(); }
    });

    // 尊重"减少动态效果"偏好：只显示第 1 张
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduce) {
      // 首张入场后稍等再开始轮播，避免与进场动画打架
      setTimeout(start, 1800);
      // 触摸设备上，用户滑动时暂停一轮，避免干扰阅读
      stage.addEventListener('touchstart', stop, { passive: true });
      stage.addEventListener('touchend', function () { start(); }, { passive: true });
    }
  })();

})();
