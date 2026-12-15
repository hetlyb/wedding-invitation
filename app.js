/* ===== 婚礼请帖 · 交互 ===== */
(function () {
  'use strict';

  /* ---------- 1. 封面进入 ---------- */
  var cover = document.getElementById('cover');
  var page = document.getElementById('page');
  document.body.classList.add('locked');

  function enter() {
    if (!cover || cover.classList.contains('is-out')) return;
    cover.classList.add('is-out');
    page.classList.add('is-in');
    document.body.classList.remove('locked');
    window.scrollTo(0, 0);
    revealBlocks();
    startCountdown();
    // 点击封面 = 用户手势 → 此时启动音乐与花瓣（微信/浏览器均允许）
    startMusic();
    if (window.__startPetals) window.__startPetals();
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
  var blocks = Array.prototype.slice.call(document.querySelectorAll('.block'));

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

      form.hidden = true;
      done.hidden = false;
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
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      copyText(lastText, function (ok) {
        copyBtn.textContent = ok ? '已 复 制 ✓' : '请长按下方文字复制';
        copyBtn.classList.toggle('is-ok', ok);
        if (!ok) {
          var box = document.getElementById('rsvp-fallback');
          if (box) { box.textContent = lastText; box.hidden = false; }
        }
        setTimeout(function () {
          copyBtn.textContent = '复 制 回 执';
          copyBtn.classList.remove('is-ok');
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
      Array.prototype.forEach.call(choice.querySelectorAll('.choice__btn'), function (b, i) {
        b.classList.toggle('is-on', i === 0);
      });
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

  function startMusic() {
    if (!bgm) return;
    if (musicBtn) musicBtn.classList.add('is-on');
    tryPlay();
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

})();
