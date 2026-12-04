/* Floating joystick, plus arrow keys and WASD. Dash: Space/Shift or a double tap. The stick appears where the
   thumb lands. There is no tilt control. */
(function () {
  'use strict';

  var BigFish = window.BigFish = window.BigFish || {};

  var BASE_RADIUS = 55;
  var KNOB_RADIUS = 25;
  var FADE_SEC = 0.28;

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

  function clampKnob(ox, oy, fx, fy) {
    var dx = fx - ox;
    var dy = fy - oy;
    var len = Math.hypot(dx, dy);
    if (len > BASE_RADIUS && len > 0) {
      dx = dx / len * BASE_RADIUS;
      dy = dy / len * BASE_RADIUS;
    }
    return { x: ox + dx, y: oy + dy, dx: dx, dy: dy };
  }

  function Input() {
    this._canvas = null;
    this._pointer = null;
    this._source = null;
    this._visual = null;
    this._keys = blankKeys();
    this._bound = false;
  }

  Input.prototype.attach = function (canvas) {
    if (this._bound) return;
    this._bound = true;
    this._canvas = canvas;
    var self = this;

    this._source = null;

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
    window.addEventListener('touchstart', function (event) {
      self._touchStart(event);
    }, { passive: false });
    window.addEventListener('touchmove', function (event) {
      self._touchMove(event);
    }, { passive: false });
    window.addEventListener('touchend', function (event) {
      self._touchEnd(event);
    });
    window.addEventListener('touchcancel', function (event) {
      self._touchEnd(event);
    });
    window.addEventListener('keydown', function (event) {
      if ((event.key === ' ' || event.key === 'Shift' || event.code === 'Space') && !event.repeat) {
        var t = event.target;
        if (!(t && t.closest && t.closest('button, .scrim, .guide-scrim'))) {
          self._dash = true;
          event.preventDefault();
        }
      }
      self._setKey(event, true);
    });
    window.addEventListener('keyup', function (event) {
      self._setKey(event, false);
    });
    window.addEventListener('blur', function () {
      self.release();
    });
  };

  /* Dash: Space or Shift, a double tap, or the on-screen Dash button. */
  Input.prototype.queueDash = function () {
    this._dash = true;
  };

  Input.prototype.takeDash = function () {
    var want = !!this._dash;
    this._dash = false;
    return want;
  };

  Input.prototype.release = function () {
    this._dash = false;
    this._pointer = null;
    this._source = null;
    this._keys = blankKeys();
  };

  Input.prototype.tick = function (dt) {
    if (this._pointer || !this._visual) return;
    this._visual.alpha -= dt / FADE_SEC;
    if (this._visual.alpha <= 0) this._visual = null;
  };

  Input.prototype.visual = function () {
    return this._visual;
  };

  /* Stick direction in -1..1, or the keys when the stick is up.
     Magnitude is how far the knob sits past a 10% dead zone. */
  Input.prototype.steer = function () {
    if (this._pointer && this._visual) {
      var dx = this._visual.x - this._visual.ox;
      var dy = this._visual.y - this._visual.oy;
      var dist = Math.hypot(dx, dy);
      var dead = BASE_RADIUS * 0.1;
      if (dist <= dead || dist === 0) return { x: 0, y: 0 };
      var mag = Math.min(1, (dist - dead) / (BASE_RADIUS - dead));
      return { x: dx / dist * mag, y: dy / dist * mag };
    }
    var x = (this._keys.right ? 1 : 0) - (this._keys.left ? 1 : 0);
    var y = (this._keys.down ? 1 : 0) - (this._keys.up ? 1 : 0);
    var len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x: x, y: y };
  };

  Input.prototype._fromClient = function (clientX, clientY) {
    var rect = this._canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  };

  Input.prototype._blocked = function (target) {
    return target && target.closest && target.closest('button, .scrim, .level-scrim, .guide-scrim');
  };

  Input.prototype._pointerDown = function (event) {
    if (!this._canvas || this._source === 'touch') return;
    if (event.pointerType === 'mouse' && event.button != null && event.button !== 0) return;
    if (this._blocked(event.target)) return;
    if (this._pointer && event.pointerId !== this._pointer.id) return;
    if (this._pointer) return;
    var point = this._fromClient(event.clientX, event.clientY);
    this._source = 'pointer';
    this._begin(event.pointerId, point.x, point.y);
  };

  Input.prototype._pointerMove = function (event) {
    if (this._source !== 'pointer' || !this._pointer) return;
    if (event.pointerId !== this._pointer.id) return;
    var point = this._fromClient(event.clientX, event.clientY);
    this._moveFinger(point.x, point.y);
  };

  Input.prototype._pointerUp = function (event) {
    if (this._source !== 'pointer' || !this._pointer) return;
    if (event.pointerId !== this._pointer.id) return;
    this._pointer = null;
    this._source = null;
  };

  Input.prototype._touchStart = function (event) {
    if (!this._canvas || this._source === 'pointer') return;
    if (!event.changedTouches || !event.changedTouches.length) return;
    var touch = event.changedTouches[0];
    if (this._blocked(touch.target)) return;
    if (this._pointer) return;
    var point = this._fromClient(touch.clientX, touch.clientY);
    this._source = 'touch';
    this._begin(touch.identifier, point.x, point.y);
    if (event.cancelable) event.preventDefault();
  };

  Input.prototype._touchMove = function (event) {
    if (this._source !== 'touch' || !this._pointer || !event.changedTouches) return;
    var i;
    for (i = 0; i < event.changedTouches.length; i++) {
      var touch = event.changedTouches[i];
      if (touch.identifier !== this._pointer.id) continue;
      var point = this._fromClient(touch.clientX, touch.clientY);
      this._moveFinger(point.x, point.y);
      if (event.cancelable) event.preventDefault();
    }
  };

  Input.prototype._touchEnd = function (event) {
    if (this._source !== 'touch' || !this._pointer || !event.changedTouches) return;
    var i;
    for (i = 0; i < event.changedTouches.length; i++) {
      if (event.changedTouches[i].identifier === this._pointer.id) {
        this._pointer = null;
        this._source = null;
        return;
      }
    }
  };

  Input.prototype._begin = function (id, x, y) {
    var now = Date.now();
    var last = this._lastBegin;
    if (last && now - last.t < 320 && Math.hypot(x - last.x, y - last.y) < 70) {
      this._dash = true;
      this._lastBegin = null;
    } else {
      this._lastBegin = { t: now, x: x, y: y };
    }
    this._pointer = { id: id };
    this._show(x, y, x, y);
  };

  Input.prototype._moveFinger = function (x, y) {
    if (!this._visual) return;
    this._show(this._visual.ox, this._visual.oy, x, y);
  };

  Input.prototype._show = function (ox, oy, fx, fy) {
    var knob = clampKnob(ox, oy, fx, fy);
    this._visual = {
      ox: ox,
      oy: oy,
      x: knob.x,
      y: knob.y,
      alpha: 1,
      radius: BASE_RADIUS,
      knob: KNOB_RADIUS
    };
  };

  Input.prototype._setKey = function (event, down) {
    var name = KEYS[event.key];
    if (!name) return;
    event.preventDefault();
    this._keys[name] = down;
  };

  BigFish.Input = Input;
})();
