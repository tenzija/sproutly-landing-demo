(() => {
  "use strict";

  const world = document.getElementById("world");
  const canvas = document.getElementById("tree-world");
  if (!world || !canvas) return;

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const smooth = (a, b, value) => {
    const t = clamp((value - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const unit = vector => {
    const length = Math.hypot(...vector);
    return vector.map(value => value / length);
  };

  function view(eye, target, roll = 0) {
    const back = unit(eye.map((value, i) => value - target[i]));
    const level = unit(cross([0, 1, 0], back));
    const vertical = cross(back, level);
    const right = level.map((v,i) => Math.cos(roll)*v + Math.sin(roll)*vertical[i]);
    const up = cross(back,right);
    return [
      right[0], up[0], back[0], 0, right[1], up[1], back[1], 0,
      right[2], up[2], back[2], 0, -dot(right, eye), -dot(up, eye), -dot(back, eye), 1
    ];
  }
  function multiply(a, b) {
    const out = new Float32Array(16);
    for (let col = 0; col < 4; col++) {
      for (let row = 0; row < 4; row++) {
        for (let k = 0; k < 4; k++) out[col * 4 + row] += a[k * 4 + row] * b[col * 4 + k];
      }
    }
    return out;
  }
  function perspective(pose, aspect) {
    const f = 1 / Math.tan(pose.fov * Math.PI / 360);
    const near = .14, far = 110;
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, -pose.shift[0], -pose.shift[1],
      (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0];
  }

  const keyDirection = unit([-.72, .84, .47]);
  const lightTarget = [0, 3, 0];
  const lightEye = lightTarget.map((v, i) => v + keyDirection[i] * 18);
  const lightVP = multiply([1/7,0,0,0, 0,1/7,0,0, 0,0,-2/26,0, 0,0,-36/26,1], view(lightEye, lightTarget));
  // Overhead depth uses a 12 by 12 world-unit square from y=9 down to -3.
  const overheadVP = new Float32Array([1/6,0,0,0, 0,0,-1/6,0, 0,-1/6,0,0, 0,0,.5,1]);

  const windDeformation = `
    uniform float uTime, uWind, uOpening, uUnfurl;
    ATTR vec4 aHinge;
    vec3 turn(vec3 v, vec3 axis, vec2 cs) {
      return v*cs.x + cross(axis,v)*cs.y + axis*dot(axis,v)*(1.0-cs.x);
    }
    vec3 breeze(vec3 p, inout vec3 normal, float blade) {
      if (p.y < 2.3) return p;
      float tip = smoothstep(2.3, 7.6, p.y);
      float radius = length(p.xz);
      vec2 draft = vec2(.84,.54);
      vec3 anchor = aHinge.y > 2.3 ? aHinge.xyz : p;
      float wave = dot(anchor.xz,draft)*.88 + .23*anchor.y - uTime*1.24;
      float gust = .66*sin(wave) + .34*sin(1.57*wave+.36*anchor.z+.82);
      float reach = tip*(.052 + .046*radius);
      // The near spray opens first, then the movement travels up the outer crown.
      float passage = smoothstep(-.48,2.0,dot(p.xz,vec2(.56,.83)));
      float flex = uOpening * passage * smoothstep(2.85,5.55,p.y) * smoothstep(.75,3.85,radius);
      vec3 branch = vec3(draft.x*gust,-.19*gust,draft.y*gust)*uWind*reach;
      branch += vec3(.12*p.x/max(.01,radius),.29,.12*p.z/max(.01,radius))*flex;
      if (aHinge.y > 2.3) {
        vec3 heading = vec3(cos(aHinge.w),0.0,sin(aHinge.w));
        vec3 hinge = vec3(-heading.z,0.0,heading.x);
        float incident = dot(draft,heading.xz);
        float curl = sin(wave*2.15+.78*anchor.y-1.65*blade);
        float pitch = uWind*(.33*gust + .10*curl*blade) * (.72+.28*incident) + .19*flex;
        float twist = uWind*(.31*gust-.14*curl)*dot(draft,hinge.xz)*blade;
        vec3 relative = p-anchor;
        if (aHinge.w > 6.0) {
          // The distal tissue opens last. Each folded half rolls around the
          // midrib while the blade settles away from its nursery sheath.
          float furled = 1.0-smoothstep(.20*blade,.80+.20*blade,uUnfurl);
          vec3 rib = normalize(heading+vec3(0.0,.64,0.0));
          float flank = dot(relative,hinge);
          float fold = -1.36*furled*flank/(.005+abs(flank));
          vec2 fc = vec2(cos(fold),sin(fold));
          vec3 wing = flank*hinge;
          relative += turn(wing,rib,fc)-wing;
          normal = turn(normal,rib,fc);
          pitch += .36*furled*(.56+.44*blade)-.10*uUnfurl;
        }
        vec2 pc = vec2(cos(pitch),sin(pitch)), tc = vec2(cos(twist),sin(twist));
        p = anchor + turn(turn(relative,heading,tc),hinge,pc);
        normal = turn(turn(normal,heading,tc),hinge,pc);
      }
      return p + branch;
    }`;

  // Both the surface and the survey samples cross the same world-space plane.
  // x and y control reconstruction, z and w the descending survey section.
  const fieldSection = `
    uniform vec4 uField;
    float sectionHeight(vec3 p) { return p.y + .105*p.x - .16*p.z; }
    float unresolved(float h) { return uField.y*smoothstep(-.20,.63,h-uField.x); }
    float surveyed(float h) { return uField.w*(1.0-smoothstep(.16,1.28,abs(h-uField.z))); }
  `;
  const meshVertex = `
    ATTR vec3 aPosition, aNormal, aColor;
    ATTR float aMaterial;
    ATTR vec2 aSurfaceUV;
    uniform mat4 uVP, uLightVP;
    VARY vec3 vWorld, vNormal, vColor, vShadow;
    VARY float vMaterial;
    VARY vec2 vSurfaceUV;
    ${windDeformation}
    void main() {
      float blade = abs(aMaterial-1.0)<.4 ? aSurfaceUV.y : 0.0;
      vec3 n = aNormal;
      vec3 p = breeze(aPosition,n,blade);
      vWorld = p;
      vNormal = n;
      vColor = aColor;
      vMaterial = aMaterial;
      vSurfaceUV = aSurfaceUV;
      vShadow = (uLightVP * vec4(p, 1.0)).xyz * .5 + .5;
      gl_Position = uVP * vec4(p, 1.0);
    }`;

  const meshFragment = `
    VARY vec3 vWorld, vNormal, vColor, vShadow;
    VARY float vMaterial;
    VARY vec2 vSurfaceUV;
    uniform vec3 uEye, uSun;
    uniform vec4 uRootLamps[4];
    uniform sampler2D uShadow, uCrownShadow, uSurface, uPhoto, uLeaf, uShelter, uGroundDetail, uAreoles;
    uniform float uTexel, uCrownTexel, uPhotoStep, uRoot, uChapter;
    ${fieldSection}

    float hash(vec3 p) {
      p = fract(p * .1031);
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }
    float noise(vec3 p) {
      vec3 i = floor(p), f = fract(p);
      f *= f * (3.0 - 2.0 * f);
      return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x),
                     mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
                 mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x),
                     mix(hash(i+vec3(0,1,1)), hash(i+1.0), f.x), f.y), f.z);
    }
    float sunlight(sampler2D shadowMap, float texel, float depth) {
      const vec2 unpackDepth = vec2(1.0, 1.0/255.0);
      float closest = dot(SAMPLE(shadowMap,vShadow.xy).rg,unpackDepth);
      // The light frustum is 14 units across and 26 units deep. Separation
      // from the caster widens the penumbra; touching surfaces keep a tight edge.
      float gap = max(0.0,depth-closest)*26.0;
      float radius = texel+.0017*min(gap,4.5);
      vec4 depths = vec4(
        dot(SAMPLE(shadowMap,vShadow.xy+radius*vec2(-.71,-.54)).rg,unpackDepth),
        dot(SAMPLE(shadowMap,vShadow.xy+radius*vec2(.82,-.43)).rg,unpackDepth),
        dot(SAMPLE(shadowMap,vShadow.xy+radius*vec2(.36,.87)).rg,unpackDepth),
        dot(SAMPLE(shadowMap,vShadow.xy+radius*vec2(-.80,.52)).rg,unpackDepth));
      return .20*step(depth,closest) + .20*dot(step(vec4(depth),depths),vec4(1.0));
    }
    float blockedSky(vec2 uv, vec2 offset, float depth) {
      vec2 storedDepth = SAMPLE(uShelter, uv + offset).rg;
      float gap = depth - dot(storedDepth, vec2(1.0, 1.0 / 255.0));
      return smoothstep(.008, .13, gap);
    }
    void main() {
      vec3 n = normalize(vNormal), eye = normalize(uEye - vWorld);
      bool leaf = abs(vMaterial - 1.0) < .45;
      bool wood = vMaterial < .5 || abs(vMaterial - 4.0) < .45;
      bool stone = abs(vMaterial - 5.0) < .45;
      bool fruit = abs(vMaterial - 6.0) < .45;
      bool underside = leaf && dot(n, eye) < 0.0;
      if (underside) n = -n;
      vec3 tangentU = normalize(vec3(n.z + .001, 0.0, -n.x));
      vec3 tangentV = cross(tangentU, n);
      vec2 uvFootprint = vec2(.006);
      #ifdef SURFACE_DERIVATIVES
        vec3 px = dFdx(vWorld), py = dFdy(vWorld);
        vec2 sx = dFdx(vSurfaceUV), sy = dFdy(vSurfaceUV);
        uvFootprint = abs(sx) + abs(sy);
        float orientation = sign(sx.x * sy.y - sx.y * sy.x);
        vec3 tu = (px * sy.y - py * sx.y) * orientation;
        vec3 tv = (py * sx.x - px * sy.x) * orientation;
        if (min(dot(tu,tu),dot(tv,tv)) > 1.e-16) {
          tangentU = normalize(tu);
          tangentV = normalize(tv);
        }
      #endif
      vec3 base = vColor;
      vec3 leafFace = vec3(.5, 0.0, .5);
      float stipple = 0.0;
      if (wood) {
        // Mature limbs close on half-unit circumference intervals in the mesh.
        vec2 scale = vec2(2.0,.63);
        vec4 bark = SAMPLE(uSurface, vSurfaceUV * scale);
        float lichen = noise(vWorld * vec3(3.2, 2.7, 3.2));
        float fissure = SAMPLE(uGroundDetail,vSurfaceUV*vec2(2.0,.73)).b;
        float mature = vMaterial < .5 ? 1.0-smoothstep(3.1,5.2,length(vWorld.xz)) : .15;
        float distant = smoothstep(3.1,10.5,length(uEye-vWorld));
        float chalk = mature*(.46+.40*distant);
        float ash = dot(base,vec3(.27,.60,.13));
        float weathering = noise(vWorld*vec3(1.36,1.02,1.36)+vec3(2.7,3.0,-1.2));
        vec3 patina = mix(vec3(1.09,1.02,.90),vec3(.94,1.02,.92),smoothstep(.30,.68,weathering));
        base = mix(base,(ash*.89+.058)*patina,chalk);
        base *= mix(.52+.83*bark.r+.14*smoothstep(.38,.68,bark.r),.77+.42*bark.r,chalk);
        base *= mix(.32+1.25*fissure,.68+.64*fissure,chalk);
        base += vec3(.072,.066,.050)*smoothstep(.55,.78,fissure)*smoothstep(.40,.65,lichen);
        float moss = smoothstep(.48,.69,lichen + .19*(fissure-.5)) * (.32+.68*max(n.y,0.0))
          * (1.0 - smoothstep(.6, 3.7, vWorld.y));
        base = mix(base, vec3(.24,.285,.085)*(.55+.87*fissure), .7*moss);
        n = normalize(n + tangentU * (bark.b - .5) * .52 + tangentV * (bark.a - .5) * .19);
        if (uPhotoStep > 0.0) {
          vec2 st = vSurfaceUV * vec2(2.0,.58);
          vec2 dx = vec2(uPhotoStep * 1.5, 0.0), dy = dx.yx;
          float h = SAMPLE(uPhoto,st).r;
          float sx = SAMPLE(uPhoto,st+dx).r - h;
          float sy = SAMPLE(uPhoto,st+dy).r - h;
          base *= mix(.25+1.40*h,.74+.52*h,chalk);
          base += vec3(.05,.053,.043) * smoothstep(.48,.77,h);
          n = normalize(n - tangentU * clamp(sx * 2.4,-.32,.32) - tangentV * clamp(sy * 1.9,-.23,.23));
        }
      } else if (stone) {
        float split = noise(vWorld * vec3(6.0, 24.0, 6.0));
        float grit = SAMPLE(uSurface, (vWorld.xz + vWorld.y * .35) * .83).g;
        vec2 grainUV = mix(vec2(vWorld.x + vWorld.z, 2.4*vWorld.y),vWorld.xz, abs(n.y));
        float slate = SAMPLE(uGroundDetail, grainUV * .79).r;
        base *= (.43 + .26 * split + .15 * grit + .66 * slate) * vec3(.83,.84,.89);
        base += vec3(.085,.09,.10) * smoothstep(.52,.74,slate) * (.35+.65*max(n.y,0.0));
      } else if (fruit) {
        float bloom = noise(vWorld * 26.0);
        vec2 skin = vSurfaceUV*vec2(74.0,62.0);
        vec2 cell = floor(skin);
        vec2 scatter = vec2(hash(vec3(cell,4.2)),hash(vec3(cell,6.7)));
        vec2 pore = (fract(skin)-.20-.60*scatter)*vec2(.78,1.20);
        float freckles = (1.0-smoothstep(.035,.145,length(pore)))
          * smoothstep(.41,.88,hash(vec3(cell,1.4))) * (1.0-smoothstep(.006,.031,uvFootprint.x));
        float furrow = sin(vSurfaceUV.x*43.9823 + 1.1*sin(3.1*vSurfaceUV.y));
        n=normalize(n+tangentU*(.066*furrow));
        float cuticle = 1.0-smoothstep(.77,.93,vSurfaceUV.y);
        base = mix(base,base*.79+vec3(.069,.066,.080),bloom*cuticle);
        base += vec3(.16,.13,.10)*freckles*cuticle;
      } else if (abs(vMaterial - 2.0) < .45 || abs(vMaterial - 3.0) < .45) {
        vec3 weights = n * n;
        float gravel = dot(weights, vec3(SAMPLE(uSurface,vWorld.zy * 1.35).g,
          SAMPLE(uSurface,vWorld.xz * 1.35).g, SAMPLE(uSurface,vWorld.xy * 1.35).g));
        float coarse = noise(vWorld * vec3(4.9, 8.1, 4.9));
        vec2 tile = mix(vec2(vWorld.x + vWorld.z, vWorld.y),vWorld.xz, abs(n.y));
        float organic = SAMPLE(uGroundDetail,tile*.86).g;
        base *= .47 + .68 * gravel + .38 * coarse;
        base *= .51 + .93 * organic;
        base += vec3(.14,.13,.094) * smoothstep(.64,.81,gravel);
        if (vMaterial < 2.5) {
          float stratum = .5 + .5 * sin(vWorld.y * 41.0 + coarse * 4.8);
          base *= .83 + .19 * stratum;
        }
      } else if (leaf) {
        leafFace = SAMPLE(uLeaf, vSurfaceUV).rgb;
        vec2 relief = vec2(.73,.27);
        float h = dot(leafFace.bg, relief);
        float su = dot(SAMPLE(uLeaf,vSurfaceUV+vec2(1.5/128.0,0.0)).bg, relief) - h;
        float sv = dot(SAMPLE(uLeaf,vSurfaceUV+vec2(0.0,1.5/256.0)).bg, relief) - h;
        n = normalize(n - tangentU * su * .92 - tangentV * sv * .78);
        vec4 areoles = SAMPLE(uAreoles,vSurfaceUV);
        float fine = 1.0-smoothstep(.006,.038,max(uvFootprint.x,uvFootprint.y));
        stipple = (areoles.a-.5)*fine;
        n = normalize(n+fine*(tangentU*(areoles.g-.5)+tangentV*(areoles.b-.5))*.39);
        // Paired lateral veins leave the midrib at an acute angle and thin as
        // they approach the margin. Mipmapped photo detail supplies the finer mesh.
        float across = 2.0*vSurfaceUV.x - 1.0;
        float reach = abs(across), along = vSurfaceUV.y;
        float lanes = 6.4 * (along - .054 - (.16-.085*along)*pow(reach,.79))
          + .085*across + .065*sin(12.0*along);
        float distanceToVein = abs(fract(lanes+.5)-.5);
        float filterWidth = clamp(6.4*(uvFootprint.y+.28*uvFootprint.x),.013,.48);
        float vein = (1.0-smoothstep(.008,.032+.5*filterWidth,distanceToVein)) * .045/(.045+.25*filterWidth);
        vein *= smoothstep(.03,.14,reach)*(1.0-smoothstep(.54,.98,reach))
          * smoothstep(.08,.17,along)*(1.0-smoothstep(.77,.95,along));
        base *= .32 + 1.29 * leafFace.r;
        base += vec3(.19,.16,.062) * leafFace.g + vec3(.185,.149,.067)*vein;
        base += vec3(.084,.091,.040)*areoles.r*fine + vec3(.12,.102,.043)*stipple;
        if (underside) base = base * vec3(.84,.91,.85) + vec3(.023,.034,.014);
      }
      float facing = dot(n, uSun);
      float woodSun = 1.0, crownSun = 1.0;
      if (uTexel > 0.0 && all(greaterThan(vShadow, vec3(0.0))) && all(lessThan(vShadow, vec3(1.0)))) {
        float depth = vShadow.z - .00145 - .0016 * (1.0 - abs(facing));
        woodSun = sunlight(uShadow,uTexel,depth);
        crownSun = sunlight(uCrownShadow,uCrownTexel,depth-.0008);
      }
      float lit = woodSun*crownSun;
      float sky = .5 + .5 * n.y;
      float dusk = smoothstep(2.12, 3.0, uChapter);
      vec2 above = vWorld.xz * vec2(1.0,-1.0) / 12.0 + .5;
      float height = .75 - vWorld.y / 12.0;
      float shelter = .25 * (blockedSky(above, vec2(-.031,.018), height)
        + blockedSky(above, vec2(.054,.026), height)
        + blockedSky(above, vec2(.009,-.044), height)
        + blockedSky(above, vec2(-.067,-.034), height));
      vec3 ambient = mix(vec3(.245,.29,.25),vec3(.58,.67,.68),sky) * (1.0 - .46 * shelter);
      float wrap = leaf ? .17 + .83*max(facing,0.0) + .42*max(-facing,0.0) : max(0.0, (facing + .14) / 1.14);
      vec3 sunColor = mix(vec3(1.0, .89, .65), vec3(1.0, .76, .53), dusk);
      // Leaf shadows transmit a little yellow-green daylight. Opaque wood
      // keeps its full shadow, so the attachment to the ground stays legible.
      vec3 canopyLight = mix(vec3(.13,.20,.072),vec3(1.0),crownSun);
      vec3 light = ambient + sunColor * wrap * (.035 + woodSun*canopyLight);
      float bounce = max(0.0, dot(n, normalize(vec3(.65, .05, .74))));
      light += vec3(.20,.235,.156) * bounce * (1.0-.38*shelter);
      light *= mix(vec3(.85,.93,.96),vec3(1.075,1.025,.97),lit);
      float earth = uRoot * (1.0-smoothstep(.12,1.95,vWorld.y));
      float rake = max(0.0,dot(n,normalize(vec3(.70,.22,-.64))));
      light += vec3(.60,.36,.14)*earth*(.17+.95*rake);
      vec3 color = base * light;
      if (abs(vMaterial-2.0)<.4) color *= 1.0-.37*earth;
      if (abs(vMaterial-4.0)<.4) color += vec3(.115,.073,.026)*earth*rake;
      if (vWorld.y < 2.0 && uRootLamps[0].w+uRootLamps[1].w+uRootLamps[2].w+uRootLamps[3].w > .001) {
        float glow = 0.0;
        for (int i=0; i<4; i++) {
          vec3 delta = uRootLamps[i].xyz-vWorld;
          float d2 = dot(delta,delta);
          float falloff = max(0.0,1.0-5.0*d2)/(1.0+62.0*d2);
          float grazing = max(0.0,dot(n,delta)*inversesqrt(.003+d2));
          glow += uRootLamps[i].w*falloff*(.66+.57*grazing);
        }
        color += (base+vec3(.12,.073,.025))*vec3(1.0,.61,.20)*min(1.25,glow);
      }

      // Transmitted light at the leaf edge and a warm glint on sun-facing bark.
      float rim = pow(1.0 - max(0.0, dot(n, eye)), 3.5);
      float top = smoothstep(3.1, 7.3, vWorld.y);
      if (leaf) {
        float exposure = clamp(.21*top + .31*lit + .35*(1.0-shelter) + .025*length(vWorld.xz),0.0,1.0);
        color *= mix(vec3(.49,.66,.64),vec3(.98,1.03,.92),exposure);
        // A broad wax highlight follows the curvature of the blade. The sampled
        // vein relief breaks it up in close views and averages away at a distance.
        float halfLight = max(0.0, dot(n, normalize(eye + uSun)));
        float wax = .12*pow(halfLight,7.0) + .69*pow(halfLight,21.0) + .36*pow(halfLight,53.0);
        wax *= (.12 + 1.45 * leafFace.r) * (.40 + .91 * leafFace.b) * (1.0 - .53 * leafFace.g) * (underside ? .22 : 1.0);
        color += vec3(.34,.359,.282) * wax * (1.0+stipple*.63) * lit;
        float thin = (1.0-.65*leafFace.g)*max(-facing,0.0);
        float skylight = (1.0-shelter)*(.36+.64*lit);
        float forwardScatter = pow(max(dot(-uSun,eye),0.0),1.8);
        color += vec3(.27,.32,.094)*thin*(.14+1.22*forwardScatter)*skylight;
        color += vec3(.093,.13,.059)*rim*(.17+.83*exposure);
        color += vec3(.015,.022,.010)*top*lit;
      } else if (fruit) {
        // The ripe fruit hangs below the crown. Broad reflected skylight lifts
        // its plum wax bloom, with one warm grazing edge along the skin.
        float skyCard = smoothstep(-.34,.88,dot(n,normalize(vec3(-.73,.86,.31))));
        float skin = 1.0-smoothstep(.77,.93,vSurfaceUV.y);
        float highlight = pow(max(dot(n,normalize(eye+uSun)),0.0),15.0);
        vec3 skyFill = base*vec3(.43,.38,.47) + vec3(.024,.025,.031);
        color += skin*(skyFill*(.40+.60*skyCard) + vec3(.085,.078,.075)*highlight*(.28+.72*lit));
        color += skin*vec3(.082,.066,.057)*rim*(.26+.74*lit);
      } else {
        color += (wood ? vec3(.043,.047,.040) : vec3(.085,.079,.053))*rim*(.25+.75*lit);
      }
      float h = sectionHeight(vWorld);
      float plate = unresolved(h);
      float scan = surveyed(h);
      if (plate + scan > .001) {
        // The etching follows actual elevation on the wood, soil and blade faces.
        float spacing = .22;
        float isoline = abs(fract(h/spacing+.5)-.5)*spacing;
        float nib = clamp(length(uEye-vWorld)*.00076,.0014,.018);
        float ink = 1.0-smoothstep(.20*nib,1.28*nib,isoline);
        float edge = pow(1.0-abs(dot(n,eye)),2.6);
        float beam = (1.0-smoothstep(.012,.095,abs(h-uField.z)))*uField.w;
        vec3 filament = mix(vec3(.48,.78,.61),vec3(.97,.81,.49),.74*max(facing,0.0));
        vec3 print = vec3(.031,.072,.057) + filament*(ink*.88+edge*.65);
        color = mix(color,print,clamp(.69*scan+.96*plate,0.0,1.0));
        color += vec3(.42,.64,.38)*beam;
        float gild = (1.0-smoothstep(.04,.49,abs(h-uField.x)))*uField.y;
        color += vec3(.33,.25,.10)*gild;
        // Open the dark fill between contours as each section becomes a point study.
        if (plate>.57 && (ink+.28*edge+.05)<(plate-.57)*1.38) discard;
      }
      float haze = smoothstep(12.0, 32.0, length(uEye - vWorld)) * .085;
      OUTPUT = vec4(mix(color, vec3(.35, .45, .37), haze), 1.0);
    }`;

  const shadowVertex = `
    ATTR vec3 aPosition;
    uniform mat4 uLightVP;
    void main() { gl_Position = uLightVP * vec4(aPosition, 1.0); }`;
  const crownShadowVertex = `
    ATTR vec3 aPosition;
    ATTR vec2 aSurfaceUV;
    uniform mat4 uLightVP;
    ${windDeformation}
    void main() {
      vec3 n = vec3(0.0,1.0,0.0);
      gl_Position = uLightVP * vec4(breeze(aPosition,n,aSurfaceUV.y),1.0);
    }`;
  const shadowFragment = `
    void main() {
      vec2 depth = fract(gl_FragCoord.z * vec2(1.0, 255.0));
      depth.x -= depth.y / 255.0;
      OUTPUT = vec4(depth, 0.0, 1.0);
    }`;
  const groundVertex = `
    ATTR vec3 aPosition;
    VARY vec2 vGround;
    uniform mat4 uVP;
    void main() { vGround = aPosition.xz; gl_Position = uVP * vec4(aPosition, 1.0); }`;
  const groundFragment = `
    VARY vec2 vGround;
    uniform float uVisibility;
    void main() {
      float r = length(vGround * vec2(.94, 1.06));
      float shadow = exp(-r * r * .24) * .30;
      OUTPUT = vec4(.012,.038,.026,shadow*uVisibility);
    }`;
  const pollenVertex = `
    ATTR vec3 aPosition, aNormal;
    uniform mat4 uVP, uLightVP;
    uniform float uTime, uDensity;
    VARY float vOpacity, vWarm;
    VARY vec3 vShadow;
    void main() {
      float seed = aNormal.x;
      vec3 p = aPosition + vec3(sin(uTime * .14 + seed * 14.0) * .55,
        sin(uTime * .21 + seed * 31.0) * .27, cos(uTime * .13 + seed * 22.0) * .31);
      gl_Position = uVP * vec4(p, 1.0);
      vShadow = (uLightVP*vec4(p,1.0)).xyz*.5+.5;
      gl_PointSize = clamp((1.1 + aNormal.y * 1.9) * 12.0 / max(4.0, gl_Position.w), 1.0, 3.5) * uDensity;
      vOpacity = (.16 + aNormal.y * .29) * smoothstep(.8,4.0,gl_Position.w) * smoothstep(-.1,.65,p.y);
      vWarm = seed;
    }`;
  const pollenFragment = `
    VARY float vOpacity, vWarm;
    VARY vec3 vShadow;
    uniform sampler2D uShadow, uCrownShadow;
    void main() {
      float r = length(gl_PointCoord - .5) * 2.0;
      float sun = .55;
      if (all(greaterThan(vShadow,vec3(0.0))) && all(lessThan(vShadow,vec3(1.0)))) {
        const vec2 unpackDepth = vec2(1.0,1.0/255.0);
        float wood = dot(SAMPLE(uShadow,vShadow.xy).rg,unpackDepth);
        float a = dot(SAMPLE(uCrownShadow,vShadow.xy).rg,unpackDepth);
        float b = dot(SAMPLE(uCrownShadow,vShadow.xy+vec2(.002,-.003)).rg,unpackDepth);
        float z = vShadow.z-.001;
        sun = step(z,wood)*(.6*step(z,a)+.4*step(z,b));
      }
      vec3 tint = mix(vec3(.56,.69,.61),vec3(1.0,.86,.54),sun*(.58+.42*vWarm));
      OUTPUT = vec4(tint,vOpacity*(.11+.89*sun)*(1.0-smoothstep(.12,1.0,r)));
    }`;
  // Each vertex carries the time the survey reaches this point from the
  // collar. Child paths share the arrival time of their parent's fork.
  const trailVertex = `
    ATTR vec3 aPosition, aNormal;
    ATTR float aMaterial;
    ATTR vec2 aSurfaceUV;
    uniform mat4 uVP;
    uniform vec2 uViewport;
    uniform float uBuried;
    VARY vec3 vTrail;
    void main() {
      vec4 q = uVP * vec4(aPosition,1.0);
      vec4 dq = uVP * vec4(aNormal,0.0);
      vec2 tangent = (dq.xy*q.w-q.xy*dq.w)*uViewport;
      vec2 side = vec2(-tangent.y,tangent.x)/max(.00001,length(tangent));
      float width = (8.6-1.77*min(3.0,aMaterial))*mix(1.0,.41,uBuried);
      q.xy += side*(width*aSurfaceUV.x/uViewport)*q.w;
      q.z -= .000018*q.w;
      gl_Position = q;
      vTrail = vec3(aSurfaceUV,aMaterial);
    }`;
  const trailFragment = `
    VARY vec3 vTrail;
    uniform vec2 uTrace;
    uniform float uBuried;
    void main() {
      float age = uTrace.x-vTrail.y;
      if (age < -.0035) discard;
      float arrived = smoothstep(-.0035,.0035,age);
      float front = 1.0-smoothstep(.0,.083,age);
      float edge = abs(vTrail.x);
      float core = 1.0-smoothstep(.055,.38,edge);
      float halo = exp(-4.8*edge*edge);
      float strength = arrived*uTrace.y*(1.0-.092*min(3.0,vTrail.z));
      if (uBuried > .5) {
        OUTPUT = vec4(.82,.47,.19,strength*(.23*core+.08*halo));
      } else {
        vec3 copper = mix(vec3(.80,.47,.16),vec3(1.0,.77,.40),core);
        vec3 color = mix(copper,vec3(1.0,.95,.70),front*(.48+.52*core));
        float ink = (.65+.22*front)*core+(.15+.32*front)*halo;
        OUTPUT = vec4(color,strength*ink);
      }
    }`;
  const returnsVertex = `
    ATTR vec3 aPosition, aNormal, aColor;
    ATTR vec2 aSurfaceUV;
    uniform mat4 uVP;
    uniform float uDensity, uScatter;
    VARY float vOpacity;
    VARY vec3 vTint;
    ${windDeformation}
    ${fieldSection}
    void main() {
      float seed = aSurfaceUV.y;
      vec3 normal = aNormal;
      vec3 p = breeze(aPosition,normal,aSurfaceUV.x);
      float h = sectionHeight(p), plate = unresolved(h), scan = surveyed(h);
      float gild = (1.0-smoothstep(.08,.82,abs(uField.x-h)))*uField.y;
      float visibility = clamp(plate + gild + scan,0.0,1.0);
      if (visibility < .014) {
        vOpacity=0.0; vTint=vec3(0.0);
        gl_Position=vec4(2.0,2.0,2.0,1.0); gl_PointSize=1.0; return;
      }
      float drift = plate * uScatter;
      float twist = drift*(.12+.24*seed);
      p.xz = mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*p.xz;
      p += normal*(.007+drift*(.035+.20*seed));
      p.y += drift*(.10+.39*seed);
      vOpacity = visibility * (.58+.40*seed);
      vec3 specimen = mix(vec3(.72,.83,.64), .51 + .71*aColor,.54);
      float ridge = smoothstep(.04,.86,dot(normalize(aNormal),vec3(-.61,.68,.38)));
      specimen=mix(specimen,vec3(.99,.84,.55),plate*(.20*ridge+.49*ridge*seed));
      vTint = mix(mix(specimen,vec3(.76,.97,.81),scan),vec3(1.0,.89,.59),gild);
      gl_Position = uVP * vec4(p, 1.0);
      gl_Position.z -= .00012 * gl_Position.w;
      gl_PointSize = uDensity * clamp((1.4+2.0*seed)*12.0/max(4.0,gl_Position.w),1.12,4.2);
    }`;
  const returnsFragment = `
    VARY vec3 vTint;
    VARY float vOpacity;
    void main() {
      float r = length(2.0*gl_PointCoord-1.0);
      OUTPUT = vec4(vTint,vOpacity*(1.0-smoothstep(.30,1.0,r)));
    }`;

  // The focus plane stays in view space, so a branch in front of the lens can
  // fall out of focus while the fruit just behind it stays sharp.
  const lensVertex = `
    ATTR vec2 aPosition;
    VARY vec2 vUV;
    void main() {
      vUV=.5*aPosition+.5; gl_Position=vec4(aPosition,0.0,1.0);
    }`;
  const lensFragment = `
    VARY vec2 vUV;
    uniform sampler2D uImage,uDepth;
    uniform vec2 uPixel;
    uniform float uFocus,uAperture;
    float distanceAt(vec2 uv) {
      float d = SAMPLE(uDepth,uv).r;
      return .14 / max(.001,1.0-d*(1.0-.14/110.0));
    }
    void main() {
      vec4 center = SAMPLE(uImage,vUV);
      float z = distanceAt(vUV);
      float coc = clamp(abs(z-uFocus)/max(z,.14)*2.6,0.0,1.0)*uAperture;
      float radius = coc*8.0;
      if (radius < .45 || (center.a < .001 && z>100.0)) {
        OUTPUT = center; return;
      }
      vec4 sum = center;
      float weights=1.0;
      vec2 uvOffset=vec2(1.0,0.0);
      // A fixed spiral gives stationary highlights while the visitor scrubs.
      for(int i=0;i<12;i++) {
        vec2 uv = vUV + uPixel*uvOffset*sqrt((float(i)+.5)/12.0)*radius;
        float neighbor = distanceAt(uv);
        float weight = 1.0-smoothstep(.025,.22,(z-neighbor)/max(z,.14));
        sum += SAMPLE(uImage,uv)*weight; weights+=weight;
        uvOffset=mat2(-.7374,.6755,-.6755,-.7374)*uvOffset;
      }
      OUTPUT=sum/weights;
    }`;

  let gl, webGL2, derivatives, mesh, depth, crownDepth, floor, dust, returns, trail, lens;
  let lensTarget, lensTriangle;
  let model, meshBuffers, indexBuffer, indexType, groundBuffer, dustBuffer, returnsBuffer;
  let trailBuffer, trailCount, majorTrailCount, lampPaths;
  const rootLamps = new Float32Array(16);
  let hasCanvasStencil, packedDepthType;
  let shadowTexture, crownTarget, shelterTexture, surfaceTexture, photoTexture, leafTexture, groundTexture, areolesTexture;
  let photoStep = 0, generation = 0;
  let shadowSize = 0, dustCount = 0, returnCount = 0, width = 0, height = 0, density = 1;
  let chapter = 0, reduced = motion.matches, request = 0, last = 0, time = 0;
  let rootTrace = 0, rootOpacity = 0, rootFraming = null;
  let pointerX = 0, pointerY = 0, driftX = 0, driftY = 0;
  let lost = false, ready = false, sized = false, changed = true;
  let arrivalTime, arrivalDone = false;
  let anchorX = -100, anchorY = -100, anchorVisible = false;
  let lastDetail = null;

  function compile(source, stage) {
    const vertex = stage === gl.VERTEX_SHADER;
    const modern = webGL2 ? "#version 300 es\n" : "";
    const precision = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision ? "highp" : "mediump";
    const extension = !vertex && !webGL2 && derivatives ? "#extension GL_OES_standard_derivatives : enable\n" : "";
    const definitions = (!vertex && derivatives ? "#define SURFACE_DERIVATIVES\n" : "") +
      (vertex ? "#define ATTR " + (webGL2 ? "in" : "attribute") + "\n" : "") +
      "#define VARY " + (webGL2 ? vertex ? "out" : "in" : "varying") + "\n" +
      (vertex ? "" : (webGL2 ? "out vec4 fragColor;\n#define OUTPUT fragColor\n#define SAMPLE texture\n"
        : "#define OUTPUT gl_FragColor\n#define SAMPLE texture2D\n"));
    const shader = gl.createShader(stage);
    gl.shaderSource(shader, modern + extension + "precision " + precision + " float;\n" + definitions + source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  }
  function program(vertex, fragment, names) {
    const id = gl.createProgram();
    const vs = compile(vertex, gl.VERTEX_SHADER), fs = compile(fragment, gl.FRAGMENT_SHADER);
    gl.attachShader(id, vs);
    gl.attachShader(id, fs);
    ["aPosition", "aNormal", "aColor", "aMaterial", "aSurfaceUV", "aHinge"].forEach((name, i) => gl.bindAttribLocation(id, i, name));
    gl.linkProgram(id);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(id));
    return { id, u: Object.fromEntries(names.split(" ").map(name => [name, gl.getUniformLocation(id, name)])) };
  }
  function buffer(data, target = gl.ARRAY_BUFFER) {
    const id = gl.createBuffer();
    gl.bindBuffer(target, id);
    gl.bufferData(target, data, gl.STATIC_DRAW);
    return id;
  }
  function attribute(index, id, size, type = gl.FLOAT, stride = 0, offset = 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, id);
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, size, type, false, stride, offset);
  }

  // A small seamless material map. The red channel carries fibrous bark,
  // green carries soil aggregates, and the last two channels hold bark slopes.
  function makeSurfaceTexture() {
    const size = 256, values = new Float32Array(size * size);
    let seed = 173;
    for (let i = 0; i < values.length; i++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      values[i] = seed / 4294967296;
    }
    function field(u, v, columns, rows) {
      const x = (u - Math.floor(u)) * columns, y = (v - Math.floor(v)) * rows;
      const col = Math.floor(x), row = Math.floor(y);
      const tx = smooth(0,1,x-col), ty = smooth(0,1,y-row);
      const a = row * size, b = ((row + 1) % rows) * size, next = (col + 1) % columns;
      return (values[a + col] * (1-tx) + values[a + next] * tx) * (1-ty) +
        (values[b + col] * (1-tx) + values[b + next] * tx) * ty;
    }
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size, v = y / size, i = (y * size + x) * 4;
        const warp = (field(u,v,5,3)-.5)*.12 + (field(u,v,9,4)-.5)*.031;
        const furrow = field(u+warp,v,38,5);
        data[i] = 255 * (.65 * furrow + .25 * field(u+warp,v,90,12) + .10 * field(u,v,13,4));
        data[i+1] = 255 * (.40 * field(u,v,21,21) + .37 * field(u,v,43,43) + .23 * field(u,v,97,97));
      }
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const dx = data[(y*size+((x+1)%size))*4] - data[(y*size+((x+size-1)%size))*4];
        const dy = data[(((y+1)%size)*size+x)*4] - data[(((y+size-1)%size)*size+x)*4];
        data[i+2] = clamp(128+dx*1.9,0,255);
        data[i+3] = clamp(128+dy*2.4,0,255);
      }
    }
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    return texture;
  }

  function loadMaterial(source, repeat, onLoad) {
    const revision = generation;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    const neutral = new Uint8Array([128, repeat ? 128 : 0, 128, 255]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, neutral);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (!source) return texture;
    const image = new Image();
    image.onload = () => {
      if (lost || revision !== generation || gl.isContextLost()) return;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      if (onLoad) onLoad(image);
      invalidate();
    };
    image.src = source;
    return texture;
  }

  // Tertiary veinlets enclose small, irregular areas of leaf tissue called
  // areoles. Bake once for the close lens; mip levels suppress them in wide shots.
  function leafAreoles() {
    const w=256,h=512,columns=24,rows=46;
    const sites=new Float32Array(columns*rows*2);
    let state=0xf192;
    function random() {
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      return state/4294967296;
    }
    for(let i=0;i<sites.length;i++) sites[i]=.14+.72*random();
    const pixels=new Uint8Array(w*h*4), relief=new Float32Array(w*h);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const u=x/(w-1),v=y/(h-1), flank=Math.abs(2*u-1);
      const s=columns*u+.34*Math.sin(14*v+u*7)+.13*Math.sin(39*v-11*u);
      const t=rows*(v-.14*flank*(1-.48*v))+.32*Math.sin(14*u+19*v);
      const col=Math.floor(s),row=Math.floor(t);
      let nearest=10,second=10;
      for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++) {
        const cx=col+dx,cy=row+dy;
        const q=2*(((cy%rows+rows)%rows)*columns+(cx%columns+columns)%columns);
        const ax=cx+sites[q]-s,ay=cy+sites[q+1]-t,d=ax*ax+ay*ay;
        if (d<nearest) { second=nearest; nearest=d; }
        else if(d<second) second=d;
      }
      const tissue=Math.sqrt(nearest), gap=Math.sqrt(second)-tissue;
      const edge=1-smooth(.018,.137,gap), grit=random()-.5, idx=y*w+x;
      relief[idx]=.63*edge-.21*tissue+.12*grit;
      pixels[4*idx]=Math.round(255*edge);
      pixels[4*idx+3]=clamp(Math.round(126+59*grit+39*(tissue-.4)),0,255);
    }
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const j=y*w+x;
      const dx=relief[y*w+Math.max(0,x-1)]-relief[y*w+Math.min(w-1,x+1)];
      const dy=relief[Math.max(0,y-1)*w+x]-relief[Math.min(h-1,y+1)*w+x];
      pixels[4*j+1]=clamp(128+dx*165,0,255); pixels[4*j+2]=clamp(128+dy*165,0,255);
    }
    const texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    return texture;
  }

  function petioleFrames() {
    const hinges = new Float32Array(4*model.materials.length);
    for (const {first,count,base,axis,flush} of model.leafFrames) {
      // Two full turns distinguish the emerging shoot while preserving its angle.
      const direction = Math.atan2(axis[2],axis[0]) + (flush ? 4*Math.PI : 0);
      for (let i=first; i<first+count; i++) {
        const j=4*i;
        hinges[j]=base[0]; hinges[j+1]=base[1]; hinges[j+2]=base[2]; hinges[j+3]=direction;
      }
    }
    return hinges;
  }

  function makeTrails(paths) {
    // Degenerate triangles separate the ribbons in one draw. The major
    // paths occupy the prefix used for the dim impression through the soil.
    const ordered = paths.slice().sort((a,b) => a.depth-b.depth);
    trailCount = ordered.reduce((sum,path) => sum+2*path.points.length+2, -2);
    const vertices = new Float32Array(9*trailCount);
    let cursor = 0;
    lampPaths = [];
    majorTrailCount = 0;
    for (const path of ordered) {
      const {points,start,end,depth} = path;
      const last = points.length-1;
      if (depth<3) {
        const tip = points[last];
        const sector = (Math.floor(Math.atan2(tip[2],tip[0])/(.5*Math.PI)+4))%4;
        lampPaths.push({path,sector});
      }
      const bridge = cursor;
      if (bridge) {
        vertices.copyWithin(cursor,cursor-9,cursor);
        cursor+=18;
      }
      for (let i=0; i<=last; i++) {
        const before = points[Math.max(0,i-1)], after = points[Math.min(last,i+1)];
        const arrival = start+(end-start)*i/last;
        for (let side=-1; side<=1; side+=2) {
          for (let k=0;k<3;k++) vertices[cursor++]=points[i][k];
          for (let k=0;k<3;k++) vertices[cursor++]=after[k]-before[k];
          vertices[cursor++]=side;
          vertices[cursor++]=arrival;
          vertices[cursor++]=depth;
        }
      }
      if (bridge) vertices.copyWithin(bridge+9,bridge+18,bridge+27);
      if (depth<=1) majorTrailCount=cursor/9;
    }
    return buffer(vertices);
  }

  function lightRootFronts(progress, strength) {
    rootLamps.fill(0);
    if (strength<=.001) return;
    // One advancing front per quadrant spills onto the surrounding bark
    // and soil. Every fine root still gets its own moving crest in the strip.
    for (const {path,sector} of lampPaths) {
      if (progress<path.start || progress>path.end+.065) continue;
      const weight = strength/(1+.42*path.depth)
        * (path.start===0 ? 1 : smooth(path.start,path.start+.024,progress))
        * (1-smooth(path.end,path.end+.065,progress));
      const offset=sector*4;
      if (weight<=rootLamps[offset+3]) continue;
      const last=path.points.length-1;
      const location=last*clamp((progress-path.start)/(path.end-path.start),0,1);
      const i=Math.min(last-1,Math.floor(location)), t=location-i;
      for(let k=0;k<3;k++) rootLamps[offset+k]=path.points[i][k]*(1-t)+path.points[i+1][k]*t;
      rootLamps[offset+3]=weight;
    }
  }

  function surveyReturns(hinges) {
    const points = [];
    const {positions,normals,colors,indices,materials,surfaceUVs} = model;
    let seed=0xf147a2;
    function random() {
      seed = (Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    }
    // Area sampling gives broad leaf faces the same coverage as a finely
    // divided root. Each sample remembers pigment, normal and blade position.
    for (const [part,count] of [["wood",9800],["roots",5600],["leaves",25400],
      ["soil",3200],["moss",6100],["stone",2100],["fruit",750]]) {
      const range = model.ranges[part];
      const areas = new Float64Array(range.count/3);
      let total=0;
      for (let i=0;i<areas.length;i++) {
        const f=range.start+3*i,a=3*indices[f],b=3*indices[f+1],c=3*indices[f+2];
        const x=positions[b]-positions[a],y=positions[b+1]-positions[a+1],z=positions[b+2]-positions[a+2];
        const u=positions[c]-positions[a],v=positions[c+1]-positions[a+1],w=positions[c+2]-positions[a+2];
        total += Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u);
        areas[i]=total;
      }
      if (!total) continue;
      let face=0;
      for (let i=0;i<count;i++) {
        const target=(i+random())*total/count;
        while (face+1<areas.length && areas[face]<target) face++;
        const f=range.start+3*face,a=indices[f],b=indices[f+1],c=indices[f+2];
        const s=Math.sqrt(random()),t=random(),wa=1-s,wb=s*(1-t),wc=s*t;
        for (const source of [positions,normals,colors]) {
          for(let k=0;k<3;k++) points.push(wa*source[a*3+k]+wb*source[b*3+k]+wc*source[c*3+k]);
        }
        const along=materials[a]===1 ? wa*surfaceUVs[a*2+1]+wb*surfaceUVs[b*2+1]+wc*surfaceUVs[c*2+1] : 0;
        points.push(along,random());
        for(let k=0;k<4;k++) points.push(hinges[a*4+k]);
      }
    }
    returnCount = points.length / 15;
    return buffer(new Float32Array(points));
  }

  function sizeLensTarget() {
    if (!lens) return;
    if (!lensTarget) {
      const makeImage=filter=>{
        const tex=gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D,tex);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        return tex;
      };
      lensTarget={frame:gl.createFramebuffer(),image:makeImage(gl.LINEAR),z:makeImage(gl.NEAREST)};
    }
    const {frame,image,z}=lensTarget,w=canvas.width,h=canvas.height;
    gl.bindTexture(gl.TEXTURE_2D,image);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.bindTexture(gl.TEXTURE_2D,z);
    gl.texImage2D(gl.TEXTURE_2D,0,webGL2?gl.DEPTH24_STENCIL8:gl.DEPTH_STENCIL,w,h,0,
      gl.DEPTH_STENCIL,packedDepthType,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,image,0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_STENCIL_ATTACHMENT,gl.TEXTURE_2D,z,0);
    const complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    if (!complete) {
      gl.deleteTexture(image); gl.deleteTexture(z); gl.deleteFramebuffer(frame);
      lensTarget=null; lens=null;
    }
  }

  function develop(focus,aperture) {
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(lens.id);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,lensTarget.image);
    gl.uniform1i(lens.u.uImage,0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,lensTarget.z);
    gl.uniform1i(lens.u.uDepth,1);
    gl.uniform2f(lens.u.uPixel,1/width,1/height);
    gl.uniform1f(lens.u.uFocus,focus);
    gl.uniform1f(lens.u.uAperture,aperture);
    attribute(0,lensTriangle,2);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST);
  }

  function depthTarget(size) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const framebuffer = gl.createFramebuffer(), z = gl.createRenderbuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.bindRenderbuffer(gl.RENDERBUFFER, z);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, size, size);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z);
    const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    if (!complete) {
      gl.deleteFramebuffer(framebuffer);
      gl.deleteRenderbuffer(z);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255,0,0,255]));
      return {texture,framebuffer:null,size:1};
    }
    return {texture,framebuffer,z,size};
  }
  function beginDepth(target) {
    gl.bindFramebuffer(gl.FRAMEBUFFER,target.framebuffer);
    gl.viewport(0,0,target.size,target.size);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clearColor(1,0,0,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    attribute(0,meshBuffers.position,3);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);
  }
  function bakeDepth(viewProjection, size, omitLeaves=false) {
    const target = depthTarget(size);
    if (!target.framebuffer) return target.texture;
    beginDepth(target);
    gl.useProgram(depth.id);
    gl.uniformMatrix4fv(depth.u.uLightVP,false,viewProjection);
    if (omitLeaves) {
      const {start,count} = model.ranges.leaves;
      gl.drawElements(gl.TRIANGLES,start,indexType,0);
      gl.drawElements(gl.TRIANGLES,model.indices.length-start-count,indexType,(start+count)*model.indices.BYTES_PER_ELEMENT);
    } else gl.drawElements(gl.TRIANGLES,model.indices.length,indexType,0);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.deleteFramebuffer(target.framebuffer);
    gl.deleteRenderbuffer(target.z);
    gl.clearColor(0, 0, 0, 0);
    return target.texture;
  }
  function updateCrownShadow(clock, wind, opening, unfurl) {
    if (!crownTarget.framebuffer) return;
    const previous = crownTarget.pose;
    if (previous && Math.abs(clock-previous.clock)<(crownTarget.size<=512 ? .14 : .10)
      && Math.abs(wind-previous.wind)<.055 && Math.abs(opening-previous.opening)<.05
      && Math.abs(unfurl-previous.unfurl)<.065) return;
    beginDepth(crownTarget);
    gl.useProgram(crownDepth.id);
    gl.uniformMatrix4fv(crownDepth.u.uLightVP,false,lightVP);
    gl.uniform1f(crownDepth.u.uTime,clock);
    gl.uniform1f(crownDepth.u.uWind,wind);
    gl.uniform1f(crownDepth.u.uOpening,opening);
    gl.uniform1f(crownDepth.u.uUnfurl,unfurl);
    attribute(4,meshBuffers.surfaceUV,2);
    attribute(5,meshBuffers.hinge,4);
    const {start,count} = model.ranges.leaves;
    gl.drawElements(gl.TRIANGLES,count,indexType,start*model.indices.BYTES_PER_ELEMENT);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clearColor(0,0,0,0);
    crownTarget.pose={clock,wind,opening,unfurl};
  }

  function setup() {
    const options = { alpha: true, depth: true, antialias: true, stencil: true, powerPreference: "default" };
    gl = canvas.getContext("webgl2", options);
    webGL2 = Boolean(gl);
    if (!gl) gl = canvas.getContext("webgl", options);
    if (!gl || !window.SproutlyTreeCamera || !window.SproutlyTreeModel) throw new Error("Tree rendering unavailable");
    derivatives = webGL2 || Boolean(gl.getExtension("OES_standard_derivatives"));
    hasCanvasStencil = gl.getParameter(gl.STENCIL_BITS)>0;
    mesh = program(meshVertex, meshFragment, "uVP uLightVP uTime uWind uOpening uUnfurl uEye uSun uShadow uCrownShadow uShelter uSurface uPhoto uLeaf uGroundDetail uAreoles uPhotoStep uTexel uCrownTexel uRoot uRootLamps[0] uField uChapter");
    depth = program(shadowVertex, shadowFragment, "uLightVP");
    crownDepth = program(crownShadowVertex, shadowFragment, "uLightVP uTime uWind uOpening uUnfurl");
    floor = program(groundVertex, groundFragment, "uVP uVisibility");
    dust = program(pollenVertex, pollenFragment, "uVP uLightVP uTime uDensity uShadow uCrownShadow");
    returns = program(returnsVertex, returnsFragment, "uVP uTime uWind uOpening uUnfurl uField uScatter uDensity");
    trail = program(trailVertex,trailFragment,"uVP uViewport uTrace uBuried");
    lensTarget=null;
    const depthTexture = webGL2 || gl.getExtension("WEBGL_depth_texture");
    packedDepthType = webGL2 ? gl.UNSIGNED_INT_24_8 : depthTexture?.UNSIGNED_INT_24_8_WEBGL;
    lens = depthTexture ? program(lensVertex,lensFragment,"uImage uDepth uPixel uFocus uAperture") : null;
    if (lens) lensTriangle=buffer(new Float32Array([-1,-1,3,-1,-1,3]));
    model = window.SproutlyTreeModel.create();
    if (model.indices instanceof Uint32Array && !webGL2 && !gl.getExtension("OES_element_index_uint")) {
      throw new Error("32-bit mesh indices unavailable");
    }
    indexType = model.indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    const hinges = petioleFrames();
    meshBuffers = {
      position: buffer(model.positions), normal: buffer(model.normals),
      color: buffer(model.colors), material: buffer(model.materials), surfaceUV: buffer(model.surfaceUVs),
      hinge: buffer(hinges)
    };
    indexBuffer = buffer(model.indices, gl.ELEMENT_ARRAY_BUFFER);
    groundBuffer = buffer(new Float32Array([-6,-1.88,-6, 6,-1.88,-6, -6,-1.88,6, 6,-1.88,6]));
    const grains = [];
    for (let i = 0; i < 140; i++) {
      const seed = (i * .61803399 + .127) % 1;
      const a = i * 2.3999632, ring = (i * .569840296) % 1, elevation = (i * .754877666) % 1;
      const near = i%3 === 0, radius = near ? .65+4.9*ring : 2.85+10*ring;
      grains.push(Math.cos(a)*radius, near ? .25+7.2*elevation : -1.2+12*elevation, Math.sin(a)*radius, seed, (i * .41421356) % 1, 0);
    }
    dustCount = grains.length / 6;
    dustBuffer = buffer(new Float32Array(grains));
    returnsBuffer = surveyReturns(hinges);
    trailBuffer = makeTrails(model.rootNetwork.paths);
    surfaceTexture = makeSurfaceTexture();
    areolesTexture = leafAreoles();
    generation++;
    photoStep = 0;
    photoTexture = loadMaterial(window.SproutlyBarkTile, true, image => { photoStep = 1 / image.naturalWidth; });
    leafTexture = loadMaterial(window.SproutlyLeafTile, false);
    groundTexture = loadMaterial(window.SproutlyGroundTile, true);
    shadowSize = Math.min(1536, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    crownTarget = depthTarget(Math.min(shadowSize,webGL2 && finePointer.matches ? 1024 : 512));
    shadowTexture = bakeDepth(lightVP, shadowSize, Boolean(crownTarget.framebuffer));
    shelterTexture = bakeDepth(overheadVP, 256);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    sized = false;
  }

  function measure() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    density = Math.min(devicePixelRatio || 1, 1.6, Math.sqrt(1700000 / (width * height)));
    canvas.width = Math.max(1, Math.round(width * density));
    canvas.height = Math.max(1, Math.round(height * density));
    gl.viewport(0, 0, canvas.width, canvas.height);
    sizeLensTarget();
    sized = true;
  }

  function clearDetail() {
    if (!lastDetail) return;
    window.dispatchEvent(new CustomEvent("grove:detail",{detail:{...lastDetail,opacity:0}}));
    lastDetail=null;
  }

  function publishDetail(vp, progress) {
    const detail = !reduced && window.SproutlyTreeCamera.detail?.(progress);
    if (!detail || detail.opacity <= .002) return clearDetail();
    const [x,y,z] = detail.anchor;
    const clip = row => vp[row]*x + vp[row+4]*y + vp[row+8]*z + vp[row+12];
    const w = clip(3);
    if (w <= .1) return clearDetail();
    const nx = clip(0)/w, ny = clip(1)/w;
    if (Math.abs(nx) >= .985 || Math.abs(ny) >= .975) return clearDetail();
    const box = canvas.getBoundingClientRect();
    const point = {
      name:detail.name, x:box.left+(nx+1)*width*.5,
      y:box.top+(1-ny)*height*.5, opacity:detail.opacity
    };
    if (!lastDetail || lastDetail.name!==point.name || Math.abs(lastDetail.opacity-point.opacity)>.002 ||
      Math.hypot(point.x-lastDetail.x,point.y-lastDetail.y)>.3) {
      window.dispatchEvent(new CustomEvent("grove:detail",{detail:point}));
      lastDetail=point;
    }
  }

  function publishAnchor(vp, progress) {
    publishDetail(vp,progress);
    const [x, y, z] = model.anchors.trunk;
    const clip = row => vp[row]*x + vp[row+4]*y + vp[row+8]*z + vp[row+12];
    const w = clip(3), nx = clip(0) / w, ny = clip(1) / w;
    const visible = progress < .36 && w > .1 && Math.abs(nx) < .96 && Math.abs(ny) < .96;
    if (!visible && !anchorVisible) return;
    const box = canvas.getBoundingClientRect();
    const sx = box.left + (nx + 1) * width / 2, sy = box.top + (1 - ny) * height / 2;
    if (visible === anchorVisible && Math.abs(sx-anchorX) + Math.abs(sy-anchorY) < .4) return;
    anchorX = sx; anchorY = sy; anchorVisible = visible;
    window.dispatchEvent(new CustomEvent("grove:anchor", { detail: { x: sx, y: sy, visible } }));
  }

  function paint(now) {
    request = 0;
    if (document.hidden || lost) return;
    if (!reduced && last && now-last < (changed || !arrivalDone ? 15 : 31)) return schedule();
    if (!sized) measure();
    if (!sized) return;
    const dt = last ? Math.min(.075, (now - last) / 1000) : .032;
    last = now;
    if (!reduced) time += dt;
    const ease = reduced ? 1 : 1 - Math.exp(-dt * 9);
    driftX += (pointerX - driftX) * ease;
    driftY += (pointerY - driftY) * ease;
    const progress = reduced ? Math.round(chapter) : chapter, aspect = width / height;
    const pose = window.SproutlyTreeCamera.sample(progress, aspect, rootFraming);
    if (arrivalTime===undefined) {
      arrivalTime=now;
      if (scrollY>4 || (location.hash && location.hash!=="#grove")) arrivalDone=true;
    }
    if (reduced || progress>.018 || now-arrivalTime>=1450) arrivalDone=true;
    const arriving = !arrivalDone;
    const reveal = arriving ? smooth(0,1450,now-arrivalTime) : smooth(2.58,2.94,progress);
    const survey = reduced ? 0 : smooth(.44,.72,progress)*(1-smooth(1.48,1.85,progress));
    const record = .64+.36*pose.scan;
    const plate = arriving ? 1 : reduced ? 0 : smooth(2.51,2.65,progress)*(1-smooth(2.89,2.97,progress));
    const section = new Float32Array([
      (arriving ? -.54 : -2.38)*(1-reveal) + 8.52*reveal, plate,
      6.2 - 5.58*smooth(.48,1.46,progress) - 1.72*smooth(1.33,1.91,progress), survey*record
    ]);
    const crownFlex = reduced ? 0 : smooth(.15,.48,progress)*(1-smooth(.60,.98,progress));
    const unfurl = reduced ? 1 : smooth(2.355,2.505,progress);
    const clock = reduced ? 0 : time, wind = reduced ? 0 : pose.wind;
    updateCrownShadow(clock,wind,crownFlex,unfurl);
    lightRootFronts(rootTrace,rootOpacity);
    const distance = Math.hypot(...pose.eye.map((v,i) => v-pose.target[i]));
    const groveLook = reduced ? 0 : 1 - smooth(.35,.98,progress);
    const eye = [pose.eye[0]+driftX*.049*distance*groveLook,pose.eye[1]+driftY*.023*distance*groveLook,pose.eye[2]];
    const vp = multiply(perspective(pose, aspect), view(eye, pose.target, reduced ? 0 : pose.roll || 0));
    const aperture = reduced ? 0 : pose.aperture || 0;
    const useLens = Boolean(lensTarget && aperture>.015);
    const showBuried = rootOpacity>.001 && rootTrace>.01 && (useLens || hasCanvasStencil);
    gl.bindFramebuffer(gl.FRAMEBUFFER,useLens ? lensTarget.frame : null);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | (showBuried ? gl.STENCIL_BUFFER_BIT : 0));
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.useProgram(floor.id);
    gl.uniformMatrix4fv(floor.u.uVP, false, vp);
    gl.uniform1f(floor.u.uVisibility, smooth(-1.8, -.25, eye[1]));
    attribute(0, groundBuffer, 3);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(mesh.id);
    gl.uniformMatrix4fv(mesh.u.uVP, false, vp);
    gl.uniformMatrix4fv(mesh.u.uLightVP, false, lightVP);
    gl.uniform3fv(mesh.u.uEye, eye);
    gl.uniform3fv(mesh.u.uSun, keyDirection);
    gl.uniform1f(mesh.u.uTime, clock);
    gl.uniform1f(mesh.u.uWind, wind);
    gl.uniform1f(mesh.u.uOpening, crownFlex);
    gl.uniform1f(mesh.u.uUnfurl, unfurl);
    gl.uniform4fv(mesh.u.uField, section);
    gl.uniform1f(mesh.u.uChapter, progress);
    gl.uniform1f(mesh.u.uRoot, pose.rootLight);
    gl.uniform4fv(mesh.u["uRootLamps[0]"],rootLamps);
    gl.uniform1f(mesh.u.uTexel, shadowSize ? 1 / shadowSize : 0);
    gl.uniform1f(mesh.u.uCrownTexel, 1/crownTarget.size);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shadowTexture);
    gl.uniform1i(mesh.u.uShadow, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, surfaceTexture);
    gl.uniform1i(mesh.u.uSurface, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, photoTexture);
    gl.uniform1i(mesh.u.uPhoto, 2);
    gl.uniform1f(mesh.u.uPhotoStep, photoStep);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, leafTexture);
    gl.uniform1i(mesh.u.uLeaf, 3);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, shelterTexture);
    gl.uniform1i(mesh.u.uShelter, 4);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, groundTexture);
    gl.uniform1i(mesh.u.uGroundDetail, 5);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D,areolesTexture);
    gl.uniform1i(mesh.u.uAreoles,6);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D,crownTarget.texture);
    gl.uniform1i(mesh.u.uCrownShadow,7);
    gl.activeTexture(gl.TEXTURE0);
    attribute(0, meshBuffers.position, 3); attribute(1, meshBuffers.normal, 3);
    attribute(2, meshBuffers.color, 3); attribute(3, meshBuffers.material, 1, gl.UNSIGNED_BYTE);
    attribute(4, meshBuffers.surfaceUV, 2);
    attribute(5, meshBuffers.hinge, 4);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    if (showBuried) {
      // Only earth and moss on the visible bank receive the dim impression
      // of hidden buttresses. Tree, stones and empty sky all mask it.
      const soil = model.ranges.soil.start, roots = model.ranges.roots.start;
      const bytes = model.indices.BYTES_PER_ELEMENT;
      gl.enable(gl.STENCIL_TEST);
      gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);
      gl.stencilFunc(gl.ALWAYS,0,0xff);
      gl.drawElements(gl.TRIANGLES,soil,indexType,0);
      gl.stencilFunc(gl.ALWAYS,1,0xff);
      gl.drawElements(gl.TRIANGLES,roots-soil,indexType,soil*bytes);
      gl.stencilFunc(gl.ALWAYS,0,0xff);
      gl.drawElements(gl.TRIANGLES,model.indices.length-roots,indexType,roots*bytes);
      gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP);
      gl.disable(gl.STENCIL_TEST);
    } else {
      gl.drawElements(gl.TRIANGLES, model.indices.length, indexType, 0);
    }

    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.useProgram(dust.id);
    gl.uniformMatrix4fv(dust.u.uVP, false, vp);
    gl.uniformMatrix4fv(dust.u.uLightVP, false, lightVP);
    gl.uniform1i(dust.u.uShadow,0);
    gl.uniform1i(dust.u.uCrownShadow,7);
    gl.uniform1f(dust.u.uTime, reduced ? 0 : time);
    gl.uniform1f(dust.u.uDensity, density);
    attribute(0, dustBuffer, 3, gl.FLOAT, 24, 0); attribute(1, dustBuffer, 3, gl.FLOAT, 24, 12);
    gl.drawArrays(gl.POINTS, 0, dustCount);
    if (plate>.001 || survey>.001) {
      gl.useProgram(returns.id);
      gl.uniformMatrix4fv(returns.u.uVP, false, vp);
      gl.uniform1f(returns.u.uTime, reduced ? 0 : time);
      gl.uniform1f(returns.u.uWind, reduced ? 0 : pose.wind);
      gl.uniform1f(returns.u.uOpening, crownFlex);
      gl.uniform1f(returns.u.uUnfurl, unfurl);
      gl.uniform4fv(returns.u.uField,section);
      gl.uniform1f(returns.u.uScatter,arriving ? (1-reveal) : .25);
      gl.uniform1f(returns.u.uDensity, density);
      attribute(0,returnsBuffer,3,gl.FLOAT,60,0); attribute(1,returnsBuffer,3,gl.FLOAT,60,12);
      attribute(2,returnsBuffer,3,gl.FLOAT,60,24); attribute(4,returnsBuffer,2,gl.FLOAT,60,36);
      attribute(5,returnsBuffer,4,gl.FLOAT,60,44);
      gl.drawArrays(gl.POINTS, 0, returnCount);
    }
    if (rootOpacity>.001) {
      gl.useProgram(trail.id);
      gl.uniformMatrix4fv(trail.u.uVP,false,vp);
      gl.uniform2f(trail.u.uViewport,width,height);
      gl.uniform2f(trail.u.uTrace,rootTrace,rootOpacity);
      attribute(0,trailBuffer,3,gl.FLOAT,36,0); attribute(1,trailBuffer,3,gl.FLOAT,36,12);
      attribute(4,trailBuffer,2,gl.FLOAT,36,24); attribute(3,trailBuffer,1,gl.FLOAT,36,32);
      if (showBuried) {
        gl.enable(gl.STENCIL_TEST);
        gl.stencilFunc(gl.EQUAL,1,0xff);
        gl.depthFunc(gl.GREATER);
        gl.uniform1f(trail.u.uBuried,1);
        gl.drawArrays(gl.TRIANGLE_STRIP,0,majorTrailCount);
        gl.depthFunc(gl.LESS);
        gl.disable(gl.STENCIL_TEST);
      }
      gl.uniform1f(trail.u.uBuried,0);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,trailCount);
    }
    if (useLens) develop(pose.focusDepth || distance,aperture);
    gl.depthMask(true);
    if (!ready) {
      if (gl.getError() !== gl.NO_ERROR) return fallback();
      ready = true;
      canvas.style.visibility = "";
      world.classList.add("tree-ready");
      window.dispatchEvent(new Event("grove:ready"));
    }
    publishAnchor(vp, progress);
    changed = false;
    if (!reduced) schedule();
  }
  function schedule() {
    if (!request && gl && !lost && !document.hidden) request = requestAnimationFrame(paint);
  }
  function stop() {
    cancelAnimationFrame(request);
    request = 0; last = 0;
  }
  function invalidate() { changed = true; schedule(); }
  function fallback() {
    lost = true; ready = false;
    clearDetail();
    stop();
    canvas.style.visibility = "hidden";
    world.classList.remove("tree-ready");
    window.dispatchEvent(new Event("grove:fallback"));
  }
  function boot() {
    try { setup(); }
    catch { return fallback(); }
    lost = false;
    invalidate();
  }
  window.addEventListener("grove:frame", ({detail}) => {
    if (!detail || !Number.isFinite(detail.chapter)) return;
    const next = clamp(detail.chapter, 0, 3);
    const nextReduced = typeof detail.reduced === "boolean" ? detail.reduced : motion.matches;
    const sameStillPose = reduced && nextReduced && Math.round(chapter) === Math.round(next);
    chapter = next;
    reduced = nextReduced;
    if (sameStillPose) return;
    invalidate();
  });
  window.addEventListener("grove:root-trace", ({detail}) => {
    if (!detail || !Number.isFinite(detail.value)) return;
    const next = clamp(detail.value,0,1);
    const opacity = detail.active ? clamp(detail.opacity ?? 1,0,1) : 0;
    const framing = detail.active ? clamp(detail.framing ?? next,0,1) : null;
    if (next === rootTrace && opacity === rootOpacity && framing === rootFraming) return;
    rootTrace = next;
    rootOpacity = opacity;
    rootFraming = framing;
    invalidate();
  });
  window.addEventListener("pointermove", event => {
    if (reduced || !width || !height || !finePointer.matches || event.pointerType === "touch") return;
    pointerX = clamp(event.clientX / width * 2 - 1, -1, 1);
    pointerY = clamp(1 - event.clientY / height * 2, -1, 1);
  }, {passive:true});
  function center() { pointerX = 0; pointerY = 0; }
  document.documentElement.addEventListener("pointerleave", center);
  window.addEventListener("blur", center);
  function resize() { sized = false; invalidate(); }
  window.addEventListener("resize", resize, {passive:true});
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(canvas);
  motion.addEventListener("change", () => { reduced = motion.matches; invalidate(); });
  document.addEventListener("visibilitychange", () => document.hidden ? stop() : invalidate());
  window.addEventListener("pagehide", stop);
  window.addEventListener("pageshow", invalidate);
  canvas.addEventListener("webglcontextlost", event => { event.preventDefault(); arrivalDone=true; fallback(); });
  canvas.addEventListener("webglcontextrestored", boot);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, {once:true});
  else requestAnimationFrame(boot);
})();
