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

    ctx.fillStyle = '#617044';
    ctx.beginPath();
    ctx.ellipse(size * 0.12, size * 0.3, size * 0.3, size * 0.09, 0.55, 0, Math.PI * 2);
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

  function drawPlacoderm(ctx, size, wag) {
    ctx.fillStyle = '#7f8b86';
    ctx.beginPath();
    ctx.moveTo(-size * 0.15, 0);
    ctx.lineTo(-size * 1.25, -size * 0.32 + wag * size * 0.2);
    ctx.lineTo(-size * 1.05, wag * size * 0.12);
    ctx.lineTo(-size * 1.25, size * 0.32 + wag * size * 0.2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#5e6a72';
    ctx.beginPath();
    ctx.moveTo(size * 0.95, 0);
    ctx.lineTo(size * 0.15, -size * 0.52);
    ctx.lineTo(-size * 0.4, -size * 0.36);
    ctx.lineTo(-size * 0.48, size * 0.34);
    ctx.lineTo(size * 0.1, size * 0.46);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#d5dde2';
    ctx.lineWidth = Math.max(1, size * 0.045);
    ctx.beginPath();
    ctx.moveTo(size * 0.2, -size * 0.42);
    ctx.lineTo(-size * 0.05, size * 0.36);
    ctx.stroke();

    ctx.fillStyle = '#1b2430';
    ctx.beginPath();
    ctx.arc(size * 0.42, -size * 0.1, Math.max(1.1, size * 0.08), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCephalaspis(ctx, size, wag) {
    ctx.fillStyle = '#b08958';
    ctx.beginPath();
    ctx.ellipse(-size * 0.1, 0, size * 0.62, size * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-size * 0.62, 0);
    ctx.lineTo(-size * 1.2, -size * 0.26 + wag * size * 0.18);
    ctx.lineTo(-size * 1.2, size * 0.2 + wag * size * 0.12);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#8a5e34';
    ctx.beginPath();
    ctx.ellipse(size * 0.32, 0, size * 0.52, size * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-size * 0.02, -size * 0.28);
    ctx.lineTo(-size * 0.32, -size * 0.06);
    ctx.lineTo(0, -size * 0.02);
    ctx.fill();

    ctx.fillStyle = '#1b2430';
    ctx.beginPath();
    ctx.arc(size * 0.4, -size * 0.16, Math.max(1, size * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawEurypterid(ctx, size, wag) {
    ctx.fillStyle = '#6d5344';
    var i;
    for (i = 0; i < 5; i++) {
      ctx.fillRect(-size * (0.12 + i * 0.22), -size * 0.16, size * 0.18, size * 0.32);
    }
    ctx.fillStyle = '#7d624f';
    ctx.beginPath();
    ctx.ellipse(size * 0.32, 0, size * 0.36, size * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#4e3b30';
    ctx.lineWidth = Math.max(1.1, size * 0.055);
    ctx.beginPath();
    ctx.moveTo(size * 0.58, -size * 0.06);
    ctx.lineTo(size * 1.02, -size * 0.2);
    ctx.moveTo(size * 0.58, size * 0.06);
    ctx.lineTo(size * 1.02, size * 0.2);
    ctx.stroke();

    ctx.fillStyle = '#8a6a52';
    ctx.beginPath();
    ctx.ellipse(size * 0.02, size * 0.32, size * 0.26, size * 0.09, wag * 0.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#5c4638';
    ctx.beginPath();
    ctx.moveTo(-size * 1.12, -size * 0.04);
    ctx.lineTo(-size * 1.5, wag * size * 0.12);
    ctx.lineTo(-size * 1.12, size * 0.08);
    ctx.fill();
  }

  function drawAncient(ctx, fish, size, wag) {
    if (fish.form === 'tiktaalik') drawTiktaalik(ctx, fish, size, wag);
    else if (fish.form === 'placoderm') drawPlacoderm(ctx, size, wag);
    else if (fish.form === 'cephalaspis') drawCephalaspis(ctx, size, wag);
    else if (fish.form === 'eurypterid') drawEurypterid(ctx, size, wag);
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
