/* Page glue: permission prompt, HUD, and the scroll lock. The simulation
   itself lives in game.js. */
(function () {
  'use strict';

  var canvas = document.getElementById('sea');
  var overlay = document.getElementById('overlay');
  var startBtn = document.getElementById('start');
  var hud = document.getElementById('hud');
  var scoreEl = document.getElementById('score');
  var sizeEl = document.getElementById('size');
  var hintEl = document.getElementById('control-hint');
  var portraitNote = document.getElementById('portrait-note');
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
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var bufferW = Math.max(1, Math.round(width * dpr));
    var bufferH = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== bufferW || canvas.height !== bufferH) {
      canvas.width = bufferW;
      canvas.height = bufferH;
    }
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    game.resize(width, height, dpr, insets());

    var coarse = window.matchMedia('(pointer: coarse)').matches;
    var landscape = width > height;
    portraitNote.hidden = !(coarse && landscape);
  }

  function renderHud() {
    scoreEl.textContent = String(game.score);
    var mult = game.player.size / game.startSize;
    sizeEl.textContent = mult.toFixed(1) + '\u00d7';
  }

  game.onChange = renderHud;
  input.onMode = function (mode) {
    hintEl.textContent = mode === 'tilt' ? 'Tilt to steer' : 'Drag or arrow keys';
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

  function tiltNeedsPrompt() {
    return typeof DeviceOrientationEvent !== 'undefined'
      && typeof DeviceOrientationEvent.requestPermission === 'function';
  }

  function looksLikeIOS() {
    var ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/.test(ua)) return true;
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  }

  /* Called synchronously from the tap so iOS still treats it as a gesture. */
  function requestTilt() {
    if (typeof DeviceOrientationEvent === 'undefined') {
      return Promise.resolve('unavailable');
    }
    if (!tiltNeedsPrompt()) return Promise.resolve('granted');
    try {
      return DeviceOrientationEvent.requestPermission().then(function (result) {
        return result === 'granted' ? 'granted' : 'denied';
      }, function () {
        return 'denied';
      });
    } catch (err) {
      return Promise.resolve('denied');
    }
  }

  var starting = false;
  function begin(event) {
    if (starting || game.started) return;
    starting = true;
    if (event && event.preventDefault) event.preventDefault();
    startBtn.disabled = true;

    var permission = requestTilt();
    permission.then(function (result) {
      overlay.classList.add('hidden');
      hud.hidden = false;
      input.attach(canvas);
      game.start();
      fit();
      renderHud();

      if (result === 'granted') {
        hintEl.textContent = 'Tilt the phone, or drag / arrow keys';
        input.enableTilt(tiltNeedsPrompt() && looksLikeIOS());
        window.setTimeout(function () {
          if (input.mode !== 'tilt') hintEl.textContent = 'Drag or arrow keys';
        }, 1600);
      } else {
        hintEl.textContent = 'Drag or arrow keys';
      }
    });
  }

  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', function () {
    window.setTimeout(fit, 80);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', fit);
  }

  overlay.addEventListener('click', begin);
  document.addEventListener('keydown', function (event) {
    if (game.started) return;
    if (event.key === 'Enter' || event.key === ' ') begin(event);
  });

  lockPage();
  fit();
  game.boot();
})();
