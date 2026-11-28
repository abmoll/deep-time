/* Drag steering. While a finger or mouse button is down, the game swims
   the player toward that point. There is no tilt and no keyboard control. */
(function () {
  'use strict';

  var BigFish = window.BigFish = window.BigFish || {};

  function Input() {
    this._canvas = null;
    this._pointer = null;
    this._bound = false;
  }

  Input.prototype.attach = function (canvas) {
    if (this._bound) return;
    this._bound = true;
    this._canvas = canvas;
    var self = this;

    window.addEventListener('pointerdown', function (event) {
      self._down(event);
    });
    window.addEventListener('pointermove', function (event) {
      self._move(event);
    });
    window.addEventListener('pointerup', function (event) {
      self._up(event);
    });
    window.addEventListener('pointercancel', function (event) {
      self._up(event);
    });
    window.addEventListener('blur', function () {
      self.release();
    });
  };

  Input.prototype.release = function () {
    this._pointer = null;
  };

  Input.prototype.point = function () {
    if (!this._pointer) return null;
    return { x: this._pointer.x, y: this._pointer.y };
  };

  Input.prototype._local = function (event) {
    var rect = this._canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top
    };
  };

  Input.prototype._down = function (event) {
    if (!this._canvas) return;
    if (event.button != null && event.button !== 0) return;
    if (event.target && event.target.closest && event.target.closest('button, .scrim')) return;
    if (this._pointer && event.pointerId !== this._pointer.id) return;
    var point = this._local(event);
    this._pointer = { id: event.pointerId, x: point.x, y: point.y };
    if (event.cancelable) event.preventDefault();
  };

  Input.prototype._move = function (event) {
    if (!this._pointer || event.pointerId !== this._pointer.id) return;
    var point = this._local(event);
    this._pointer.x = point.x;
    this._pointer.y = point.y;
  };

  Input.prototype._up = function (event) {
    if (!this._pointer || event.pointerId !== this._pointer.id) return;
    this._pointer = null;
  };

  BigFish.Input = Input;
})();
