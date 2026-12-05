/* Era catalog. Add a level by appending an object. goal is the score
   (earned in this level) that calls the boss; surviving the boss leaves
   the level. The last era has goal null and calls its boss at bossAt;
   surviving it wins the game, and play continues. */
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
        { label: 'On land', text: 'Bare rock and microbial crusts. No animals had come ashore.' },
        { label: 'Plants', text: 'No land plants. Shallows held algae and microbial mats.' },
        { label: 'Big change', text: 'Animals gain heads, segments, and a notochord, the start of the vertebrate line.' }
      ],
      card: 'Level 1 — The Cambrian Explosion, 510 million years ago',
      hud: 'L1 · 510 Mya',
      goal: 100,
      boss: { form: 'anomalocaris', key: 'anomalocaris', name: 'Anomalocaris', seconds: 20 },
      sea: 'cambrian',
      playerForm: 'pikaia'
    },
    {
      id: 2,
      mya: 415,
      title: 'The Age of Fishes',
      when: '415 million years ago',
      you: 'Guiyu oneiros, one of the oldest known bony fishes, about 33 cm long, with diamond-shaped scales and spiny fins. Its fossils, from China, are about 423 million years old, a little before this swim.',
      facts: [
        { label: 'On land', text: 'Wet shorelines and bare inland ground. No forests yet.' },
        { label: 'Plants', text: 'Only small leafless stems, such as rhyniophytes, along the water.' },
        { label: 'Big change', text: 'Jawed fishes were spreading: armored placoderms, and early bony fishes like Guiyu. Jawless armored fishes and shelled nautiloids still shared the seas.' }
      ],
      card: 'Level 2 — The Age of Fishes, 415 million years ago',
      hud: 'L2 · 415 Mya',
      goal: 100,
      boss: { form: 'eurypterid', key: 'pterygotus', name: 'Pterygotus', seconds: 20 },
      sea: 'early',
      playerForm: 'guiyu'
    },
    {
      id: 3,
      mya: 375,
      title: 'Late Devonian',
      when: '375 million years ago',
      you: 'Tiktaalik roseae, a lobe-finned fish with wrist-like fins and a neck, a transitional form between fish and four-legged animals, about 1 to 2.7 m long.',
      facts: [
        { label: 'On land', text: 'The first forests stood along rivers, and real soils were forming.' },
        { label: 'Plants', text: 'Archaeopteris trees, with woody trunks and deep roots.' },
        { label: 'Big change', text: 'Some fishes had wrists, a neck, and lungs, a step toward limbs.' }
      ],
      card: 'Level 3 — Late Devonian, 375 million years ago',
      hud: 'L3 · 375 Mya',
      goal: null,
      bossAt: 150,
      boss: { form: 'placoderm', key: 'placoderm', name: 'Dunkleosteus', seconds: 20 },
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
