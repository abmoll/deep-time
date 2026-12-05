/* Swim by dragging, eat smaller fish, and flee the ones that are bigger.
   A touch from a bigger fish ends the run. update() does not touch the DOM. */
(function () {
  'use strict';

  var BigFish = window.BigFish;
  var clamp = BigFish.clamp;

  var SCHOOL = 9;
  var INVULN = 3;
  var LIVES = 3;
  var SIZE_RATIO = 0.036;
  var DASH_TIME = 0.26;
  var DASH_COOLDOWN = 2.6;
  var BOSS_SECONDS = 20;
  var POWER_SECONDS = { speed: 6, shield: 7, magnet: 8 };
  var POWER_COLORS = { speed: '#ffd84a', shield: '#7ef0ff', magnet: '#ff7a6a' };

  function Game(canvas, input) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = input;
    this.width = 1;
    this.height = 1;
    this.dpr = 1;
    this.insets = { top: 0, right: 0, bottom: 0, left: 0 };
    this.player = null;
    this.fish = [];
    this.bubbles = [];
    this.particles = [];
    this.popups = [];
    this.score = 0;
    this.startSize = 12;
    this.started = false;
    this.over = false;
    this.lives = LIVES;
    this.invuln = 0;
    this.shake = 0;
    this.flash = 0;
    this.time = 0;
    this.onChange = null;
    this.onOver = null;
    this.onLives = null;
    this.onCard = null;
    this.onLevel = null;
    this.onFact = null;
    this.onFrenzy = null;
    this.seen = {};
    this.factsTold = {};
    this.levelIndex = 0;
    this.presenting = false;
    this.bonusIn = 55;
    this._chain = 0;
    this._lastEat = -10;
    this.onDiscover = null;
    this.onBoss = null;
    this.onWin = null;
    this.onFrame = null;
    this.paused = false;
    this.pickups = [];
    this.powers = { speed: 0, shield: 0, magnet: 0 };
    this.powerIn = 20;
    this.dashT = 0;
    this.dashCd = 0;
    this.boss = null;
    this.won = false;
    this._running = false;
    this._last = 0;
  }

  Game.prototype._short = function () {
    return Math.min(this.width, this.height);
  };

  Game.prototype._baseSize = function () {
    return this._short() * SIZE_RATIO;
  };

  Game.prototype._topSpeed = function () {
    var size = this.player ? this.player.size : this.startSize;
    return 230 * Math.pow(this.startSize / Math.max(size, 1), 0.2);
  };

  Game.prototype.resize = function (width, height, dpr, insets) {
    var prevW = this.width;
    var prevH = this.height;
    var nextW = Math.max(1, width);
    var nextH = Math.max(1, height);
    var same = Math.abs(prevW - nextW) < 0.5 && Math.abs(prevH - nextH) < 0.5;
    this.width = nextW;
    this.height = nextH;
    this.dpr = dpr || 1;
    this.insets = insets || this.insets;

    if (this.player && !same && prevW > 1 && prevH > 1) {
      var sx = nextW / prevW;
      var sy = nextH / prevH;
      var sizeScale = Math.min(nextW, nextH) / Math.min(prevW, prevH);
      this.player.x *= sx;
      this.player.y *= sy;
      this.player.size *= sizeScale;
      this.startSize *= sizeScale;
      for (var i = 0; i < this.fish.length; i++) {
        this.fish[i].x *= sx;
        this.fish[i].y *= sy;
        this.fish[i].size *= sizeScale;
      }
    }
    if (this.player) this._clampPlayer();
  };

  Game.prototype._level = function () {
    var levels = BigFish.LEVELS;
    if (!levels || !levels.length) return null;
    if (this.levelIndex < 0 || this.levelIndex >= levels.length) return levels[0];
    return levels[this.levelIndex];
  };

  Game.prototype._syncPlayerForm = function () {
    var level = this._level();
    this.player.form = level && level.playerForm ? level.playerForm : 'fish';
    this.player.species = 0;
    this.player.player = true;
  };

  Game.prototype._showCard = function () {
    var level = this._level();
    this.seen = this.seen || {};
    if (level) {
      this.seen['era:' + level.id] = true;
      if (level.playerForm && level.playerForm !== 'fish') {
        this.seen[level.playerForm] = true;
        if (this.onDiscover) this.onDiscover(level.playerForm);
      }
    }
    if (this.eraFresh && !this.eraFresh(level)) {
      this.presenting = false;
      if (this.onLevel) this.onLevel(level);
      if (this.onBanner) this.onBanner(level);
      return;
    }
    this.presenting = true;
    this._cardShownAt = Date.now();
    if (this.onCard) this.onCard(level, true);
    if (this.onLevel) this.onLevel(level);
  };

  Game.prototype.dismissCard = function () {
    if (!this.presenting) return;
    if (Date.now() - (this._cardShownAt || 0) < 500) return;
    this.presenting = false;
    if (this.onCard) this.onCard('', false);
  };

  Game.prototype.boot = function () {
    if (this.levelIndex == null || this.levelIndex < 0) this.levelIndex = 0;
    this._bootLevel = this.levelIndex;
    this._buildPlayer();
    this._syncPlayerForm();
    this._fillSchool(false);
    this.bubbles = [];
    var b;
    for (b = 0; b < 14; b++) this.bubbles.push(this._makeBubble(true));
    this.started = false;
    this.over = false;
    this.lives = LIVES;
    this.invuln = 0;
    this.shake = 0;
    this.flash = 0;

    this._running = true;
    this._last = performance.now();
    var self = this;
    var loop = function (now) {
      if (!self._running) return;
      var dt = (now - self._last) / 1000;
      self._last = now;
      if (document.hidden) {
        self.input.release();
        requestAnimationFrame(loop);
        return;
      }
      if (dt > 0.05) dt = 0.05;
      if (dt < 0) dt = 0;
      self.update(dt);
      self.draw();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  };

  Game.prototype.start = function () {
    this.started = true;
    this.over = false;
    this._setLives(LIVES);
    this.invuln = INVULN;
    this.shake = 0;
    this.flash = 0;
    this.seen = {};
    this.factsTold = {};
    this._chain = 0;
    this._lastEat = -10;
    this.bonusIn = 45 + Math.random() * 30;
    this.won = false;
    this._resetExtras(false);
    this._separateFromPlayer();
    this._showCard();
    this._emit();
  };

  Game.prototype.restart = function () {
    this.score = 0;
    this.levelStartScore = 0;
    this.particles = [];
    this.popups = [];
    this.levelIndex = 0;
    this._buildPlayer();
    this._syncPlayerForm();
    this._fillSchool(false);
    this.started = true;
    this.over = false;
    this._setLives(LIVES);
    this.invuln = INVULN;
    this.shake = 0;
    this.flash = 0;
    this.input.release();
    this.seen = {};
    this.factsTold = {};
    this._chain = 0;
    this._lastEat = -10;
    this.bonusIn = 45 + Math.random() * 30;
    this.won = false;
    this._resetExtras(false);
    this._separateFromPlayer();
    this._giveHuntersRoom();
    this._showCard();
    this._emit();
  };

  Game.prototype._resetExtras = function (keepPowers) {
    this.pickups = [];
    if (!keepPowers) this.powers = { speed: 0, shield: 0, magnet: 0 };
    this.powerIn = 18 + Math.random() * 10;
    this.dashT = 0;
    this.dashCd = 0;
    this.boss = null;
    this._bossDoneAt = -1;
    if (this.input && this.input.takeDash) this.input.takeDash();
  };

  Game.prototype._buildPlayer = function () {
    this.startSize = this._baseSize();
    this.player = BigFish.createFish({
      x: this.width / 2,
      y: this.height / 2,
      vx: 0,
      size: this.startSize,
      species: 0,
      player: true
    });
    this.player.angle = 0;
  };

  Game.prototype._fillSchool = function (offscreen) {
    this.fish = [];
    var level = this._level();
    this._schoolSea = level && level.sea ? level.sea : 'early';
    var i;
    if (level && level.sea === 'cambrian') {
      var roster = [
        { rel: 0.36, form: 'plankton' },
        { rel: 0.44, form: 'plankton' },
        { rel: 0.58, form: 'hallucigenia' },
        { rel: 0.7, form: 'trilobite' },
        { rel: 0.82, form: 'hallucigenia' },
        { rel: 0.9, form: 'trilobite' },
        { rel: 1.32, form: 'opabinia' },
        { rel: 1.7, form: 'trilobite' },
        { rel: 2.15, form: 'anomalocaris' }
      ];
      for (i = 0; i < roster.length; i++) {
        var entry = roster[i];
        var castKind = entry.rel < 1 ? 'prey' : 'hunter';
        this.fish.push(this._spawn(offscreen, castKind, entry.rel, i, entry.form));
      }
      return;
    }
    if (level && level.sea === 'early') {
      var cast = [
        { rel: 0.5, form: 'doryaspis' },
        { rel: 0.58, form: 'materpiscis' },
        { rel: 0.68, form: 'doryaspis' },
        { rel: 0.76, form: 'gemuendina' },
        { rel: 0.86, form: 'materpiscis' },
        { rel: 0.92, form: 'gemuendina' },
        { rel: 1.65, form: 'bothriolepis' },
        { rel: 1.9, form: 'orthocone' },
        { rel: 2.15, form: 'orthocone' }
      ];
      for (i = 0; i < cast.length; i++) {
        this.fish.push(this._spawn(offscreen, cast[i].rel < 1 ? 'prey' : 'hunter', cast[i].rel, i, cast[i].form));
      }
      return;
    }
    var plan = [0.5, 0.58, 0.68, 0.76, 0.86, 0.92, 1.65, 1.9, 2.15];
    for (i = 0; i < SCHOOL; i++) {
      var rel = plan[i] || 0.7;
      this.fish.push(this._spawn(offscreen, rel < 1 ? 'prey' : 'hunter', rel, i));
    }
  };

  Game.prototype._ensureSchool = function () {
    var level = this._level();
    var sea = level && level.sea ? level.sea : 'early';
    if (this._schoolSea === sea) return;
    this._fillSchool(false);
  };

  Game.prototype.update = function (dt) {
    this._ensureSchool();
    if (this.presenting || this.paused) return;
    this.time += dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt);
    if (this.invuln > 0) {
      this.invuln = Math.max(0, this.invuln - dt);
    }
    if (this.player.pulse > 0) {
      this.player.pulse = Math.max(0, this.player.pulse - dt * 2.6);
    }
    this.player.shield = this.started && !this.over ? this.invuln : 0;
    if (this.started && !this.over) {
      this.bonusIn -= dt;
      if (this.bonusIn <= 0) {
        this._spawnBonus();
        this.bonusIn = 45 + Math.random() * 30;
      }
    }
    this.input.tick(dt);
    this._updatePowers(dt);
    this._updatePlayer(dt);
    this._updateSchool(dt);
    this._updateBoss(dt);
    this._updatePickups(dt);
    this._updateBubbles(dt);
    this._updateFx(dt);
    this._checkAdvance();
  };

  Game.prototype._updatePlayer = function (dt) {
    var targetX = 0;
    var targetY = 0;
    var steer = { x: 0, y: 0 };
    if (this.started && !this.over) {
      steer = this.input.steer();
      var speed = this._topSpeed() * (this.powers.speed > 0 ? 1.45 : 1);
      targetX = steer.x * speed;
      targetY = steer.y * speed;
    }
    if (this.dashCd > 0) this.dashCd = Math.max(0, this.dashCd - dt);
    var wantDash = this.input.takeDash ? this.input.takeDash() : false;
    if (wantDash && this.started && !this.over && this.dashCd <= 0) {
      var hx = steer.x;
      var hy = steer.y;
      var hl = Math.hypot(hx, hy);
      if (hl < 0.15) {
        hx = Math.cos(this.player.angle || 0);
        hy = Math.sin(this.player.angle || 0);
        hl = 1;
      }
      var burst = this._topSpeed() * 2.9;
      this.player.vx = hx / hl * burst;
      this.player.vy = hy / hl * burst;
      this.dashT = DASH_TIME;
      this.dashCd = DASH_COOLDOWN;
    }
    if (this.dashT > 0) {
      this.dashT = Math.max(0, this.dashT - dt);
      this.player.x += this.player.vx * dt;
      this.player.y += this.player.vy * dt;
      this.player.angle = Math.atan2(this.player.vy, this.player.vx);
      this.particles.push({
        x: this.player.x - Math.cos(this.player.angle) * this.player.size,
        y: this.player.y - Math.sin(this.player.angle) * this.player.size,
        vx: (Math.random() - 0.5) * 30,
        vy: (Math.random() - 0.5) * 30,
        life: 0.35,
        max: 0.35,
        r: 1.5 + Math.random() * 2,
        color: 'rgba(230, 250, 255, 0.9)'
      });
      this._clampPlayer();
      return;
    }
    var blend = 1 - Math.exp(-dt / 0.16);
    this.player.vx += (targetX - this.player.vx) * blend;
    this.player.vy += (targetY - this.player.vy) * blend;
    this.player.x += this.player.vx * dt;
    this.player.y += this.player.vy * dt;
    if (Math.hypot(this.player.vx, this.player.vy) > 6) {
      this.player.angle = Math.atan2(this.player.vy, this.player.vx);
    }
    this._clampPlayer();
  };

  /* One playable rectangle for the player and every other fish:
     below the HUD and inside the safe area. Centers may sit on
     that edge, so a body can reach it. */
  Game.prototype._bounds = function () {
    var left = this.insets.left || 0;
    var top = this.insets.top || 0;
    var right = this.width - (this.insets.right || 0);
    var bottom = this.height - (this.insets.bottom || 0);
    if (!(right > left + 8)) {
      left = 0;
      right = this.width;
    }
    if (!(bottom > top + 8)) {
      top = 0;
      bottom = this.height;
    }
    return { left: left, top: top, right: right, bottom: bottom };
  };

  Game.prototype._edgeMargin = function () {
    return Math.max(40, Math.min(78, this._short() * 0.13));
  };

  Game.prototype._clampPlayer = function () {
    var box = this._bounds();
    this.player.x = clamp(this.player.x, box.left, box.right);
    this.player.y = clamp(this.player.y, box.top, box.bottom);
  };

  Game.prototype._clampFish = function (fish, holdX) {
    var box = this._bounds();
    if (fish.y < box.top) {
      fish.y = box.top;
      if (fish.vy < 0) fish.vy = 0;
    } else if (fish.y > box.bottom) {
      fish.y = box.bottom;
      if (fish.vy > 0) fish.vy = 0;
    }
    if (!holdX) return;
    if (fish.x < box.left) {
      fish.x = box.left;
      if (fish.vx < 0) fish.vx = 0;
    } else if (fish.x > box.right) {
      fish.x = box.right;
      if (fish.vx > 0) fish.vx = 0;
    }
  };

  /* Fleeing fish turn before a wall and keep sliding along it. */
  Game.prototype._releaseEdge = function (fish) {
    var box = this._bounds();
    var margin = this._edgeMargin();
    var depthL = margin - (fish.x - box.left);
    var depthR = margin - (box.right - fish.x);
    var depthT = margin - (fish.y - box.top);
    var depthB = margin - (box.bottom - fish.y);
    if (depthL > 0) {
      var t = Math.min(1, depthL / margin);
      if (fish.vx < 0) fish.vx *= 1 - t;
      fish.vx += 90 * t;
    } else if (depthR > 0) {
      var tR = Math.min(1, depthR / margin);
      if (fish.vx > 0) fish.vx *= 1 - tR;
      fish.vx -= 90 * tR;
    }
    if (depthT > 0) {
      var tT = Math.min(1, depthT / margin);
      if (fish.vy < 0) fish.vy *= 1 - tT;
      fish.vy += 90 * tT;
    } else if (depthB > 0) {
      var tB = Math.min(1, depthB / margin);
      if (fish.vy > 0) fish.vy *= 1 - tB;
      fish.vy -= 90 * tB;
    }
    var near = depthL > 0 || depthR > 0 || depthT > 0 || depthB > 0;
    if (!near) return;
    if (Math.hypot(fish.vx, fish.vy) >= 34) return;
    var alongX = depthT > 0 || depthB > 0;
    var alongY = depthL > 0 || depthR > 0;
    if (alongX) {
      var dir = fish.vx < -8 ? -1 : 1;
      if (depthL > margin * 0.35) dir = 1;
      if (depthR > margin * 0.35) dir = -1;
      fish.vx = dir * 72;
    }
    if (alongY) {
      var vdir = fish.vy < -8 ? -1 : 1;
      if (depthT > margin * 0.35) vdir = 1;
      if (depthB > margin * 0.35) vdir = -1;
      fish.vy = vdir * 72;
    }
  };

  Game.prototype._updateSchool = function (dt) {
    var sense = this._short() * 0.42;
    var fleeRadius = sense * 0.62;
    var top = this._topSpeed();
    var i;
    for (i = this.fish.length - 1; i >= 0; i--) {
      var fish = this.fish[i];
      if (fish.bonus) {
        this._stepBonus(fish, dt, i);
        continue;
      }
      var dx = this.player.x - fish.x;
      var dy = this.player.y - fish.y;
      var dist = Math.hypot(dx, dy) || 0.001;
      var bigger = fish.size > this.player.size * 1.02;
      var smaller = fish.size < this.player.size * 0.98;
      var live = this.started && !this.over;
      var wander = Math.sin(this.time * 1.3 + fish.phase) * 18;
      var wantX = fish.cruise;
      var wantY = wander;

      if (live && bigger && dist < sense) {
        var chase = top * 0.63;
        wantX = dx / dist * chase;
        wantY = dy / dist * chase;
      } else if (live && smaller && dist < fleeRadius) {
        var flee = Math.min(top * 0.58, Math.abs(fish.cruise) + 36);
        wantX = (-dx / dist) * flee;
        wantY = (-dy / dist) * flee;
      }

      var fleeing = live && smaller && dist < fleeRadius;
      var magnetR = this._short() * 0.4;
      if (live && smaller && this.powers.magnet > 0 && dist < magnetR) {
        var pull = top * 0.62;
        wantX = dx / dist * pull;
        wantY = dy / dist * pull;
        fleeing = false;
      }
      if (fleeing) {
        var steered = this._steerOffWall(fish, wantX, wantY);
        wantX = steered.x;
        wantY = steered.y;
      }
      if (fish.form === 'hallucigenia' && !fleeing && !(live && bigger && dist < sense)) {
        wantX *= 0.4;
        var floorY = this._bounds().bottom - Math.max(12, fish.size);
        wantY += (floorY - fish.y) * 0.9;
      }

      var turn = 1 - Math.exp(-dt / 0.28);
      fish.vx += (wantX - fish.vx) * turn;
      fish.vy += (wantY - fish.vy) * turn;
      fish.x += fish.vx * dt;
      fish.y += fish.vy * dt;

      if (fleeing) this._releaseEdge(fish);
      this._clampFish(fish, fleeing);
      if (Math.hypot(fish.vx, fish.vy) > 4) {
        fish.angle = Math.atan2(fish.vy, fish.vx);
      }

      var box = this._bounds();
      var chasing = live && bigger && dist < sense;
      var offX = fish.x < box.left - 4 || fish.x > box.right + 4;
      if (!chasing && !fleeing && offX) {
        var inward = (fish.x < box.left && fish.vx > 12) || (fish.x > box.right && fish.vx < -12);
        var exit = Math.max(48, fish.size * 3);
        var far = fish.x < -exit || fish.x > this.width + exit;
        if (far || !inward) {
          var kind = fish.size < this.player.size * 0.98 ? 'prey' : 'hunter';
          if (kind === 'hunter' && (Math.random() < 0.3 || this.boss)) kind = 'prey';
          this.fish[i] = this._spawn(true, kind);
          continue;
        }
      }

      if (!live || this.over) continue;
      if (bigger) {
        if (this.invuln <= 0 && this.dashT <= 0 && this._overlaps(this.player, fish)) {
          if (this.powers.shield > 0) this._deflect(fish);
          else this._caught(fish);
        }
      } else if (smaller && this._overlaps(this.player, fish)) {
        this._eat(i);
      }
    }

    while (this.fish.length < SCHOOL) {
      this.fish.push(this._spawn(true, this._rollKind()));
    }
  };

  Game.prototype._setLives = function (n) {
    this.lives = n;
    if (this.onLives) this.onLives();
  };

  Game.prototype._shove = function (fish) {
    var dx = fish.x - this.player.x;
    var dy = fish.y - this.player.y;
    if (Math.abs(dx) + Math.abs(dy) < 1) {
      dx = 1;
      dy = 0;
    }
    var dist = Math.hypot(dx, dy) || 1;
    var push = Math.max(90, this._short() * 0.28);
    fish.x += dx / dist * push;
    fish.y += dy / dist * push;
    fish.vx = dx / dist * 150;
    fish.vy = dy / dist * 150;
    fish.cruise = fish.vx > 0 ? Math.abs(fish.cruise || 60) : -Math.abs(fish.cruise || 60);
  };

  Game.prototype._caught = function (fish) {
    if (this.over || !this.started || this.invuln > 0) return;
    if (this.onDiscover && BigFish.factKey) this.onDiscover(BigFish.factKey(fish));
    this._shove(fish);
    this.lives -= 1;
    this.shake = 0.42;
    this.flash = 0.3;
    if (this.lives <= 0) {
      this._setLives(0);
      this._die();
      return;
    }
    this.player.x = this.width / 2;
    this.player.y = this.height / 2;
    this.player.vx = 0;
    this.player.vy = 0;
    this.invuln = INVULN;
    this.input.release();
    this._separateFromPlayer();
    this._giveHuntersRoom();
    this._setLives(this.lives);
  };

  Game.prototype._die = function () {
    if (this.over || !this.started) return;
    this.over = true;
    this.player.vx = 0;
    this.player.vy = 0;
    this.input.release();
    if (this.onOver) this.onOver();
  };

  Game.prototype._growthMult = function () {
    if (this.time - (this._lastEat || -10) > 2) this._chain = 0;
    this._chain += 1;
    this._lastEat = this.time;
    var mult = 1;
    if (this._chain >= 5) mult = 2;
    else if (this._chain >= 3) mult = 1.5;
    if (this.onFrenzy) this.onFrenzy(mult >= 1.5 ? mult : 0);
    return mult;
  };

  Game.prototype._eat = function (index) {
    var fish = this.fish[index];
    var bonus = !!fish.bonus;
    if (bonus) {
      this.score += 25;
      this._growthMult();
      this.popups.push({
        x: fish.x,
        y: fish.y,
        text: '+25 Bonus!',
        life: 1.1,
        max: 1.1
      });
      this._burst(fish.x, fish.y, '#ffe08a');
      this.fish.splice(index, 1);
      this._emit();
      return;
    }
    var gained = Math.max(this.startSize * 0.07, fish.size * 0.28) * this._growthMult();
    var cap = this._short() * 0.09;
    this.player.size = Math.min(cap, this.player.size + gained);
    this.player.pulse = 1;
    var points = Math.max(1, Math.round(fish.size));
    this.score += points;
    this._noteFact(fish);
    var look = BigFish.SPECIES[fish.species] || BigFish.SPECIES[0];
    this._burst(fish.x, fish.y, look.mid);
    this.fish[index] = this._spawn(true, this._rollKind());
    this._emit();
  };

  Game.prototype._spawnBonus = function () {
    var dir = Math.random() < 0.5 ? 1 : -1;
    var size = this.player.size * (1.2 + Math.random() * 0.25);
    var fish = this._spawn(true, 'prey', size / Math.max(this.player.size, 1), null, 'bonus');
    fish.size = size;
    fish.bonus = true;
    fish.bonusLeft = 8;
    fish.form = 'bonus';
    fish.cruise = dir * 150;
    fish.vx = fish.cruise;
    fish.x = dir > 0 ? -size * 2 : this.width + size * 2;
    fish.y = this._lane(size);
    this.fish.push(fish);
  };

  Game.prototype._stepBonus = function (fish, dt, index) {
    fish.bonusLeft -= dt;
    this.particles.push({
      x: fish.x,
      y: fish.y,
      vx: (Math.random() - 0.5) * 12,
      vy: (Math.random() - 0.5) * 12,
      life: 0.45,
      max: 0.45,
      r: 2.4,
      color: Math.random() < 0.5 ? '#7ef6ff' : '#ffe14a'
    });
    fish.vx = fish.cruise || 150;
    fish.vy = Math.sin(this.time * 3 + fish.phase) * 60;
    fish.x += fish.vx * dt;
    fish.y += fish.vy * dt;
    this._clampFish(fish, false);
    if (Math.hypot(fish.vx, fish.vy) > 4) fish.angle = Math.atan2(fish.vy, fish.vx);
    var gone = fish.bonusLeft <= 0 || fish.x < -70 || fish.x > this.width + 70;
    if (gone) {
      this.fish.splice(index, 1);
      return;
    }
    if (this.started && !this.over && this._overlaps(this.player, fish)) this._eat(index);
  };

  Game.prototype._noteFact = function (fish) {
    var key = BigFish.factKey ? BigFish.factKey(fish) : '';
    if (!key) return;
    this.seen = this.seen || {};
    this.seen[key] = true;
    if (this.onDiscover) this.onDiscover(key);
    this.factsTold = this.factsTold || {};
    if (this.factsTold[key]) return;
    this.factsTold[key] = true;
    var entry = BigFish.FACTS ? BigFish.FACTS[key] : null;
    if (entry && this.onFact) this.onFact(fish.x, fish.y, entry);
  };

  Game.prototype._overlaps = function (a, b) {
    var dx = a.x - b.x;
    var dy = a.y - b.y;
    var reach = (a.size + b.size) * 0.72;
    return dx * dx + dy * dy <= reach * reach;
  };

  Game.prototype._spawn = function (offscreen, kind, rel, slot, form) {
    var playerSize = this.player ? this.player.size : this.startSize;
    if (rel == null) {
      rel = kind === 'hunter'
        ? 1.35 + Math.random() * 0.8
        : 0.46 + Math.random() * 0.36;
    }
    var size = playerSize * rel;
    var cap = this._short() * 0.11;
    size = clamp(size, 4.5, cap);
    if (kind === 'hunter' && size <= playerSize * 1.15) {
      size = Math.min(cap, playerSize * 1.4);
    }
    if (kind === 'prey' && size >= playerSize * 0.92) {
      size = Math.max(4.5, playerSize * 0.7);
    }

    var dir = Math.random() < 0.5 ? 1 : -1;
    var speed = 48 + Math.random() * 42;
    var x;
    var y = this._lane(size);
    if (offscreen) {
      x = dir > 0 ? -size * 3 : this.width + size * 3;
    } else {
      var placed = this._place(size, slot);
      x = placed.x;
      y = placed.y;
      dir = x < this.width / 2 ? 1 : -1;
    }

    var picked = form ? { form: form, species: 0 } : this._pickForm(kind);
    if (picked.form === 'anomalocaris') size = Math.max(size, Math.min(this._short() * 0.11, playerSize * 1.9));
    if (picked.form === 'plankton') size = Math.min(size, Math.max(4.5, playerSize * 0.42));
    if (picked.form === 'hallucigenia') {
      size = Math.min(size, playerSize * 0.9);
      speed *= 0.45;
    }
    var made = BigFish.createFish({
      x: x,
      y: y,
      vx: dir * speed,
      size: size,
      species: picked.species,
      form: picked.form
    });
    if (picked.form === 'hallucigenia') {
      made.cruise *= 0.45;
      made.vx *= 0.45;
    }
    return made;
  };

  Game.prototype._pickForm = function (kind) {
    var level = this._level();
    if (level && level.sea === 'cambrian') {
      if (kind === 'hunter') {
        var roll = Math.random();
        if (roll < 0.55) return { form: 'anomalocaris', species: 0 };
        if (roll < 0.8) return { form: 'opabinia', species: 0 };
        return { form: 'trilobite', species: 0 };
      }
      var preyRoll = Math.random();
      if (preyRoll < 0.4) return { form: 'plankton', species: 0 };
      if (preyRoll < 0.7) return { form: 'hallucigenia', species: 0 };
      return { form: 'trilobite', species: 0 };
    }
    if (level && level.sea === 'early') {
      var r = Math.random();
      /* Age of Fishes: small Doryaspis, Materpiscis and Gemuendina are prey;
         big orthocone nautiloids and Bothriolepis are the threats. */
      if (kind === 'hunter') return { form: r < 0.6 ? 'orthocone' : 'bothriolepis', species: 0 };
      if (r < 0.36) return { form: 'doryaspis', species: 0 };
      if (r < 0.7) return { form: 'materpiscis', species: 0 };
      return { form: 'gemuendina', species: 0 };
    }
    if (!level || level.playerForm === 'fish') {
      return {
        form: 'fish',
        species: 1 + Math.floor(Math.random() * (BigFish.SPECIES.length - 1))
      };
    }
    var form;
    if (kind === 'hunter') form = Math.random() < 0.62 ? 'placoderm' : 'eurypterid';
    else form = Math.random() < 0.7 ? 'cephalaspis' : 'eurypterid';
    return { form: form, species: 0 };
  };

  Game.prototype._checkAdvance = function () {
    if (!this.started || this.over || this.presenting) return;
    if (this.boss) return;
    var level = this._level();
    if (!level) return;
    var points = this.score - (this.levelStartScore || 0);
    var last = !BigFish.LEVELS || this.levelIndex >= BigFish.LEVELS.length - 1;
    if (level.goal == null) {
      if (last && level.boss && level.bossAt != null && !this.won && points >= level.bossAt) this._startBoss();
      return;
    }
    if (points < level.goal) return;
    if (level.boss && this._bossDoneAt !== this.levelIndex) {
      this._startBoss();
      return;
    }
    if (last) return;
    this._advance();
  };

  Game.prototype._rollKind = function () {
    if (this.boss) return 'prey';
    return Math.random() < 0.74 ? 'prey' : 'hunter';
  };

  /* A shield bump: the hunter bounces off and no life is lost. */
  Game.prototype._deflect = function (fish) {
    this._shove(fish);
    this.shake = Math.max(this.shake, 0.15);
    this._burst(this.player.x, this.player.y, POWER_COLORS.shield);
  };

  /* Boss: one huge era predator chases for BOSS_SECONDS. It cannot be
     eaten. Survive the chase and the level ends. */
  Game.prototype._startBoss = function () {
    var level = this._level();
    if (!level || !level.boss) return;
    var spec = level.boss;
    var size = Math.min(this._short() * 0.16, Math.max(this.player.size * 2.6, this._short() * 0.12));
    var fromLeft = this.player.x > this.width / 2;
    var fish = BigFish.createFish({
      x: fromLeft ? -size * 2.2 : this.width + size * 2.2,
      y: this._lane(size),
      vx: fromLeft ? 60 : -60,
      size: size,
      species: 0,
      form: spec.form
    });
    fish.boss = true;
    fish.guideKey = spec.key;
    var i;
    for (i = 0; i < this.fish.length; i++) {
      var other = this.fish[i];
      if (!other.bonus && other.size > this.player.size * 1.02) this.fish[i] = this._spawn(true, 'prey');
    }
    this.boss = {
      fish: fish,
      left: spec.seconds || BOSS_SECONDS,
      total: spec.seconds || BOSS_SECONDS,
      stun: 0,
      name: spec.name,
      key: spec.key
    };
    if (this.onDiscover) this.onDiscover(spec.key);
    if (this.onBoss) this.onBoss(spec, true);
  };

  Game.prototype._updateBoss = function (dt) {
    var boss = this.boss;
    if (!boss) return;
    var fish = boss.fish;
    var live = this.started && !this.over;
    if (live) boss.left -= dt;
    if (boss.stun > 0) boss.stun = Math.max(0, boss.stun - dt);
    var dx = this.player.x - fish.x;
    var dy = this.player.y - fish.y;
    var dist = Math.hypot(dx, dy) || 0.001;
    var wantX;
    var wantY;
    if (!live) {
      wantX = fish.vx;
      wantY = 0;
    } else if (boss.stun > 0) {
      wantX = -dx / dist * 70;
      wantY = -dy / dist * 70;
    } else {
      var chase = this._topSpeed() * 0.7;
      wantX = dx / dist * chase;
      wantY = dy / dist * chase;
    }
    var turn = 1 - Math.exp(-dt / 0.55);
    fish.vx += (wantX - fish.vx) * turn;
    fish.vy += (wantY - fish.vy) * turn;
    fish.x += fish.vx * dt;
    fish.y += fish.vy * dt;
    var box = this._bounds();
    if (fish.x > box.left && fish.x < box.right) this._clampFish(fish, true);
    if (Math.hypot(fish.vx, fish.vy) > 4) fish.angle = Math.atan2(fish.vy, fish.vx);
    if (!live) return;
    if (boss.left <= 0) {
      this._bossSurvived();
      return;
    }
    var reach = (fish.size * 0.95 + this.player.size) * 0.72;
    var hit = dx * dx + dy * dy <= reach * reach;
    if (hit && boss.stun <= 0 && this.invuln <= 0 && this.dashT <= 0) {
      boss.stun = 1.6;
      if (this.powers.shield > 0) {
        this._deflect(fish);
      } else {
        this._caught(fish);
      }
    }
  };

  Game.prototype._bossSurvived = function () {
    var boss = this.boss;
    this.boss = null;
    this._bossDoneAt = this.levelIndex;
    var level = this._level();
    var last = !BigFish.LEVELS || this.levelIndex >= BigFish.LEVELS.length - 1;
    this.score += 50;
    this.popups.push({ x: this.player.x, y: this.player.y - 30, text: 'Survived! +50', life: 1.6, max: 1.6 });
    this._burst(this.player.x, this.player.y, '#ffe08a');
    this._emit();
    if (this.onBoss) this.onBoss(level ? level.boss : null, false);
    if (last) {
      this.won = true;
      if (this.onWin) this.onWin(level, boss);
      return;
    }
    this._advance();
  };

  /* Power-ups: a rare glowing pickup drifts in. Speed, shield, or magnet. */
  Game.prototype._updatePowers = function (dt) {
    var k;
    for (k in this.powers) {
      if (this.powers[k] > 0) this.powers[k] = Math.max(0, this.powers[k] - dt);
    }
    if (!this.started || this.over) return;
    this.powerIn -= dt;
    if (this.powerIn > 0 || this.pickups.length) return;
    this.powerIn = 22 + Math.random() * 14;
    this._spawnPickup();
  };

  Game.prototype._spawnPickup = function (type) {
    var types = ['speed', 'shield', 'magnet'];
    if (!type) type = types[Math.floor(Math.random() * types.length)];
    var box = this._bounds();
    var x = 0;
    var y = 0;
    var tries;
    for (tries = 0; tries < 12; tries++) {
      x = box.left + 40 + Math.random() * Math.max(1, box.right - box.left - 80);
      y = box.top + 40 + Math.random() * Math.max(1, box.bottom - box.top - 80);
      if (Math.hypot(x - this.player.x, y - this.player.y) > this._short() * 0.3) break;
    }
    var pickup = { type: type, x: x, y: y, baseY: y, life: 11, max: 11, phase: Math.random() * 6 };
    this.pickups.push(pickup);
    return pickup;
  };

  Game.prototype._updatePickups = function (dt) {
    var i;
    for (i = this.pickups.length - 1; i >= 0; i--) {
      var item = this.pickups[i];
      item.life -= dt;
      item.y = item.baseY + Math.sin(this.time * 2 + item.phase) * 8;
      if (item.life <= 0) {
        this.pickups.splice(i, 1);
        continue;
      }
      if (!this.started || this.over) continue;
      var reach = this.player.size + 18;
      if (Math.hypot(item.x - this.player.x, item.y - this.player.y) <= reach) {
        this.powers[item.type] = POWER_SECONDS[item.type];
        this._burst(item.x, item.y, POWER_COLORS[item.type]);
        var label = item.type === 'speed' ? 'Speed burst!' : item.type === 'shield' ? 'Shield!' : 'Prey magnet!';
        this.popups.push({ x: item.x, y: item.y - 18, text: label, life: 1.2, max: 1.2 });
        this.pickups.splice(i, 1);
      }
    }
  };

  Game.prototype._advance = function () {
    var keepLives = this.lives;
    var keepScore = this.score;
    this.levelIndex += 1;
    this.levelStartScore = keepScore;
    this.player.size = this._baseSize();
    this.startSize = this.player.size;
    this.player.x = this.width / 2;
    this.player.y = this.height / 2;
    this.player.vx = 0;
    this.player.vy = 0;
    this._syncPlayerForm();
    this._fillSchool(false);
    this.lives = keepLives;
    this.score = keepScore;
    this._resetExtras(false);
    this._separateFromPlayer();
    this._showCard();
    this._emit();
    if (this.onLives) this.onLives();
  };

  Game.prototype._steerOffWall = function (fish, wantX, wantY) {
    var box = this._bounds();
    var margin = this._edgeMargin();
    var depthL = margin - (fish.x - box.left);
    var depthR = margin - (box.right - fish.x);
    var depthT = margin - (fish.y - box.top);
    var depthB = margin - (box.bottom - fish.y);
    var push = Math.max(64, Math.hypot(wantX, wantY));
    if (depthL > 0) {
      if (wantX < 0) wantX = 0;
      wantX += push * Math.min(1, depthL / margin);
    } else if (depthR > 0) {
      if (wantX > 0) wantX = 0;
      wantX -= push * Math.min(1, depthR / margin);
    }
    if (depthT > 0) {
      if (wantY < 0) wantY = 0;
      wantY += push * Math.min(1, depthT / margin);
    } else if (depthB > 0) {
      if (wantY > 0) wantY = 0;
      wantY -= push * Math.min(1, depthB / margin);
    }
    var near = depthL > 0 || depthR > 0 || depthT > 0 || depthB > 0;
    if (near && Math.hypot(wantX, wantY) < 48) {
      if (depthT > 0 || depthB > 0) wantX += depthR > depthL ? -72 : 72;
      if (depthL > 0 || depthR > 0) wantY += depthB > depthT ? -72 : 72;
    }
    return { x: wantX, y: wantY };
  };

  Game.prototype._place = function (size, slot) {
    var index = slot == null ? Math.floor(Math.random() * SCHOOL) : slot;
    var box = this._bounds();
    var x = box.left + ((index + 0.5) / SCHOOL) * (box.right - box.left);
    var y = this._lane(size);
    if (this.player && Math.hypot(x - this.player.x, y - this.player.y) < this.player.size + size + 40) {
      y = y < (box.top + box.bottom) / 2 ? y + (box.bottom - box.top) * 0.22 : y - (box.bottom - box.top) * 0.22;
      y = clamp(y, box.top, box.bottom);
    }
    x = clamp(x, box.left, box.right);
    return { x: x, y: y };
  };

  Game.prototype._lane = function (size) {
    var box = this._bounds();
    var pad = Math.min(Math.max(4, size * 0.45), (box.bottom - box.top) * 0.2);
    var top = box.top + pad;
    var bottom = box.bottom - pad;
    if (bottom <= top) return (box.top + box.bottom) / 2;
    return top + Math.random() * (bottom - top);
  };

  Game.prototype._giveHuntersRoom = function () {
    var sense = this._short() * 0.42;
    var i;
    for (i = 0; i < this.fish.length; i++) {
      var fish = this.fish[i];
      if (fish.size <= this.player.size * 1.02) continue;
      var dx = fish.x - this.player.x;
      var dy = fish.y - this.player.y;
      var dist = Math.hypot(dx, dy) || 0.001;
      if (dist >= sense) continue;
      if (fish.x < this.player.x) {
        fish.x = -fish.size * 2;
        fish.cruise = Math.abs(fish.cruise);
      } else {
        fish.x = this.width + fish.size * 2;
        fish.cruise = -Math.abs(fish.cruise);
      }
      fish.vx = fish.cruise;
      var box = this._bounds();
      fish.y = clamp(fish.y, box.top, box.bottom);
    }
  };

  Game.prototype._separateFromPlayer = function () {
    var box = this._bounds();
    var i;
    for (i = 0; i < this.fish.length; i++) {
      var fish = this.fish[i];
      var dx = fish.x - this.player.x;
      var dy = fish.y - this.player.y;
      var min = this.player.size + fish.size + 36;
      if (dx * dx + dy * dy >= min * min) continue;
      fish.x = this.player.x + (dx === 0 ? min : Math.sign(dx) * min);
      fish.y = clamp(fish.y, box.top, box.bottom);
    }
  };

  Game.prototype._makeBubble = function (anywhere) {
    return {
      x: Math.random() * this.width,
      y: anywhere ? Math.random() * this.height : this.height + 8,
      r: 1.2 + Math.random() * 2.6,
      speed: 14 + Math.random() * 26,
      phase: Math.random() * Math.PI * 2
    };
  };

  Game.prototype._updateBubbles = function (dt) {
    var i;
    for (i = 0; i < this.bubbles.length; i++) {
      var bubble = this.bubbles[i];
      bubble.y -= bubble.speed * dt;
      bubble.x += Math.sin(this.time * 1.4 + bubble.phase) * 10 * dt;
      if (bubble.y < -12) {
        bubble.y = this.height + 8;
        bubble.x = Math.random() * this.width;
      }
    }
  };

  Game.prototype._updateFx = function (dt) {
    var i;
    for (i = this.particles.length - 1; i >= 0; i--) {
      var bit = this.particles[i];
      bit.life -= dt;
      if (bit.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
    }
    for (i = this.popups.length - 1; i >= 0; i--) {
      var popup = this.popups[i];
      popup.life -= dt;
      popup.y -= 36 * dt;
      if (popup.life <= 0) this.popups.splice(i, 1);
    }
  };

  Game.prototype._burst = function (x, y, color) {
    var i;
    for (i = 0; i < 8; i++) {
      var angle = (Math.PI * 2 * i) / 8;
      var speed = 24 + Math.random() * 50;
      this.particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.4,
        max: 0.4,
        r: 1.4 + Math.random() * 1.8,
        color: color
      });
    }
  };

  Game.prototype._emit = function () {
    if (this.onChange) this.onChange();
  };

  Game.prototype.draw = function () {
    var ctx = this.ctx;
    if (!ctx) return;
    var jx = 0;
    var jy = 0;
    if (this.shake > 0) {
      var amp = 7 * Math.min(1, this.shake / 0.2);
      jx = (Math.random() - 0.5) * 2 * amp;
      jy = (Math.random() - 0.5) * 2 * amp;
    }
    ctx.setTransform(this.dpr, 0, 0, this.dpr, jx * this.dpr, jy * this.dpr);
    this._drawOcean(ctx);

    var ordered = this.fish.slice().sort(function (a, b) {
      return b.size - a.size;
    });
    var i;
    for (i = 0; i < ordered.length; i++) {
      BigFish.drawFish(ctx, ordered[i], this.time);
    }
    this._drawPickups(ctx);
    if (this.boss) this._drawBoss(ctx);
    this._drawFx(ctx);
    if (this.started) {
      this._drawAura(ctx);
      BigFish.drawFish(ctx, this.player, this.time);
    }
    this._drawStick(ctx);
    this._drawPopups(ctx);
    this._drawStatus(ctx);
    if (this.onFrame) this.onFrame();
    if (this.flash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.45, this.flash * 1.5);
      ctx.fillStyle = '#ffe0d8';
      ctx.fillRect(-30, -30, this.width + 60, this.height + 60);
      ctx.restore();
    }
  };

  Game.prototype._drawIcon = function (ctx, type, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (type === 'speed') {
      ctx.fillStyle = '#fff3a0';
      ctx.strokeStyle = '#7a5200';
      ctx.lineWidth = Math.max(1, r * 0.1);
      ctx.beginPath();
      ctx.moveTo(r * 0.15, -r * 0.8);
      ctx.lineTo(-r * 0.45, r * 0.1);
      ctx.lineTo(-r * 0.02, r * 0.1);
      ctx.lineTo(-r * 0.2, r * 0.8);
      ctx.lineTo(r * 0.45, -r * 0.15);
      ctx.lineTo(r * 0.02, -r * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (type === 'shield') {
      ctx.fillStyle = '#d8fbff';
      ctx.strokeStyle = '#06506a';
      ctx.lineWidth = Math.max(1, r * 0.1);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.75);
      ctx.quadraticCurveTo(r * 0.4, -r * 0.5, r * 0.62, -r * 0.55);
      ctx.quadraticCurveTo(r * 0.62, r * 0.35, 0, r * 0.8);
      ctx.quadraticCurveTo(-r * 0.62, r * 0.35, -r * 0.62, -r * 0.55);
      ctx.quadraticCurveTo(-r * 0.4, -r * 0.5, 0, -r * 0.75);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.lineWidth = Math.max(2, r * 0.3);
      ctx.strokeStyle = '#e0403a';
      ctx.beginPath();
      ctx.arc(0, -r * 0.05, r * 0.42, Math.PI, 0, false);
      ctx.moveTo(-r * 0.42, -r * 0.05);
      ctx.lineTo(-r * 0.42, r * 0.45);
      ctx.moveTo(r * 0.42, -r * 0.05);
      ctx.lineTo(r * 0.42, r * 0.45);
      ctx.stroke();
      ctx.strokeStyle = '#eef4f8';
      ctx.beginPath();
      ctx.moveTo(-r * 0.42, r * 0.38);
      ctx.lineTo(-r * 0.42, r * 0.62);
      ctx.moveTo(r * 0.42, r * 0.38);
      ctx.lineTo(r * 0.42, r * 0.62);
      ctx.stroke();
    }
    ctx.restore();
  };

  Game.prototype._drawPickups = function (ctx) {
    var i;
    for (i = 0; i < this.pickups.length; i++) {
      var item = this.pickups[i];
      if (item.life < 2.5 && Math.sin(this.time * 18) < 0) continue;
      var r = 15;
      var glow = 0.5 + 0.5 * Math.sin(this.time * 4 + item.phase);
      ctx.save();
      ctx.globalAlpha = 0.35 + glow * 0.25;
      ctx.fillStyle = POWER_COLORS[item.type];
      ctx.beginPath();
      ctx.arc(item.x, item.y, r * 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(6, 30, 46, 0.82)';
      ctx.strokeStyle = POWER_COLORS[item.type];
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(item.x, item.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      this._drawIcon(ctx, item.type, item.x, item.y, r * 0.95);
    }
  };

  Game.prototype._drawBoss = function (ctx) {
    var fish = this.boss.fish;
    var pulse = 0.5 + 0.5 * Math.sin(this.time * 5);
    ctx.save();
    var halo = ctx.createRadialGradient(fish.x, fish.y, fish.size * 0.3, fish.x, fish.y, fish.size * 1.9);
    halo.addColorStop(0, 'rgba(255, 60, 40, ' + (0.22 + pulse * 0.16) + ')');
    halo.addColorStop(1, 'rgba(255, 60, 40, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(fish.x, fish.y, fish.size * 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (this.boss.stun > 0) ctx.globalAlpha = 0.7;
    BigFish.drawFish(ctx, fish, this.time);
    ctx.globalAlpha = 1;
  };

  Game.prototype._drawAura = function (ctx) {
    var p = this.player;
    ctx.save();
    if (this.powers.magnet > 0) {
      var ring = (this.time * 0.9) % 1;
      ctx.strokeStyle = 'rgba(255, 122, 106, ' + (0.5 * (1 - ring)) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 1.2 + ring * this._short() * 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (this.powers.speed > 0 && this.dashT <= 0 && Math.random() < 0.6) {
      this.particles.push({
        x: p.x - Math.cos(p.angle || 0) * p.size,
        y: p.y - Math.sin(p.angle || 0) * p.size,
        vx: (Math.random() - 0.5) * 20,
        vy: (Math.random() - 0.5) * 20,
        life: 0.3,
        max: 0.3,
        r: 1.5 + Math.random() * 1.5,
        color: 'rgba(255, 216, 74, 0.9)'
      });
    }
    if (this.powers.shield > 0) {
      var fading = this.powers.shield < 1.5 && Math.sin(this.time * 20) < 0;
      if (!fading) {
        var r = p.size * 1.55;
        var g = ctx.createRadialGradient(p.x, p.y, r * 0.55, p.x, p.y, r);
        g.addColorStop(0, 'rgba(126, 240, 255, 0)');
        g.addColorStop(0.8, 'rgba(126, 240, 255, 0.22)');
        g.addColorStop(1, 'rgba(200, 250, 255, 0.55)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(200, 250, 255, 0.8)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  /* Power-up timers (top left, under the HUD) and the boss chase bar. */
  Game.prototype._drawStatus = function (ctx) {
    if (!this.started) return;
    var top = (this.insets.top || 0) + 8;
    var left = (this.insets.left || 0) + 10;
    var row = 0;
    var order = ['speed', 'shield', 'magnet'];
    var i;
    ctx.save();
    ctx.font = '700 12px "Avenir Next", "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    for (i = 0; i < order.length; i++) {
      var type = order[i];
      var left_s = this.powers[type];
      if (!(left_s > 0)) continue;
      var y = top + row * 30 + 12;
      ctx.fillStyle = 'rgba(4, 22, 36, 0.62)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(left, y - 12, 104, 24, 12);
      else ctx.rect(left, y - 12, 104, 24);
      ctx.fill();
      this._drawIcon(ctx, type, left + 13, y, 10);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.fillRect(left + 28, y - 3, 46, 6);
      ctx.fillStyle = POWER_COLORS[type];
      ctx.fillRect(left + 28, y - 3, 46 * (left_s / POWER_SECONDS[type]), 6);
      ctx.fillStyle = '#f7fbff';
      ctx.textAlign = 'left';
      ctx.fillText(Math.ceil(left_s) + 's', left + 80, y + 1);
      row += 1;
    }
    if (this.boss) {
      var w = Math.min(300, this.width - 40);
      var bx = (this.width - w) / 2;
      var by = top + Math.max(84, row * 30 + 6);
      ctx.fillStyle = 'rgba(60, 6, 6, 0.7)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, w, 34, 10);
      else ctx.rect(bx, by, w, 34);
      ctx.fill();
      ctx.fillStyle = '#ffe9e4';
      ctx.textAlign = 'center';
      ctx.font = '700 13px "Avenir Next", "Segoe UI", system-ui, sans-serif';
      ctx.fillText('Survive ' + this.boss.name + '! ' + Math.max(0, Math.ceil(this.boss.left)) + 's', this.width / 2, by + 12);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(bx + 12, by + 23, w - 24, 5);
      ctx.fillStyle = '#ff7a5a';
      ctx.fillRect(bx + 12, by + 23, (w - 24) * Math.max(0, this.boss.left / this.boss.total), 5);
    }
    ctx.restore();
  };

  Game.prototype._drawStick = function (ctx) {
    var stick = this.input.visual();
    if (!stick || stick.alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, stick.alpha));
    ctx.beginPath();
    ctx.arc(stick.ox, stick.oy, stick.radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(stick.x, stick.y, stick.knob, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fill();
    ctx.restore();
  };

  Game.prototype._drawOcean = function (ctx) {
    var level = this._level();
    if (level && level.sea === 'late-devonian') {
      this._drawDevonian(ctx);
      return;
    }
    if (level && level.sea === 'cambrian') {
      this._drawCambrian(ctx);
      return;
    }
    var w = this.width;
    var h = this.height;
    var time = this.time;
    var water = ctx.createLinearGradient(0, 0, 0, h);
    water.addColorStop(0, '#8fb8f5');
    water.addColorStop(0.18, '#2f6fd0');
    water.addColorStop(0.55, '#173f9a');
    water.addColorStop(1, '#0a1c55');
    ctx.fillStyle = water;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#e7fbff';
    var ray;
    for (ray = 0; ray < 4; ray++) {
      var rx = w * (0.08 + ray * 0.24) + Math.sin(time * 0.18 + ray) * 16;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + 28, 0);
      ctx.lineTo(rx + 80, h * 0.62);
      ctx.lineTo(rx + 16, h * 0.62);
      ctx.fill();
    }
    ctx.restore();

    var sandTop = h * 0.92;
    var sand = ctx.createLinearGradient(0, sandTop, 0, h);
    sand.addColorStop(0, '#e7d3a4');
    sand.addColorStop(1, '#c4a36a');
    ctx.fillStyle = sand;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, sandTop);
    var x;
    for (x = 0; x <= w; x += 16) {
      ctx.lineTo(x, sandTop + Math.sin(x * 0.02 + time * 0.35) * 4);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    this._drawRays(ctx, w, h, 'rgba(231, 251, 255, 0.1)');
    this._drawMound(ctx, w * 0.22, sandTop, 70, 28, '#e7b48a');
    this._drawMound(ctx, w * 0.58, sandTop, 90, 34, '#d98b78');
    this._drawCoral(ctx, w * 0.34, sandTop, '#ff7a59', 1.1);
    this._drawCoral(ctx, w * 0.74, sandTop, '#ffd15a', 0.8);
    this._drawCoral(ctx, w * 0.48, sandTop, '#7fd0c4', 0.7);
    this._drawCrinoid(ctx, w * 0.16, sandTop, 0.2);
    this._drawCrinoid(ctx, w * 0.86, sandTop, 1.4);
    this._drawSeaweed(ctx, w * 0.08, h, h * 0.07, 0.2);
    this._drawSeaweed(ctx, w * 0.36, h, h * 0.045, 1.5);
    this._drawSeaweed(ctx, w * 0.7, h, h * 0.08, 2.4);
    this._drawSeaweed(ctx, w * 0.9, h, h * 0.05, 0.8);
    this._drawMotes(ctx, 'rgba(255,255,255,0.35)');

    var b;
    for (b = 0; b < this.bubbles.length; b++) {
      var bubble = this.bubbles[b];
      ctx.beginPath();
      ctx.arc(bubble.x, bubble.y, bubble.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fill();
    }
  };

  Game.prototype._drawCambrian = function (ctx) {
    var w = this.width;
    var h = this.height;
    var time = this.time;
    var water = ctx.createLinearGradient(0, 0, 0, h);
    water.addColorStop(0, '#b4f0e2');
    water.addColorStop(0.22, '#35c9bb');
    water.addColorStop(0.6, '#10868f');
    water.addColorStop(1, '#093f4d');
    ctx.fillStyle = water;
    ctx.fillRect(0, 0, w, h);
    this._drawRays(ctx, w, h, 'rgba(220, 240, 180, 0.12)');
    var bed = h * 0.84;
    var floor = ctx.createLinearGradient(0, bed, 0, h);
    floor.addColorStop(0, '#c4b48a');
    floor.addColorStop(1, '#6a5a40');
    ctx.fillStyle = floor;
    ctx.fillRect(0, bed, w, h - bed);
    ctx.fillStyle = 'rgba(90, 150, 90, 0.4)';
    var mat;
    for (mat = 0; mat < 5; mat++) {
      ctx.beginPath();
      ctx.ellipse(w * (0.1 + mat * 0.18), bed + 8, w * 0.07, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    var colors = ['#e07050', '#e0b050', '#70a8c0', '#c06080'];
    var spots = [0.14, 0.38, 0.62, 0.86];
    var sponge;
    for (sponge = 0; sponge < spots.length; sponge++) {
      this._drawSponge(ctx, w * spots[sponge], bed, colors[sponge], sponge);
    }
    this._drawMarrella(ctx, w * 0.28, bed - 18, time);
    this._drawMarrella(ctx, w * 0.72, bed - 10, time + 2);
    this._drawMotes(ctx, 'rgba(230, 240, 200, 0.4)');
  };

  Game.prototype._drawSponge = function (ctx, x, bed, color, n) {
    var sway = Math.sin(this.time * 0.7 + n) * 5;
    var top = bed - 28 - (n % 3) * 10;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, bed);
    ctx.quadraticCurveTo(x + sway, (bed + top) / 2, x + sway, top);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x + sway, top, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  Game.prototype._drawMarrella = function (ctx, x, y, time) {
    var sway = Math.sin(time * 1.3) * 4;
    ctx.strokeStyle = 'rgba(80, 50, 30, 0.55)';
    ctx.lineWidth = 1.5;
    var i;
    for (i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x - 10 + i * 6, y - 8 + sway, x - 16 + i * 10, y - 16);
      ctx.stroke();
    }
  };

  Game.prototype._drawRays = function (ctx, w, h, color) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    var ray;
    for (ray = 0; ray < 4; ray++) {
      var rx = w * (0.1 + ray * 0.22) + Math.sin(this.time * 0.15 + ray) * 14;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + 26, 0);
      ctx.lineTo(rx + 70, h * 0.55);
      ctx.lineTo(rx + 18, h * 0.55);
      ctx.fill();
    }
    ctx.restore();
  };

  Game.prototype._drawMotes = function (ctx, color) {
    ctx.fillStyle = color;
    var i;
    for (i = 0; i < 8; i++) {
      var x = (this.width * (0.05 + (i * 0.13) % 1) + this.time * (10 + i * 2)) % (this.width + 16) - 8;
      var y = this.height * (0.15 + ((i * 17) % 70) / 100) + Math.sin(this.time * 0.5 + i) * 10;
      ctx.beginPath();
      ctx.arc(x, y, 1.4 + (i % 3) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  Game.prototype._drawMound = function (ctx, x, bed, width, height, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, bed, width, height, 0, Math.PI, 0);
    ctx.fill();
  };

  Game.prototype._drawCoral = function (ctx, x, bed, color, scale) {
    var sway = Math.sin(this.time * 0.9 + x) * 3;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    var arm;
    for (arm = 0; arm < 3; arm++) {
      ctx.beginPath();
      ctx.moveTo(x, bed);
      ctx.quadraticCurveTo(x + sway + (arm - 1) * 10 * scale, bed - 18 * scale, x + (arm - 1) * 14 * scale, bed - 36 * scale);
      ctx.stroke();
    }
  };

  Game.prototype._drawCrinoid = function (ctx, x, bed, phase) {
    var stem = 46 + Math.sin(this.time + phase) * 4;
    ctx.strokeStyle = '#f2e2b0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, bed);
    ctx.lineTo(x + Math.sin(this.time * 0.8 + phase) * 6, bed - stem);
    ctx.stroke();
    var tip = bed - stem;
    var i;
    ctx.lineWidth = 1.5;
    for (i = 0; i < 5; i++) {
      var ang = (i / 5) * Math.PI - Math.PI / 2 + Math.sin(this.time + phase) * 0.2;
      ctx.beginPath();
      ctx.moveTo(x, tip);
      ctx.lineTo(x + Math.cos(ang) * 16, tip + Math.sin(ang) * 12);
      ctx.stroke();
    }
  };

  Game.prototype._drawDevonian = function (ctx) {
    var w = this.width;
    var h = this.height;
    var time = this.time;
    var water = ctx.createLinearGradient(0, 0, 0, h);
    water.addColorStop(0, '#f2dfa6');
    water.addColorStop(0.18, '#c2a455');
    water.addColorStop(0.55, '#8a6a34');
    water.addColorStop(1, '#42301a');
    ctx.fillStyle = water;
    ctx.fillRect(0, 0, w, h);
    this._drawRays(ctx, w, h, 'rgba(240, 230, 170, 0.14)');
    ctx.fillStyle = 'rgba(214, 196, 140, 0.55)';
    ctx.fillRect(0, 0, w, 18);
    var bed = h * 0.78;
    var mud = ctx.createLinearGradient(0, bed, 0, h);
    mud.addColorStop(0, '#c2a56a');
    mud.addColorStop(0.4, '#8a7048');
    mud.addColorStop(1, '#4e4634');
    ctx.fillStyle = mud;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, bed + 10);
    var x;
    for (x = 0; x <= w; x += 28) {
      ctx.lineTo(x, bed + Math.sin(x * 0.02 + time * 0.2) * 8);
    }
    ctx.lineTo(w, h);
    ctx.fill();
    var tree;
    var trunks = [0.08, 0.22, 0.78, 0.9];
    for (tree = 0; tree < trunks.length; tree++) {
      var tx = w * trunks[tree];
      var sway = Math.sin(time * 0.6 + tree) * 8;
      ctx.strokeStyle = '#6a5030';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(tx, 18);
      ctx.quadraticCurveTo(tx + sway, h * 0.12, tx + sway * 0.4, h * 0.28);
      ctx.stroke();
      ctx.fillStyle = tree % 2 ? '#6f8f3a' : '#8aaa48';
      ctx.beginPath();
      ctx.ellipse(tx + sway, 16, 22, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#3d5a30';
    ctx.lineWidth = 2;
    var reed;
    for (reed = 0; reed < 6; reed++) {
      var rx = w * (0.3 + reed * 0.07);
      ctx.beginPath();
      ctx.moveTo(rx, bed + 12);
      ctx.quadraticCurveTo(rx + Math.sin(time + reed) * 6, bed - 20, rx + 4, bed - 40);
      ctx.stroke();
    }
    this._drawMotes(ctx, 'rgba(255, 244, 210, 0.35)');
  };

  Game.prototype._drawSeaweed = function (ctx, x, h, height, phase) {
    ctx.save();
    ctx.strokeStyle = '#1c6b45';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, h);
    var segments = 4;
    var i;
    for (i = 1; i <= segments; i++) {
      var y = h - (height * i) / segments;
      var sway = Math.sin(this.time * 1.2 + phase + i) * (3 + i * 2);
      ctx.lineTo(x + sway, y);
    }
    ctx.stroke();
    ctx.restore();
  };

  Game.prototype._drawFx = function (ctx) {
    var i;
    for (i = 0; i < this.particles.length; i++) {
      var bit = this.particles[i];
      ctx.globalAlpha = Math.max(0, bit.life / bit.max);
      ctx.fillStyle = bit.color;
      ctx.beginPath();
      ctx.arc(bit.x, bit.y, bit.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  Game.prototype._drawPopups = function (ctx) {
    ctx.save();
    ctx.font = '700 16px "Avenir Next", "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var i;
    for (i = 0; i < this.popups.length; i++) {
      var popup = this.popups[i];
      ctx.globalAlpha = Math.max(0, popup.life / popup.max);
      ctx.fillStyle = '#fff8e8';
      ctx.fillText(popup.text, popup.x, popup.y);
    }
    ctx.restore();
  };

  BigFish.Game = Game;
})();
