/* Fish model and vector drawing. Bodies are built facing right.
   Left-facing fish are mirrored, then pitched slightly. They are never
   rotated past upright, so the fin and the eye stay above the belly. */
(function () {
  'use strict';

  var BigFish = window.BigFish = window.BigFish || {};

  var MAX_TILT = 25 * Math.PI / 180;

  var SPECIES = [
    {
      upper: '#ffe7a0', mid: '#f0b42e', lower: '#d48416', fin: '#e09418',
      mark: 'rgba(255, 248, 220, 0.85)', pattern: 'scales', tail: 'round', depth: 0.4
    },
    {
      upper: '#9ae4f8', mid: '#2aa8d8', lower: '#146e9c', fin: '#1d7eae',
      mark: 'rgba(232, 248, 255, 0.9)', pattern: 'stripe', tail: 'fork', depth: 0.34
    },
    {
      upper: '#ffc07a', mid: '#ff7424', lower: '#e24e10', fin: '#f06820',
      mark: 'rgba(255, 246, 236, 0.92)', pattern: 'bands', tail: 'round', depth: 0.44
    },
    {
      upper: '#ffe56e', mid: '#f0c000', lower: '#c89400', fin: '#e0b000',
      mark: 'rgba(40, 36, 28, 0.55)', pattern: 'stripe', tail: 'fork', depth: 0.48
    },
    {
      upper: '#ee8a86', mid: '#c4474c', lower: '#8a2430', fin: '#9a343c',
      mark: 'rgba(255, 214, 206, 0.8)', pattern: 'spots', tail: 'round', depth: 0.5
    },
    {
      upper: '#c6ee96', mid: '#3cb56e', lower: '#1d7a48', fin: '#2c8a52',
      mark: 'rgba(242, 255, 228, 0.85)', pattern: 'stripes', tail: 'fan', depth: 0.36
    }
  ];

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
    var species = spec.species == null ? 0 : spec.species;
    if (species < 0 || species >= SPECIES.length) species = 0;
    return {
      x: spec.x,
      y: spec.y,
      vx: spec.vx || 0,
      vy: 0,
      size: spec.size,
      angle: (spec.vx || 0) >= 0 ? 0 : Math.PI,
      phase: Math.random() * Math.PI * 2,
      cruise: spec.vx || 40,
      species: species,
      form: spec.form || 'fish',
      player: !!spec.player,
      faceLeft: (spec.vx || 0) < 0,
      pulse: 0,
      shield: 0
    };
  }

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

  function traceBody(ctx, size, depth) {
    ctx.beginPath();
    ctx.moveTo(size * 1.02, 0);
    ctx.bezierCurveTo(
      size * 0.72, -size * depth * 0.95,
      size * 0.05, -size * depth * 1.22,
      -size * 0.78, -size * depth * 0.42
    );
    ctx.bezierCurveTo(
      -size * 0.48, -size * depth * 0.08,
      -size * 0.48, size * depth * 0.08,
      -size * 0.78, size * depth * 0.42
    );
    ctx.bezierCurveTo(
      size * 0.05, size * depth * 1.22,
      size * 0.72, size * depth * 0.95,
      size * 1.02, 0
    );
    ctx.closePath();
  }

  function traceTail(ctx, size, depth, tail, wag) {
    var tip = wag * size * 0.55;
    ctx.beginPath();
    if (tail === 'fork') {
      ctx.moveTo(-size * 0.62, -size * 0.02);
      ctx.quadraticCurveTo(-size * 1.05, tip * 0.35, -size * 1.48, -size * 0.4 + tip);
      ctx.quadraticCurveTo(-size * 1.08, tip * 0.15, -size * 0.92, tip * 0.05);
      ctx.quadraticCurveTo(-size * 1.08, tip * 0.2, -size * 1.48, size * 0.4 + tip);
      ctx.quadraticCurveTo(-size * 1.02, tip * 0.45, -size * 0.62, size * 0.02);
    } else if (tail === 'fan') {
      ctx.moveTo(-size * 0.58, -size * depth * 0.2);
      ctx.quadraticCurveTo(-size * 1.15, -size * 0.15 + tip, -size * 1.4, -size * 0.28 + tip);
      ctx.quadraticCurveTo(-size * 1.22, tip, -size * 1.4, size * 0.28 + tip);
      ctx.quadraticCurveTo(-size * 1.15, size * 0.15 + tip, -size * 0.58, size * depth * 0.2);
    } else {
      ctx.moveTo(-size * 0.55, -size * 0.04);
      ctx.quadraticCurveTo(-size * 1.15, -size * 0.42 + tip, -size * 1.28, tip * 0.2);
      ctx.quadraticCurveTo(-size * 1.15, size * 0.42 + tip, -size * 0.55, size * 0.04);
    }
    ctx.closePath();
  }

  function paintPattern(ctx, fish, size, depth) {
    var look = SPECIES[fish.species] || SPECIES[0];
    ctx.save();
    traceBody(ctx, size, depth);
    ctx.clip();
    if (look.pattern === 'scales' && size > 7) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = Math.max(0.6, size * 0.035);
      var col;
      var row;
      for (col = 0; col < 4; col++) {
        for (row = 0; row < 2; row++) {
          ctx.beginPath();
          ctx.arc(
            -size * 0.28 + col * size * 0.24,
            (row - 0.5) * size * depth * 0.7,
            size * 0.1,
            0.15,
            Math.PI - 0.15
          );
          ctx.stroke();
        }
      }
    } else if (look.pattern === 'bands') {
      ctx.fillStyle = look.mark;
      var band;
      for (band = 0; band < 2; band++) {
        ctx.beginPath();
        ctx.ellipse(-size * 0.05 + band * size * 0.38, 0, size * 0.07, size * depth * 0.92, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (look.pattern === 'stripes') {
      ctx.strokeStyle = look.mark;
      ctx.lineWidth = Math.max(0.8, size * 0.06);
      ctx.beginPath();
      ctx.moveTo(-size * 0.45, -size * depth * 0.15);
      ctx.quadraticCurveTo(size * 0.1, -size * depth * 0.35, size * 0.7, -size * depth * 0.05);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-size * 0.4, size * depth * 0.2);
      ctx.quadraticCurveTo(size * 0.15, size * depth * 0.05, size * 0.65, size * depth * 0.22);
      ctx.stroke();
    } else if (look.pattern === 'spots') {
      ctx.fillStyle = look.mark;
      var spots = [[-0.2, -0.15], [0.15, 0.12], [0.4, -0.18], [-0.35, 0.16]];
      var s;
      for (s = 0; s < spots.length; s++) {
        ctx.beginPath();
        ctx.ellipse(size * spots[s][0], size * depth * spots[s][1], size * 0.07, size * 0.05, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = look.mark;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = Math.max(0.8, size * 0.055);
      ctx.beginPath();
      ctx.moveTo(-size * 0.5, -size * depth * 0.05);
      ctx.quadraticCurveTo(size * 0.1, -size * depth * 0.28, size * 0.72, -size * depth * 0.02);
      ctx.stroke();
    }
    ctx.restore();
  }

  var spriteCache = {};
  var spriteKeys = [];

  function quantSize(size) {
    return Math.max(4, Math.round(size));
  }

  function spriteFor(key, pad, paint) {
    var found = spriteCache[key];
    if (found) return found;
    var canvas = document.createElement('canvas');
    var pixel = 2;
    canvas.width = Math.max(1, Math.ceil(pad * 2 * pixel));
    canvas.height = Math.max(1, Math.ceil(pad * 2 * pixel));
    var g = canvas.getContext('2d');
    g.setTransform(pixel, 0, 0, pixel, pad * pixel, pad * pixel);
    paint(g);
    found = { canvas: canvas, pad: pad };
    spriteCache[key] = found;
    spriteKeys.push(key);
    if (spriteKeys.length > 80) delete spriteCache[spriteKeys.shift()];
    return found;
  }

  function paintSprite(ctx, key, size, paint) {
    var q = quantSize(size);
    var pad = q * 2.35;
    var sprite = spriteFor(key + '|' + q, pad, function (g) { paint(g, q); });
    var scale = size / q;
    ctx.save();
    ctx.scale(scale, scale);
    ctx.drawImage(sprite.canvas, -pad, -pad, pad * 2, pad * 2);
    ctx.restore();
  }

  function drawTiktaalik(ctx, fish, size, wag) {
    if (fish.player) {
      ctx.fillStyle = 'rgba(150, 140, 70, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 1.85, size * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#5c6440';
    ctx.beginPath();
    ctx.moveTo(-size * 0.5, -size * 0.06);
    ctx.quadraticCurveTo(-size * 1.2, -size * 0.32 + wag * size * 0.22, -size * 1.5, wag * size * 0.18);
    ctx.quadraticCurveTo(-size * 1.05, size * 0.28 + wag * size * 0.18, -size * 0.5, size * 0.12);
    ctx.fill();

    var body = ctx.createLinearGradient(0, -size * 0.4, 0, size * 0.42);
    body.addColorStop(0, '#6a7044');
    body.addColorStop(0.42, '#8d7a4a');
    body.addColorStop(1, '#d2c09a');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(size * 1.08, 0);
    ctx.bezierCurveTo(size * 0.62, -size * 0.34, -size * 0.05, -size * 0.32, -size * 0.78, -size * 0.1);
    ctx.bezierCurveTo(-size * 0.48, 0, -size * 0.48, size * 0.04, -size * 0.78, size * 0.16);
    ctx.bezierCurveTo(-size * 0.05, size * 0.4, size * 0.5, size * 0.34, size * 1.08, size * 0.06);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(50, 42, 18, 0.35)';
    ctx.lineWidth = Math.max(0.6, size * 0.03);
    var scale;
    for (scale = 0; scale < 4; scale++) {
      ctx.beginPath();
      ctx.arc(-size * 0.32 + scale * size * 0.22, size * 0.04, size * 0.08, 0.25, Math.PI - 0.2);
      ctx.stroke();
    }

    ctx.fillStyle = '#556038';
    ctx.beginPath();
    ctx.moveTo(size * 1.12, -size * 0.02);
    ctx.lineTo(size * 0.28, -size * 0.26);
    ctx.lineTo(size * 0.12, -size * 0.16);
    ctx.lineTo(size * 0.9, size * 0.08);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f3efe2';
    ctx.beginPath();
    ctx.arc(size * 0.7, -size * 0.18, Math.max(1.3, size * 0.09), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c2414';
    ctx.beginPath();
    ctx.arc(size * 0.74, -size * 0.18, Math.max(0.7, size * 0.045), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(230, 214, 170, 0.35)';
    ctx.beginPath();
    ctx.ellipse(size * 0.1, size * 0.16, size * 0.4, size * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#617044';
    ctx.beginPath();
    ctx.ellipse(size * 0.12, size * 0.3, size * 0.3, size * 0.09, 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-size * 0.25, size * 0.22, size * 0.16, size * 0.06, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(36, 32, 16, 0.6)';
    ctx.lineWidth = Math.max(0.8, size * 0.035);
    ctx.beginPath();
    ctx.moveTo(size * 0.28, size * 0.16);
    ctx.lineTo(size * 0.02, size * 0.32);
    ctx.lineTo(-size * 0.06, size * 0.42);
    ctx.stroke();

    ctx.fillStyle = '#5a6438';
    ctx.beginPath();
    ctx.moveTo(-size * 0.12, -size * 0.26);
    ctx.lineTo(-size * 0.34, -size * 0.46);
    ctx.lineTo(-size * 0.4, -size * 0.14);
    ctx.fill();
  }

  function drawSharkTail(ctx, size, wag, upper, lower) {
    var tip = wag * size * 0.28;
    var grad = ctx.createLinearGradient(0, -size * 0.45, 0, size * 0.4);
    grad.addColorStop(0, upper);
    grad.addColorStop(1, lower);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-size * 0.05, -size * 0.08);
    ctx.quadraticCurveTo(-size * 0.7, -size * 0.55 + tip, -size * 1.35, -size * 0.62 + tip);
    ctx.quadraticCurveTo(-size * 0.85, -size * 0.12 + tip * 0.3, -size * 0.35, tip * 0.15);
    ctx.quadraticCurveTo(-size * 0.85, size * 0.18 + tip, -size * 1.05, size * 0.32 + tip);
    ctx.quadraticCurveTo(-size * 0.55, size * 0.12, -size * 0.05, size * 0.1);
    ctx.closePath();
    ctx.fill();
  }

  function paintPlacoderm(ctx, size) {
    var armor = ctx.createLinearGradient(0, -size * 0.6, 0, size * 0.5);
    armor.addColorStop(0, '#d5dde3');
    armor.addColorStop(0.35, '#7d8c96');
    armor.addColorStop(1, '#3e4a52');
    ctx.fillStyle = armor;
    ctx.beginPath();
    ctx.moveTo(size * 1.02, -size * 0.02);
    ctx.lineTo(size * 0.72, -size * 0.38);
    ctx.lineTo(size * 0.15, -size * 0.58);
    ctx.lineTo(-size * 0.42, -size * 0.4);
    ctx.lineTo(-size * 0.55, size * 0.08);
    ctx.lineTo(-size * 0.28, size * 0.46);
    ctx.lineTo(size * 0.35, size * 0.42);
    ctx.lineTo(size * 0.85, size * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 26, 30, 0.45)';
    ctx.lineWidth = Math.max(0.8, size * 0.035);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(230, 236, 240, 0.7)';
    ctx.lineWidth = Math.max(0.7, size * 0.03);
    ctx.beginPath();
    ctx.moveTo(size * 0.55, -size * 0.34);
    ctx.lineTo(size * 0.1, -size * 0.5);
    ctx.lineTo(-size * 0.22, -size * 0.28);
    ctx.moveTo(size * 0.2, -size * 0.12);
    ctx.lineTo(-size * 0.35, size * 0.02);
    ctx.lineTo(-size * 0.2, size * 0.36);
    ctx.stroke();

    ctx.fillStyle = '#e7ece8';
    ctx.beginPath();
    ctx.moveTo(size * 0.95, size * 0.02);
    ctx.lineTo(size * 1.18, size * 0.1);
    ctx.lineTo(size * 0.78, size * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(size * 0.7, size * 0.16);
    ctx.lineTo(size * 1.05, size * 0.28);
    ctx.lineTo(size * 0.62, size * 0.3);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f4f7f8';
    ctx.beginPath();
    ctx.arc(size * 0.48, -size * 0.16, Math.max(1.4, size * 0.11), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a120c';
    ctx.beginPath();
    ctx.arc(size * 0.52, -size * 0.16, Math.max(0.7, size * 0.055), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    var speckle;
    for (speckle = 0; speckle < 5; speckle++) {
      ctx.fillRect(-size * 0.2 + speckle * size * 0.14, -size * 0.22 + (speckle % 2) * size * 0.16, size * 0.04, size * 0.04);
    }
  }

  function drawPlacoderm(ctx, size, wag) {
    drawSharkTail(ctx, size, wag, '#9eb0b4', '#4d6168');
    paintSprite(ctx, 'placoderm', size, paintPlacoderm);
  }

  function paintCephalaspis(ctx, size) {
    var body = ctx.createLinearGradient(0, -size * 0.2, 0, size * 0.25);
    body.addColorStop(0, '#c4a06a');
    body.addColorStop(1, '#8a623c');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(-size * 0.15, size * 0.02, size * 0.55, size * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();

    var shield = ctx.createLinearGradient(0, -size * 0.45, 0, size * 0.4);
    shield.addColorStop(0, '#e6c48a');
    shield.addColorStop(0.45, '#a56b3c');
    shield.addColorStop(1, '#6d4428');
    ctx.fillStyle = shield;
    ctx.beginPath();
    ctx.moveTo(size * 0.95, 0);
    ctx.bezierCurveTo(size * 0.85, -size * 0.42, size * 0.2, -size * 0.5, -size * 0.05, -size * 0.28);
    ctx.lineTo(-size * 0.38, -size * 0.08);
    ctx.lineTo(-size * 0.08, 0);
    ctx.lineTo(-size * 0.38, size * 0.1);
    ctx.lineTo(-size * 0.02, size * 0.28);
    ctx.bezierCurveTo(size * 0.25, size * 0.5, size * 0.85, size * 0.38, size * 0.95, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(60, 32, 14, 0.45)';
    ctx.lineWidth = Math.max(0.7, size * 0.03);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 228, 190, 0.45)';
    ctx.beginPath();
    ctx.moveTo(size * 0.7, -size * 0.08);
    ctx.quadraticCurveTo(size * 0.25, -size * 0.22, -size * 0.02, -size * 0.05);
    ctx.moveTo(size * 0.55, size * 0.08);
    ctx.quadraticCurveTo(size * 0.2, size * 0.18, 0, size * 0.06);
    ctx.stroke();

    ctx.fillStyle = '#f7f1e4';
    ctx.beginPath();
    ctx.arc(size * 0.48, -size * 0.2, Math.max(1.3, size * 0.09), 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(size * 0.66, -size * 0.16, Math.max(1.1, size * 0.07), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#24180f';
    ctx.beginPath();
    ctx.arc(size * 0.5, -size * 0.2, Math.max(0.6, size * 0.04), 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(size * 0.68, -size * 0.16, Math.max(0.5, size * 0.032), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a3018';
    ctx.beginPath();
    ctx.arc(size * 0.56, -size * 0.3, Math.max(0.6, size * 0.03), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCephalaspis(ctx, size, wag) {
    var tip = wag * size * 0.22;
    ctx.fillStyle = '#9a7048';
    ctx.beginPath();
    ctx.moveTo(-size * 0.55, 0);
    ctx.quadraticCurveTo(-size * 0.95, -size * 0.32 + tip, -size * 1.28, -size * 0.18 + tip);
    ctx.quadraticCurveTo(-size * 0.9, size * 0.05, -size * 0.55, size * 0.08);
    ctx.fill();
    paintSprite(ctx, 'cephalaspis', size, paintCephalaspis);
  }

  function paintEurypterid(ctx, size) {
    var chitin = ctx.createLinearGradient(0, -size * 0.35, 0, size * 0.35);
    chitin.addColorStop(0, '#a68468');
    chitin.addColorStop(0.5, '#6d5344');
    chitin.addColorStop(1, '#3d2e26');
    ctx.fillStyle = chitin;
    var i;
    for (i = 0; i < 7; i++) {
      var inset = i * size * 0.015;
      ctx.beginPath();
      ctx.rect(-size * (0.05 + i * 0.16), -size * 0.2 + inset, size * 0.15, size * 0.4 - inset * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 220, 180, 0.28)';
      ctx.lineWidth = Math.max(0.6, size * 0.02);
      ctx.stroke();
    }
    var head = ctx.createLinearGradient(0, -size * 0.3, 0, size * 0.28);
    head.addColorStop(0, '#c4a484');
    head.addColorStop(1, '#5c4638');
    ctx.fillStyle = head;
    ctx.beginPath();
    ctx.ellipse(size * 0.38, 0, size * 0.42, size * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 26, 16, 0.4)';
    ctx.stroke();

    ctx.fillStyle = '#1a120e';
    ctx.beginPath();
    ctx.arc(size * 0.48, -size * 0.12, Math.max(1.1, size * 0.055), 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(size * 0.28, -size * 0.16, Math.max(0.9, size * 0.04), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawEurypterid(ctx, size, wag) {
    paintSprite(ctx, 'eurypterid', size, paintEurypterid);
    ctx.strokeStyle = '#3a2a22';
    ctx.lineWidth = Math.max(1, size * 0.045);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(size * 0.15, size * 0.12);
    ctx.lineTo(-size * 0.02, size * 0.32);
    ctx.moveTo(size * 0.28, size * 0.14);
    ctx.lineTo(size * 0.18, size * 0.36);
    ctx.stroke();

    ctx.save();
    ctx.translate(size * 0.05, size * 0.2);
    ctx.rotate(0.4 + wag * 0.45);
    var paddle = ctx.createLinearGradient(0, -size * 0.08, 0, size * 0.08);
    paddle.addColorStop(0, '#c4a484');
    paddle.addColorStop(1, '#5a4032');
    ctx.fillStyle = paddle;
    ctx.beginPath();
    ctx.ellipse(size * 0.16, 0, size * 0.32, size * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#4a382c';
    ctx.lineWidth = Math.max(1.1, size * 0.05);
    ctx.beginPath();
    ctx.moveTo(size * 0.68, -size * 0.05);
    ctx.quadraticCurveTo(size * 0.95, -size * 0.22 - wag * size * 0.05, size * 1.12, -size * 0.08);
    ctx.moveTo(size * 0.68, size * 0.06);
    ctx.quadraticCurveTo(size * 0.95, size * 0.24 + wag * size * 0.05, size * 1.12, size * 0.08);
    ctx.stroke();

    ctx.fillStyle = '#3d2e26';
    ctx.beginPath();
    ctx.moveTo(-size * 1.12, -size * 0.05);
    ctx.lineTo(-size * 1.62, wag * size * 0.16);
    ctx.lineTo(-size * 1.12, size * 0.07);
    ctx.closePath();
    ctx.fill();
  }

  function drawPikaia(ctx, fish, size, wag) {
    if (fish.player) {
      ctx.fillStyle = 'rgba(210, 170, 140, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 1.7, size * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#c4a090';
    ctx.beginPath();
    ctx.moveTo(-size * 0.85, 0);
    ctx.quadraticCurveTo(-size * 1.45, -size * 0.16 + wag * size * 0.2, -size * 1.7, wag * size * 0.22);
    ctx.quadraticCurveTo(-size * 1.35, size * 0.18 + wag * size * 0.16, -size * 0.85, size * 0.04);
    ctx.fill();
    var body = ctx.createLinearGradient(0, -size * 0.28, 0, size * 0.28);
    body.addColorStop(0, '#f0d2c4');
    body.addColorStop(0.45, '#e0b098');
    body.addColorStop(1, '#c48878');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(size * 1.15, 0);
    ctx.bezierCurveTo(size * 0.7, -size * 0.16, -size * 0.2, -size * 0.22, -size * 1.05, -size * 0.05);
    ctx.bezierCurveTo(-size * 0.7, 0, -size * 0.7, size * 0.02, -size * 1.05, size * 0.08);
    ctx.bezierCurveTo(-size * 0.15, size * 0.24, size * 0.65, size * 0.18, size * 1.15, size * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(90, 40, 36, 0.45)';
    ctx.lineWidth = Math.max(0.6, size * 0.03);
    var band;
    for (band = 0; band < 6; band++) {
      ctx.beginPath();
      ctx.moveTo(-size * 0.7 + band * size * 0.26, -size * 0.1);
      ctx.lineTo(-size * 0.82 + band * size * 0.26, size * 0.1);
      ctx.stroke();
    }
    ctx.fillStyle = '#2a1814';
    ctx.beginPath();
    ctx.arc(size * 0.92, -size * 0.04, Math.max(1.1, size * 0.055), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(size * 0.15, -size * 0.06, size * 0.4, size * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawAnomalocaris(ctx, size, wag) {
    var body = ctx.createLinearGradient(0, -size * 0.45, 0, size * 0.4);
    body.addColorStop(0, '#8d5a3c');
    body.addColorStop(0.4, '#c47a48');
    body.addColorStop(1, '#6a3a32');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(size * 1.15, 0);
    ctx.bezierCurveTo(size * 0.55, -size * 0.28, -size * 0.35, -size * 0.34, -size * 1.15, -size * 0.08);
    ctx.lineTo(-size * 1.15, size * 0.1);
    ctx.bezierCurveTo(-size * 0.3, size * 0.32, size * 0.5, size * 0.26, size * 1.15, size * 0.04);
    ctx.closePath();
    ctx.fill();
    var flap;
    ctx.fillStyle = 'rgba(120, 60, 40, 0.85)';
    for (flap = 0; flap < 7; flap++) {
      var fx = size * (0.7 - flap * 0.26);
      var lift = Math.sin(wag * 2 + flap) * size * 0.08;
      ctx.beginPath();
      ctx.moveTo(fx, -size * 0.08);
      ctx.quadraticCurveTo(fx - size * 0.08, -size * 0.42 + lift, fx - size * 0.22, -size * 0.12);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(fx, size * 0.06);
      ctx.quadraticCurveTo(fx - size * 0.08, size * 0.4 - lift, fx - size * 0.22, size * 0.1);
      ctx.fill();
    }
    ctx.fillStyle = '#5c3028';
    ctx.beginPath();
    ctx.moveTo(-size * 1.05, 0);
    ctx.quadraticCurveTo(-size * 1.45, -size * 0.28 + wag * size * 0.2, -size * 1.7, wag * size * 0.1);
    ctx.quadraticCurveTo(-size * 1.4, size * 0.26 + wag * size * 0.12, -size * 1.05, size * 0.06);
    ctx.fill();
    ctx.strokeStyle = '#3a2018';
    ctx.lineWidth = Math.max(1, size * 0.045);
    ctx.beginPath();
    ctx.moveTo(size * 0.85, -size * 0.02);
    ctx.quadraticCurveTo(size * 1.25, -size * 0.35, size * 1.55, -size * 0.12 + wag * size * 0.08);
    ctx.moveTo(size * 0.85, size * 0.04);
    ctx.quadraticCurveTo(size * 1.2, size * 0.32, size * 1.5, size * 0.1 + wag * size * 0.06);
    ctx.stroke();
    ctx.fillStyle = '#1c100c';
    var spine;
    for (spine = 0; spine < 3; spine++) {
      ctx.beginPath();
      ctx.moveTo(size * (1.15 + spine * 0.12), -size * 0.18);
      ctx.lineTo(size * (1.22 + spine * 0.12), -size * 0.02);
      ctx.lineTo(size * (1.08 + spine * 0.12), -size * 0.08);
      ctx.fill();
    }
    ctx.fillStyle = '#d8c070';
    ctx.beginPath();
    ctx.arc(size * 0.72, -size * 0.22, Math.max(1.4, size * 0.11), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a2410';
    ctx.beginPath();
    ctx.arc(size * 0.74, -size * 0.22, Math.max(0.7, size * 0.05), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawTrilobite(ctx, size, wag) {
    var shell = ctx.createLinearGradient(0, -size * 0.45, 0, size * 0.4);
    shell.addColorStop(0, '#8a6844');
    shell.addColorStop(0.5, '#c49868');
    shell.addColorStop(1, '#6a4834');
    ctx.fillStyle = shell;
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 1.15, size * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5c3c28';
    ctx.beginPath();
    ctx.ellipse(size * 0.72, 0, size * 0.38, size * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 24, 12, 0.55)';
    ctx.lineWidth = Math.max(0.7, size * 0.03);
    var seg;
    for (seg = 0; seg < 6; seg++) {
      ctx.beginPath();
      ctx.moveTo(-size * 0.55 + seg * size * 0.18, -size * 0.36);
      ctx.lineTo(-size * 0.55 + seg * size * 0.18, size * 0.36);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-size * 0.85, 0);
    ctx.lineTo(size * 0.45, 0);
    ctx.stroke();
    ctx.fillStyle = '#2a2018';
    ctx.beginPath();
    ctx.arc(size * 0.95, -size * 0.12, Math.max(1, size * 0.06), 0, Math.PI * 2);
    ctx.arc(size * 0.95, size * 0.12, Math.max(1, size * 0.06), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3a2818';
    ctx.lineWidth = Math.max(0.8, size * 0.035);
    var leg;
    for (leg = 0; leg < 5; leg++) {
      var lx = -size * 0.4 + leg * size * 0.18;
      var step = Math.sin(wag * 3 + leg) * size * 0.05;
      ctx.beginPath();
      ctx.moveTo(lx, size * 0.2);
      ctx.lineTo(lx + step, size * 0.48);
      ctx.stroke();
    }
  }

  function drawOpabinia(ctx, size, wag) {
    var body = ctx.createLinearGradient(0, -size * 0.3, 0, size * 0.3);
    body.addColorStop(0, '#d07048');
    body.addColorStop(0.5, '#e8a060');
    body.addColorStop(1, '#a05038');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(-size * 0.1, 0, size * 0.95, size * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(80, 30, 20, 0.4)';
    ctx.lineWidth = Math.max(0.6, size * 0.025);
    var seg;
    for (seg = 0; seg < 5; seg++) {
      ctx.beginPath();
      ctx.moveTo(-size * 0.7 + seg * size * 0.28, -size * 0.16);
      ctx.lineTo(-size * 0.7 + seg * size * 0.28, size * 0.16);
      ctx.stroke();
    }
    ctx.fillStyle = '#c06040';
    var lobe;
    for (lobe = 0; lobe < 5; lobe++) {
      var ox = -size * 0.55 + lobe * size * 0.22;
      var lift = Math.sin(wag * 2 + lobe) * size * 0.06;
      ctx.beginPath();
      ctx.ellipse(ox, size * 0.16 + lift, size * 0.1, size * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#8a4030';
    ctx.beginPath();
    ctx.moveTo(-size * 0.95, 0);
    ctx.quadraticCurveTo(-size * 1.3, -size * 0.2 + wag * size * 0.15, -size * 1.55, wag * size * 0.12);
    ctx.quadraticCurveTo(-size * 1.25, size * 0.18, -size * 0.95, size * 0.05);
    ctx.fill();
    ctx.strokeStyle = '#6a3020';
    ctx.lineWidth = Math.max(1.1, size * 0.05);
    ctx.beginPath();
    ctx.moveTo(size * 0.7, 0);
    ctx.quadraticCurveTo(size * 1.15, -size * 0.35 + wag * size * 0.2, size * 1.55, -size * 0.05 + wag * size * 0.25);
    ctx.stroke();
    ctx.fillStyle = '#4a2018';
    ctx.beginPath();
    ctx.moveTo(size * 1.48, -size * 0.02 + wag * size * 0.22);
    ctx.lineTo(size * 1.68, -size * 0.12 + wag * size * 0.22);
    ctx.lineTo(size * 1.62, size * 0.08 + wag * size * 0.22);
    ctx.fill();
    ctx.strokeStyle = '#5a3828';
    ctx.lineWidth = Math.max(0.7, size * 0.03);
    var eye;
    for (eye = 0; eye < 5; eye++) {
      var ex = size * (0.35 + (eye - 2) * 0.12);
      var ey = -size * (0.28 + (eye % 2) * 0.1);
      ctx.beginPath();
      ctx.moveTo(size * 0.45, -size * 0.12);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.fillStyle = '#1a100c';
      ctx.beginPath();
      ctx.arc(ex, ey, Math.max(0.9, size * 0.045), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHallucigenia(ctx, size, wag) {
    var body = ctx.createLinearGradient(0, -size * 0.2, 0, size * 0.25);
    body.addColorStop(0, '#7a6848');
    body.addColorStop(1, '#4a3828');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(size * 0.9, 0);
    ctx.bezierCurveTo(size * 0.4, -size * 0.16, -size * 0.4, -size * 0.14, -size * 1.05, wag * size * 0.08);
    ctx.bezierCurveTo(-size * 0.4, size * 0.16, size * 0.35, size * 0.18, size * 0.9, size * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3a2818';
    ctx.lineWidth = Math.max(0.8, size * 0.035);
    var i;
    for (i = 0; i < 7; i++) {
      var sx = size * (0.55 - i * 0.22);
      ctx.beginPath();
      ctx.moveTo(sx, -size * 0.06);
      ctx.lineTo(sx + size * 0.04, -size * 0.42);
      ctx.stroke();
      var step = Math.sin(wag * 2 + i) * size * 0.06;
      ctx.beginPath();
      ctx.moveTo(sx, size * 0.08);
      ctx.lineTo(sx + step, size * 0.36);
      ctx.stroke();
    }
    ctx.fillStyle = '#5c4634';
    ctx.beginPath();
    ctx.arc(size * 0.95, 0, Math.max(1.2, size * 0.09), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a100c';
    ctx.beginPath();
    ctx.arc(size * 1.0, -size * 0.02, Math.max(0.6, size * 0.03), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlankton(ctx, size) {
    ctx.fillStyle = 'rgba(180, 220, 170, 0.9)';
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.7, size * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3a5a40';
    ctx.lineWidth = Math.max(0.6, size * 0.08);
    ctx.beginPath();
    ctx.moveTo(size * 0.2, -size * 0.1);
    ctx.lineTo(size * 0.7, -size * 0.45);
    ctx.moveTo(-size * 0.1, size * 0.1);
    ctx.lineTo(-size * 0.5, size * 0.45);
    ctx.stroke();
  }

  function drawAncient(ctx, fish, size, wag) {
    if (fish.form === 'tiktaalik') drawTiktaalik(ctx, fish, size, wag);
    else if (fish.form === 'placoderm') drawPlacoderm(ctx, size, wag);
    else if (fish.form === 'cephalaspis') drawCephalaspis(ctx, size, wag);
    else if (fish.form === 'eurypterid') drawEurypterid(ctx, size, wag);
    else if (fish.form === 'pikaia') drawPikaia(ctx, fish, size, wag);
    else if (fish.form === 'anomalocaris') drawAnomalocaris(ctx, size, wag);
    else if (fish.form === 'trilobite') drawTrilobite(ctx, size, wag);
    else if (fish.form === 'opabinia') drawOpabinia(ctx, size, wag);
    else if (fish.form === 'hallucigenia') drawHallucigenia(ctx, size, wag);
    else if (fish.form === 'plankton') drawPlankton(ctx, size);
    else if (fish.form === 'bonus') drawBonus(ctx, size, wag);
  }

  function drawBonus(ctx, size, wag) {
    var pulse = 0.65 + Math.abs(wag) * 0.55;
    ctx.fillStyle = 'rgba(80, 240, 255, ' + (0.35 * pulse) + ')';
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 2.6, size * 1.25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 210, 40, ' + (0.7 * pulse) + ')';
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 1.85, size * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();
    var body = ctx.createLinearGradient(0, -size * 0.5, 0, size * 0.5);
    body.addColorStop(0, '#fff7c4');
    body.addColorStop(0.45, '#ffe14a');
    body.addColorStop(1, '#ff8a1e');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 1.15, size * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7ef6ff';
    ctx.lineWidth = Math.max(2, size * 0.08);
    ctx.stroke();
    var spark;
    for (spark = 0; spark < 7; spark++) {
      var ang = wag * 3 + spark * 0.9;
      ctx.fillStyle = spark % 2 ? '#ffffff' : '#7ef6ff';
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * size * 1.45, Math.sin(ang) * size * 0.72, Math.max(1.8, size * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#1a1208';
    ctx.beginPath();
    ctx.arc(size * 0.55, -size * 0.08, Math.max(1.4, size * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawFish(ctx, fish, time) {
    var size = fish.size;
    var look = SPECIES[fish.species] || SPECIES[0];
    var depth = look.depth;
    var tempo = 7 + Math.min(7, Math.abs(fish.vx) * 0.04);
    var wag = Math.sin(time * tempo + fish.phase);
    var pose = poseFor(fish);
    var alpha = 1;
    if (fish.shield > 0) {
      alpha = 0.55 + 0.45 * Math.abs(Math.sin(time * 14));
    }

    ctx.save();
    ctx.translate(fish.x, fish.y);
    if (pose.faceLeft) ctx.scale(-1, 1);
    ctx.rotate(pose.pitch);
    if (fish.pulse > 0) {
      var pop = 1 + fish.pulse * 0.14;
      ctx.scale(pop, pop);
    }
    ctx.globalAlpha = alpha;

    if (fish.form && fish.form !== 'fish') {
      drawAncient(ctx, fish, size, wag);
      ctx.restore();
      return;
    }

    if (fish.player) {
      ctx.fillStyle = 'rgba(255, 214, 120, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 1.7, size * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = look.fin;
    traceTail(ctx, size, depth, look.tail, wag);
    ctx.fill();

    var body = ctx.createLinearGradient(0, -size * depth * 1.2, 0, size * depth * 1.1);
    body.addColorStop(0, look.upper);
    body.addColorStop(0.42, look.mid);
    body.addColorStop(1, look.lower);
    ctx.fillStyle = body;
    traceBody(ctx, size, depth);
    ctx.fill();
    ctx.lineWidth = Math.max(0.6, size * 0.035);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.stroke();

    paintPattern(ctx, fish, size, depth);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath();
    ctx.ellipse(size * 0.08, size * depth * 0.38, size * 0.42, size * depth * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath();
    ctx.ellipse(size * 0.2, -size * depth * 0.35, size * 0.36, size * depth * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 40, 50, 0.28)';
    ctx.lineWidth = Math.max(0.6, size * 0.025);
    ctx.beginPath();
    ctx.moveTo(-size * 0.35, size * depth * 0.05);
    ctx.quadraticCurveTo(size * 0.15, -size * depth * 0.02, size * 0.55, size * depth * 0.08);
    ctx.stroke();
    ctx.fillStyle = look.deep || look.fin;
    ctx.beginPath();
    ctx.arc(size * 0.92, size * depth * 0.02, Math.max(0.6, size * 0.035), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = look.fin;
    ctx.beginPath();
    ctx.moveTo(-size * 0.12, -size * depth * 0.78);
    ctx.quadraticCurveTo(size * 0.08, -size * depth * 1.7, size * 0.46, -size * depth * 0.5);
    ctx.quadraticCurveTo(size * 0.12, -size * depth * 0.72, -size * 0.12, -size * depth * 0.78);
    ctx.fill();

    ctx.save();
    ctx.translate(size * 0.08, size * depth * 0.15);
    ctx.rotate(-0.5 + wag * 0.25);
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.22, size * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    var eye = Math.max(1.15, size * 0.15);
    ctx.fillStyle = '#fffef8';
    ctx.beginPath();
    ctx.arc(size * 0.52, -size * depth * 0.28, eye, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b2430';
    ctx.beginPath();
    ctx.arc(size * 0.58, -size * depth * 0.28, eye * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.beginPath();
    ctx.arc(size * 0.5, -size * depth * 0.38, Math.max(0.45, eye * 0.22), 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.lineWidth = Math.max(0.5, size * 0.03);
    ctx.beginPath();
    ctx.arc(size * 0.22, 0, size * 0.22, -1.1, 1.1);
    ctx.stroke();

    ctx.restore();
  }

  BigFish.SPECIES = SPECIES;
  BigFish.clamp = clamp;
  BigFish.shade = shade;
  BigFish.createFish = createFish;
  BigFish.drawFish = drawFish;
})();
