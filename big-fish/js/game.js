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
    this.onFrenzy = null;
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
      if (level.playerForm && level.playerForm !== 'fish') this.seen[level.playerForm] = true;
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
    this._separateFromPlayer();
    this._showCard();
    this._emit();
  };

  Game.prototype.restart = function () {
    this.score = 0;
    this.levelStartScore = 0;
    this.particles = [];
    this.popups = [];
    var maxLevel = this.maxLevel ? this.maxLevel() : 1;
    if (!(maxLevel >= 1)) maxLevel = 1;
    if (BigFish.LEVELS && maxLevel > BigFish.LEVELS.length) maxLevel = BigFish.LEVELS.length;
    this.levelIndex = maxLevel - 1;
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
    this._separateFromPlayer();
    this._giveHuntersRoom();
    this._showCard();
    this._emit();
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
    if (this.presenting) return;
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
    this._updatePlayer(dt);
    this._updateSchool(dt);
    this._updateBubbles(dt);
    this._updateFx(dt);
    this._checkAdvance();
  };

  Game.prototype._updatePlayer = function (dt) {
    var targetX = 0;
    var targetY = 0;
    if (this.started && !this.over) {
      var steer = this.input.steer();
      var speed = this._topSpeed();
      targetX = steer.x * speed;
      targetY = steer.y * speed;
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
          if (kind === 'hunter' && Math.random() < 0.3) kind = 'prey';
          this.fish[i] = this._spawn(true, kind);
          continue;
        }
      }

      if (!live || this.over) continue;
      if (bigger) {
        if (this.invuln <= 0 && this._overlaps(this.player, fish)) this._caught(fish);
      } else if (smaller && this._overlaps(this.player, fish)) {
        this._eat(i);
      }
    }

    while (this.fish.length < SCHOOL) {
      this.fish.push(this._spawn(true, Math.random() < 0.74 ? 'prey' : 'hunter'));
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
    this.fish[index] = this._spawn(true, Math.random() < 0.74 ? 'prey' : 'hunter');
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
    this.factsTold = this.factsTold || {};
    if (this.factsTold[key]) return;
    this.factsTold[key] = true;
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
    var level = this._level();
    if (!level || level.goal == null) return;
    if (this.score - (this.levelStartScore || 0) < level.goal) return;
    if (!BigFish.LEVELS || this.levelIndex >= BigFish.LEVELS.length - 1) return;
    this._advance();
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
    this._drawFx(ctx);
    if (this.started) BigFish.drawFish(ctx, this.player, this.time);
    this._drawStick(ctx);
    this._drawPopups(ctx);
    if (this.flash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.45, this.flash * 1.5);
      ctx.fillStyle = '#ffe0d8';
      ctx.fillRect(-30, -30, this.width + 60, this.height + 60);
      ctx.restore();
    }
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
    water.addColorStop(0, '#8fd4ef');
    water.addColorStop(0.18, '#2f95c4');
    water.addColorStop(0.55, '#0d628f');
    water.addColorStop(1, '#06344d');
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
    water.addColorStop(0, '#c6d6a4');
    water.addColorStop(0.35, '#5e8574');
    water.addColorStop(1, '#24312e');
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
    water.addColorStop(0, '#d7e2a4');
    water.addColorStop(0.18, '#7f9a62');
    water.addColorStop(0.55, '#3e5640');
    water.addColorStop(1, '#2a3124');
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
