/* Steering. Tilt when a motion sensor is really available, otherwise
   arrow keys / WASD and a touch or mouse drag. */
(function () {
  'use strict';

  var BigFish = window.BigFish = window.BigFish || {};

  var DEAD_DEG = 5;
  var FULL_DEG = 20;
  var SMOOTH_SEC = 0.08;
  var STICK_RADIUS = 96;
  var CALIBRATION_SAMPLES = 5;

  var KEYS = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    w: 'up',
    a: 'left',
    s: 'down',
    d: 'right',
    W: 'up',
    A: 'left',
    S: 'down',
    D: 'right'
  };

  function blankKeys() {
    return { up: false, down: false, left: false, right: false };
  }

  function axis(delta) {
    var mag = Math.abs(delta);
    if (mag <= DEAD_DEG) return 0;
    var t = Math.min(1, (mag - DEAD_DEG) / (FULL_DEG - DEAD_DEG));
    return Math.sign(delta) * t;
  }

  function Input() {
    this.mode = 'manual';
    this.onMode = null;
    this._canvas = null;
    this._keys = blankKeys();
    this._pointer = null;
    this._steerX = 0;
    this._steerY = 0;
    this._listening = false;
    this._trusted = false;
    this._proven = false;
    this._preferManual = false;
    this._lastSample = null;
    this._rawBeta = null;
    this._rawGamma = null;
    this._smoothBeta = null;
    this._smoothGamma = null;
    this._neutralBeta = null;
    this._neutralGamma = null;
    this._samples = [];
    this._onOrient = null;
    this._bound = false;
  }

  Input.prototype.attach = function (canvas) {
    if (this._bound) return;
    this._bound = true;
    this._canvas = canvas;
    var self = this;

    window.addEventListener('keydown', function (event) {
      self._setKey(event, true);
    });
    window.addEventListener('keyup', function (event) {
      self._setKey(event, false);
    });
    window.addEventListener('blur', function () {
      self.releaseTransient();
    });
    window.addEventListener('pointerdown', function (event) {
      self._pointerDown(event);
    });
    window.addEventListener('pointermove', function (event) {
      self._pointerMove(event);
    });
    window.addEventListener('pointerup', function (event) {
      self._pointerUp(event);
    });
    window.addEventListener('pointercancel', function (event) {
      self._pointerUp(event);
    });
  };

  /* trusted: the iOS permission prompt returned granted, so the first
     numeric reading can be believed. Other browsers must show a real
     change before tilt takes over from the keys. */
  Input.prototype.enableTilt = function (trusted) {
    this._trusted = !!trusted;
    this._listen();
  };

  Input.prototype.releaseTransient = function () {
    this._keys = blankKeys();
    this._pointer = null;
  };

  Input.prototype.steer = function () {
    return { x: this._steerX, y: this._steerY };
  };

  Input.prototype.drag = function () {
    if (!this._pointer || this.mode !== 'manual') return null;
    var dx = this._pointer.x - this._pointer.ox;
    var dy = this._pointer.y - this._pointer.oy;
    var len = Math.hypot(dx, dy);
    if (len > STICK_RADIUS && len > 0) {
      dx = dx / len * STICK_RADIUS;
      dy = dy / len * STICK_RADIUS;
    }
    return {
      ox: this._pointer.ox,
      oy: this._pointer.oy,
      x: this._pointer.ox + dx,
      y: this._pointer.oy + dy,
      radius: STICK_RADIUS
    };
  };

  Input.prototype.update = function (dt) {
    if (this.mode === 'tilt') {
      this._updateTilt(dt);
      return;
    }
    this._updateManual();
  };

  Input.prototype._listen = function () {
    if (this._listening) return;
    this._listening = true;
    var self = this;
    this._onOrient = function (event) {
      self._note(event.beta, event.gamma);
    };
    window.addEventListener('deviceorientation', this._onOrient);
  };

  Input.prototype._note = function (beta, gamma) {
    if (this._preferManual) return;
    if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return;

    if (!this._trusted && !this._proven) {
      var last = this._lastSample;
      this._lastSample = { beta: beta, gamma: gamma };
      var moved = last && (Math.abs(beta - last.beta) > 0.25 || Math.abs(gamma - last.gamma) > 0.25);
      if (!moved) return;
      this._proven = true;
    }

    this._rawBeta = beta;
    this._rawGamma = gamma;
    if (this.mode === 'tilt') return;

    this.mode = 'tilt';
    this._pointer = null;
    this._keys = blankKeys();
    this._neutralBeta = null;
    this._neutralGamma = null;
    this._samples = [];
    this._smoothBeta = null;
    this._smoothGamma = null;
    this._steerX = 0;
    this._steerY = 0;
    if (this.onMode) this.onMode('tilt');
  };

  Input.prototype._updateTilt = function (dt) {
    if (this._rawBeta == null || this._rawGamma == null) {
      this._steerX = 0;
      this._steerY = 0;
      return;
    }

    if (this._smoothBeta == null) {
      this._smoothBeta = this._rawBeta;
      this._smoothGamma = this._rawGamma;
    }

    var blend = 1 - Math.exp(-dt / SMOOTH_SEC);
    this._smoothBeta += (this._rawBeta - this._smoothBeta) * blend;
    this._smoothGamma += (this._rawGamma - this._smoothGamma) * blend;

    if (this._neutralBeta == null) {
      this._samples.push({ beta: this._smoothBeta, gamma: this._smoothGamma });
      if (this._samples.length >= CALIBRATION_SAMPLES) {
        var betaSum = 0;
        var gammaSum = 0;
        for (var i = 0; i < this._samples.length; i++) {
          betaSum += this._samples[i].beta;
          gammaSum += this._samples[i].gamma;
        }
        this._neutralBeta = betaSum / this._samples.length;
        this._neutralGamma = gammaSum / this._samples.length;
      }
      this._steerX = 0;
      this._steerY = 0;
      return;
    }

    /* gamma > 0: phone tilted to the player's right -> swim right.
       beta above the pose captured at the start: top of the phone tipped
       away (more upright) -> swim toward the top of the screen. */
    this._steerX = axis(this._smoothGamma - this._neutralGamma);
    this._steerY = axis(this._neutralBeta - this._smoothBeta);
  };

  Input.prototype._updateManual = function () {
    if (this._pointer) {
      var dx = (this._pointer.x - this._pointer.ox) / STICK_RADIUS;
      var dy = (this._pointer.y - this._pointer.oy) / STICK_RADIUS;
      var len = Math.hypot(dx, dy);
      if (len > 1) {
        dx /= len;
        dy /= len;
      }
      this._steerX = dx;
      this._steerY = dy;
      return;
    }

    var x = (this._keys.right ? 1 : 0) - (this._keys.left ? 1 : 0);
    var y = (this._keys.down ? 1 : 0) - (this._keys.up ? 1 : 0);
    var mag = Math.hypot(x, y);
    if (mag > 0) {
      x /= mag;
      y /= mag;
    }
    this._steerX = x;
    this._steerY = y;
  };

  Input.prototype._setKey = function (event, down) {
    var name = KEYS[event.key];
    if (!name) return;
    event.preventDefault();
    if (down && this.mode === 'tilt') {
      this.mode = 'manual';
      this._preferManual = true;
      this._pointer = null;
      if (this.onMode) this.onMode('manual');
    }
    if (this.mode === 'tilt') return;
    this._keys[name] = down;
  };

  Input.prototype._point = function (event) {
    var rect = this._canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top
    };
  };

  Input.prototype._pointerDown = function (event) {
    if (this.mode === 'tilt' || !this._canvas) return;
    if (event.button != null && event.button !== 0) return;
    if (this._pointer && event.pointerId !== this._pointer.id) return;
    var point = this._point(event);
    this._pointer = {
      id: event.pointerId,
      ox: point.x,
      oy: point.y,
      x: point.x,
      y: point.y
    };
    if (event.cancelable) event.preventDefault();
  };

  Input.prototype._pointerMove = function (event) {
    if (!this._pointer || event.pointerId !== this._pointer.id) return;
    var point = this._point(event);
    this._pointer.x = point.x;
    this._pointer.y = point.y;
  };

  Input.prototype._pointerUp = function (event) {
    if (!this._pointer || event.pointerId !== this._pointer.id) return;
    this._pointer = null;
  };

  BigFish.Input = Input;
})();
