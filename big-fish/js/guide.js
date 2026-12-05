/* Field Guide: a collection book of every creature you have eaten or met.
   Saved in localStorage under bigfish.fieldGuide as { key: { n, first } }.
   Undiscovered creatures show their name over a dark silhouette; the rest of the card is blank. */
(function () {
  'use strict';

  var BigFish = window.BigFish = window.BigFish || {};
  var KEY = 'bigfish.fieldGuide';

  BigFish.GUIDE = [
    {
      era: 'Cambrian · 510 million years ago',
      entries: [
        { key: 'plankton', form: 'plankton' },
        { key: 'hallucigenia', form: 'hallucigenia' },
        { key: 'trilobite', form: 'trilobite' },
        { key: 'opabinia', form: 'opabinia' },
        { key: 'anomalocaris', form: 'anomalocaris', boss: true },
        { key: 'pikaia', form: 'pikaia', you: true }
      ]
    },
    {
      era: 'Age of Fishes · 415 million years ago',
      entries: [
        { key: 'doryaspis', form: 'doryaspis' },
        { key: 'materpiscis', form: 'materpiscis' },
        { key: 'gemuendina', form: 'gemuendina' },
        { key: 'bothriolepis', form: 'bothriolepis' },
        { key: 'orthocone', form: 'orthocone' },
        { key: 'pterygotus', form: 'eurypterid', boss: true },
        { key: 'guiyu', form: 'guiyu', you: true }
      ]
    },
    {
      era: 'Late Devonian · 375 million years ago',
      entries: [
        { key: 'cephalaspis', form: 'cephalaspis' },
        { key: 'eurypterid', form: 'eurypterid' },
        { key: 'placoderm', form: 'placoderm', boss: true },
        { key: 'tiktaalik', form: 'tiktaalik', you: true }
      ]
    }
  ];

  function read() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return {};
      var book = JSON.parse(raw);
      if (!book || typeof book !== 'object') return {};
      /* v28 replaced the old Age of Fishes species (keys fish:1 to fish:5).
         Drop their old entries so they never count or show. */
      var stale = false;
      var k;
      for (k in book) {
        if (Object.prototype.hasOwnProperty.call(book, k) && k.indexOf('fish:') === 0) {
          delete book[k];
          stale = true;
        }
      }
      if (stale) write(book);
      return book;
    } catch (err) {
      return {};
    }
  }

  function write(book) {
    try {
      localStorage.setItem(KEY, JSON.stringify(book));
    } catch (err) {}
  }

  function today() {
    var d = new Date();
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function known(key) {
    if (!key) return false;
    var groups = BigFish.GUIDE;
    var g;
    var e;
    for (g = 0; g < groups.length; g++) {
      for (e = 0; e < groups[g].entries.length; e++) {
        if (groups[g].entries[e].key === key) return true;
      }
    }
    return false;
  }

  /* Returns true the first time a creature is found. */
  BigFish.guideNote = function (key) {
    if (!known(key)) return false;
    var book = read();
    var fresh = !book[key];
    if (fresh) book[key] = { n: 0, first: today() };
    book[key].n = (book[key].n || 0) + 1;
    write(book);
    return fresh;
  };

  BigFish.guideRead = read;

  BigFish.guideCount = function () {
    var book = read();
    var total = 0;
    var found = 0;
    var g;
    var e;
    for (g = 0; g < BigFish.GUIDE.length; g++) {
      for (e = 0; e < BigFish.GUIDE[g].entries.length; e++) {
        total += 1;
        if (book[BigFish.GUIDE[g].entries[e].key]) found += 1;
      }
    }
    return { found: found, total: total };
  };

  function paint(canvas, entry, found) {
    var dpr = Math.min(3, window.devicePixelRatio || 1);
    var w = 120;
    var h = 66;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var sizes = {
      fish: 34, plankton: 22, hallucigenia: 46, trilobite: 34, opabinia: 34,
      anomalocaris: 30, pikaia: 38, cephalaspis: 34, eurypterid: 30, placoderm: 30, tiktaalik: 30,
      guiyu: 30, doryaspis: 30, gemuendina: 32, bothriolepis: 32, materpiscis: 30, orthocone: 26
    };
    var size = sizes[entry.form] || 30;
    var fish = BigFish.createFish({
      x: w / 2,
      y: h / 2,
      vx: 1,
      size: size,
      species: entry.species || 0,
      form: entry.form
    });
    fish.angle = 0;
    fish.vy = 0;
    if (entry.you) fish.player = false;
    BigFish.drawFish(ctx, fish, 0.35);
    if (!found) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = 'rgba(8, 26, 38, 0.92)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
  }

  /* Fills the guide panel. list is the element that holds the cards. */
  BigFish.renderGuide = function (list, countEl) {
    while (list.firstChild) list.removeChild(list.firstChild);
    var book = read();
    var facts = BigFish.FACTS || {};
    var g;
    var e;
    for (g = 0; g < BigFish.GUIDE.length; g++) {
      var group = BigFish.GUIDE[g];
      var head = document.createElement('h3');
      head.className = 'guide-era';
      head.textContent = group.era;
      list.appendChild(head);
      var grid = document.createElement('div');
      grid.className = 'guide-grid';
      for (e = 0; e < group.entries.length; e++) {
        var entry = group.entries[e];
        var found = !!book[entry.key];
        var info = facts[entry.key] || { name: entry.key, fact: '' };
        var card = document.createElement('div');
        card.className = 'guide-card' + (found ? ' found' : ' missing');
        card.setAttribute('data-key', entry.key);
        var pic = document.createElement('canvas');
        pic.className = 'guide-pic';
        card.appendChild(pic);
        var name = document.createElement('p');
        name.className = 'guide-name';
        name.textContent = info.name;
        card.appendChild(name);
        var fact = document.createElement('p');
        fact.className = 'guide-fact';
        if (found) {
          var text = info.fact || '';
          fact.textContent = text.charAt(0).toUpperCase() + text.slice(1) + '.';
        }
        card.appendChild(fact);
        if (found && entry.boss) {
          var bossTag = document.createElement('p');
          bossTag.className = 'guide-tag';
          bossTag.textContent = 'Boss of this era';
          card.appendChild(bossTag);
        }
        if (found && entry.you) {
          var you = document.createElement('p');
          you.className = 'guide-tag';
          you.textContent = 'You played as this';
          card.appendChild(you);
        } else if (found && book[entry.key].n > 1) {
          var times = document.createElement('p');
          times.className = 'guide-tag';
          times.textContent = 'Found ' + book[entry.key].n + ' times';
          card.appendChild(times);
        }
        grid.appendChild(card);
        paint(pic, entry, found);
      }
      list.appendChild(grid);
    }
    if (countEl) {
      var c = BigFish.guideCount();
      countEl.textContent = c.found + ' of ' + c.total + ' found';
    }
  };
})();
