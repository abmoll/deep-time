/* Fish model and vector drawing. No rules live here, so a later stage
   can reuse the same pictures. */
(function () {
  'use strict';

  var BigFish = window.BigFish = window.BigFish || {};

  BigFish.stage = 1;

  var PREY = ['#2fcea0', '#49c2e0', '#7aa2ff', '#f29ac4', '#b6e36a'];
  var PREDATORS = ['#ef5a3c', '#d63d6e', '#9b5de5', '#f07a2a', '#c4493a'];

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function shade(hex, factor) {
    var n = parseInt(hex.slice(1), 16);
    var channel = function (shift) {
      return clamp(Math.round(((n >> shift) & 255) * factor), 0, 255);
    };
    return 'rgb(' + channel(16) + ',' + channel(8) + ',' + channel(0) + ')';
  }

  function createFish(spec) {
    var index = spec.palette | 0;
    return {
      x: spec.x,
      y: spec.y,
      baseY: spec.y,
      vx: spec.vx || 0,
      vy: 0,
      size: spec.size,
      angle: (spec.vx || 0) >= 0 ? 0 : Math.PI,
      phase: Math.random() * Math.PI * 2,
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: 1.3 + Math.random() * 1.1,
      wobbleAmp: spec.wobbleAmp == null ? 12 + Math.random() * 22 : spec.wobbleAmp,
      preyColor: PREY[index % PREY.length],
      predatorColor: PREDATORS[index % PREDATORS.length],
      pulse: 0
    };
  }

  function appearance(fish, role) {
    if (role === 'player') {
      return {
        body: '#ffd15a',
        deep: '#f0a202',
        belly: 'rgba(255, 255, 255, 0.32)'
      };
    }
    var hex = role === 'prey' ? fish.preyColor : fish.predatorColor;
    return {
      body: hex,
      deep: shade(hex, 0.74),
      belly: role === 'prey' ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.1)'
    };
  }

  /* Keep the dorsal fin and eye above the body. Facing left is a mirror,
     plus a modest pitch, never a rotation past vertical. */
  var MAX_TILT = 0.75;

  function poseFor(fish) {
    var heading = fish.angle || 0;
    var cos = Math.cos(heading);
    var faceLeft;
    if (cos < -0.08) faceLeft = true;
    else if (cos > 0.08) faceLeft = false;
    else faceLeft = fish.faceLeft === true;
    fish.faceLeft = faceLeft;

    var pitch = faceLeft
      ? (heading > 0 ? Math.PI - heading : -Math.PI - heading)
      : heading;
    return {
      faceLeft: faceLeft,
      pitch: clamp(pitch, -MAX_TILT, MAX_TILT)
    };
  }

  function drawFish(ctx, fish, time, role) {
    var size = fish.size;
    var look = appearance(fish, role);
    var wag = Math.sin(time * 8 + fish.phase) * size * 0.18;
    var scale = 1 + (fish.pulse || 0) * 0.16;
    var pose = poseFor(fish);

    ctx.save();
    ctx.translate(fish.x, fish.y);
    if (pose.faceLeft) ctx.scale(-1, 1);
    ctx.rotate(pose.pitch);
    ctx.scale(scale, scale);

    if (role === 'player') {
      ctx.fillStyle = 'rgba(255, 214, 110, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 1.45, size * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(0, 20, 30, 0.16)';
    ctx.beginPath();
    ctx.ellipse(size * 0.05, size * 0.42, size * 0.95, size * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = look.deep;
    ctx.beginPath();
    ctx.moveTo(-size * 0.42, 0);
    ctx.lineTo(-size * 1.38, -size * 0.62 + wag);
    ctx.lineTo(-size * 1.02, wag * 0.15);
    ctx.lineTo(-size * 1.38, size * 0.62 + wag);
    ctx.closePath();
    ctx.fill();

    var body = ctx.createLinearGradient(0, -size, 0, size);
    body.addColorStop(0, shade(look.body, 1.12));
    body.addColorStop(0.42, look.body);
    body.addColorStop(1, shade(look.body, 0.78));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(size * 0.05, 0, size, size * 0.64, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1, size * 0.045);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.stroke();

    ctx.fillStyle = look.belly;
    ctx.beginPath();
    ctx.ellipse(size * 0.08, size * 0.16, size * 0.62, size * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = look.deep;
    ctx.beginPath();
    ctx.moveTo(-size * 0.05, -size * 0.42);
    ctx.quadraticCurveTo(size * 0.2, -size * 1.02, size * 0.48, -size * 0.28);
    ctx.quadraticCurveTo(size * 0.12, -size * 0.42, -size * 0.05, -size * 0.42);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(-size * 0.02, size * 0.32, size * 0.26, size * 0.13, -0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.lineWidth = Math.max(1, size * 0.04);
    ctx.beginPath();
    ctx.arc(size * 0.18, 0, size * 0.28, -1.15, 1.15);
    ctx.stroke();

    var eye = Math.max(1.7, size * 0.16);
    ctx.fillStyle = '#fffef8';
    ctx.beginPath();
    ctx.arc(size * 0.48, -size * 0.1, eye, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b2430';
    ctx.beginPath();
    ctx.arc(size * 0.54, -size * 0.1, eye * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.beginPath();
    ctx.arc(size * 0.5, -size * 0.15, Math.max(0.6, eye * 0.22), 0, Math.PI * 2);
    ctx.fill();

    if (role === 'hunter') {
      ctx.strokeStyle = 'rgba(40, 8, 8, 0.55)';
      ctx.lineWidth = Math.max(1, size * 0.055);
      ctx.beginPath();
      ctx.arc(size * 0.86, size * 0.08, size * 0.2, 0.15, 1.35);
      ctx.stroke();
    }

    ctx.restore();
  }

  BigFish.clamp = clamp;
  BigFish.shade = shade;
  BigFish.createFish = createFish;
  BigFish.drawFish = drawFish;
})();
