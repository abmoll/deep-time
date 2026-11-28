/* Page glue: start, restart, HUD, and the scroll lock. */
(function () {
  'use strict';

  var canvas = document.getElementById('sea');
  var overlay = document.getElementById('overlay');
  var gameover = document.getElementById('gameover');
  var startBtn = document.getElementById('start');
  var restartBtn = document.getElementById('restart');
  var hud = document.getElementById('hud');
  var scoreEl = document.getElementById('score');
  var sizeEl = document.getElementById('size');
  var finalScoreEl = document.getElementById('final-score');
  var probe = document.getElementById('safe-probe');

  var input = new BigFish.Input();
  var game = new BigFish.Game(canvas, input);
  BigFish.current = game;

  if (!game.ctx) {
    var lead = overlay.querySelector('.lead');
    lead.textContent = 'This browser cannot draw the game.';
    startBtn.hidden = true;
    return;
  }

  function insets() {
    var style = window.getComputedStyle(probe);
    var top = parseFloat(style.paddingTop) || 0;
    var right = parseFloat(style.paddingRight) || 0;
    var bottom = parseFloat(style.paddingBottom) || 0;
    var left = parseFloat(style.paddingLeft) || 0;
    if (!hud.hidden) top = Math.max(top, hud.offsetHeight);
    return { top: top, right: right, bottom: bottom, left: left };
  }

  function fit() {
    var viewport = window.visualViewport;
    var width = viewport ? viewport.width : window.innerWidth;
    var height = viewport ? viewport.height : window.innerHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var bufferW = Math.max(1, Math.round(width * dpr));
    var bufferH = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== bufferW || canvas.height !== bufferH) {
      canvas.width = bufferW;
      canvas.height = bufferH;
    }
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    game.resize(width, height, dpr, insets());
  }

  function renderHud() {
    scoreEl.textContent = String(game.score);
    var mult = game.player.size / game.startSize;
    sizeEl.textContent = mult.toFixed(1) + '\u00d7';
  }

  game.onChange = renderHud;
  game.onOver = function () {
    finalScoreEl.textContent = String(game.score);
    gameover.hidden = false;
  };

  function lockPage() {
    var block = function (event) {
      event.preventDefault();
    };
    document.addEventListener('touchmove', block, { passive: false });
    document.addEventListener('gesturestart', block, { passive: false });
    document.addEventListener('gesturechange', block, { passive: false });
    document.addEventListener('gestureend', block, { passive: false });
    document.addEventListener('wheel', function (event) {
      if (event.ctrlKey) event.preventDefault();
    }, { passive: false });
    var lastTouchEnd = 0;
    document.addEventListener('touchend', function (event) {
      var now = Date.now();
      if (now - lastTouchEnd < 320) event.preventDefault();
      lastTouchEnd = now;
    }, { passive: false });
    window.addEventListener('contextmenu', block);
  }

  var starting = false;
  function begin(event) {
    if (starting || game.started) return;
    starting = true;
    if (event && event.preventDefault) event.preventDefault();
    startBtn.disabled = true;
    overlay.classList.add('hidden');
    hud.hidden = false;
    input.attach(canvas);
    game.start();
    fit();
    renderHud();
  }

  function restart(event) {
    if (event && event.preventDefault) event.preventDefault();
    gameover.hidden = true;
    game.restart();
    fit();
    renderHud();
  }

  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', function () {
    window.setTimeout(fit, 80);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', fit);
    window.visualViewport.addEventListener('scroll', fit);
  }

  overlay.addEventListener('click', begin);
  restartBtn.addEventListener('click', restart);

  lockPage();
  fit();
  game.boot();
})();
