/* ===== 樱花花瓣飘落 =====
   纯 Canvas 实现，不依赖任何库。
   - 花瓣从顶部持续飘落，飘落到底部后从顶部重生
   - canvas 用 position:fixed，随视口一起滚动 → "跟随屏幕往下移动"
   - 每片花瓣有独立的横向摇摆、旋转、速度、透明度
*/
(function () {
  'use strict';

  // 尊重"减少动态效果"的系统偏好
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var canvas = document.getElementById('petals');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');

  var W = 0, H = 0, DPR = 1;
  var petals = [];
  var rafId = null;
  var running = false;

  // 花瓣配色：淡粉 → 浅粉白，柔和清新（在米色背景上保持可见）
  var COLORS = [
    'rgba(243, 178, 199, 0.95)',  // 淡樱粉
    'rgba(248, 196, 213, 0.92)',  // 浅粉
    'rgba(238, 172, 194, 0.93)',  // 藕粉
    'rgba(252, 213, 226, 0.90)',  // 近白粉
    'rgba(230, 160, 186, 0.92)',  // 深一点的樱色
    'rgba(247, 205, 219, 0.93)'   // 柔粉
  ];

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    buildPetals();
  }

  function rand(a, b) { return a + Math.random() * (b - a); }

  function makePetal(initial) {
    var scale = rand(0.7, 1.5);
    return {
      x: rand(-40, W + 40),
      y: initial ? rand(-H, H) : rand(-120, -20),
      size: 9 * scale,                 // 花瓣基准尺寸
      vy: rand(0.42, 1.15) * (0.7 + scale * 0.45),  // 下落速度
      swayAmp: rand(16, 46),           // 横向摆动幅度
      swayPhase: rand(0, Math.PI * 2),
      swaySpeed: rand(0.008, 0.022),
      rot: rand(0, Math.PI * 2),
      rotSpeed: rand(-0.020, 0.020),
      flip: rand(0, Math.PI * 2),      // 翻转相位（模拟3D翻转）
      flipSpeed: rand(0.010, 0.030),
      alpha: rand(0.72, 1.0),
      color: COLORS[Math.floor(Math.random() * COLORS.length)]
    };
  }

  function buildPetals() {
    // 按屏幕面积决定数量，手机端约 30~46 片
    var base = Math.round((W * H) / 9000);
    var count = Math.max(28, Math.min(50, base));
    petals = [];
    for (var i = 0; i < count; i++) petals.push(makePetal(true));
  }

  // 绘制单片花瓣：一个带凹口的椭圆花瓣形
  function drawPetal(p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    // 用 flip 模拟花瓣在风中的翻面：横向压缩
    var sx = Math.cos(p.flip);
    ctx.scale(sx < 0 ? Math.max(-1, sx * 0.9) : Math.max(0.18, sx * 0.9 + 0.1), 1);
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;

    var s = p.size;
    ctx.beginPath();
    // 花瓣轮廓：底部尖、顶部带凹口
    ctx.moveTo(0, s * 0.75);
    ctx.bezierCurveTo(-s * 0.62, s * 0.30, -s * 0.50, -s * 0.55, 0, -s * 0.62);
    ctx.bezierCurveTo(s * 0.50, -s * 0.55, s * 0.62, s * 0.30, 0, s * 0.75);
    ctx.closePath();
    ctx.fill();

    // 花瓣中脉（细线），增加质感
    ctx.globalAlpha = p.alpha * 0.35;
    ctx.strokeStyle = 'rgba(214, 150, 172, 0.75)';
    ctx.lineWidth = Math.max(0.5, s * 0.055);
    ctx.beginPath();
    ctx.moveTo(0, s * 0.62);
    ctx.lineTo(0, -s * 0.46);
    ctx.stroke();

    ctx.restore();
  }

  function step() {
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < petals.length; i++) {
      var p = petals[i];
      p.swayPhase += p.swaySpeed;
      p.rot += p.rotSpeed;
      p.flip += p.flipSpeed;

      // 下落 + 横向摇摆
      p.y += p.vy;
      p.x += Math.sin(p.swayPhase) * 1.05;

      // 超出底部 → 从顶部重生（循环飘落）
      if (p.y - p.size > H + 20) {
        petals[i] = makePetal(false);
        continue;
      }
      // 横向越界回绕
      if (p.x < -80) p.x = W + 60;
      else if (p.x > W + 80) p.x = -60;

      drawPetal(p);
    }
    rafId = requestAnimationFrame(step);
  }

  function start() {
    if (running) return;
    running = true;
    rafId = requestAnimationFrame(step);
  }

  function stop() {
    running = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
  }

  // 页面切到后台时暂停，省电
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop();
    else start();
  });

  var rt = null;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(resize, 180);
  });

  resize();

  // 暴露给主脚本，点击封面进入时一起启动
  window.__startPetals = start;
  window.__stopPetals = stop;
})();
