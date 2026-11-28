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

  function viewSize() {
    var width = window.innerWidth || document.documentElement.clientWidth || 0;
    var height = window.innerHeight || document.documentElement.clientHeight || 0;
    var viewport = window.visualViewport;
    if (viewport && viewport.width > 1 && viewport.height > 1) {
      width = viewport.width;
      height = viewport.height;
    }
    return { width: width, height: height };
  }

  function fit() {
    var size = viewSize();
    var width = size.width;
    var height = size.height;
    if (!(width > 1) || !(height > 1)) return;
    var dpr = window.devicePixelRatio || 1;
    if (dpr < 1) dpr = 1;
    if (dpr > 3) dpr = 3;
    var bufferW = Math.round(width * dpr);
    var bufferH = Math.round(height * dpr);
    var maxDim = 4096;
    var maxArea = 16777216;
    var pixels = bufferW * bufferH;
    if (bufferW > maxDim || bufferH > maxDim || pixels > maxArea) {
      var scale = Math.min(maxDim / bufferW, maxDim / bufferH, Math.sqrt(maxArea / pixels));
      bufferW = Math.max(1, Math.floor(bufferW * scale));
      bufferH = Math.max(1, Math.floor(bufferH * scale));
    }
    if (canvas.width !== bufferW || canvas.height !== bufferH) {
      canvas.width = bufferW;
      canvas.height = bufferH;
    }
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    game.resize(width, height, bufferW / width, insets());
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
    window.addEventListener('contextmenu', block);
  }

  var starting = false;
  function begin() {
    if (starting || game.started) return;
    starting = true;
    startBtn.disabled = true;
    overlay.classList.add('hidden');
    hud.hidden = false;
    input.attach(canvas);
    try {
      game.start();
      fit();
      renderHud();
    } catch (err) {
      if (window.onerror) window.onerror(err && err.message ? err.message : String(err), '', 0, 0);
    }
  }

  function restart() {
    if (!game.over) return;
    gameover.hidden = true;
    try {
      game.restart();
      fit();
      renderHud();
    } catch (err) {
      if (window.onerror) window.onerror(err && err.message ? err.message : String(err), '', 0, 0);
    }
  }

  function arm(el, fn) {
    el.addEventListener('pointerup', fn);
    el.addEventListener('touchend', fn);
    el.addEventListener('click', fn);
  }

  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', function () {
    window.setTimeout(fit, 80);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', fit);
    window.visualViewport.addEventListener('scroll', fit);
  }

  arm(overlay, begin);
  arm(gameover, restart);
  arm(restartBtn, restart);

  lockPage();
  try {
    fit();
    game.boot();
  } catch (err) {
    if (window.onerror) window.onerror(err && err.message ? err.message : String(err), '', 0, 0);
  }
})();
