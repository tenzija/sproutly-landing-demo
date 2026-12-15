# The Living Atlas

A standalone Sproutly landing-page demo built around a single 3D fig. With Node.js installed, start the preview from this repository root.

```sh
npm start
```

[Open the local preview](http://127.0.0.1:4175/). The demo also runs by opening `index.html` directly. Its scripts, fonts and material textures are local.

## Scroll journey

- **The grove** opens with a brief assembly of the fig from surface points. The specimen marker opens a field note. The lens moves into a cluster of figs, holds focus on the fruit as it starts to slide, then draws the nearer leaf veins into focus.
- **Tree record** holds on the main fork as a survey line descends the wood. The lens passes a healed branch scar, then pitches over the moss toward an exposed buttress. Labels track the actual surfaces during the close-ups.
- **Ecosystem** settles beside the cutaway. Light fades in at the collar and runs out along eight buttresses, dividing at each fork. The full network holds in view before the amber light fades back into the soil. The camera returns to the collar on the same bearing. Scroll through the sequence or use **Trace the roots** to play, pause or scrub it. The slider supports arrow keys, Home and End. Reduced motion lets you inspect the fully lit network one stage at a time.
- **Impact** begins with a climb from the collar to a copper-colored shoot. Three young blades unfold as the lens moves past the bud. Scrolling back folds them into place. The camera pulls out to reveal the full fig against the valley.

Scroll, touch, keyboard navigation, the chapter dial and chapter links all feed the same reversible camera path. The film, dashboard, evidence and participation links lead to their public destinations. When forest sound is enabled, wind and bird calls soften at the soil line and brighten again in the crown.

## How the scene works

`tree-model.js` builds and caches a single indexed mesh. The broad, low bough and smaller inner branches carry overlapping sprays of leaves with gaps through to the sky. Each blade has its own stem. Green and ripe figs hang on curved stalks, with overlapping bracts around each fruit eye. A fern grows from moss in a branch fork, and curled leaves collect around the slate. The root network samples the actual wood surface. Every child path shares its first point and arrival time with its parent at the fork. The proportions and fruit palette follow the Canopy dashboard. [Tree-growth artwork](https://github.com/jgharmsma/sproutly-dashboard/blob/79a8b88cdc6cf05039df50b4a4cf1035525518d9/public/images/canopy-tree-growth.webp) · [Inventory fig](https://github.com/jgharmsma/sproutly-dashboard/blob/79a8b88cdc6cf05039df50b4a4cf1035525518d9/prototypes/canopy-demo/assets/fig.png)

`tree-camera.js` interpolates lens, bearing, framing and focus between named places on the mesh. Desktop and portrait use the same route. `tree-world.js` renders the model, its surface samples and its annotations through the same camera. A depth-aware lens pass softens surfaces in front of and behind the focus plane on compatible devices. Each blade bends around its own petiole and casts a moving shadow. Pollen catches the light in gaps between the leaves. Moving root tips light the nearby bark and soil. Major roots that pass behind the bank show through as a muted copper line.

`tree-fallback.js` samples points directly from the same mesh when WebGL is unavailable. It uses the same camera and root controls and concentrates samples around the close-ups. The still poster is a render of the model for first paint and browsers with scripting disabled. Reduced motion uses a stationary pose for each chapter. The play button steps between root landmarks in that mode. Frame loops pause in hidden tabs.

## Design references

In the Igloo recording the subject appears before the ground resolves around it. Later, the platform stays centered as the camera pitches overhead and its rings fill the frame. Here a fruit cluster leads the eye to a leaf on the same shoot, and a surface root carries the view from above the soil to its exposed face. [Igloo recording](https://mesh3d.gallery/website/igloo-inc) · [abeto’s production notes](https://www.awwwards.com/igloo-inc-case-study.html)

The wordmark, forest greens, mint controls, Inter type and italic serif accents follow the [Canopy dashboard demo](https://github.com/jgharmsma/sproutly-dashboard/tree/79a8b88cdc6cf05039df50b4a4cf1035525518d9/prototypes/canopy-demo). The story and participation links come from [Sproutly](https://sproutlyrwa.com/). Figures shown in Impact are a December 2026 snapshot of the [transparency page](https://sproutlyrwa.com/transparency). The modeled fig is an illustrative specimen.

Poteto’s **Experience First** guided the reading holds between camera moves. **Prove It Works** guided the desktop and portrait checks of focus, the root trace, reverse scrolling and graphics recovery.

<details><summary>Valley image provenance</summary>

The distant horizon in [cloud-valley.webp](assets/cloud-valley.webp) was generated using the built-in ImageGen tool. The three-dimensional fig and all of its close-ups are rendered live.

> Cinematic panoramic background plate for an interactive forest atlas. A distant tropical cloud-forest valley seen from high on a forested hillside just after dawn, several overlapping ridges fading into sage mist, with diagonal honey-colored sunlight brushing through from the high left. Deep blue-green shaded slopes, jade and subdued olive. Low horizon, pale silver-green sky across the upper third; left foreground hillside dark enough to carry white text; the middle and right are open luminous fog for a separately rendered specimen. Restrained photographic fine grain, atmospheric real distance, dark moody editorial nature cinematography. Wide landscape, 2.4:1 composition, naturalistic. No focal tree, no close leaves or trunks, no buildings, people, lettering, watermarks or poster graphic.

</details>
