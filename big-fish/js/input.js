/* Drag steering. While a finger or mouse button is down, the game swims
   the player toward that point. There is no tilt and no keyboard control. */
(function () {
  'use strict';

  var BigFish = window.BigFish = window.BigFish || {};

  function Input() {
    this._canvas = null;
    this._pointer = null;
    this._source = null;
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
    window.addEventListener('blur', function () {
      self.release();
    });
  };

  Input.prototype.release = function () {
    this._pointer = null;
    this._source = null;
  };

  Input.prototype.point = function () {
    if (!this._pointer) return null;
    return { x: this._pointer.x, y: this._pointer.y };
  };

  Input.prototype._fromClient = function (clientX, clientY) {
    var rect = this._canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  };

  Input.prototype._blocked = function (target) {
    return target && target.closest && target.closest('button, .scrim');
  };

  Input.prototype._pointerDown = function (event) {
    if (!this._canvas || this._source === 'touch') return;
    if (event.pointerType === 'mouse' && event.button != null && event.button !== 0) return;
    if (this._blocked(event.target)) return;
    if (this._pointer && event.pointerId !== this._pointer.id) return;
    var point = this._fromClient(event.clientX, event.clientY);
    this._source = 'pointer';
    this._pointer = { id: event.pointerId, x: point.x, y: point.y };
  };

  Input.prototype._pointerMove = function (event) {
    if (this._source !== 'pointer' || !this._pointer) return;
    if (event.pointerId !== this._pointer.id) return;
    var point = this._fromClient(event.clientX, event.clientY);
    this._pointer.x = point.x;
    this._pointer.y = point.y;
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
    var point = this._fromClient(touch.clientX, touch.clientY);
    this._source = 'touch';
    this._pointer = { id: touch.identifier, x: point.x, y: point.y };
    if (event.cancelable) event.preventDefault();
  };

  Input.prototype._touchMove = function (event) {
    if (this._source !== 'touch' || !this._pointer || !event.changedTouches) return;
    var i;
    for (i = 0; i < event.changedTouches.length; i++) {
      var touch = event.changedTouches[i];
      if (touch.identifier !== this._pointer.id) continue;
      var point = this._fromClient(touch.clientX, touch.clientY);
      this._pointer.x = point.x;
      this._pointer.y = point.y;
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

  BigFish.Input = Input;
})();
