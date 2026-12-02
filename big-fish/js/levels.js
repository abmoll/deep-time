/* Era catalog. Add a level by appending an object. goal is the score
   that leaves the level, or null on the last era. */
(function () {
  'use strict';

  var BigFish = window.BigFish = window.BigFish || {};

  BigFish.LEVELS = [
    {
      id: 1,
      mya: 510,
      title: 'The Cambrian Explosion',
      when: '510 million years ago',
      you: 'Pikaia gracilens, a small eel-like early chordate and a distant relative of vertebrates, a few centimeters long.',
      facts: [
        { label: 'Climate', text: 'Warm seas, with little or no ice at the poles.' },
        { label: 'On land', text: 'Bare rock and microbial crusts. No animals had come ashore.' },
        { label: 'Plants', text: 'No land plants. Shallows held algae and microbial mats.' },
        { label: 'In the oceans', text: 'Shallow seas filled with new body plans: arthropods, worms, and early chordates.' },
        { label: 'Big change', text: 'Animals gain heads, segments, and a notochord, the start of the vertebrate line.' }
      ],
      card: 'Level 1 — The Cambrian Explosion, 510 million years ago',
      hud: 'L1 · 510 Mya',
      goal: 100,
      sea: 'cambrian',
      playerForm: 'pikaia'
    },
    {
      id: 2,
      mya: 415,
      title: 'The Age of Fishes',
      when: '415 million years ago',
      you: 'A scaled jawed fish, an early bony fish, a few tens of centimeters long.',
      facts: [
        { label: 'Climate', text: 'Warm overall, without a great polar ice cap.' },
        { label: 'On land', text: 'Wet shorelines and bare inland ground. No forests yet.' },
        { label: 'Plants', text: 'Only small leafless stems, such as rhyniophytes, along the water.' },
        { label: 'In the oceans', text: 'Jawless fishes were common, and jawed fishes were spreading.' },
        { label: 'Big change', text: 'Jawed fishes were taking over, and bony fishes were already here.' }
      ],
      card: 'Level 2 — The Age of Fishes, 415 million years ago',
      hud: 'L2 · 415 Mya',
      goal: 100,
      sea: 'early',
      playerForm: 'fish'
    },
    {
      id: 3,
      mya: 375,
      title: 'Late Devonian',
      when: '375 million years ago',
      you: 'Tiktaalik roseae, a lobe-finned fish with wrist-like fins and a neck, a transitional form between fish and four-legged animals, about 1 to 2.7 m long.',
      facts: [
        { label: 'Climate', text: 'Warm, with broad tropical shelves.' },
        { label: 'On land', text: 'The first forests stood along rivers, and real soils were forming.' },
        { label: 'Plants', text: 'Archaeopteris trees, with woody trunks and deep roots.' },
        { label: 'In the oceans', text: 'Coral and sponge reefs were wide, and armored fishes were top predators.' },
        { label: 'Big change', text: 'Some fishes had wrists, a neck, and lungs, a step toward limbs.' }
      ],
      card: 'Level 3 — Late Devonian, 375 million years ago',
      hud: 'L3 · 375 Mya',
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
    if (!found) return { from: 540, to: 360 };
    var from = Math.ceil((oldest + 5) / 10) * 10;
    var to = Math.floor((newest - 5) / 10) * 10;
    if (from <= oldest) from += 10;
    if (to >= newest) to -= 10;
    if (from - to < 60) to = from - 60;
    if (oldest >= 480 && from < 540) from = 540;
    if (to > newest - 15) to = Math.floor((newest - 15) / 10) * 10;
    return { from: from, to: to };
  };
})();
