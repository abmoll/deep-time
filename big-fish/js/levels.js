/* Era catalog. Add a level by appending an object. goal is the score
   that leaves the level, or null on the last era. */
(function () {
  'use strict';

  var BigFish = window.BigFish = window.BigFish || {};

  BigFish.LEVELS = [
    {
      id: 1,
      card: 'Level 1 — The Age of Fishes, 415 million years ago',
      hud: 'L1 · 415 Mya',
      goal: 150,
      sea: 'early',
      playerForm: 'fish'
    },
    {
      id: 2,
      card: 'Level 2 — Late Devonian, 375 million years ago',
      hud: 'L2 · 375 Mya',
      goal: null,
      sea: 'late-devonian',
      playerForm: 'tiktaalik'
    }
  ];
})();
