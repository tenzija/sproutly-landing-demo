# The Living Atlas

A standalone Sproutly landing-page demo built around a single 3D fig. From the dashboard repository root, run:

```sh
npm run demo:landing
```

[Open the local preview](http://127.0.0.1:4175/). The demo also runs by opening `index.html` directly. Its scripts, fonts and material textures are local. The directory can move as a unit into the landing-page repository.

## Scroll journey

- **The grove** opens with a brief assembly of the fig from surface points. The specimen marker opens a field note. Scrolling takes the lens up to a bunch of figs and across the veins of an adjacent leaf.
- **Tree record** holds on the main fork as a survey line descends the wood. The lens passes a healed branch scar, then pitches over the moss toward an exposed buttress. Labels track the actual surfaces during the close-ups.
- **Ecosystem** settles at the soil line. Drag across the roots or use the rotation buttons to inspect them. The arrow keys turn the tree while either button has focus. Home resets the inspection angle.
- **Impact** circles up the far side of the tree. The camera pulls back while a point study resolves into leaves, bark and soil against the returning valley.

Scroll, touch, keyboard navigation, the chapter dial and chapter links all feed the same reversible camera path. The film, dashboard, evidence and participation links lead to their public destinations. Forest sound is opt-in.

## How the scene works

`tree-model.js` builds and caches a single indexed mesh. The main limbs and buttresses join in one continuous wood surface. The branches carry curved leaf fans and pear-shaped figs with recessed eyes. Ferns, seedlings and chipped slate steps share the same cutaway plot. The proportions follow the dashboard tree-growth artwork and the fruit palette comes from the Canopy inventory. [Tree-growth artwork](../../public/images/canopy-tree-growth.webp) · [Inventory fig](../canopy-demo/assets/fig.png)

`tree-camera.js` interpolates lens, bearing, framing and focus between named places on the mesh. Desktop and portrait use the same route. `tree-world.js` renders the model, its surface samples and its annotations through the same camera. A depth-aware lens pass softens surfaces in front of and behind the focus plane on compatible devices. Blade tips flex around their petioles. The leaf faces, slate, moss and bark fissures carry detail sampled from the dashboard artwork.

`tree-fallback.js` samples points directly from the same mesh when WebGL is unavailable. It uses the same camera and root controls. The still poster is a render of the model for first paint and browsers with scripting disabled. Reduced motion uses a stationary pose for each chapter. Frame loops pause in hidden tabs.

## Design references

In the Igloo recording the subject appears before the ground resolves around it. Later, the platform stays centered as the camera pitches overhead and its rings fill the frame. Here a fruit cluster leads the eye to a leaf on the same shoot, and a surface root carries the view from above the soil to its exposed face. [Igloo recording](https://mesh3d.gallery/website/igloo-inc) · [abeto’s production notes](https://www.awwwards.com/igloo-inc-case-study.html)

The wordmark, forest greens, mint controls, Inter type and italic serif accents follow the [Canopy dashboard demo](../canopy-demo/). The story and participation links come from [Sproutly](https://sproutlyrwa.com/). Figures shown in Impact are a December 2026 snapshot of the [transparency page](https://sproutlyrwa.com/transparency). The modeled fig is an illustrative specimen.

Poteto’s **Experience First** guided the reading holds between camera moves. **Prove It Works** guided the frame-by-frame comparison and the desktop and portrait checks of focus, scrolling, root rotation and graphics recovery.

<details><summary>Valley image provenance</summary>

The distant horizon in [cloud-valley.webp](assets/cloud-valley.webp) was generated using the built-in ImageGen tool. The three-dimensional fig and all of its close-ups are rendered live.

> Cinematic panoramic background plate for an interactive forest atlas. A distant tropical cloud-forest valley seen from high on a forested hillside just after dawn, several overlapping ridges fading into sage mist, with diagonal honey-colored sunlight brushing through from the high left. Deep blue-green shaded slopes, jade and subdued olive. Low horizon, pale silver-green sky across the upper third; left foreground hillside dark enough to carry white text; the middle and right are open luminous fog for a separately rendered specimen. Restrained photographic fine grain, atmospheric real distance, dark moody editorial nature cinematography. Wide landscape, 2.4:1 composition, naturalistic. No focal tree, no close leaves or trunks, no buildings, people, lettering, watermarks or poster graphic.

</details>
