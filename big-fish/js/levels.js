/* Era catalog. Add a level by appending an object. goal is the score
   that leaves the level, or null on the last era. */
(function () {
  'use strict';

  var BigFish = window.BigFish = window.BigFish || {};

  BigFish.LEVELS = [
    {
      id: 1,
      mya: 415,
      title: 'The Age of Fishes',
      when: '415 million years ago',
      earth: 'Gondwana lay in the south and Laurussia in the north, with warm shallow seas between them. On land, plants were still small leafless stems along wet ground.',
      change: 'Jawed fishes were spreading, and the first bony fishes were already in the water.',
      card: 'Level 1 — The Age of Fishes, 415 million years ago',
      hud: 'L1 · 415 Mya',
      goal: 150,
      sea: 'early',
      playerForm: 'fish'
    },
    {
      id: 2,
      mya: 375,
      title: 'Late Devonian',
      when: '375 million years ago',
      earth: 'Trees such as Archaeopteris formed the first forests and the first real soils. Warm seas still held wide coral reefs.',
      change: 'Some fishes had wrists, a neck, and lungs, the changes that led toward limbs.',
      card: 'Level 2 — Late Devonian, 375 million years ago',
      hud: 'L2 · 375 Mya',
      goal: null,
      sea: 'late-devonian',
      playerForm: 'tiktaalik'
    }
  ];

  /* Older on the left. Pads past the level dates and snaps to 10 Ma,
     with at least a 60 Ma window, so a later level can extend the bar. */
  BigFish.timelineSpan = function () {
    var levels = BigFish.LEVELS || [];
    var oldest = 0;
    var newest = 0;
    var found = false;
    var i;
    for (i = 0; i < levels.length; i++) {
      var mya = levels[i].mya;
      if (typeof mya !== 'number') continue;
      if (!found || mya > oldest) oldest = mya;
      if (!found || mya < newest) newest = mya;
      found = true;
    }
    if (!found) return { from: 420, to: 360 };
    var from = Math.ceil((oldest + 5) / 10) * 10;
    var to = Math.floor((newest - 5) / 10) * 10;
    if (from <= oldest) from += 10;
    if (to >= newest) to -= 10;
    if (from - to < 60) to = from - 60;
    return { from: from, to: to };
  };
})();
