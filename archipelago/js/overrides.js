/* Permanent tweaks for the 3D archipelago.
   Open the page with ?tweak=1, adjust the live panel, then press Copy values.
   Paste that compact JSON as the object below and reload. Only changed keys belong here.

   {
     "globals": {
       "sun": 2.1,
       "hemi": 0.85,
       "ambient": 0,
       "fogNear": 200,
       "fogFar": 800,
       "skyColor": "#ffffff",
       "skyBrightness": 1,
       "water": 0
     },
     "stations": {
       "Lucy": { "x": 120.5, "y": 11.42, "z": -40.2, "rotationY": 3.14, "tiltX": 0.55, "targetSize": 2.7 }
     }
   }

   globals.sun / hemi / ambient are light intensities. fogNear and fogFar are the scene fog range.
   skyColor tints the walk sky; skyBrightness 1 and #ffffff keep the default blue starry sky.
   water is the ocean height (default 0).
   Station x and z are world coordinates. y is the marker height. rotationY, tiltX, and targetSize
   apply to the exhibit model. A station x/y/z override wins over layoutPoints spacing and the
   Hominid S-curve. An empty object leaves today's rendering unchanged.
*/
export const OVERRIDES = {};
