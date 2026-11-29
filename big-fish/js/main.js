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
  var bestEl = document.getElementById('best');
  var bestScoreEl = document.getElementById('best-score');
  var finalScoreEl = document.getElementById('final-score');
  var finalBestEl = document.getElementById('final-best');
  var newBestEl = document.getElementById('new-best');
  var levelLabel = document.getElementById('level-label');
  var levelCard = document.getElementById('level-card');
  var levelLine = document.getElementById('level-line');
  var toastEl = document.getElementById('toast');
  var livesEl = document.getElementById('lives');
  var probe = document.getElementById('safe-probe');
  var BEST_KEY = 'bigfish.best';

  var input = new BigFish.Input();
  var game = new BigFish.Game(canvas, input);
  BigFish.current = game;

  if (!game.ctx) {
    var lead = overlay.querySelector('.lead');
    lead.textContent = 'This browser cannot draw the game.';
    startBtn.hidden = true;
    return;
  }

  function syncHudVar() {
    if (hud.hidden) return;
    var h = hud.getBoundingClientRect().height;
    if (h > 0) document.documentElement.style.setProperty('--hud-h', Math.ceil(h) + 'px');
  }

  function setEra(level) {
    var full = level && level.hud ? level.hud : '';
    var mid = full.replace(/\s*Mya\s*$/, '');
    var shortText = 'L1';
    var match;
    if (level && level.id) shortText = 'L' + level.id;
    else {
      match = /^L\d+/.exec(full);
      if (match) shortText = match[0];
    }
    var fullEl = levelLabel.querySelector('.era-full');
    var midEl = levelLabel.querySelector('.era-mid');
    var shortEl = levelLabel.querySelector('.era-short');
    if (!fullEl || !midEl || !shortEl) return;
    fullEl.textContent = full;
    midEl.textContent = mid;
    shortEl.textContent = shortText;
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
    syncHudVar();
  }

  function readBest() {
    try {
      var n = parseInt(localStorage.getItem(BEST_KEY), 10);
      if (isNaN(n) || n < 0) return 0;
      return n;
    } catch (err) {
      return 0;
    }
  }

  function writeBest(n) {
    try {
      localStorage.setItem(BEST_KEY, String(n));
    } catch (err) {}
  }

  var best = readBest();
  var bestAtStart = best;
  var bonusGiven = false;
  var toastTimer = 0;

  function queryLevel() {
    var match = /(?:\?|&)level=(\d+)/.exec(window.location.search || '');
    if (!match) return 0;
    var n = parseInt(match[1], 10);
    if (isNaN(n) || n < 1 || !BigFish.LEVELS || n > BigFish.LEVELS.length) return 0;
    return n - 1;
  }

  function renderHud() {
    scoreEl.textContent = String(game.score);
    var mult = game.player.size / game.startSize;
    sizeEl.textContent = mult.toFixed(1) + '\u00d7';
  }

  function lifeIcon() {
    var icon = document.createElement('span');
    icon.className = 'life';
    return icon;
  }

  function renderLives() {
    var n = game.lives;
    if (n < 0) n = 0;
    while (livesEl.firstChild) livesEl.removeChild(livesEl.firstChild);
    if (n > 3) {
      livesEl.appendChild(lifeIcon());
      var count = document.createElement('span');
      count.className = 'life-count';
      count.textContent = 'x' + n;
      livesEl.appendChild(count);
    } else {
      var i;
      for (i = 0; i < n; i++) livesEl.appendChild(lifeIcon());
    }
    livesEl.setAttribute('aria-label', n + (n === 1 ? ' life' : ' lives'));
  }

  function showToast(text) {
    toastEl.textContent = text;
    toastEl.hidden = false;
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastEl.hidden = true;
    }, 2200);
  }

  function renderBest(pulse) {
    bestScoreEl.textContent = String(best);
    if (!pulse) return;
    bestEl.classList.remove('fresh');
    void bestEl.offsetWidth;
    bestEl.classList.add('fresh');
  }

  function noteScore() {
    var crossed = bestAtStart > 0 && !bonusGiven && game.score > bestAtStart;
    if (game.score > best) {
      best = game.score;
      writeBest(best);
      renderBest(true);
    }
    if (!crossed) return;
    bonusGiven = true;
    game._setLives(game.lives + 1);
    showToast('+1 life / New best!');
  }

  game.onChange = function () {
    renderHud();
    noteScore();
  };
  game.onLives = renderLives;
  game.onLevel = function (level) {
    if (level) setEra(level);
  };
  game.onCard = function (text, show) {
    if (show) {
      levelLine.textContent = text;
      levelCard.hidden = false;
    } else {
      levelCard.hidden = true;
    }
  };
  levelCard.addEventListener('click', function () {
    game.dismissCard();
  });
  game.onOver = function () {
    finalScoreEl.textContent = String(game.score);
    finalBestEl.textContent = String(best);
    newBestEl.hidden = !(game.score > bestAtStart && game.score > 0);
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
    syncHudVar();
    input.attach(canvas);
    try {
      bonusGiven = false;
      bestAtStart = best;
      game.start();
      fit();
      renderHud();
      renderBest(false);
      renderLives();
    } catch (err) {
      if (window.onerror) window.onerror(err && err.message ? err.message : String(err), '', 0, 0);
    }
  }

  function restart() {
    if (!game.over) return;
    gameover.hidden = true;
    try {
      bonusGiven = false;
      bestAtStart = best;
      game.restart();
      newBestEl.hidden = true;
      fit();
      renderHud();
      renderBest(false);
      renderLives();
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

  game.levelIndex = queryLevel();
  lockPage();
  try {
    fit();
    game.boot();
  } catch (err) {
    if (window.onerror) window.onerror(err && err.message ? err.message : String(err), '', 0, 0);
  }
})();
