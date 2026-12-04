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
  var eraTitle = document.getElementById('era-title');
  var eraYou = document.getElementById('era-you');
  var eraRows = document.getElementById('era-rows');
  var eraExtra = document.getElementById('era-extra');
  var toastEl = document.getElementById('toast');
  var frenzyEl = document.getElementById('frenzy');
  var frenzyTimer = 0;
  var livesEl = document.getElementById('lives');
  var factsEl = document.getElementById('facts');
  var tlOld = document.getElementById('tl-old');
  var tlYoung = document.getElementById('tl-young');
  var tlTicks = document.getElementById('tl-ticks');
  var tlMarker = document.getElementById('tl-marker');
  var quizQ = document.getElementById('quiz-q');
  var quizOptions = document.getElementById('quiz-options');
  var quizFeedback = document.getElementById('quiz-feedback');
  var probe = document.getElementById('safe-probe');
  var levelBanner = document.getElementById('level-banner');
  var bannerLine = document.getElementById('banner-line');
  var bannerExtra = document.getElementById('banner-extra');
  var BEST_KEY = 'bigfish.best';
  var QUIZ_KEY = 'bigfish.quizlife';
  var ERA_KEY = 'bigfish.eraSeen';
  var MAX_KEY = 'bigfish.maxLevel';
  var guideEl = document.getElementById('guide');
  var guideList = document.getElementById('guide-list');
  var guideCount = document.getElementById('guide-count');
  var guidePaused = document.getElementById('guide-paused');
  var guideClose = document.getElementById('guide-close');
  var guideFab = document.getElementById('guide-open-play');
  var guideClosedAt = 0;
  var dashBtn = document.getElementById('dash');
  var dashFill = document.getElementById('dash-fill');
  var dashShown = -1;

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

  function timelinePos(mya, span) {
    var width = span.from - span.to;
    if (!width) return 0;
    var p = (span.from - mya) / width;
    if (p < 0) p = 0;
    if (p > 1) p = 1;
    return p * 100;
  }

  function renderTimeline(level) {
    if (!BigFish.timelineSpan || !tlTicks) return;
    var span = BigFish.timelineSpan();
    tlOld.textContent = String(span.from);
    tlYoung.textContent = String(span.to) + ' Ma';
    while (tlTicks.firstChild) tlTicks.removeChild(tlTicks.firstChild);
    var levels = BigFish.LEVELS || [];
    var i;
    for (i = 0; i < levels.length; i++) {
      if (typeof levels[i].mya !== 'number') continue;
      var tick = document.createElement('span');
      tick.className = 'tl-tick';
      tick.style.left = timelinePos(levels[i].mya, span) + '%';
      tlTicks.appendChild(tick);
    }
    var mya = level && typeof level.mya === 'number' ? level.mya : span.from;
    tlMarker.style.left = timelinePos(mya, span) + '%';
    var label = 'Deep time, ' + span.from + ' to ' + span.to + ' million years ago';
    if (level && level.when) label += '. Now: ' + level.when;
    document.getElementById('timeline').setAttribute('aria-label', label);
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
  var quizLifeNote = false;
  var quizCurrent = null;
  var quizAnswered = false;
  var restartAt = 0;

  function localDate() {
    var d = new Date();
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function readEraSeen() {
    try {
      var raw = localStorage.getItem(ERA_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return {};
      return parsed;
    } catch (err) {
      return {};
    }
  }

  function writeEraSeen(book) {
    try {
      localStorage.setItem(ERA_KEY, JSON.stringify(book));
    } catch (err) {}
  }

  function consumeQuizLife() {
    try {
      if (localStorage.getItem(QUIZ_KEY) !== '1') return false;
      localStorage.removeItem(QUIZ_KEY);
      return true;
    } catch (err) {
      return false;
    }
  }

  function saveQuizLife() {
    try {
      localStorage.setItem(QUIZ_KEY, '1');
    } catch (err) {}
  }

  function showFact(x, y, entry) {
    if (!factsEl || !entry) return;
    var pop = document.createElement('p');
    pop.className = 'fact-pop';
    pop.textContent = entry.name + ': ' + entry.fact;
    var left = game.width ? (x / game.width) * 100 : 50;
    var top = game.height ? (y / game.height) * 100 : 40;
    if (left < 24) left = 24;
    if (left > 76) left = 76;
    if (top < 16) top = 16;
    if (top > 72) top = 72;
    pop.style.left = left + '%';
    pop.style.top = top + '%';
    factsEl.appendChild(pop);
    window.setTimeout(function () {
      if (pop.parentNode) pop.parentNode.removeChild(pop);
    }, 2600);
  }

  function showQuiz() {
    quizAnswered = false;
    restartAt = 0;
    restartBtn.hidden = true;
    quizFeedback.hidden = true;
    quizFeedback.textContent = '';
    quizFeedback.className = '';
    quizCurrent = BigFish.pickQuestion(game.seen || {});
    game.quiz = quizCurrent;
    quizQ.textContent = quizCurrent.prompt;
    while (quizOptions.firstChild) quizOptions.removeChild(quizOptions.firstChild);
    var order = [];
    var i;
    for (i = 0; i < quizCurrent.choices.length; i++) order.push(i);
    for (i = order.length - 1; i > 0; i--) {
      var swap = Math.floor(Math.random() * (i + 1));
      var hold = order[i];
      order[i] = order[swap];
      order[swap] = hold;
    }
    for (i = 0; i < order.length; i++) {
      var index = order[i];
      var choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'quiz-choice';
      choice.textContent = quizCurrent.choices[index];
      choice.setAttribute('data-index', String(index));
      choice.addEventListener('click', onQuizChoice);
      quizOptions.appendChild(choice);
    }
  }

  function onQuizChoice(event) {
    event.stopPropagation();
    if (quizAnswered || !quizCurrent) return;
    quizAnswered = true;
    var picked = parseInt(event.currentTarget.getAttribute('data-index'), 10);
    var right = quizCurrent.answer;
    var buttons = quizOptions.querySelectorAll('button');
    var i;
    for (i = 0; i < buttons.length; i++) {
      buttons[i].disabled = true;
      var index = parseInt(buttons[i].getAttribute('data-index'), 10);
      if (index === right) buttons[i].classList.add('right');
      else if (index === picked) buttons[i].classList.add('wrong');
    }
    var answerText = quizCurrent.choices[right];
    quizFeedback.hidden = false;
    if (picked === right) {
      quizFeedback.className = 'good';
      quizFeedback.textContent = 'Correct. ' + answerText + '. +1 life on your next swim.';
      saveQuizLife();
    } else {
      quizFeedback.className = 'bad';
      quizFeedback.textContent = 'Not quite. The answer is ' + answerText + '.';
    }
    restartAt = Date.now() + 400;
    window.setTimeout(function () {
      restartBtn.hidden = false;
    }, 400);
  }

  function queryLevel() {
    var match = /(?:\?|&)level=(\d+)/.exec(window.location.search || '');
    if (!match) return null;
    var n = parseInt(match[1], 10);
    if (isNaN(n) || n < 1 || !BigFish.LEVELS || n > BigFish.LEVELS.length) return null;
    return n - 1;
  }

  function migrateProgress() {
    try {
      if (localStorage.getItem('bigfish.levelVersion') === '2') return;
      var raw = localStorage.getItem(MAX_KEY);
      if (raw != null) {
        var n = parseInt(raw, 10);
        if (!isNaN(n) && n >= 1) localStorage.setItem(MAX_KEY, String(n + 1));
      }
      var eraRaw = localStorage.getItem(ERA_KEY);
      if (eraRaw) {
        var book = JSON.parse(eraRaw);
        if (book && typeof book === 'object') {
          var next = {};
          var key;
          for (key in book) {
            if (!Object.prototype.hasOwnProperty.call(book, key)) continue;
            var id = parseInt(key, 10);
            if (!isNaN(id)) next[String(id + 1)] = book[key];
            else next[key] = book[key];
          }
          localStorage.setItem(ERA_KEY, JSON.stringify(next));
        }
      }
      localStorage.setItem('bigfish.levelVersion', '2');
    } catch (err) {}
  }

  var DAY_KEY = 'bigfish.maxLevelDay';

  function readMaxLevel() {
    try {
      var today = localDate();
      if (localStorage.getItem(DAY_KEY) !== today) {
        localStorage.setItem(DAY_KEY, today);
        localStorage.setItem(MAX_KEY, '1');
        return 1;
      }
      var n = parseInt(localStorage.getItem(MAX_KEY), 10);
      if (isNaN(n) || n < 1) return 1;
      if (BigFish.LEVELS && n > BigFish.LEVELS.length) return BigFish.LEVELS.length;
      return n;
    } catch (err) {
      return 1;
    }
  }

  function noteMaxLevel(id) {
    if (!(id >= 1)) return;
    try {
      var today = localDate();
      if (localStorage.getItem(DAY_KEY) !== today) {
        localStorage.setItem(DAY_KEY, today);
        localStorage.setItem(MAX_KEY, String(id));
        return;
      }
      var raw = localStorage.getItem(MAX_KEY);
      var n = parseInt(raw, 10);
      if (raw == null || isNaN(n) || id > n) localStorage.setItem(MAX_KEY, String(id));
    } catch (err) {}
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

  function fillEra(level) {
    while (eraYou.firstChild) eraYou.removeChild(eraYou.firstChild);
    while (eraRows.firstChild) eraRows.removeChild(eraRows.firstChild);
    var who = document.createElement('b');
    who.textContent = 'You are: ';
    eraYou.appendChild(who);
    eraYou.appendChild(document.createTextNode(level.you || ''));
    var facts = level.facts || [];
    var i;
    for (i = 0; i < facts.length; i++) {
      var row = document.createElement('p');
      row.className = 'era-row';
      var label = document.createElement('b');
      label.textContent = facts[i].label + ': ';
      row.appendChild(label);
      row.appendChild(document.createTextNode(facts[i].text || ''));
      eraRows.appendChild(row);
    }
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
    if (level) {
      setEra(level);
      noteMaxLevel(level.id);
    }
    renderTimeline(level);
  };
  game.maxLevel = readMaxLevel;
  game.onFact = showFact;
  var winBanner = document.getElementById('win-banner');
  var winTimer = 0;
  game.onBoss = function (spec, starting) {
    /* The on-canvas chase bar names the boss, so no toast at the start. */
    if (!spec || starting) return;
    var levels = BigFish.LEVELS || [];
    if (game.levelIndex >= levels.length - 1) return;
    showToast('You survived ' + spec.name + '!');
  };
  game.onWin = function () {
    if (!winBanner) return;
    if (toastEl) toastEl.hidden = true;
    winBanner.hidden = false;
    if (winTimer) window.clearTimeout(winTimer);
    winTimer = window.setTimeout(function () {
      winBanner.hidden = true;
    }, 5000);
  };
  game.onFrame = function () {
    if (!dashBtn || dashBtn.hidden) return;
    var ready = 1 - game.dashCd / 2.6;
    if (ready < 0) ready = 0;
    if (ready > 1) ready = 1;
    var step = Math.round(ready * 40);
    if (step === dashShown) return;
    dashShown = step;
    dashFill.style.width = (ready * 100).toFixed(1) + '%';
    dashBtn.classList.toggle('ready', ready >= 1);
  };
  game.onDiscover = function (key) {
    if (!BigFish.guideNote) return;
    if (BigFish.guideNote(key)) {
      var info = BigFish.FACTS && BigFish.FACTS[key];
      if (info && game.started) showToast('New in your Field Guide: ' + info.name);
      renderGuideCounts();
    }
  };
  game.onFrenzy = function (mult) {
    if (!frenzyEl || !mult) return;
    frenzyEl.textContent = 'Frenzy x' + (mult >= 2 ? '2' : '1.5');
    frenzyEl.hidden = false;
    if (frenzyTimer) window.clearTimeout(frenzyTimer);
    frenzyTimer = window.setTimeout(function () {
      frenzyEl.hidden = true;
    }, 1600);
  };
  game.eraFresh = function (level) {
    if (!level) return true;
    var id = String(level.id);
    var book = readEraSeen();
    if (book[id] === localDate()) return false;
    book[id] = localDate();
    writeEraSeen(book);
    return true;
  };
  game.onBanner = function (level) {
    if (!level) return;
    levelCard.hidden = true;
    bannerLine.textContent = level.card || (level.title + ' · ' + level.when);
    if (quizLifeNote) {
      bannerExtra.hidden = false;
      bannerExtra.textContent = 'You start with an extra life from the quiz.';
    } else {
      bannerExtra.hidden = true;
      bannerExtra.textContent = '';
    }
    levelBanner.hidden = false;
    levelBanner.classList.remove('fade');
    void levelBanner.offsetWidth;
    levelBanner.classList.add('fade');
  };
  game.onCard = function (level, show) {
    if (show) levelBanner.hidden = true;
    if (show && level) {
      eraTitle.textContent = level.title + ' · ' + level.when;
      fillEra(level);
      if (quizLifeNote) {
        eraExtra.hidden = false;
        eraExtra.textContent = 'You start with an extra life from the quiz.';
      } else {
        eraExtra.hidden = true;
        eraExtra.textContent = '';
      }
      levelCard.hidden = false;
    } else {
      levelCard.hidden = true;
      if (quizLifeNote) {
        quizLifeNote = false;
        showToast('+1 life from the quiz');
      }
    }
  };
  function dismissFromCard(event) {
    if (event.target.closest && event.target.closest('a')) return;
    game.dismissCard();
  }
  levelCard.addEventListener('pointerup', dismissFromCard);
  levelCard.addEventListener('click', dismissFromCard);
  game.onOver = function () {
    finalScoreEl.textContent = String(game.score);
    finalBestEl.textContent = String(best);
    newBestEl.hidden = !(game.score > bestAtStart && game.score > 0);
    if (factsEl) factsEl.textContent = '';
    showQuiz();
    gameover.hidden = false;
  };

  function renderGuideCounts() {
    if (!BigFish.guideCount) return;
    var c = BigFish.guideCount();
    var els = document.querySelectorAll('.guide-count');
    var i;
    for (i = 0; i < els.length; i++) els[i].textContent = '(' + c.found + '/' + c.total + ')';
  }

  function openGuide(event) {
    if (event) {
      event.stopPropagation();
      if (event.cancelable) event.preventDefault();
    }
    if (!guideEl || !guideEl.hidden || !BigFish.renderGuide) return;
    var midGame = game.started && !game.over;
    if (midGame) {
      game.paused = true;
      input.release();
    }
    guidePaused.hidden = !midGame;
    if (toastEl) toastEl.hidden = true;
    BigFish.renderGuide(guideList, guideCount);
    guideList.scrollTop = 0;
    guideEl.hidden = false;
  }

  function closeGuide(event) {
    if (event) {
      event.stopPropagation();
      if (event.cancelable) event.preventDefault();
    }
    if (!guideEl || guideEl.hidden) return;
    guideEl.hidden = true;
    guideClosedAt = Date.now();
    input.release();
    game.paused = false;
    renderGuideCounts();
  }

  function armGuide(el, fn) {
    if (!el) return;
    var stop = function (event) {
      event.stopPropagation();
    };
    el.addEventListener('pointerdown', stop);
    el.addEventListener('touchstart', stop, { passive: true });
    el.addEventListener('pointerup', stop);
    el.addEventListener('touchend', function (event) {
      fn(event);
    });
    el.addEventListener('click', fn);
  }

  function lockPage() {
    var block = function (event) {
      event.preventDefault();
    };
    document.addEventListener('touchmove', function (event) {
      var target = event.target;
      if (target && target.closest && target.closest('#gameover, #level-card, #guide')) return;
      event.preventDefault();
    }, { passive: false });
    document.addEventListener('gesturestart', block, { passive: false });
    document.addEventListener('gesturechange', block, { passive: false });
    document.addEventListener('gestureend', block, { passive: false });
    document.addEventListener('wheel', function (event) {
      if (event.ctrlKey) event.preventDefault();
    }, { passive: false });
    window.addEventListener('contextmenu', block);
  }

  var starting = false;
  function grantQuizLife() {
    quizLifeNote = consumeQuizLife();
  }

  function begin() {
    if (starting || game.started) return;
    if (guideEl && !guideEl.hidden) return;
    if (Date.now() - guideClosedAt < 500) return;
    starting = true;
    startBtn.disabled = true;
    overlay.classList.add('hidden');
    hud.hidden = false;
    if (guideFab) guideFab.hidden = false;
    if (dashBtn) dashBtn.hidden = false;
    syncHudVar();
    input.attach(canvas);
    try {
      bonusGiven = false;
      bestAtStart = best;
      grantQuizLife();
      game.start();
      if (quizLifeNote) {
        game._setLives(game.lives + 1);
        if (game.presenting) {
          eraExtra.hidden = false;
          eraExtra.textContent = 'You start with an extra life from the quiz.';
        } else {
          quizLifeNote = false;
        }
      }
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
    if (guideEl && !guideEl.hidden) return;
    if (Date.now() - guideClosedAt < 500) return;
    if (Date.now() < restartAt) return;
    if (restartBtn.hidden) return;
    gameover.hidden = true;
    try {
      bonusGiven = false;
      bestAtStart = best;
      grantQuizLife();
      try { localStorage.setItem(MAX_KEY, '1'); localStorage.setItem(DAY_KEY, localDate()); } catch (e) {}
      game.restart();
      if (quizLifeNote) {
        game._setLives(game.lives + 1);
        if (game.presenting) {
          eraExtra.hidden = false;
          eraExtra.textContent = 'You start with an extra life from the quiz.';
        } else {
          quizLifeNote = false;
        }
      }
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
  arm(restartBtn, restart);
  armGuide(document.getElementById('guide-open-start'), openGuide);
  armGuide(document.getElementById('guide-open-over'), openGuide);
  armGuide(guideFab, openGuide);
  armGuide(guideClose, closeGuide);
  if (dashBtn) {
    var pressDash = function (event) {
      event.stopPropagation();
      if (event.cancelable) event.preventDefault();
      if (game.paused || game.presenting) return;
      input.queueDash();
    };
    dashBtn.addEventListener('pointerdown', pressDash);
    dashBtn.addEventListener('touchstart', function (event) {
      event.stopPropagation();
    }, { passive: true });
    dashBtn.addEventListener('click', function (event) {
      event.stopPropagation();
    });
  }
  if (guideEl) {
    guideEl.addEventListener('click', function (event) {
      event.stopPropagation();
      if (event.target === guideEl) closeGuide(event);
    });
    guideEl.addEventListener('pointerup', function (event) {
      event.stopPropagation();
    });
    guideEl.addEventListener('touchend', function (event) {
      event.stopPropagation();
    });
  }
  window.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && guideEl && !guideEl.hidden) closeGuide(event);
  });
  renderGuideCounts();

  migrateProgress();
  var chosen = queryLevel();
  game.levelIndex = chosen == null ? readMaxLevel() - 1 : chosen;
  lockPage();
  try {
    fit();
    game.boot();
  } catch (err) {
    if (window.onerror) window.onerror(err && err.message ? err.message : String(err), '', 0, 0);
  }
})();
