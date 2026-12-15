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

  /**
   * 提交回执到云数据库。
   * 返回 Promise<{ok:boolean, msg?:string}>；失败不阻塞"复制文本"兜底。
   */
  function submitRsvp(data) {
    if (!cloudReady || !cloud) {
      return Promise.resolve({ ok: false, msg: 'offline' });
    }
    return cloud.database
      .from('rsvp')
      .insert({
        name: data.name,
        attend: data.attend,
        guest_count: data.count,
        bless: data.bless || null
      })
      .then(function (res) {
        if (res && res.error) {
          return { ok: false, msg: res.error.message || 'error' };
        }
        return { ok: true };
      })
      .catch(function (err) {
        return { ok: false, msg: (err && err.message) || 'network' };
      });
  }

  /* ---------- 5. 回执提交 ---------- */
  var form = document.getElementById('rsvp');
  var done = document.getElementById('rsvp-done');
  var again = document.getElementById('rsvp-again');
  var copyBtn = document.getElementById('rsvp-copy');
  var lastText = '';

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
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = '提 交 中…'; }

      // 先提交到云端，再显示结果（失败也不阻塞，由"复制文本"兜底）
      submitRsvp({ name: name, attend: attend, count: count, bless: bless }).then(function (r) {
        form.hidden = true;
        done.hidden = false;

        var titleEl = done.querySelector('.rsvp__done-title');
        var textEl = done.querySelector('.rsvp__done-text');
        if (r.ok) {
          if (titleEl) titleEl.textContent = '回执已收到';
          if (textEl) textEl.innerHTML = '感谢您的回复，<br>期待在婚礼上与您相见。';
        } else {
          // 网络/服务异常：仍给宾客正反馈，并引导复制发送（数据不会丢在宾客手里）
          if (titleEl) titleEl.textContent = '回执已生成';
          if (textEl) textEl.innerHTML = '网络似乎不太稳定，<br>请点击下方复制回执，微信发给新人。';
          var copyLink = document.getElementById('rsvp-copy');
          if (copyLink) copyLink.style.fontWeight = '700';
        }

        // 滚动到回执区块本身，避免成功后出现大片空白
        var rsvpBlock = document.querySelector('.block--rsvp');
        if (rsvpBlock) {
          rsvpBlock.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }

        // 同时把回执存到本地，便于新人在同一手机查看
        try {
          var list = JSON.parse(localStorage.getItem('wedding_rsvp') || '[]');
          list.push({ name: name, attend: attend, count: count, bless: bless, at: Date.now() });
          localStorage.setItem('wedding_rsvp', JSON.stringify(list));
        } catch (err) { /* 隐私模式可能失败 */ }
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

  if (again) {
    again.addEventListener('click', function () {
      done.hidden = true;
      form.hidden = false;
      form.reset();
      attend = 'yes';
      if (fieldCount) fieldCount.style.display = '';
      var submitBtn = document.getElementById('rsvp-submit');
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = '提 交 回 执'; }
      if (choice) {
        Array.prototype.forEach.call(choice.querySelectorAll('.choice__btn'), function (b, i) {
          b.classList.toggle('is-on', i === 0);
        });
      }
      document.getElementById('f-name').focus();
    });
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

  /* ---------- 6. 双人相片轮播 ---------- */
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
