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
      you: 'A scaled jawed fish, an early bony fish, a few tens of centimeters long.',
      facts: [
        { label: 'Continents', text: 'Euramerica in the north, Gondwana in the south, with ocean between them.' },
        { label: 'Climate', text: 'Warm overall, without a great polar ice cap.' },
        { label: 'Sea level', text: 'High. Shallow seas spread over the edges of the continents.' },
        { label: 'On land', text: 'Wet shorelines and bare inland ground. No forests yet.' },
        { label: 'Plants', text: 'Only small leafless stems, such as rhyniophytes, along the water.' },
        { label: 'In the oceans', text: 'Jawless fishes were common, and jawed fishes were spreading.' },
        { label: 'Oxygen level', text: 'The air held about as much oxygen as today, or a little less.' },
        { label: 'Big change', text: 'Jawed fishes were taking over, and bony fishes were already here.' }
      ],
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
      you: 'Tiktaalik roseae, a lobe-finned fish with wrist-like fins and a neck, a transitional form between fish and four-legged animals, about 1 to 2.7 m long.',
      facts: [
        { label: 'Continents', text: 'Euramerica and Gondwana were closing, raising mountains where they met.' },
        { label: 'Climate', text: 'Warm, with broad tropical shelves.' },
        { label: 'Sea level', text: 'Still high, so shallow seas covered the continental shelves.' },
        { label: 'On land', text: 'The first forests stood along rivers, and real soils were forming.' },
        { label: 'Plants', text: 'Archaeopteris trees, with woody trunks and deep roots.' },
        { label: 'In the oceans', text: 'Coral and sponge reefs were wide, and armored fishes were top predators.' },
        { label: 'Oxygen level', text: 'Air was near today’s level, or a bit lower. Many sea floors were losing oxygen.' },
        { label: 'Big change', text: 'Some fishes had wrists, a neck, and lungs, a step toward limbs.' },
        { label: 'Coming soon', text: 'The Kellwasser extinctions, when oxygen-poor seas wiped out many reefs.' }
      ],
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
