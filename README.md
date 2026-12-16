# The Living Atlas

Sproutly’s replacement homepage introduces agroforestry in Brazil and Angola. A continuous 3D cutaway shows a hardwood anchor, shorter fruiting trees, broad-leaved crops, ground cover and their shared soil. A curved strip of open ground separates the hardwood from the fruiting trees and low crops. The planting is an illustration. Species and spacing at a particular site come from its field records.

## Local preview

Run from the repository root with Node.js installed.

```sh
npm start
```

[Open the local preview](http://127.0.0.1:4175/). The page also works when opened directly from `index.html`. Scripts, fonts, material textures, the poster and the field recording are local.

## Public homepage

The public demo uses [sproutly-landing-demo.vercel.app](https://sproutly-landing-demo.vercel.app/) for its canonical and sharing URLs. When the homepage moves to sproutlyrwa.com, change the origins of the canonical link, og:url, og:image and twitter:image together in index.html. Serve the new card at that URL along with the local scripts, styles and assets. Keep the existing site serving its other paths, including the planting, technology, transparency and contact pages. The header and social preview use the lowercase Canopy dashboard wordmark and raised spark. The tab icon comes from the same dashboard.

The hero links directly to the cooperative’s planting program. The field guide also links to the NFTree marketplace, the public planting model and the project registry. Visitors can reach these destinations without running JavaScript. [Planting program](https://my.climate-cooperative.com/) · [NFTree marketplace](https://dashboard.sproutlyrwa.com/marketplace)

## Scroll journey

- **The plot** starts with the whole planting, then moves to a pod on a shorter food tree. The focus shifts from the ripening pod to its leaf.
- **Field record** follows the geotagged hardwood from a branch scar to the forest floor. The record sheet links to the Acre project, where visitors can inspect planting batches and verification documents.
- **Living soil** follows eight buttresses into the exposed root network. Scrolling brings up the amber pigment gradually, holds it on the visible wood, then releases it. The soil and trunk occlude the far side. Scrolling back reverses the same sequence.
- **Impact** follows an opening shoot back up to the whole planting and the published portfolio totals. The Impact section scrolls away as the tree recedes into the mist and the field guide enters below. The guide brings together planting, evidence, technology and ways to participate.

Six short field notes accompany the camera between the chapter openings. Each has a direct link, such as [the food layer](http://127.0.0.1:4175/#food-layer) or [the root network](http://127.0.0.1:4175/#root-network). Chapter titles rise into view a line at a time. In the field notes, the heading appears word by word before the supporting copy. Reversing the scroll reverses the direction of the reveal. Short or zoomed viewports can read the notes in ordinary document flow. Reduced motion uses a stationary composition for each stop.

## Scene and sound

`tree-model.js` builds a shared mesh and picks a lower-detail version for phones. The crop plants have their own stems, fruit and leaf attachment points. `tree-camera.js` uses those points to frame the close-ups. `tree-world.js` adds leaf motion, shadows and depth of field. The phone renderer uses a smaller drawing buffer, shadow maps and lens sampling budget. The 3D renderer pauses in a hidden tab and when the field guide covers the scene.

`root-surface.js` maps the branching root paths onto eligible vertices of the visible wood. WebGL and the Canvas fallback use the same field and scroll timing. `assets/agroforest-poster.webp` is a render of the current model for first paint and browsers with scripting disabled. The distant valley image was generated with ImageGen for the original demo. The hardwood surface uses a local tile baked from a CC0 oak bark scan. [Poly Haven, Jolcham Oak Bark 01](https://polyhaven.com/a/jolcham_oak_bark_01)

Sound is opt-in. The local stereo excerpt loops a real dawn recording near Tauary in Amazonas, Brazil. As the camera approaches the soil, distant calls grow quieter. The recording is distributed under CC0. [Félix Blume, *Dawn in the Amazonian Rainforest*](https://freesound.org/people/felix.blume/sounds/408048/)

## Editorial sources

- Sproutly describes a geotagged hardwood at the center of a 15–25 m² planting. Its ecosystem guide describes food crops, biodiversity monitoring and water retention. [Technology](https://sproutlyrwa.com/technology) · [Ecosystem](https://sproutlyrwa.com/ecosystem)
- The totals are a December 2026 snapshot from Sproutly’s transparency page. The site distinguishes documented outcomes, work under way and future plans. The Acre registry record provides a concrete example of planting and issuance records. [Transparency](https://sproutlyrwa.com/transparency) · [Acre project](https://registry.globalcarbonstandard.org/project/AGF-AC-2024)
- Participation links lead to the official planting, game, partner and cooperative sites. [Planting](https://sproutlyrwa.com/plant-a-tree) · [Sproutly Game](https://games.sproutlyrwa.com/) · [Partners](https://sproutlyrwa.com/partners) · [Climate Cooperative](https://climate-cooperative.com/)

The forest palette and typography follow the [Canopy dashboard demo](https://github.com/jgharmsma/sproutly-dashboard/tree/79a8b88cdc6cf05039df50b4a4cf1035525518d9/prototypes/canopy-demo). The continuous camera treatment takes inspiration from [Igloo](https://www.igloo.inc/).
