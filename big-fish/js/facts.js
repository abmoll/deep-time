/* Species facts and the game-over quiz. A new level adds rows here. */
(function () {
  'use strict';

  var BigFish = window.BigFish = window.BigFish || {};

  BigFish.FACTS = {
    guiyu: {
      name: 'Guiyu',
      fact: 'one of the oldest known bony fishes, about 423 million years old (Late Silurian) from Yunnan, China; it mixes features of lobe-finned and ray-finned fishes and had spiny fins'
    },
    doryaspis: {
      name: 'Doryaspis',
      fact: 'a jawless armored fish (a heterostracan) from Early Devonian Spitsbergen, with a long saw-toothed rostrum sticking out from the front of its head shield'
    },
    gemuendina: {
      name: 'Gemuendina',
      fact: 'a flat, ray-shaped placoderm from the Hunsrück Slate of Germany, about 407 million years old; it looked like a skate but was not related to rays'
    },
    bothriolepis: {
      name: 'Bothriolepis',
      fact: 'an antiarch placoderm with a boxy armored body and jointed, crab-leg-like pectoral fins; it is somewhat later than this swim, about 387 to 359 million years ago'
    },
    materpiscis: {
      name: 'Materpiscis',
      fact: 'a small placoderm from the Gogo reef of Western Australia, about 380 million years ago (later Devonian); its fossil holds an embryo with an umbilical cord, the oldest known live birth'
    },
    orthocone: {
      name: 'Orthocone nautiloid',
      fact: 'a straight-shelled cephalopod related to the living nautilus; gas-filled chambers kept it afloat, and it caught prey with its tentacles'
    },
    placoderm: {
      name: 'Dunkleosteus',
      fact: 'an armored placoderm with blade-like jaw bones, several meters long'
    },
    cephalaspis: {
      name: 'Cephalaspis',
      fact: 'a jawless fish with a horseshoe head shield and eyes on top'
    },
    eurypterid: {
      name: 'Eurypterid',
      fact: 'a sea scorpion, cousin to spiders, with paddles and a tail spine'
    },
    pterygotus: {
      name: 'Pterygotus',
      fact: 'a giant sea scorpion of Silurian and Devonian seas, over 1.5 m long, with big eyes and long toothed claws'
    },
    tiktaalik: {
      name: 'Tiktaalik',
      fact: 'a fish with wrists, a neck, and lungs, close to the first limbs'
    },
    pikaia: {
      name: 'Pikaia',
      fact: 'a small eel-like early chordate, a distant relative of vertebrates'
    },
    anomalocaris: {
      name: 'Anomalocaris',
      fact: 'a Cambrian top predator with grasping claws, big compound eyes, and swimming flaps, up to about 1 m'
    },
    trilobite: {
      name: 'Trilobite',
      fact: 'an armoured arthropod with a segmented body; sizes ranged from tiny to much larger than Pikaia'
    },
    opabinia: {
      name: 'Opabinia',
      fact: 'five stalked eyes and a long flexible proboscis ending in a claw'
    },
    hallucigenia: {
      name: 'Hallucigenia',
      fact: 'a spiny worm-like animal on stubby legs, slow, near the seafloor'
    },
    plankton: {
      name: 'Plankton',
      fact: 'tiny drifting life, the smallest food in these Cambrian seas'
    }
  };

  BigFish.factKey = function (fish) {
    if (!fish || fish.player) return '';
    if (fish.guideKey) return fish.guideKey;
    if (fish.form && fish.form !== 'fish') return fish.form;
    return 'fish:' + fish.species;
  };

  BigFish.QUIZ = [
    {
      seen: ['era:1'],
      prompt: 'This Cambrian swim is about how long ago?',
      choices: ['510 million years', '66 million years', '415 million years', '10,000 years'],
      answer: 0
    },
    {
      seen: ['pikaia'],
      prompt: 'Why does Pikaia matter?',
      choices: ['An early chordate, a distant relative of vertebrates', 'It was a dinosaur', 'It was a land plant', 'It was a trilobite'],
      answer: 0
    },
    {
      seen: ['anomalocaris'],
      prompt: 'Anomalocaris was which kind of animal?',
      choices: ['A top predator with grasping claws and big eyes', 'A bony fish', 'A tree', 'A sponge'],
      answer: 0
    },
    {
      seen: ['opabinia'],
      prompt: 'Opabinia is known for what?',
      choices: ['Five eyes and a clawed proboscis', 'Feathers', 'A bony jaw', 'A shell like a clam'],
      answer: 0
    },
    {
      seen: ['trilobite'],
      prompt: 'A trilobite’s body was which of these?',
      choices: ['Armoured and segmented', 'Soft and jellyfish-like', 'Covered in fur', 'A single leaf'],
      answer: 0
    },
    {
      seen: ['hallucigenia'],
      prompt: 'Hallucigenia looked most like what?',
      choices: ['A spiny worm on stubby legs', 'A shark', 'A flower', 'A bird'],
      answer: 0
    },
    {
      seen: ['era:2'],
      prompt: 'The Age of Fishes in this swim is about how long ago?',
      choices: ['415 million years', '66 million years', '2 million years', '540 million years'],
      answer: 0
    },
    {
      seen: ['era:2'],
      prompt: 'What grew on land in the Age of Fishes?',
      choices: ['Small leafless plants', 'Broad grasslands', 'Flowering trees', 'Only bare rock'],
      answer: 0
    },
    {
      seen: ['era:2'],
      prompt: 'What big change was underway in the seas then?',
      choices: ['Jawed fishes were spreading', 'Dinosaurs had just appeared', 'Whales returned to the sea', 'Birds filled the sky'],
      answer: 0
    },
    {
      seen: ['era:3'],
      prompt: 'The Late Devonian here is about how long ago?',
      choices: ['375 million years', '66 million years', '10,000 years', '1 million years'],
      answer: 0
    },
    {
      seen: ['era:3'],
      prompt: 'What was new on land in the Late Devonian?',
      choices: ['The first forests', 'The first grasses', 'The first cities', 'Ice on every continent'],
      answer: 0
    },
    {
      seen: ['tiktaalik'],
      prompt: 'Why does Tiktaalik matter?',
      choices: ['It had wrists and a neck, a step toward limbs', 'It was the first dinosaur', 'It was a giant plankton', 'It had feathers'],
      answer: 0
    },
    {
      seen: ['placoderm'],
      prompt: 'Dunkleosteus was which kind of animal?',
      choices: ['An armored placoderm', 'A soft jellyfish', 'A land reptile', 'A flowering plant'],
      answer: 0
    },
    {
      seen: ['cephalaspis'],
      prompt: 'Cephalaspis is known for what?',
      choices: ['A horseshoe head shield, and no jaws', 'A long neck like a swan', 'Cutting jaw blades', 'Eight walking legs'],
      answer: 0
    },
    {
      seen: ['eurypterid'],
      prompt: 'Sea scorpions were most closely related to what?',
      choices: ['Spiders and horseshoe crabs', 'Trout and salmon', 'Corals', 'Snails'],
      answer: 0
    },
    {
      seen: ['guiyu'],
      prompt: 'Why does Guiyu matter?',
      choices: ['It is one of the oldest known bony fishes', 'It was the first animal with legs', 'It was a giant sea scorpion', 'It was a jawless fish'],
      answer: 0
    },
    {
      seen: ['doryaspis'],
      prompt: 'What stuck out from the front of Doryaspis?',
      choices: ['A long saw-toothed rostrum', 'A pair of grasping claws', 'Long tentacles', 'A neck with a beak'],
      answer: 0
    },
    {
      seen: ['gemuendina'],
      prompt: 'Gemuendina looked like a ray. What was it really?',
      choices: ['An armored placoderm, not related to rays', 'An early shark', 'A sea scorpion', 'A flatworm'],
      answer: 0
    },
    {
      seen: ['bothriolepis'],
      prompt: 'What was odd about Bothriolepis’s front fins?',
      choices: ['They were armored and jointed, like crab legs', 'They were wings for flying', 'They were long tentacles', 'It had no front fins'],
      answer: 0
    },
    {
      seen: ['materpiscis'],
      prompt: 'Why is the fossil of Materpiscis famous?',
      choices: ['It holds an embryo, the oldest known live birth', 'It is the biggest fish ever found', 'It still has its colors', 'It was found on the Moon'],
      answer: 0
    },
    {
      seen: ['orthocone'],
      prompt: 'An orthocone nautiloid was related to which living animal?',
      choices: ['The nautilus', 'The jellyfish', 'The trout', 'The crab'],
      answer: 0
    },
    {
      seen: ['era:2', 'era:3'],
      prompt: 'Which date is older?',
      choices: ['415 million years ago', '375 million years ago', 'They are the same age', '66 million years ago'],
      answer: 0
    }
  ];

  BigFish.pickQuestion = function (seen) {
    var all = BigFish.QUIZ;
    var pool = [];
    var i;
    var k;
    for (i = 0; i < all.length; i++) {
      var ok = true;
      var need = all[i].seen;
      for (k = 0; k < need.length; k++) {
        if (!seen || !seen[need[k]]) ok = false;
      }
      if (ok) pool.push(all[i]);
    }
    if (!pool.length) pool = all;
    return pool[Math.floor(Math.random() * pool.length)];
  };
})();
