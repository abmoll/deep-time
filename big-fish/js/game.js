/* Stage 1 rules: steer, stay on screen, eat a smaller fish, grow, score.
   Larger fish are drawn and ignored. Biting back is a later stage.
   update() does not touch the DOM, so the rules can move to native code. */
(function () {
  'use strict';

  var BigFish = window.BigFish;
  var clamp = BigFish.clamp;

  var START_SIZE = 24;
  var SCHOOL = 8;
  var PLAYER_SPEED = 250;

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
    this.startSize = START_SIZE;
    this.started = false;
    this.time = 0;
    this.onChange = null;
    this._running = false;
    this._last = 0;
  }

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
      this.player.x *= sx;
      this.player.y *= sy;
      for (var i = 0; i < this.fish.length; i++) {
        this.fish[i].x *= sx;
        this.fish[i].y *= sy;
        this.fish[i].baseY *= sy;
      }
    }
    if (this.player) this._clampPlayer();
  };

  Game.prototype.boot = function () {
    this.player = BigFish.createFish({
      x: this.width / 2,
      y: this.height / 2,
      vx: 0,
      size: this.startSize,
      palette: 0,
      wobbleAmp: 0
    });
    this.player.angle = 0;

    this.fish = [];
    var plan = [0.48, 0.58, 0.66, 0.76, 0.86, 1.28, 1.55, 1.82];
    for (var i = 0; i < SCHOOL; i++) {
      var rel = plan[i] || 0.7;
      this.fish.push(this._spawn(false, rel < 1 ? 'prey' : 'hunter', rel, i));
    }

    this.bubbles = [];
    for (var b = 0; b < 16; b++) this.bubbles.push(this._makeBubble(true));

    this._running = true;
    this._last = performance.now();
    var self = this;
    var loop = function (now) {
      if (!self._running) return;
      var dt = (now - self._last) / 1000;
      self._last = now;
      if (document.hidden) {
        self.input.releaseTransient();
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
    if (this.started) return;
    this.started = true;
    this._separateFromPlayer();
    this._offerFirstBite();
    this._emit();
  };

  Game.prototype.update = function (dt) {
    this.time += dt;
    if (this.player.pulse > 0) {
      this.player.pulse = Math.max(0, this.player.pulse - dt * 2.4);
    }
    this.input.update(dt);
    this._updatePlayer(dt);
    this._updateSchool(dt);
    this._updateBubbles(dt);
    this._updateFx(dt);
  };

  Game.prototype._updatePlayer = function (dt) {
    if (this.started) {
      var steer = this.input.steer();
      var speed = PLAYER_SPEED * Math.pow(this.startSize / this.player.size, 0.32);
      this.player.vx = steer.x * speed;
      this.player.vy = steer.y * speed;
      this.player.x += this.player.vx * dt;
      this.player.y += this.player.vy * dt;
      if (Math.hypot(this.player.vx, this.player.vy) > 12) {
        this.player.angle = Math.atan2(this.player.vy, this.player.vx);
      }
    }
    this._clampPlayer();
  };

  Game.prototype._clampPlayer = function () {
    /* Tail and nose stick out past the body, so keep the whole silhouette
       on screen and the belly above the sand. */
    var reach = this.player.size * 1.55;
    var minX = this.insets.left + reach;
    var maxX = this.width - this.insets.right - reach;
    var minY = this.insets.top + reach;
    var maxY = Math.min(
      this.height - this.insets.bottom - reach,
      this.height * 0.9 - this.player.size * 0.8
    );
    if (minX > maxX) this.player.x = this.width / 2;
    else this.player.x = clamp(this.player.x, minX, maxX);
    if (minY > maxY) this.player.y = this.height / 2;
    else this.player.y = clamp(this.player.y, minY, maxY);
  };

  Game.prototype._updateSchool = function (dt) {
    for (var i = this.fish.length - 1; i >= 0; i--) {
      var fish = this.fish[i];
      var prevY = fish.y;
      fish.x += fish.vx * dt;
      fish.wobble += fish.wobbleSpeed * dt;
      var laneTop = Math.max(fish.size + 4, this.insets.top + 6);
      var laneBottom = Math.max(laneTop + 8, Math.min(this.height * 0.88, this.height - fish.size - 8));
      var nextY = fish.baseY + Math.sin(fish.wobble) * fish.wobbleAmp;
      fish.y = clamp(nextY, laneTop, laneBottom);
      fish.vy = dt > 0 ? (fish.y - prevY) / dt : 0;
      if (Math.abs(fish.vx) + Math.abs(fish.vy) > 1) {
        fish.angle = Math.atan2(fish.vy, fish.vx);
      }

      var margin = fish.size * 3.2;
      if (fish.x < -margin || fish.x > this.width + margin) {
        var kind = fish.size < this.player.size * 0.98 ? 'prey' : 'hunter';
        this.fish[i] = this._spawn(true, kind);
        continue;
      }

      /* Larger fish are visible and harmless in this stage. */
      if (this.started && fish.size < this.player.size * 0.98 && this._overlaps(this.player, fish)) {
        this._eat(i);
      }
    }

    while (this.fish.length < SCHOOL) {
      this.fish.push(this._spawn(true, Math.random() < 0.65 ? 'prey' : 'hunter'));
    }
  };

  Game.prototype._eat = function (index) {
    var fish = this.fish[index];
    var gained = Math.max(1.5, fish.size * 0.2);
    var cap = Math.min(this.width, this.height) * 0.16;
    this.player.size = Math.min(cap, this.player.size + gained);
    this.player.pulse = 1;
    var points = Math.max(1, Math.round(fish.size));
    this.score += points;
    this._burst(fish.x, fish.y, fish.size < this.player.size ? fish.preyColor : fish.predatorColor);
    this.popups.push({
      x: fish.x,
      y: fish.y,
      text: '+' + points,
      life: 0.7,
      max: 0.7
    });
    this.fish[index] = this._spawn(true, Math.random() < 0.65 ? 'prey' : 'hunter');
    this._emit();
  };

  Game.prototype._overlaps = function (a, b) {
    var dx = a.x - b.x;
    var dy = a.y - b.y;
    var reach = (a.size + b.size) * 0.78;
    return dx * dx + dy * dy <= reach * reach;
  };

  Game.prototype._spawn = function (offscreen, kind, rel, slot) {
    var playerSize = this.player ? this.player.size : this.startSize;
    if (rel == null) {
      rel = kind === 'hunter'
        ? 1.2 + Math.random() * 0.62
        : 0.42 + Math.random() * 0.4;
    }
    var size = playerSize * rel;
    var cap = Math.min(this.width, this.height) * 0.23;
    size = clamp(size, 12, cap);
    if (kind === 'hunter' && size <= playerSize) size = Math.min(cap, playerSize * 1.18);
    if (kind === 'prey' && size >= playerSize * 0.98) size = Math.max(12, playerSize * 0.72);

    var dir = Math.random() < 0.5 ? 1 : -1;
    var speed = 42 + Math.random() * 58;
    var x;
    var y = this._lane(size);
    if (offscreen) {
      x = dir > 0 ? -size * 2.2 : this.width + size * 2.2;
    } else {
      var placed = this._place(size, slot);
      x = placed.x;
      y = placed.y;
      dir = x < this.width / 2 ? 1 : -1;
    }

    return BigFish.createFish({
      x: x,
      y: y,
      vx: dir * speed,
      size: size,
      palette: Math.floor(Math.random() * 5),
      wobbleAmp: 8 + Math.random() * 24
    });
  };

  Game.prototype._place = function (size, slot) {
    var columns = SCHOOL;
    var index = slot == null ? Math.floor(Math.random() * columns) : slot;
    var x = ((index + 0.5) / columns) * this.width;
    var y = this._lane(size);
    if (this.player && Math.hypot(x - this.player.x, y - this.player.y) < this.player.size + size + 48) {
      y = y < this.height / 2 ? y + this.height * 0.22 : y - this.height * 0.22;
      y = clamp(y, size + 8, this.height * 0.86);
    }
    return { x: x, y: y };
  };

  Game.prototype._lane = function (size) {
    var top = Math.max(size + 8, this.insets.top + size);
    var bottom = Math.min(this.height * 0.86, this.height - size - 8);
    if (bottom <= top) return this.height / 2;
    return top + Math.random() * (bottom - top);
  };

  Game.prototype._separateFromPlayer = function () {
    for (var i = 0; i < this.fish.length; i++) {
      var fish = this.fish[i];
      var dx = fish.x - this.player.x;
      var dy = fish.y - this.player.y;
      var min = this.player.size + fish.size + 28;
      if (dx * dx + dy * dy >= min * min) continue;
      var laneTop = fish.size + 6;
      var laneBottom = Math.max(laneTop + 8, this.height * 0.9 - fish.size);
      fish.y = this.player.y + (dy >= 0 ? min : -min);
      if (fish.y < laneTop || fish.y > laneBottom) {
        fish.x = this.player.x + (dx === 0 || dx > 0 ? min : -min);
        fish.y = clamp(this.player.y, laneTop, laneBottom);
      }
      fish.baseY = fish.y;
    }
  };

  Game.prototype._offerFirstBite = function () {
    var prey = null;
    for (var i = 0; i < this.fish.length; i++) {
      if (this.fish[i].size < this.player.size * 0.98) {
        if (!prey || this.fish[i].size < prey.size) prey = this.fish[i];
      }
    }
    if (!prey) return;
    prey.size = clamp(this.player.size * 0.55, 12, this.player.size * 0.8);
    prey.y = this.player.y;
    prey.baseY = this.player.y;
    prey.wobbleAmp = 0;
    prey.vx = Math.abs(prey.vx) < 40 ? 58 : Math.abs(prey.vx);
    prey.x = Math.max(prey.size + 8, this.player.x - this.player.size - prey.size - 130);
    prey.angle = 0;
  };

  Game.prototype._makeBubble = function (anywhere) {
    return {
      x: Math.random() * this.width,
      y: anywhere ? Math.random() * this.height : this.height + 8 + Math.random() * 30,
      r: 1.4 + Math.random() * 3.2,
      speed: 16 + Math.random() * 30,
      phase: Math.random() * Math.PI * 2
    };
  };

  Game.prototype._updateBubbles = function (dt) {
    for (var i = 0; i < this.bubbles.length; i++) {
      var bubble = this.bubbles[i];
      bubble.y -= bubble.speed * dt;
      bubble.x += Math.sin(this.time * 1.4 + bubble.phase) * 12 * dt;
      if (bubble.y < -12) {
        bubble.y = this.height + 10;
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
      popup.y -= 42 * dt;
      if (popup.life <= 0) this.popups.splice(i, 1);
    }
  };

  Game.prototype._burst = function (x, y, color) {
    for (var i = 0; i < 10; i++) {
      var angle = (Math.PI * 2 * i) / 10 + Math.random() * 0.3;
      var speed = 28 + Math.random() * 70;
      this.particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45,
        max: 0.45,
        r: 2 + Math.random() * 2.5,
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
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._drawOcean(ctx);

    var ordered = this.fish.slice().sort(function (a, b) {
      return b.size - a.size;
    });
    for (var i = 0; i < ordered.length; i++) {
      var fish = ordered[i];
      var role = fish.size < this.player.size * 0.98 ? 'prey' : 'hunter';
      BigFish.drawFish(ctx, fish, this.time, role);
    }

    this._drawFx(ctx);
    BigFish.drawFish(ctx, this.player, this.time, 'player');
    this._drawStick(ctx);
    this._drawPopups(ctx);
  };

  Game.prototype._drawOcean = function (ctx) {
    var w = this.width;
    var h = this.height;
    var time = this.time;

    var water = ctx.createLinearGradient(0, 0, 0, h);
    water.addColorStop(0, '#8fd4ef');
    water.addColorStop(0.16, '#2f95c4');
    water.addColorStop(0.52, '#0d628f');
    water.addColorStop(1, '#06344d');
    ctx.fillStyle = water;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.globalAlpha = 0.09;
    ctx.fillStyle = '#e7fbff';
    var ray;
    for (ray = 0; ray < 4; ray++) {
      var rx = w * (0.08 + ray * 0.24) + Math.sin(time * 0.18 + ray) * 18;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + 34, 0);
      ctx.lineTo(rx + 96, h * 0.62);
      ctx.lineTo(rx + 18, h * 0.62);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.13;
    ctx.fillStyle = '#d8f6ff';
    var c;
    for (c = 0; c < 5; c++) {
      var cx = w * (0.12 + c * 0.18) + Math.sin(time * 0.35 + c) * 24;
      var cy = h * (0.22 + (c % 3) * 0.12) + Math.cos(time * 0.28 + c) * 16;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 54 + c * 10, 14, time * 0.08 + c, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    var sandTop = h * 0.9;
    var sand = ctx.createLinearGradient(0, sandTop, 0, h);
    sand.addColorStop(0, '#e7d3a4');
    sand.addColorStop(1, '#c4a36a');
    ctx.fillStyle = sand;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, sandTop);
    var x;
    for (x = 0; x <= w; x += 18) {
      ctx.lineTo(x, sandTop + Math.sin(x * 0.02 + time * 0.35) * 5);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    this._drawSeaweed(ctx, w * 0.1, h, 58, 0.2);
    this._drawSeaweed(ctx, w * 0.38, h, 36, 1.7);
    this._drawSeaweed(ctx, w * 0.72, h, 64, 2.8);
    this._drawSeaweed(ctx, w * 0.9, h, 42, 0.9);

    ctx.fillStyle = 'rgba(90, 60, 30, 0.28)';
    var pebbles = [[0.18, 0.95, 7], [0.46, 0.97, 5], [0.63, 0.945, 8], [0.84, 0.96, 6]];
    for (var p = 0; p < pebbles.length; p++) {
      ctx.beginPath();
      ctx.ellipse(w * pebbles[p][0], h * pebbles[p][1], pebbles[p][2], pebbles[p][2] * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    for (var b = 0; b < this.bubbles.length; b++) {
      var bubble = this.bubbles[b];
      ctx.beginPath();
      ctx.arc(bubble.x, bubble.y, bubble.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  };

  Game.prototype._drawSeaweed = function (ctx, x, h, height, phase) {
    ctx.save();
    ctx.strokeStyle = '#1c6b45';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, h);
    var segments = 4;
    for (var i = 1; i <= segments; i++) {
      var y = h - (height * i) / segments;
      var sway = Math.sin(this.time * 1.25 + phase + i) * (4 + i * 3);
      ctx.lineTo(x + sway, y);
    }
    ctx.stroke();
    ctx.restore();
  };

  Game.prototype._drawFx = function (ctx) {
    for (var i = 0; i < this.particles.length; i++) {
      var bit = this.particles[i];
      ctx.globalAlpha = Math.max(0, bit.life / bit.max);
      ctx.fillStyle = bit.color;
      ctx.beginPath();
      ctx.arc(bit.x, bit.y, bit.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  Game.prototype._drawStick = function (ctx) {
    var stick = this.input.drag();
    if (!stick) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(stick.ox, stick.oy, stick.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(stick.x, stick.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  Game.prototype._drawPopups = function (ctx) {
    ctx.save();
    ctx.font = '700 18px "Avenir Next", "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var i = 0; i < this.popups.length; i++) {
      var popup = this.popups[i];
      ctx.globalAlpha = Math.max(0, popup.life / popup.max);
      ctx.fillStyle = '#fff8e8';
      ctx.fillText(popup.text, popup.x, popup.y);
    }
    ctx.restore();
  };

  BigFish.Game = Game;
})();
