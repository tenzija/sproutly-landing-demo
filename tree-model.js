/* A layered agroforestry planting. All dimensions use the same object space from the root tips to the crown. */
(() => {
  "use strict";

  const TAU = Math.PI * 2;
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const scale = (v, k) => [v[0] * k, v[1] * k, v[2] * k];
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const unit = v => scale(v, 1 / (Math.hypot(...v) || 1));
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const polar = (angle, radius, y) => [Math.cos(angle)*radius, y, Math.sin(angle)*radius];
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  let model;
  function create() {
    if (model) return model;
    // Keep the same plant count and focal details on phones. Most canopy
    // blades cover only a handful of pixels at the widest lens.
    const compactMesh = !!window.matchMedia?.("(max-width: 760px), (pointer: coarse)").matches;
    let state = 0x47ab91df;
    function random() {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    }
    const between = (a, b) => a + (b-a)*random();
    const positions = [], normals = [], colors = [], materials = [], surfaceUVs = [];
    const faces = [[], [], [], [], [], [], []];
    const minimum = [Infinity, Infinity, Infinity], maximum = [-Infinity, -Infinity, -Infinity];
    const WOOD = 0, LEAF = 1, EARTH = 2, MOSS = 3, ROOT = 4, STONE = 5, FRUIT = 6;
    let leafCount = 0;
    const leafFrames=[];
    let focalPodRange;
    const anchors={crown:[.08,5.57,.05],trunk:[.05,2.33,.02],roots:[.0,-.36,.10]};
    function shapedPoint(p) {
      const t=clamp((p[1]-.55)/2.65,0,1),bend=t*t*(3-2*t),w=1.155-.135*bend;
      return [w*p[0],p[1]-.45*bend,w*p[2]];
    }
    function mark(name,p) {
      anchors[name]=shapedPoint(p);
    }

    function vertex(p, n, c, material, uv) {
      const index = materials.length;
      // The dashboard diorama spreads at the roots and has a short bole.
      // Shape all joined surfaces together, including the rock and plant beds.
      const t = clamp((p[1]-.55)/2.65,0,1), bend=t*t*(3-2*t), slope=6*t*(1-t)/2.65;
      const width=1.155-.135*bend, height=p[1]-.45*bend;
      const x=p[0]*width, z=p[2]*width;
      const nx=n[0]/width, nz=n[2]/width;
      const ny=(n[1]+.135*slope*(p[0]*nx+p[2]*nz))/(1-.45*slope);
      const magnitude = Math.hypot(nx,ny,nz) || 1;
      positions.push(x,height,z);
      normals.push(nx/magnitude,ny/magnitude,nz/magnitude);
      colors.push(...c);
      materials.push(material);
      surfaceUVs.push(uv ? uv[0] : 0, uv ? uv[1] : 0);
      minimum[0]=Math.min(minimum[0],x); maximum[0]=Math.max(maximum[0],x);
      minimum[1]=Math.min(minimum[1],height); maximum[1]=Math.max(maximum[1],height);
      minimum[2]=Math.min(minimum[2],z); maximum[2]=Math.max(maximum[2],z);
      return index;
    }

    // Catmull-Rom gives continuous tangents at the forks and lets the large
    // structural roots sweep through several changes of direction.
    function at(points, t) {
      const end = points.length - 1;
      const u = Math.min(t * end, end - 1e-7), j = Math.floor(u), f = u-j;
      const a = points[Math.max(0,j-1)], b = points[j], c = points[j+1], d = points[Math.min(end,j+2)];
      return b.map((value, axis) => .5 * (2*value + (-a[axis]+c[axis])*f +
        (2*a[axis]-5*value+4*c[axis]-d[axis])*f*f +
        (-a[axis]+3*value-3*c[axis]+d[axis])*f*f*f));
    }

    // Long fibres stay continuous through the taper. A half-unit is one bark
    // tile around the limb. Thin twigs sample only their true width.
    function barkWrap(circumference) {
      return circumference < .5 ? circumference : .5*Math.round(circumference*2);
    }

    function tube(points, radii, sides, steps, material = WOOD) {
      const start = materials.length, indices = faces[material];
      const phase = random()*TAU, root = material === ROOT;
      const oldWood = Math.min(1, radii[0] * 4.5);
      const tone = between(.91,1.09);
      const bark = root ? [.34,.292,.206] : mix([.323,.294,.202], [.46,.411,.296], oldWood);
      const stride = sides+1, wrap = barkWrap(TAU*Math.max(...radii)*.84);
      const startU = phase/TAU, startV = tone*7;
      let guide, previous, length = 0;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps, point = at(points, t);
        if (previous) length += Math.hypot(...sub(point,previous));
        previous = point;
        const direction = unit(sub(at(points, Math.min(1,t+.003)), at(points, Math.max(0,t-.003))));
        if (!guide) guide = Math.abs(direction[1]) < .82 ? [0,1,0] : [1,0,0];
        const u = unit(sub(guide, scale(direction, dot(guide, direction))));
        const v = cross(direction, u);
        guide = u;
        const k = Math.min(t*(radii.length-1),radii.length-1-1e-7), j = Math.floor(k);
        const radius = radii[j] + (radii[j+1]-radii[j])*(k-j);
        for (let side = 0; side <= sides; side++) {
          const angle = side===sides ? 0 : TAU*side/sides;
          const groove = Math.cos(angle*5+phase+t*1.1) + .43*Math.cos(angle*9-phase-t*.8);
          const lobe = 1 + groove*.068*oldWood;
          const radial = add(scale(u,Math.cos(angle)),scale(v,Math.sin(angle)));
          const normal = unit(add(radial,scale(direction,radii[0]/(steps+.1)*.9)));
          const light = tone*(.98 + groove*.084*oldWood + .03*Math.sin(t*13+angle*3));
          const patina = Math.max(0,Math.sin(angle*2+phase+.5*t))*oldWood;
          const tint = [bark[0]*light,bark[1]*light+.022*patina,bark[2]*light];
          vertex(add(point,scale(radial,radius*lobe)),normal,tint,material,
            [startU+wrap*side/sides,startV+length]);
          if (s===steps || side===sides) continue;
          const a = start+s*stride+side, b = a+1;
          indices.push(a,b,a+stride, b,b+stride,a+stride);
        }
      }
    }

    // A broad, soft-cornered cut plot, gently rotated like the Canopy diorama.
    // All roots, rocks and plants use the same ground surface as the soil mesh.
    const plotWidth = 4.68, plotDepth = 3.75;
    const plotTurn = -.47, plotCos = Math.cos(plotTurn), plotSin = Math.sin(plotTurn);
    function perimeter(angle, fraction = 1) {
      const c = Math.cos(angle), s = Math.sin(angle);
      const corner = (Math.abs(c) ** 5.4 + Math.abs(s) ** 5.4) ** (-1/5.4);
      const irregular = 1 + .019*Math.sin(5*angle+.7) + .013*Math.cos(11*angle);
      const x = plotWidth * c * corner * irregular * fraction;
      const z = plotDepth * s * corner * irregular * fraction;
      return [.13 + x*plotCos-z*plotSin, .16 + x*plotSin+z*plotCos];
    }
    function soilTop(x,z) {
      const mound = .32*Math.exp(-((x+.25)**2*.35 + (z+.12)**2*.52));
      return .12 + mound - .007*x*x - .009*z*z + .045*Math.sin(2.6*x+.7)*Math.cos(2.3*z)
        + .027*Math.sin(4*z+.9*x);
    }
    function plotPoint(a, r, lift = 0) {
      const [x,z] = perimeter(a,r);
      return [x,soilTop(x,z)+lift,z];
    }
    function soilLip(depth) {
      if (depth <= .10) return 1.004;
      if (depth <= .72) return 1.004 - .042*(depth-.10);
      return .978 - .12*(depth-.72);
    }
    // The unplanted access strip bends around the hardwood's buttress. A
    // feathered margin lets litter and moss grow back towards its edges.
    function laneWeight(x,z) {
      const center = 1.22 - .13*z - .024*z*z + .19*Math.sin(z*.97);
      const distance = Math.abs(x-center) + .07*Math.sin(2.4*z+x);
      const t = clamp((1.03-distance)/.58,0,1);
      return t*t*(3-2*t);
    }
    function dirt() {
      const around=96, rings=[];
      const profile = [[.004,0],[.18,0],[.36,0],[.53,0],[.71,0],[.84,0],[.94,0],[1,0],
        [1.009,-.055],[1.002,-.11],[.999,-.18],[.994,-.28],[.987,-.43],
        [.985,-.54],[.978,-.67],[.969,-.76],[.946,-.86],[.89,-.92],[.64,-.96],[.35,-.96],[.004,-.95]];
      for (let row=0;row<profile.length;row++) {
        const [radius,height]=profile[row], ring=[];
        for (let i=0;i<around;i++) {
          const a=TAU*i/around, onTop=row<=8;
          const r=radius*(row<=8?1:1+.006*Math.sin(17*a+row)*Math.cos(7*a-row));
          const [x,z]=perimeter(a,r);
          const ripple=Math.sin(4*a+1.3)*.044+Math.sin(13*a+row*.17)*.018;
          const bottomBlend=clamp((-height-.64)/.28,0,1);
          const y=(1-bottomBlend)*soilTop(x,z)+height+(onTop?0:ripple*(1-.76*bottomBlend)*Math.min(1,-height*4));
          const [xb,zb]=perimeter(a-.003,r), [xa,za]=perimeter(a+.003,r);
          const normal=row<8 ? unit([(soilTop(x-.03,z)-soilTop(x+.03,z))/.06,1,
              (soilTop(x,z-.03)-soilTop(x,z+.03))/.06])
            : row>=18 ? [0,-1,0] : unit([za-zb,row===8?.014:row>=16?-.03:-.002,xb-xa]);
          const patch=.5+.5*Math.sin(2.8*x+1.2*z)*Math.cos(1.7*z+.6);
          const shade=between(.88,1.11);
          const canopyFloor=mix([.19,.216,.092],[.34,.367,.144],patch);
          const litter=mix([.283,.205,.124],[.428,.323,.194],patch);
          const topColor=mix(canopyFloor,litter,laneWeight(x,z));
          const layer=row===10||row===14 ? [.169,.108,.061]
            : mix([.235,.145,.085],[.345,.226,.132],.5+.5*Math.cos(2.77*row+.47*Math.sin(4*a)));
          ring.push(vertex([x,y,z],normal,scale(onTop?topColor:layer,shade),onTop?MOSS:EARTH));
        }
        rings.push(ring);
      }
      for (let row=1;row<rings.length;row++) {
        const group=faces[row<=8?MOSS:EARTH];
        for (let i=0;i<around;i++) {
          const j=(i+1)%around, a=rings[row-1][i], b=rings[row-1][j], c=rings[row][i], d=rings[row][j];
          group.push(a,b,c,b,d,c);
        }
      }
    }
    dirt();

    // Union the mature limbs, trunk and flared roots before meshing. Bark
    // flows over one living surface on both sides of a crotch in a close-up.
    const limbs=[];
    function limb(path,widths,heights=widths) {
      limbs.push({path,widths,heights,phase:random()*TAU});
    }
    const spine=[[.02,.06,-.06],[-.18,.75,.01],[-.12,1.54,.20],[-.35,2.40,.08],
      [-.06,3.28,-.06],[.36,4.14,-.10],[.57,5.00,-.22],[.73,5.90,-.24]];
    limb(spine,[.76,.585,.464,.423,.345,.245,.154,.071]);

    function buildHeartwood() {
      const cell=compactMesh ? .132 : .092, padding=.28;
      const bones=[], groups=[], low=[Infinity,Infinity,Infinity], high=low.map(()=>-Infinity);
      for(const [number,{path,widths,heights,phase}] of limbs.entries()) {
        const curve=[], steps=(path.length-1)*4, elliptical=widths!==heights;
        let guide, distance=0, prev=at(path,0);
        const wrap=barkWrap(TAU*Math.max(...widths)*.88);
        for(let j=0;j<steps;j++) {
          const t=(j+.5)/steps,end=at(path,(j+1)/steps),delta=sub(end,prev),length=Math.hypot(...delta);
          if(length<.0001) continue;
          const dir=scale(delta,1/length);
          if(!guide) guide=Math.abs(dir[1])<.83?[0,1,0]:[1,0,0];
          const u=elliptical ? unit(cross(dir,[0,1,0])) : unit(sub(guide,scale(dir,dot(guide,dir))));
          const v=cross(dir,u);guide=u;
          const k=t*(widths.length-1), i=Math.floor(k), f=k-i;
          const w=widths[i]+f*(widths[i+1]-widths[i]),h=heights[i]+f*(heights[i+1]-heights[i]);
          const radius=Math.max(w,h)+padding;
          const min=prev.map((x,i)=>Math.min(x,end[i])-radius);
          const max=prev.map((x,i)=>Math.max(x,end[i])+radius);
          for(let d=0;d<3;d++) {low[d]=Math.min(low[d],min[d]);high[d]=Math.max(high[d],max[d]);}
          curve.push(bones.length);
          bones.push({p:prev,dir,u,v,w,h,length,distance,min,max,number,phase,wrap});
          prev=end; distance+=length;
        }
        groups.push(curve);
      }
      const origin=low.map(n=>Math.floor(n/cell)*cell-cell*2);
      const size=high.map((n,i)=>Math.ceil((n-origin[i])/cell)+3);
      const [nx,ny,nz]=size, plane=nx*ny,total=plane*nz;
      const field=new Float32Array(total).fill(1),scratch=new Float32Array(total).fill(1);
      const closest=new Int16Array(total).fill(-1),local=new Int16Array(total);
      for(const curve of groups) {
        const touched=[];
        for(const id of curve) {
          const {p,dir,u,v,w,h,length,distance,min,max,phase}=bones[id];
          const lo=min.map((n,i)=>Math.max(1,Math.floor((n-origin[i])/cell)));
          const hi=max.map((n,i)=>Math.min(size[i]-2,Math.ceil((n-origin[i])/cell)));
          for(let z=lo[2];z<=hi[2];z++) for(let y=lo[1];y<=hi[1];y++) {
            const dz=origin[2]+z*cell-p[2],dy=origin[1]+y*cell-p[1];
            let i=z*plane+y*nx+lo[0];
            for(let x=lo[0];x<=hi[0];x++,i++) {
              const dx=origin[0]+x*cell-p[0],along=dx*dir[0]+dy*dir[1]+dz*dir[2];
              const end=along-clamp(along,0,length);
              const a=(dx*u[0]+dy*u[1]+dz*u[2])/w,b=(dx*v[0]+dy*v[1]+dz*v[2])/h;
              const radius=Math.min(w,h), radial=Math.sqrt(a*a+b*b+end*end/(radius*radius));
              let dist=(radial-1)*radius;
              if(dist>padding) continue;
              const angle=Math.atan2(b,a), flow=distance+clamp(along,0,length);
              dist-=radius*(.049*Math.cos(angle*4+phase+.74*flow)+.024*Math.sin(angle*7-phase-.33*flow));
              if(dist>=scratch[i]) continue;
              if(scratch[i]===1)touched.push(i);
              scratch[i]=dist;local[i]=id;
            }
          }
        }
        for(const i of touched) {
          const d=scratch[i],old=field[i],bone=bones[local[i]];
          const blend=clamp(bone.w*1.2,.06,.24), overlap=Math.max(0,blend-Math.abs(d-old));
          field[i]=Math.min(d,old)-overlap*overlap/(4*blend);
          if(d<old) closest[i]=local[i];
          scratch[i]=1;
        }
      }
      function chart(bone,p) {
        const delta=sub(p,bone.p),angle=Math.atan2(dot(delta,bone.v)/bone.h,dot(delta,bone.u)/bone.w);
        return [bone.phase/TAU+bone.wrap*(angle/TAU+.5),bone.distance+dot(delta,bone.dir)+bone.phase];
      }
      // Whole cells share both their contour vertices and their field gradient.
      // This gives a continuous normal through the web between two limbs.
      const edges=new Map(), info=[], firstVertex=materials.length;
      function crossing(a,b) {
        const key=Math.min(a,b)*total+Math.max(a,b);
        if(edges.has(key))return edges.get(key);
        const f=field[a]/(field[a]-field[b]);
        const grid=i=>[i%nx,Math.floor(i/nx)%ny,Math.floor(i/plane)];
        const p=mix(grid(a),grid(b),f).map((n,i)=>origin[i]+n*cell);
        const n=unit([1,nx,plane].map(step=>(1-f)*(field[a+step]-field[a-step])+f*(field[b+step]-field[b-step])));
        const id=closest[Math.abs(field[a])<Math.abs(field[b])?a:b],bone=bones[id];
        const uv=chart(bone,p);
        const grain=Math.sin(uv[0]*21+.8*Math.sin(uv[1]*3.4)+uv[1]*1.9);
        const ridge=.5+.5*Math.sin(uv[0]*14-uv[1]+.7*Math.sin(uv[1]*2.3));
        const tone=.90+.14*ridge+.055*grain;
        const moss=clamp((1.6-p[1])*.35,0,.50)*Math.max(0,n[1])*(.45+.55*ridge);
        const pigment=mix(scale([.398,.291,.188],tone),[.295,.338,.106],moss);
        const index=vertex(p,n,pigment,WOOD,uv);
        info[index-firstVertex]={p,n,pigment,id,uv};
        edges.set(key,index);return index;
      }
      const variants=new Map();
      function triangle(a,b,c) {
        const face=[a,b,c],source=face.map(i=>info[i-firstVertex]);
        const bone=bones[source[0].id];
        for(let j=1;j<3;j++) {
          const data=source[j],other=bones[data.id],same=other.number===bone.number;
          const uv=same?data.uv.slice():chart(bone,data.p);
          const turns=Math.round((source[0].uv[0]-uv[0])/bone.wrap);
          if(same && !turns)continue;
          uv[0]+=turns*bone.wrap;
          const key=face[j]+"/"+(same?other.number:source[0].id+bones.length)+"/"+turns;
          let index=variants.get(key);
          if(index===undefined) {index=vertex(data.p,data.n,data.pigment,WOOD,uv);variants.set(key,index);}
          face[j]=index;
        }
        faces[WOOD].push(...face);
      }
      const tetrahedra=[[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]];
      const corners=[0,1,nx,nx+1,plane,plane+1,plane+nx,plane+nx+1];
      const tetraEdges=[[0,1],[1,2],[2,0],[0,3],[1,3],[2,3]];
      const cuts=[[],[0,3,2],[0,1,4],[1,4,2,2,4,3],[1,2,5],[0,3,5,0,5,1],
        [0,2,5,0,5,4],[3,5,4],[3,4,5],[0,4,5,0,5,2],[0,1,5,0,5,3],
        [1,5,2],[1,2,4,2,3,4],[0,4,1],[0,2,3],[]];
      for(let z=1;z<nz-2;z++)for(let y=1;y<ny-2;y++)for(let x=1;x<nx-2;x++) {
        const i=z*plane+y*nx+x;
        if(field[i]>.20 || field[i]<-.20) continue;
        let bits=0;
        for(let c=0;c<8;c++)if(field[i+corners[c]]<0)bits|=1<<c;
        if(!bits||bits===255)continue;
        for(const tet of tetrahedra) {
          const mask=tet.reduce((sum,c,j)=>sum+(((bits>>c)&1)<<j),0);
          const surface=cuts[mask];
          for(let j=0;j<surface.length;j+=3) {
            const indices=surface.slice(j,j+3).map(edge=>{
              const [a,b]=tetraEdges[edge];
              return crossing(i+corners[tet[a]],i+corners[tet[b]]);
            });
            triangle(...indices);
          }
        }
      }
      return p=>{
        const grid=p.map((v,i)=>(v-origin[i])/cell);
        const base=grid.map((v,i)=>clamp(Math.floor(v),1,size[i]-3));
        const f=grid.map((v,i)=>clamp(v-base[i],0,1)),i=base[0]+base[1]*nx+base[2]*plane;
        let d=0;
        for(let c=0;c<8;c++)d+=field[i+corners[c]]*
          (c&1?f[0]:1-f[0])*(c&2?f[1]:1-f[1])*(c&4?f[2]:1-f[2]);
        return d;
      };
    }
    const rootPaths=[
      [.15,2.40,-.32,3.24],[1.02,2.30,.36,3.65],[1.86,2.75,-.30,3.29],
      [2.62,2.39,.47,3.69],[3.45,2.82,-.41,3.23],[4.31,2.21,.31,3.63],
      [5.13,2.75,-.38,3.11],[5.72,2.04,.39,3.42]
    ];
    // Keep the construction curves and the rings of each actual root. The
    // survey can then follow the finished surface through the same junctions.
    const basalLinks=[],rootRuns=[],rootSurfaceRanges=[];
    function rootRun(sections,parent,depth,kind) {
      const run={sections,parent,depth,kind};
      rootRuns.push(run);
      return run;
    }
    function rootTube(path,radii,sides,steps) {
      if(compactMesh && radii[0]<.085){
        sides=Math.max(3,sides-2);
        steps=Math.max(path.length-1,Math.ceil(steps*.64));
      }
      const first=materials.length;
      tube(path,radii,sides,steps,ROOT);
      rootSurfaceRanges.push([first,materials.length]);
      return {path,first,sides,steps};
    }
    rootPaths.forEach(([a,reach,curve,join],i)=>{
      const onSoil=(angle,r,lift)=>{
        const p=polar(angle,r,0);
        p[1]=soilTop(p[0],p[2])+lift;
        return p;
      };
      const route=[onSoil(a+curve,reach,-.01),onSoil(a+curve*.8,reach*.76,.065),
        onSoil(a-curve*.2,reach*.48,.11),onSoil(a-.04,.72,.22),
        add([-.11,1.05,.04],polar(a-.21,.47,0)),add([-.12,1.69,.11],polar(a-.51,.31,0)),
        add([-.15,2.34,.05],polar(a-.98,.275,0)),add([.05,join,-.02],polar(a-1.40,.22,0))];
      if(i===0) {
        // The leading buttress skirts the north shoulder of the first slate.
        route[1]=onSoil(-.30,reach*.76,.085);
        route[2]=onSoil(-.29,reach*.48,.15);
        route[3]=onSoil(-.13,.72,.24);
      }
      limb(route,[.023,.092,.18,.27,.27,.205,.152,.075],
        [.017,.066,.115,.245,.238,.168,.115,.041]);
      const primary=rootRun([{path:route,from:.46,to:.24}],null,0,"buttress");
      basalLinks.push({origin:at(route,.24),angle:a+curve,primary});
      // The tip narrows below the resolution of the fused wood volume.
      // Extend its core through the last few centimetres of topsoil.
      const toeSeed=state;
      rootTube(Array.from({length:7},(_,j)=>at(route,.24*(1-j/6))),
        [.081,.074,.062,.051,.039,.026,.013],7,19);
      state=toeSeed;
      rootRun([{path:route,from:.24,to:0}],primary,1,"toe");
      // A fork unites with the primary root before disappearing into the soil.
      const q=at(route,.35),tip=onSoil(a-curve*.95,reach*1.03,-.022);
      const joint=onSoil(a-curve*.62,reach*.71,.065);
      const toe=rootTube([q,add(mix(q,joint,.55),polar(a+.8,.10,.03)),joint,tip],[.106,.083,.054,.009],9,16);
      rootRun([toe],primary,1,"toe");
      if(i%2===0){
        const p=at(route,.53), q=at(route,.82);
        tube([p,add(mix(p,q,.36),polar(a-.4,.20,0)),add(mix(p,q,.68),polar(a-.91,.15,0)),q],
          [.053,.079,.07,.018],9,16);
      }
    });

    // Follow the load-bearing buttresses through the hummock into the exposed
    // cut. Forks run diagonally along a stratum before subdividing into fibres.
    function exposedRoot(path,radii,sides,segments,living=false) {
      const section=rootTube(path,radii,sides,segments),first=section.first;
      for(let v=first;v<materials.length;v++){
        const y=positions[v*3+1];
        const pale=.024+.073*clamp(-y,0,1);
        colors[v*3]+=pale;colors[v*3+1]+=.72*pale;colors[v*3+2]+=.31*pale;
        if(living) {
          const t=Math.floor((v-first)/(section.sides+1))/section.steps;
          colors[v*3]+=.048+.035*t;colors[v*3+1]+=.022+.030*t;colors[v*3+2]+=.018*t;
        }
      }
      return section;
    }
    const rootSeed=state;
    state=0x73aa16d4;
    basalLinks.forEach(({origin,angle,primary},i)=>{
      const local=angle-plotTurn;
      const a=Math.atan2(Math.sin(local)/plotDepth,Math.cos(local)/plotWidth);
      const hand=i%2 ? 1 : -1;
      const spread=between(.67,1.17), descent=between(.77,1.11), meander=between(-.085,.085);
      const girth=[.95,.58,.81,.65,.99,.54,.74,.63][i];
      const side=(turn,depth,off=.014)=>{
        const fall=depth*descent;
        return plotPoint(a+turn*spread+meander*Math.sin(fall*4.2)*fall,soilLip(fall)+off,-fall);
      };
      const neck=plotPoint(a+hand*.04,.89,.04),lip=plotPoint(a,1.002,.018);
      const lines=[origin,add(mix(origin,neck,.54),polar(angle+hand*.7,.16,-.035)),neck,
        lip,side(hand*.014,.17),side(hand*.115,.37),side(hand*.127,.55),
        side(hand*.205,.78),side(hand*.19,.94),side(hand*.245,1.11)];
      lines[1][1]=soilTop(lines[1][0],lines[1][2])+(i===0?.067:.032);
      if(i===0) {
        mark("rootStudy",at(lines,.58));
      }
      primary.sections.push(exposedRoot(lines,[.093,.078,.073,.079,.064,.053,.044,.026,.015,.0035].map(r=>r*girth),9,i===0?54:33,i===0));
      for(let fork=0;fork<(i%3===1?2:3);fork++){
        const t=.42+fork*.15, start=at(lines,t), dir=fork%2 ? hand*.92 : -hand;
        const angle0=[.015,.108,.14][fork]*hand, depth0=[.18,.40,.59][fork];
        const branch=[start,side(angle0+dir*.072,depth0+.055),side(angle0+dir*.135,depth0+.15),
          side(angle0+dir*.225,depth0+.165),side(angle0+dir*.245,depth0+.31),
          side(angle0+dir*.327,depth0+.42)];
        const followed=i===0 && fork===1;
        const lateral=rootRun([exposedRoot(branch,[.043-fork*.007,.033,.024,.018,.011,.0028].map(r=>r*girth),7,followed?32:16,followed)],primary,1,"lateral");
        for(let j=0;j<3;j++) {
          const join=at(branch,.31+j*.19),sideAngle=angle0+dir*(.1+j*.05);
          const d=depth0+.11+j*.064;
          const feeder=[join,side(sideAngle-dir*.034,d+.07),side(sideAngle-dir*.058,d+.15),
            side(sideAngle-dir*.052,d+.24)];
          if(followed && j===2) {
            const first=materials.length;
            const tipRun=rootRun([exposedRoot(feeder,[.012,.011,.008,.007,.0018],7,32,true)],lateral,2,"feeder");
            for(let v=first;v<materials.length;v++) {
              const t=Math.floor((v-first)/(tipRun.sections[0].sides+1))/tipRun.sections[0].steps,cap=clamp((t-.67)/.27,0,1);
              const tip=[.73,.588,.373];
              for(let k=0;k<3;k++)colors[3*v+k]+=(tip[k]-colors[3*v+k])*cap*.76;
            }
            const hairSeed=state;
            for(let h=0;h<19;h++) {
              const t=.34+.025*h,base=at(feeder,t),spread=polar(plotTurn+Math.PI/2,.024+.018*Math.sin(2*h),0);
              const end=add(base,add(polar(plotTurn,.018+between(0,.026),between(-.024,.018)),
                scale(spread,h%2?1:-1)));
              const first=materials.length;
              const hair=rootTube([base,add(mix(base,end,.5),[0,.007,0]),end],[.0027,.0018,.0006],3,3);
              rootRun([hair],tipRun,3,"hair");
              for(let v=first;v<materials.length;v++) {
                colors[v*3]+=.22;colors[v*3+1]+=.175;colors[v*3+2]+=.096;
              }
            }
            state=hairSeed;
          } else {
            rootRun([exposedRoot(feeder,[.012,.009,.005,.0013],4,7)],lateral,2,"feeder");
          }
        }
      }
    });

    state=rootSeed;
    // Side roots emerging from the soil profile join a nearby buttress just
    // inside the bed. Keep this short buried artery in the mesh as well.
    function joinButtress(point,radius) {
      let parent,origin,best=Infinity;
      for(const {primary} of basalLinks) {
        for(const section of primary.sections) {
          const from=section.from ?? 0, to=section.to ?? .32;
          for(let j=0;j<=10;j++) {
            const sample=at(section.path,from+(to-from)*j/10);
            const dx=sample[0]-point[0],dy=sample[1]-point[1],dz=sample[2]-point[2];
            const distance=dx*dx+dy*dy+dz*dz;
            if(distance<best) {best=distance;parent=primary;origin=sample;}
          }
        }
      }
      const direction=unit(sub(point,origin)),side=[-direction[2],0,direction[0]];
      const middle=(t,sway)=>{
        const p=add(mix(origin,point,t),scale(side,Math.min(.19,Math.sqrt(best)*.11)*sway));
        p[1]=soilTop(p[0],p[2])+.018+.027*Math.sin(2.5*p[0]+p[2]);
        return p;
      };
      const seed=state;
      const section=rootTube([origin,middle(.31,.75),middle(.67,-.4),point],
        [radius*1.23,radius*1.04,radius*.95,radius],6,12);
      state=seed;
      return {section,parent};
    }
    // Fine roots follow the cut face and fork alongside stones in the humus.
    for(let i=0;i<40;i++) {
      const a=i*TAU/40+between(-.045,.045), turn=between(-.23,.23), depth=between(.54,1.14);
      const outer=i%5!==2;
      const root=[plotPoint(a,outer ? .86 : .57,-.044),plotPoint(a-turn*.31,outer ? .92 : .76,.009),plotPoint(a+turn*.50,.96,.018),
        plotPoint(a+turn,1.007,-.03),plotPoint(a+turn+.019,1.014,-.19),
        plotPoint(a+turn*.77,soilLip(depth*.63)+.013,-depth*.63),
        plotPoint(a+turn*1.15,soilLip(depth)+.014,-depth)];
      const size=between(.43,.83);
      const junction=joinButtress(root[0],.054*size);
      const sideRoot=rootRun([junction.section,rootTube(root,[.054,.043,.034,.029,.021,.009,.0027].map(r=>r*size),6,18)],junction.parent,1,"lateral");
      for(let twig=0;twig<4;twig++) {
        const t=between(.54,.91), p=at(root,t), endDepth=-p[1]+between(.12,.34);
        const spin=a+turn+between(-.085,.085);
        const tip=plotPoint(spin,soilLip(endDepth)+.018,-endDepth);
        const branch=[p,add(mix(p,tip,.37),polar(spin+.9,.035,.018)),add(mix(p,tip,.72),polar(spin-1.2,.026,0)),tip];
        const feeder=rootRun([rootTube(branch,[.013,.009,.006,.0015],4,5)],sideRoot,2,"feeder");
        if(twig===0) {
          const fork=branch[1], thread=add(fork,polar(spin+1.4,.068,-.13));
          rootRun([rootTube([fork,mix(fork,thread,.6),thread],[.007,.004,.001],4,3)],feeder,3,"fibre");
        }
      }
    }

    // A folded blade has a central rib, curved edges and a pointed drip tip.
    // All blades are connected to their shoot at the petiole.
    function blade(base, angle, lift, length, width, light, material = LEAF) {
      if (material === LEAF) leafCount++;
      const heading = unit([Math.cos(angle),lift,Math.sin(angle)]);
      const tangent = unit(cross(heading,[0,1,0]));
      const up = unit(cross(tangent,heading));
      const roll = between(-.85,.85);
      const lateral = add(scale(tangent,Math.cos(roll)),scale(up,Math.sin(roll)));
      const face = unit(cross(lateral,heading));
      const olive = random(), glow = clamp(light + between(-.20,.18),0,1);
      const dark = [.135+.046*olive,.255+.04*olive,.146-.018*olive];
      const sun = [.40+.22*olive,.635+.125*olive,.30-.066*olive];
      const pigment = mix(dark,sun,glow);
      const curl = length*between(.10,.28);
      const mid = (t) => add(add(base,scale(heading,t*length)),scale(face,Math.sin(t*Math.PI)*curl - t*t*length*.16));
      const start = vertex(base,face,scale(pigment,.77),material);
      // L/R normals tip toward each half of the folded surface.
      const leftNormal = unit(add(face,scale(lateral,-.28))), rightNormal = unit(add(face,scale(lateral,.25)));
      const bands = [[.27,.76],[.64,1]];
      const rows = [];
      for (const [t,w] of bands) {
        const center=mid(t), lower=add(center,scale(face,-width*w*.17));
        rows.push([
          vertex(add(lower,scale(lateral,-width*w)),leftNormal,scale(pigment,.93),material),
          vertex(center,face,scale(pigment,1.12),material),
          vertex(add(lower,scale(lateral,width*w)),rightNormal,scale(pigment,1.01),material)
        ]);
      }
      const tip=vertex(mid(1),face,scale(pigment,1.04),material), group=faces[material];
      group.push(start,rows[0][1],rows[0][0], start,rows[0][2],rows[0][1]);
      for (let r=0;r<rows.length-1;r++) {
        const l=rows[r], n=rows[r+1];
        group.push(l[0],l[1],n[0], l[1],n[1],n[0], l[1],l[2],n[1], l[2],n[2],n[1]);
      }
      const last = rows[rows.length-1];
      group.push(last[0],last[1],tip,last[1],last[2],tip);
    }

    // The dashboard canopy has broad, overlapping blades. Each hardwood leaf has
    // its own curved midrib, asymmetric shoulder, cupped margin and drip tip.
    // Its UV frame follows the blade around the tree, including the underside.
    function broadleaf(bud, angle, length, lift, light, young, landmark=false, flush=false, crop=false) {
      leafCount++;
      const heading = polar(angle,1,0), across = polar(angle+Math.PI/2,1,0);
      const halfWidth = length * (crop ? between(.175,.22) : young ? between(.18,.26) : between(.275,.365));
      const arch = length * (young ? between(.14,.22) : between(.055,.21));
      const droop = length * (young ? between(.08,.18) : between(.16,.47));
      const crook = length * between(-.14,.14);
      const roll = between(-.62,.62), twist = between(-.58,.58);
      const fold = young ? between(.42,.75) : between(.14,.30), skew = between(-.19,.19);
      const stalk = length * between(.058,.105);
      const base = add(bud, add(scale(heading,stalk),[0,stalk*.48,0]));
      tube([bud,mix(bud,base,.5),base],[.011*length,.007*length,.004*length],landmark || flush ? 5 : 3,landmark || flush ? 3 : 1);
      const first=materials.length, detailed=landmark || flush;
      const glow = clamp(light + between(-.16,.13) + (young ? .14 : 0),0,1);
      const olive=between(0,1), age=between(0,1), phase=between(0,TAU);
      const shade=young ? [.274,.171,.070] : mix([.071,.168,.096],[.123,.218,.102],olive);
      const sun=young ? mix([.60,.52,.183],[.648,.363,.151],flush?.78:age*.63)
        : mix([.330,.487,.176],[.479,.527,.177],olive);
      const pigment = mix(shade,sun,glow);
      const tone = between(.92,1.08);
      const damagedSide=phase<Math.PI?-1:1,notchT=.41+.35*olive;
      const veinLane=(t,s)=>6.4*(t-.054-(.16-.085*t)*Math.abs(s)**.79)+.085*s+.065*Math.sin(12*t);
      function veinT(lane,s) {
        const a=Math.abs(s)**.79;
        const first=(lane/6.4+.054+.16*a-.085*s/6.4)/(1+.085*a);
        return first-(veinLane(first,s)-lane)/(6.4*(1+.085*a)+.78*Math.cos(12*first));
      }

      function surface(t,s) {
        const archHeight = Math.sin(t*Math.PI);
        // Oval shoulders retain their breadth through the distal half, then
        // tuck inward before the narrow drip tip.
        const oval = Math.pow(Math.max(0,Math.sin(Math.PI*Math.pow(t,.97))),.60);
        const tipT = clamp((t-.76)/.22,0,1);
        const shape = oval * (1-.11*t) * (1-.62*tipT*tipT*(3-2*tipT));
        const ripple=Math.sin(t*16.7+phase+s*2)*.032+Math.sin(t*28.8-phase)*.013;
        const edge=Math.abs(s)**3;
        const scar=!young && age>.66 && s*damagedSide>0 ? .13*Math.exp(-((t-notchT)**2)/.00071)*edge : 0;
        const width = halfWidth*shape*(1+ripple*Math.abs(s)-scar);
        const rollAt = roll + twist*(t-.2)+(young ? .68*Math.sin(2.9*t)*s : 0);
        const side = [across[0]*Math.cos(rollAt),Math.sin(rollAt),across[2]*Math.cos(rollAt)];
        const face = cross(side,heading);
        const asymmetry = 1 + s*skew*Math.sin(2.7*t);
        const offset = s*width*asymmetry + crook*archHeight*t;
        const rib = .017*Math.exp(-Math.abs(s)*22);
        const foldedEdge=young ? .65*Math.max(0,s*damagedSide)**2.1*(1-t*.52) : 0;
        const camber = width*(rib - fold*Math.abs(s)**1.4+foldedEdge);
        // The five pairs of lateral veins arch towards the pointed end.
        const veins = Math.cos((t-.115*s*s)*Math.PI*10);
        const lane=veinLane(t,s);
        const relief=detailed && t>.14 && t<.96 ? Math.exp(-((lane-Math.round(lane))**2)/.0024)*
          Math.min(1,Math.abs(s)*8)*(1-edge)*.026 : 0;
        const corrugation = width*((.024*veins+.047*Math.sin(12*t+phase+s))*archHeight*s*s+relief);
        const reach = length*t*(1-.09*t*t);
        return add(base,add(scale(heading,reach),add(scale(side,offset),
          add(scale(face,camber+corrugation),[0,lift*length*t+arch*archHeight-droop*t*t,0]))));
      }
      function point(t,s) {
        let normal;
        if (detailed) {
          const along = sub(surface(Math.min(.9998,t+.001),s),surface(Math.max(.0002,t-.001),s));
          const lateral = sub(surface(clamp(t,.002,.998),Math.min(1,s+.002)),surface(clamp(t,.002,.998),Math.max(-1,s-.002)));
          normal = unit(cross(lateral,along));
        } else {
          const tilt=roll+twist*(t-.2)-s*fold;
          normal=unit(add(scale(heading,-lift-arch*Math.PI*Math.cos(Math.PI*t)/length+2*droop*t/length),
            add(scale(across,-Math.sin(tilt)),[0,Math.cos(tilt),0])));
        }
        const rib = Math.exp(-Math.abs(s)*40)*(1-t*.67);
        const edge=Math.abs(s)**3;
        const worn=age>.66 && !young && s*damagedSide>0 ? .45*Math.exp(-((t-notchT)**2)/.004)*edge : 0;
        const bronze=(age>.83 ? (age-.83)*2.6*edge*t : 0)+worn;
        const sunSide=.94+.05*Math.cos(3*s+t)+.13*rib;
        const color = mix(scale(pigment,tone*sunSide),[.408,.302,.102],bronze);
        color[0] += .12*rib;
        color[1] += .075*rib;
        return vertex(surface(t,s),normal,color,LEAF,[(s+1)*.5,t]);
      }
      if(landmark)mark("leaf",surface(.52,0));
      const sides = detailed ? [-1,-.68,-.26,-.028,0,.028,.26,.68,1] :
        compactMesh || length<.31 ? [-1,0,1] : [-1,-.43,0,.43,1];
      const bands = detailed ? [-.011,.28,.72,1,1.09,1.54,1.91,2,2.09,2.54,2.91,3,3.09,
        3.54,3.91,4,4.09,4.54,4.91,5,5.09,5.35] : compactMesh ? [.19,.51,.82] : [.12,.34,.58,.82,.95];
      const start = point(0,0), end = point(1,0), indices = faces[LEAF];
      let last;
      for (const band of bands) {
        const row = sides.map(s => point(detailed ? veinT(band,s) : band,s));
        for (let i=1;i<row.length;i++) {
          if (last) indices.push(last[i-1],last[i],row[i-1], last[i],row[i],row[i-1]);
          else indices.push(start,row[i],row[i-1]);
        }
        last = row;
      }
      for (let i=1;i<last.length;i++) indices.push(last[i-1],last[i],end);
      const frame={first,count:materials.length-first,base:shapedPoint(base),axis:heading};
      if(flush && young)frame.flush=true;
      leafFrames.push(frame);
    }

    // A new shoot opens along the seam of its papery stipule. Its free lip
    // turns back in a curl while the inner leaf grows above it.
    function stipule(base,angle,length,width,open,landmark=false,inner=false) {
      const heading=polar(angle,1,0),side=polar(angle+Math.PI/2,1,0);
      const count=landmark||inner?18:compactMesh?5:9,bands=landmark||inner?15:compactMesh?3:7;
      const first=materials.length;
      function shell(t,s) {
        const belly=(.28*(1-t)+.83*Math.sin(t*Math.PI)**.77)*(1-.55*t);
        const peel=open*s**3.9*t*t;
        const rolled=.39*open*Math.max(0,(s-.8)*5)**2*Math.sin(Math.PI*t);
        const theta=.26+.50*t+s*(TAU-.29-open*(.34+.91*t))+rolled;
        const axial=length*(t-.31*peel+.025*t**3*Math.sin(3.7*s)),radius=width*(belly+.40*peel+.014);
        const lean=length*(.10*t+.24*t*t+.16*peel);
        const across=radius*Math.sin(theta)+length*(.040*Math.sin(t*Math.PI)-.16*peel);
        return add(base,add(scale(side,across),add(scale(heading,lean+radius*Math.cos(theta)),[0,axial,0])));
      }
      let previous;
      for(let j=0;j<=bands;j++) {
        const t=j/bands,row=[];
        for(let i=0;i<=count;i++) {
          const s=i/count,du=sub(shell(t,Math.min(1,s+.001)),shell(t,Math.max(0,s-.001)));
          const dv=sub(shell(Math.min(1,t+.001),s),shell(Math.max(0,t-.001),s));
          const n=unit(cross(dv,du)),seam=Math.abs(s-.5)**3*8;
          const pigment=inner ? mix([.372,.367,.116],[.686,.651,.236],.21+.51*t+.24*seam)
            : mix([.382,.243,.105],[.663,.488,.201],.21+.46*t+.31*seam);
          row.push(vertex(shell(t,s),n,scale(pigment,.91+.09*Math.cos(14*s+2*t)),LEAF,[s,t]));
        }
        if(previous)for(let i=1;i<=count;i++)faces[LEAF].push(previous[i-1],row[i-1],previous[i],previous[i],row[i-1],row[i]);
        previous=row;
      }
      const frame={first,count:materials.length-first,base:shapedPoint(base),axis:heading};
      if(inner)frame.flush=true;
      leafFrames.push(frame);
      if(landmark)mark("newGrowth",shell(.60,.07));
    }

    // Young Ficus leaves alternate along the last growth units. A lateral can
    // fork again before terminating, leaving small windows onto the older wood.
    function leafyTwig(base, bearing, length, rise, leafSize, exposure, count) {
      const elbow=bearing+between(-.31,.31);
      const distal=bearing+between(-.23,.23);
      const stem=[base,add(base,polar(elbow,length*.32,rise*.23)),
        add(base,polar(bearing,length*.68,rise*.57-length*.062)),add(base,polar(distal,length,rise))];
      tube(stem,[.023*length,.016*length,.010*length,.0037],compactMesh?3:5,compactMesh?3:6);
      const stagger=between(.62,1.15),pitch=between(-.36,.20);
      for(let j=0;j<count;j++) {
        const t=(j+.52)/(count+.30), hand=j%2?1:-1;
        const bladeAngle=distal+hand*(stagger+between(-.33,.49))+(1-t)*hand*.37;
        const ell=leafSize*(1.12-.32*t)*between(.78,1.15);
        broadleaf(at(stem,t),bladeAngle,ell,pitch+.2*t+between(-.24,.28),
          exposure+.13*t+between(-.08,.09),false);
      }
      return stem;
    }

    function leafSpray(tip, outward, size, exposure, compact = false, landmark=false) {
      const count = compact ? 5 : 7 + Math.floor(random()*2);
      const spin = between(-.42,.42);
      const vigour=.5+.5*Math.sin(2.12*tip[0]-1.19*tip[2]+.84*tip[1]);
      const extension=size*(.57+.39*vigour),rise=size*(.10+.63*vigour);
      const top=add(tip,polar(outward+spin*.44,extension,rise));
      const stem=[tip,add(tip,polar(outward+spin,extension*.39,rise*.10)),
        add(tip,polar(outward-spin*.24,extension*.74,rise*.56)),top];
      const stemSeed=state;
      tube(stem,[.036*size,.024*size,.014*size,.007*size],compactMesh?4:7,compactMesh?4:8);
      state=stemSeed;
      for (let j=0;j<count;j++) {
        const angle = outward+spin+j*2.399963+between(-.24,.24);
        const facing = Math.cos(angle-outward);
        const maturity=j/(count-1);
        const leafLift = between(-.17,.32) - .24*facing + maturity*.20;
        const p = landmark && j===0 ? top : at(stem,j/count);
        const stagger=landmark ? 0 : Math.sin(2.12*j+1.7*outward+tip[1]);
        const bladeScale=landmark && j===0 ? .68 : .42+.095*vigour;
        broadleaf(p,angle+.17*stagger,bladeScale*size*(1.19-.33*maturity)*between(.88,1.12)*(1+.16*stagger),leafLift-.12*stagger,
          exposure-.08+.13*maturity,false,landmark && j===0);
      }
      for (let j=0;j<(compact?0:2);j++) {
        broadleaf(top,outward+1.8+j*2.3,size*between(.19,.31),
          between(.44,.81),exposure+.11,vigour>.64);
      }
      if(!compact || Math.sin(outward+tip[0])>.28)
        stipule(top,outward+.27,size*(compact?.078:.134),size*.024,compact?.37:.72);

      // Give the fine branchwork its own seed. The large scaffold, fruit
      // clusters and returning shoot keep the same anatomy as density changes.
      const lateralSeed=state;
      const shoots=compactMesh ? 2 : compact ? 3 : 4;
      for(let j=0;j<shoots;j++) {
        const t=(j+.35)/(shoots+.16),hand=(j%2===0?1:-1)*(spin<0?-1:1);
        const bearing=outward+hand*between(.74,1.67);
        const length=size*between(.56,1.12)*(1.12-.26*t);
        const vertical=size*(between(-.38,.42)+.38*vigour-.10*t);
        const ell=size*between(.29,.44);
        const axis=leafyTwig(at(stem,t),bearing,length,vertical,ell,exposure-.05,5+(j%3));
        if(j===0 || (!compact && j===2)) {
          leafyTwig(at(axis,.48),bearing-hand*between(.64,1.24),length*between(.45,.74),
            vertical*.36+size*between(.08,.32),ell*.81,exposure+.02,4);
        }
      }
      state=lateralSeed;
    }

    // A ribbed, trunk-borne pod sits low enough to harvest below the shade crown.
    function pod(stem, angle, length, ripe, focus) {
      const outward=polar(angle,1,0), sideways=polar(angle+Math.PI/2,1,0);
      const top=add(stem,add(scale(outward,.14),[0,-.06,0]));
      tube([stem,add(stem,scale(outward,.10)),top],[.026,.022,.026],6,5);
      const face=(t,a)=>{
        const radius=length*.226*Math.max(.012,Math.sin(Math.PI*Math.pow(t,.84))**.76);
        const furrow=Math.cos(10*a+.38*t+.066*Math.sin(t*14+a*3));
        const r=radius*(1+.095*furrow+.035*Math.cos(a*5+1.4*t));
        const direction=add(scale(outward,Math.cos(a)),scale(sideways,Math.sin(a)));
        return add(top,add(scale(direction,r),add(scale(outward,length*.24*t),[0,-length*t,0])));
      };
      const bands=focus ? 29 : compactMesh?9:15, sides=focus?60:compactMesh?20:30;
      const start=materials.length;
      for(let row=0;row<=bands;row++) {
        const t=row/bands;
        for(let j=0;j<=sides;j++) {
          const a=j*TAU/sides;
          const normal=unit(cross(sub(face(t,a+.001),face(t,a-.001)),
            sub(face(Math.min(1,t+.0005),a),face(Math.max(0,t-.0005),a))));
          const crest=.5+.5*Math.cos(10*a+.38*t), blush=.5+.5*Math.cos(a*2+.6*t);
          const unripe=mix([.355,.161,.105],[.407,.365,.121],.35+.52*blush);
          const mature=mix([.53,.247,.080],[.85,.57,.176],.22+.62*blush);
          const tint=scale(mix(unripe,mature,ripe),.79+.19*crest+.032*Math.cos(31*t+3*a));
          vertex(face(t,a),normal,tint,FRUIT,[j/sides,t]);
          if(row===bands||j===sides)continue;
          const i=start+row*(sides+1)+j,b=i+sides+1;
          faces[FRUIT].push(i,i+1,b,i+1,b+1,b);
        }
      }
      if(focus){
        mark("fruit",face(.44,0));
        focalPodRange=[start,materials.length];
      }
    }

    function orchardTree(x,z,size,focus) {
      const foot=[x,soilTop(x,z)-.035,z];
      const pt=(a,r,h)=>add(foot,polar(a,r*size,h*size));
      const trunk=[foot,pt(0,.065,.74),pt(2,.11,1.55),pt(.6,.20,2.33),pt(.8,.32,2.68)];
      tube(trunk,[.135*size,.106*size,.083*size,.056*size,.018*size],12,16);
      for(let k=0;k<7;k++){
        const a=k*2.39996+.42, node=at(trunk,.48+.066*k), r=size*(1.12-.068*k);
        const bough=[node,add(node,polar(a+.16,r*.29,r*.38)),add(node,polar(a-.09,r*.70,r*.46)),add(node,polar(a,r,r*.36))];
        tube(bough,[.047*size,.035*size,.016*size,.005*size],7,8);
        for(let j=0;j<8;j++){
          const u=.21+j*.109, hand=j%2?1:-1, facing=a+hand*(1.18-.64*u);
          broadleaf(at(bough,u),facing,size*(.53+.14*Math.sin(3.7*j+k)),.13+.16*u,.65-.052*(k%4),j===7&&k%3===0,false,false,true);
        }
      }
      const stem=at(trunk,.48);
      pod(stem,1.03,size*.70,.98,focus);
      pod(at(trunk,.36),-.21,size*.49,.34,false);
      pod(at(trunk,.65),2.65,size*.52,.09,false);
      pod(at(trunk,.40),-1.84,size*.43,.69,false);
      if(focus){
        const base=at(trunk,.54);
        const branch=[base,add(base,polar(2.0,.16,.07)),add(base,polar(1.88,.40,.07)),add(base,polar(1.82,.54,.09))];
        tube(branch,[.019,.015,.010,.005],6,7);
        broadleaf(branch[3],.47,.68,-.23,.76,false,true,false,true);
      }
    }

    // Thin, torn margins follow the banana blade's parallel veins. Paired
    // half-blades share the midrib while their tips turn independently.
    function bananaBlade(base,a,length,width,rise,age) {
      const dir=polar(a,1,0), side=polar(a+Math.PI/2,1,0);
      const bands=compactMesh?15:23;
      const mid=t=>add(base,add(scale(dir,length*t),[0,length*(rise*t+.33*Math.sin(Math.PI*t)-.28*t*t),0]));
      const hue=mix([.16,.28,.088],[.37,.55,.145],1-age*.77);
      const pigment=mix(hue,[.46,.39,.14],age*.17);
      const first=materials.length;
      for(const hand of [-1,1]){
        const roll=between(-.20,.22), n=unit(add(scale(side,hand*.19-roll),[0,1,0]));
        const cuts=[.32+.12*random(),.58+.15*random(),.80+.12*random()];
        for(let j=0;j<bands;j++) {
          let prev;
          for(let row=0;row<2;row++){
            const t=(j+row)/bands,profile=Math.sin(Math.PI*t**.90)**.58;
            const cut=cuts.some(u=>Math.round(u*bands)===j+row);
            const margin=(cut?.61:1)*(.92+.07*Math.sin(23*t+a));
            const ids=[];
            for(const w of [0,.048,.52,1]){
              const along=w*w*(.055-.034*t);
              const p=add(mid(Math.max(0,Math.min(1,t+along*profile))),scale(side,hand*w*width*profile*(w>.9?margin:1)));
              p[1]+=width*profile*(roll*w*hand-.35*w*w+.034*Math.cos(t*29+w*.7)*w);
              if(w>.9 && cut)p[1]-=width*.07*row;
              const tint=w===0 ? mix(pigment,[.67,.70,.30],.47) : scale(pigment,1+.08*hand-.075*w+.035*Math.sin(132*t));
              ids.push(vertex(p,n,tint,LEAF,[(1+hand*w)*.5,t]));
            }
            if(prev)for(let i=1;i<ids.length;i++){
              if(hand>0)faces[LEAF].push(prev[i-1],prev[i],ids[i-1],prev[i],ids[i],ids[i-1]);
              else faces[LEAF].push(prev[i],prev[i-1],ids[i-1],ids[i],prev[i],ids[i-1]);
            }
            prev=ids;
          }
        }
      }
      leafCount++;
      leafFrames.push({first,count:materials.length-first,base:shapedPoint(base),axis:dir,banana:true});
    }
    function banana(x,z,h,spin){
      const base=[x,soilTop(x,z)-.035,z],tip=add(base,polar(spin,.12,h));
      const stem=[base,mix(base,tip,.48),tip];
      const start=materials.length;
      tube(stem,[h*.073,h*.061,h*.035],11,9);
      for(let v=start;v<materials.length;v++){
        const t=Math.floor((v-start)/12)/9, stripe=.5+.5*Math.sin((v-start)%12*3.7+3*t);
        const hue=mix([.38,.295,.173],[.416,.545,.212],t*.77+.21*stripe);
        for(let c=0;c<3;c++)colors[v*3+c]=hue[c];
      }
      for(let k=0;k<8;k++){
        const a=spin+k*2.40,age=1-k/9, origin=at(stem,.79+.027*k),len=h*(.88-.025*k);
        const heel=add(origin,polar(a,.12+.07*age,.15+.04*k));
        tube([origin,mix(origin,heel,.55),heel],[.038,.031,.019],6,4);
        bananaBlade(heel,a,len,h*(.178-.032*age),.04+.134*k,age);
      }
    }
    function foodBed(x,z,h,spin) {
      const base=[x,soilTop(x,z)-.02,z],mid=add(base,polar(spin,.065,h*.57)),top=add(mid,polar(spin+.37,.07,h*.43));
      tube([base,mid,top],[.035,.022,.012],6,5);
      for(let k=0;k<6;k++){
        const a=spin+k*2.40, bud=add(mix(mid,top,.20+.13*k),polar(a,h*(.30-.021*k),h*.08));
        const joint=mix(mid,top,.20+.13*k);
        tube([joint,mix(joint,bud,.55),bud],[.014,.010,.006],4,2);
        for(let j=-2;j<=2;j++)blade(bud,a+j*.72,.25-.09*Math.abs(j),h*(.34-.038*Math.abs(j)),h*.037,.48+.05*(k%3));
      }
    }
    // Feathered palm fronds form a separate, high, porous crown. Older
    // fronds arch back towards the ground while new spears remain erect.
    function palm(x,z,h,spin) {
      const foot=[x,soilTop(x,z)-.04,z], crown=add(foot,polar(spin,.21,h));
      const stem=[foot,add(mix(foot,crown,.43),polar(spin+.42,.10,0)),crown];
      tube(stem,[.103,.072,.059],10,16);
      for(let ring=0;ring<11;ring++){
        const t=.13+ring*.070,r=.094-.041*t;
        tube([at(stem,t-.004),at(stem,t),at(stem,t+.008)],[r,r+.004,r-.003],9,2);
      }
      const count=11;
      for(let k=0;k<count;k++){
        const a=spin+k*2.40,age=k/(count-1),reach=h*(.43-.18*age),rise=h*(.11+.24*age);
        const end=add(crown,polar(a,reach,rise-h*.19));
        const mid=add(crown,polar(a-.035,reach*.59,rise));
        const axis=[crown,add(crown,polar(a+.04,reach*.22,rise*.68)),mid,end];
        tube(axis,[.027,.023,.013,.003],5,7);
        const pairs=compactMesh?13:18;
        for(let j=1;j<=pairs;j++){
          const t=j/(pairs+1),p=at(axis,t);
          const len=reach*(.26+.23*Math.sin(Math.PI*t))*(1-.70*t*t);
          for(const hand of [-1,1]){
            blade(p,a+hand*(1.05-.58*t),-.45-.36*t,len,len*.076,.66-.12*age);
          }
        }
      }
    }
    function mulchBed(x,z,rx,rz) {
      const count=compactMesh?12:23;
      for(let i=0;i<count;i++){
        const a=random()*TAU,r=Math.sqrt(random()),px=x+rx*r*Math.cos(a),pz=z+rz*r*Math.sin(a);
        if(onPath(px,pz))continue;
        const hue=mix([.31,.192,.094],[.52,.364,.164],random());
        fallenLeaf(px,pz,between(0,TAU),between(.17,.36),between(.034,.061),hue,soilTop);
      }
    }
    function plantCrops(){
      state=0x372c6ba1;
      orchardTree(3.25,1.18,1.14,true);
      orchardTree(-2.45,-2.06,.83,false);
      banana(-3.50,.35,2.92,1.25);
      banana(-3.10,1.21,1.32,-.38);
      palm(3.65,-2.60,4.43,2.79);
      foodBed(-1.04,3.11,.98,.18);
      foodBed(-1.88,2.72,.80,.84);
      foodBed(-2.51,2.42,.88,-.63);
      mulchBed(-1.71,2.89,1.10,.51);
      mulchBed(3.12,1.09,.76,.63);
      mulchBed(-2.42,-2.12,.91,.55);
    }
    // Four heavy scaffold limbs divide low on the trunk. The outer sprays
    // grow from forks in these limbs, giving the crown an open Y silhouette.
    const scaffold = [
      [.07,2.68,1.58,4.45,.49], [2.91,2.56,1.92,3.97,-.48],
      [1.42,3.23,1.26,4.44,-.43], [4.59,3.49,1.28,4.77,.39]
    ].map(([a,height,reach,top,turn], i) => {
      const joint=at(spine,(height+.11)/5.95);
      const path=[joint, add(joint,polar(a+turn*1.8,.28,.36)),
        polar(a+turn,reach*.52,height+(top-height)*.56),
        polar(a+turn*.5,reach*.76,top-.18),polar(a,reach,top)];
      const girth=[.347,.338,.255,.234][i];
      limb(path,[girth,girth*.99,girth*.82,girth*.67,girth*.53]);
      if(i===0)mark("fork",add(at(path,.20),[0,.10,.21]));
      return path;
    });
    const lowerJoints=[[0,1],[2,.73],[2,1],[1,.78],[1,1],[3,1],[0,.74]];
    const leaders = [
      // azimuth, radial reach, crown height, attachment height, lateral bend
      [.06,3.02,5.51,2.68,.46],[.92,2.44,4.92,2.83,-.46],
      [1.76,2.61,5.59,3.01,.45],[2.70,3.44,4.53,2.59,-.55],
      [3.47,3.09,5.33,2.91,.46],[4.49,2.56,5.18,2.85,-.48],
      [5.52,2.84,5.48,2.66,.45],
      [.43,1.67,6.56,3.68,-.49],[2.12,1.45,6.24,3.76,.53],
      [3.80,1.88,6.11,3.62,-.43],[5.09,1.35,6.48,4.08,.44],
      [1.21,.88,7.07,4.88,-.38]
    ];
    leaders.forEach(([a,reach,height,attach,bend],index) => {
      const outer = index<7;
      const start=outer ? at(scaffold[lowerJoints[index][0]],lowerJoints[index][1])
        : at(spine,clamp((attach+.11)/5.95,0,.94));
      const end=polar(a,reach,height);
      const across=polar(a+Math.PI/2,outer?bend*1.25:bend*.9,0);
      const stem = outer ? scaffold[lowerJoints[index][0]] : spine;
      const jointAt = outer ? lowerJoints[index][1] : clamp((attach+.11)/5.95,0,.94);
      const shoulder = at(stem,Math.max(0,jointAt-.12));
      const route=[shoulder,start,add(mix(start,end,.27),add(scale(across,.46),[0,.15,0])),
        add(mix(start,end,.55),add(across,[0,-.11,0])),
        add(mix(start,end,.81),add(scale(across,.42),[0,-.14,0])),end];
      const baseRadius = outer?between(.152,.202):between(.143,.185);
      const core=[shoulder,start,route[2],route[3],at(route,.70)];
      limb(core,[baseRadius*.55,baseRadius,baseRadius*.90,baseRadius*.68,.076]);
      tube([at(route,.62),at(route,.70),route[4],end],[.065,.076,.052,.021],12,15);
      const family = between(.91,1.12);
      const sun = clamp(.37 + .14*(height-5) - .14*Math.cos(a) + between(-.08,.08),.22,.84);
      leafSpray(end,a,(outer?1.13:1.02)*family,sun,false,false);
      const forks = outer ? 3 : index%2===0 ? 2 : 1;
      for (let b=0;b<forks;b++) {
        const t=[.47,.69,.83][b], sign=(index+b)%2 ? 1 : -1;
        const p=at(route,t), direction=a+sign*between(.88,1.38);
        const extension=outer?between(.58,1.07):between(.47,.83);
        const rise=b===2?between(-.31,.02):between(.36,.83);
        const q=add(p,polar(direction,extension,rise));
        const bough=[p,add(p,polar(direction+sign*.30,extension*.31,rise*.44)),
          add(p,polar(direction+sign*.19,extension*.71,rise*.49)),q];
        tube(bough,[baseRadius*.54,baseRadius*.39,.057,.018],11,15);
        const size=[.92,.77,.64][b]*family*between(.91,1.10);
        leafSpray(q,direction,size,sun-(b===2?.21:.10),b>0);
      }

      // On older leaders, repeated forks carry foliage back into the interior.
      // Lower scaffold branches sag under the load and turn up again at the tips.
      const lateralSeed=state;
      const hand=index%2 ? 1 : -1;
      const side=a+hand*between(.58,1.17),run=between(.89,1.58);
      const base=at(route,outer?.58:.64);
      const lift=outer ? between(-.25,.31) : between(.16,.65);
      const lateral=[base,add(base,polar(side-hand*.34,run*.29,lift*.28-.19)),
        add(base,polar(side-hand*.16,run*.70,lift*.48-.22)),add(base,polar(side,run,lift))];
      tube(lateral,[.080,.065,.042,.017],8,12);
      leafSpray(lateral[3],side,between(.59,.81),sun-.08,true);
      for(let j=0;j<2;j++) {
        const t=.47+.30*j,branchAngle=side+(j?hand:-hand)*between(.74,1.36);
        leafyTwig(at(lateral,t),branchAngle,between(.50,.89),between(.14,.61),between(.29,.43),sun-.12,6);
      }
      state=lateralSeed;
    });

    // The outer eastern leader carries one active flush. Two annular leaf
    // scars encircle the twig below an opening sheath and its copper blade.
    const [flushAngle,flushReach,flushHeight]=leaders[6];
    const budBase=polar(flushAngle,flushReach,flushHeight),flushSeed=state;
    const twig=[budBase,add(budBase,polar(flushAngle+.15,.30,.10)),
      add(budBase,polar(flushAngle-.11,.67,.34)),add(budBase,polar(flushAngle-.07,.94,.60))];
    tube(twig,[.034,.030,.021,.014],8,14);
    for(const t of [.36,.76]) {
      const collar=[at(twig,t-.014),at(twig,t),at(twig,t+.015)],r=.038-.021*t;
      tube(collar,[r*.91,r*1.13,r*.83],10,4);
    }
    broadleaf(at(twig,.56),flushAngle+1.02,.66,.11,.55,false,false,true);
    broadleaf(at(twig,.76),flushAngle-1.31,.56,.58,.76,true,false,true);
    broadleaf(at(twig,.95),flushAngle+1.83,.37,.94,.83,true,false,true);
    stipule(add(twig[3],polar(flushAngle-.19,.027,.12)),flushAngle-.32,.55,.041,.30,false,true);
    stipule(twig[3],flushAngle-.19,.52,.087,1,true);
    state=flushSeed;

    const heartwoodStart=materials.length;
    const woodDistance=buildHeartwood();
    rootSurfaceRanges.push([heartwoodStart,materials.length]);

    function barkPoint(y,angle,side,lift) {
      const out=polar(angle,1,0),right=polar(angle-Math.PI/2,1,0);
      const base=add(at(spine,clamp(y/5.92,0,1)),scale(right,side));
      base[1]=y;
      let lo=0,hi=1.10;
      for(let i=0;i<11;i++) {
        const mid=.5*(lo+hi);
        if(woodDistance(add(base,scale(out,mid)))<0)lo=mid; else hi=mid;
      }
      return add(base,scale(out,hi+lift));
    }

    // A healed branch scar has a dark heart and a raised callus pinched at
    // either end. It follows the surface of the actual bole, including flutes.
    function branchScar(y,angle,width,height,landmark) {
      const out=polar(angle,1,0),right=polar(angle-Math.PI/2,1,0);
      const profile=[[.035,.015],[.19,.019],[.32,.011],[.43,.017],[.54,.035],[.63,.045],[.75,.028],[.89,.007],[1,-.014]];
      const rings=[],sides=38;
      for(let k=0;k<profile.length;k++) {
        const [r,bulge]=profile[k], row=[];
        for(let i=0;i<=sides;i++) {
          const a=i===sides?0:i*TAU/sides,dx=width*r*Math.cos(a)*(1+.095*Math.sin(3*a));
          const dy=height*r*Math.sin(a),twist=.18*dy+.055*Math.sin(dy/height*2.4);
          const p=barkPoint(y+dy,angle,dx+twist,bulge);
          const radial=unit(add(scale(right,Math.cos(a)/width),[0,Math.sin(a)/height,0]));
          const slope=k>0&&k<profile.length-1?(profile[k+1][1]-profile[k-1][1])/(width*(profile[k+1][0]-profile[k-1][0])):0;
          const n=unit(sub(out,scale(radial,slope)));
          const tone=[.46,.61,.49,.68,.89,1.08,1,.89,.91][k];
          row.push(vertex(p,n,scale([.41,.281,.168],tone),WOOD,[r*Math.cos(a)*.38+.7,dy+1.9]));
        }
        rings.push(row);
        if(k)for(let i=0;i<sides;i++){
          const v=rings[k-1],w=row;
          faces[WOOD].push(v[i],w[i],v[i+1],v[i+1],w[i],w[i+1]);
        }
      }
      if(landmark)mark("scar",barkPoint(y,angle,0,.02));
    }
    branchScar(2.11,.75,.135,.295,true);
    branchScar(1.27,2.94,.085,.205,false);

    // Find the bark surface in the fork where litter and rain collect.
    // The fern's outer blades fold over the limb around upright young fronds.
    const forkBed=at(scaffold[1],.54),bedNormal=unit([.24,.82,.52]);
    let lower=0,upper=.65;
    for(let i=0;i<13;i++) {
      const mid=(lower+upper)*.5;
      if(woodDistance(add(forkBed,scale(bedNormal,mid)))<0)lower=mid; else upper=mid;
    }
    const rosette=add(forkBed,scale(bedNormal,upper-.016));
    clast(rosette,[.105,.038,.092],[.216,.201,.100],MOSS);
    for(let frond=0;frond<12;frond++) {
      const turn=frond*2.399963+.48,young=frond/12,heading=polar(turn,1,0),side=polar(turn+Math.PI/2,1,0);
      const length=(.74-.36*young)*(.85+.13*Math.cos(frond*4.79)),w=length*(.080+.013*Math.sin(frond));
      const base=add(rosette,polar(turn,.047*(1-young),0)),first=materials.length;
      let prev;
      for(let j=0;j<=14;j++) {
        const t=j/14,arc=Math.sin(Math.PI*t),width=w*(.035+.98*Math.sin(Math.PI*t**1.13)**.68);
        const run=length*(.10*t+(.84-.29*young)*t*t),rise=length*((.36+.46*young)*t+(.51-.31*young)*arc);
        const curl=t*t*(.19*Math.sin(turn*.72)+.10*Math.cos(5*t+turn));
        const center=add(base,add(polar(turn,run,rise),scale(side,curl*length)));
        const tilt=(.36+.46*young)+(.51-.31*young)*Math.PI*Math.cos(Math.PI*t);
        const n=unit(add(scale(heading,-tilt),[0,.10+2*(.84-.29*young)*t,0]));
        const row=[];
        for(const s of [-1,-.10,0,.10,1]) {
          const wave=Math.sin(17.5*t+turn+1.3*s)*.19*Math.abs(s);
          const across=width*s*(1+wave);
          const p=add(center,add(scale(side,across),scale(n,width*(.13*s*s+wave+.085*(s===0)))));
          const normal=unit(add(n,scale(side,-.25*s-wave)));
          const pigment=mix([.132,.241,.098],[.303,.399,.139],.28+.42*young+.20*arc);
          row.push(vertex(p,normal,scale(pigment,s===0?1.28:1+.13*wave),LEAF,[(s+1)*.5,t]));
        }
        if(prev)for(let k=0;k<4;k++)faces[LEAF].push(prev[k],prev[k+1],row[k],prev[k+1],row[k+1],row[k]);
        prev=row;
      }
      leafFrames.push({first,count:materials.length-first,base:shapedPoint(base),axis:heading});
    }

    // Longitudinal fissures let little scales of periderm stand proud of the
    // mature bole. Each lip tapers back into the specific part of the trunk
    // on which it was grown, including the swollen bark around the old scar.
    state=0x73acda15;
    for(let k=0;k<105;k++) {
      const a=k*2.399963+between(-.27,.27),y=between(.61,3.88);
      const width=between(.015,.057),length=between(.14,.46),wander=between(-.085,.085);
      const phase=random()*TAU,tilt=between(-.38,.38),spark=random();
      const tone=between(.82,1.03),lichen=y<1.6&&spark>.57;
      const plate=lichen ? [.316,.319,.182] : [.413,.310,.225],right=polar(a-Math.PI/2,1,0);
      const rows=[];
      for(let row=0;row<=7;row++) {
        const t=row/7,arc=Math.sin(t*Math.PI),radius=width*Math.max(.035,arc)**.68;
        const center=wander*arc*Math.sin(4.4*t+phase)+tilt*length*(t-.5);
        const sampleY=y+length*(t-.5);
        const ridge=barkPoint(sampleY,a,center,.009+width*.24*arc);
        const dx=sub(barkPoint(sampleY,a,center+.012,.009),barkPoint(sampleY,a,center-.012,.009));
        const dy=sub(barkPoint(sampleY+.012,a,center,.009),barkPoint(sampleY-.012,a,center,.009));
        let normal=unit(cross(dx,dy));if(dot(normal,polar(a,1,0))<0)normal=scale(normal,-1);
        const uv=.37+phase+.17*Math.sin(2.8*t+phase);
        const border=barkPoint(sampleY,a,center-radius*(1+.13*Math.sin(row*1.8+phase)),.002);
        const rolled=barkPoint(sampleY,a,center+radius*.55,.002+width*.20*arc);
        const shade=barkPoint(sampleY,a,center+radius,.002);
        rows.push([vertex(border,unit(sub(normal,scale(right,.31))),scale(plate,tone*.77),WOOD,[uv-width,sampleY]),
          vertex(ridge,normal,scale(plate,tone*1.04),WOOD,[uv,sampleY]),
          vertex(rolled,unit(add(normal,scale(right,.26))),scale(plate,tone*1.13),WOOD,[uv+width*.55,sampleY]),
          vertex(shade,unit(add(normal,scale(right,.55))),scale(plate,tone*.68),WOOD,[uv+width,sampleY])]);
        if(row)for(let col=0;col<3;col++){
          const v=rows[row-1],w=rows[row];
          faces[WOOD].push(v[col],w[col],v[col+1],v[col+1],w[col],w[col+1]);
        }
      }
    }

    // Keep the floor arrangement independent of the number of leaves in the crown.
    state=0x8a31bff4;
    function fallenLeaf(x,z,angle,length,width,pigment,heightAt) {
      const heading=polar(angle,1,0),across=polar(angle+Math.PI/2,1,0),phase=angle+3.7*x;
      let last;
      for(let j=0;j<=9;j++) {
        const t=j/9,arc=Math.sin(Math.PI*t),row=[];
        for(const s of [-1,-.13,0,.13,1]) {
          const notch=j===6 && s===1 ? .62 : 1;
          const outline=width*(.013+.99*arc**.69)*(1-.22*t)*notch;
          const lateral=s*outline+.08*length*arc*Math.sin(phase);
          const dx=x+heading[0]*length*t+across[0]*lateral,dz=z+heading[2]*length*t+across[2]*lateral;
          const curled=(.15+.09*Math.sin(phase+s))*s*s*arc+.09*t**3;
          const lift=length*curled+.003+(s===0?.011*arc:0);
          const n=unit(add([0,1,0],scale(across,-s*(.46+.27*Math.sin(phase)))));
          row.push(vertex([dx,heightAt(dx,dz)+lift,dz],n,
            scale(pigment,s===0?1.34:.90+.09*Math.cos(phase+31*t+.6*s)),MOSS));
        }
        if(last)for(let k=0;k<4;k++)faces[MOSS].push(last[k],last[k+1],row[k],last[k+1],row[k+1],row[k]);
        last=row;
      }
    }
    // Low, weathered slate outcrops interrupt the leaf litter.
    // Each slab has a broken edge, a bevel that catches light, and its own top.
    function slate(x,z,width,depth,height,heading,rise) {
      const sides=20, base=soilTop(x,z)+rise, rings=[[],[],[],[]], shape=[];
      const c=Math.cos(heading), s=Math.sin(heading);
      const tint=between(.91,1.07), tiltX=between(-.032,.032), tiltZ=between(-.046,.046);
      for(let i=0;i<sides;i++) {
        const a=TAU*i/sides+between(-.041,.041),ca=Math.cos(a),sa=Math.sin(a);
        const corner=(Math.abs(ca)**7+Math.abs(sa)**7)**(-1/7);
        const uneven=between(.86,1.10), dx=width*ca*corner*.5*uneven, dz=depth*sa*corner*.5*uneven;
        shape.push([dx*c-dz*s,dx*s+dz*c]);
      }
      const topNormal=unit([-tiltX,1,-tiltZ]);
      const topCenter=vertex([x,base+height+.009,z],topNormal,[.362*tint,.369*tint,.382*tint],STONE);
      for(let i=0;i<sides;i++) {
        const [dx,dz]=shape[i], grain=between(.91,1.08), edge=unit([dx,0,dz]);
        const bevel=between(.94,.99), y=base+dx*tiltX+dz*tiltZ;
        rings[0].push(vertex([x+dx*.95,y-.13,z+dz*.95],edge,[.134*grain,.146*grain,.151*grain],STONE));
        rings[1].push(vertex([x+dx*.987,y+height*.43,z+dz*.987],edge,
          [.167*grain,.175*grain,.184*grain],STONE));
        rings[2].push(vertex([x+dx,y+height*.77,z+dz],unit([edge[0],.12,edge[2]]),
          [.245*grain,.254*grain,.268*grain],STONE));
        rings[3].push(vertex([x+dx*bevel,y+height,z+dz*bevel],topNormal,
          [.374*tint*grain,.389*tint*grain,.402*tint*grain],STONE));
      }
      for(let i=0;i<sides;i++){
        const j=(i+1)%sides;
        for(let k=0;k<3;k++){
          const a=rings[k][i],b=rings[k][j],c=rings[k+1][i],d=rings[k+1][j];
          faces[STONE].push(a,c,b,b,c,d);
        }
        faces[STONE].push(topCenter,rings[3][j],rings[3][i]);
      }
      // Flakes cleave away from the top along a branching hairline. The
      // unworn shoulders collect moss while the centre of each tread stays clear.
      const finishY=(dx,dz)=>base+height+dx*tiltX+dz*tiltZ+.013;
      const spin=Math.floor(random()*sides);
      for(let i=0;i<sides;i++) {
        if((i+spin)%9>4)continue;
        const next=(i+1)%sides,mid=mix(shape[i],shape[next],.52), inset=between(.69,.95);
        const a=vertex([x+shape[i][0]*.97,finishY(shape[i][0],shape[i][1]),z+shape[i][1]*.97],
          topNormal,[.25,.263,.107],MOSS);
        const b=vertex([x+shape[next][0]*.96,finishY(shape[next][0],shape[next][1]),z+shape[next][1]*.96],
          topNormal,[.28,.299,.104],MOSS);
        const d=vertex([x+mid[0]*inset,finishY(mid[0]*inset,mid[1]*inset)+.004,z+mid[1]*inset],
          topNormal,[.31,.354,.115],MOSS);
        faces[MOSS].push(a,b,d);
        for(let j=0;j<24;j++) {
          const q=mix(shape[i],shape[next],random()),r=between(inset+.015,.98);
          const dx=q[0]*r,dz=q[1]*r,base=[x+dx,finishY(dx,dz),z+dz];
          const angle=random()*TAU,l=between(.014,.048),w=l*between(.13,.19),n=unit(polar(angle,.51,1));
          const hue=scale([.364,.407,.119],between(.78,1.15)),start=materials.length;
          vertex(add(base,polar(angle-1.57,w,0)),n,scale(hue,.82),MOSS);
          vertex(add(base,polar(angle+1.57,w,0)),n,scale(hue,.82),MOSS);
          vertex(add(base,polar(angle,l*.64,l)),n,hue,MOSS);
          faces[MOSS].push(start,start+1,start+2);
        }
      }
      const corner=shape[(spin+3)%sides];
      for(let line=0;line<2;line++) {
        const start=mix(corner,[0,0],line?.49:.13),end=line ? [start[0]+width*.15,start[1]-depth*.08] : [0,0];
        let prev;
        for(let k=0;k<8;k++) {
          const t=k/7,q=mix(start,end,t);
          const dx=q[0]+.02*Math.sin(15*t+spin)*Math.sin(Math.PI*t),dz=q[1]+.016*Math.sin(19*t)*Math.sin(Math.PI*t);
          const w=.006*(1-t)+.001,row=[];
          for(let lip=0;lip<3;lip++) {
            const color=[[.22,.224,.239],[.243,.251,.254],[.432,.43,.432]][lip];
            row.push(vertex([x+dx+(lip-1)*w,finishY(dx,dz)+.002,z+dz],topNormal,color,STONE));
          }
          if(prev)for(let j=0;j<2;j++)faces[STONE].push(prev[j],row[j],prev[j+1],prev[j+1],row[j],row[j+1]);
          prev=row;
        }
      }
      const lip=shape[(spin+11)%sides],edgeX=x+lip[0]*.73,edgeZ=z+lip[1]*.73;
      const leafAngle=Math.atan2(-lip[1],-lip[0])+.45;
      fallenLeaf(edgeX,edgeZ,leafAngle,.27+.03*spin/sides,.066,
        [.385,.231,.103],(px,pz)=>finishY(px-x,pz-z));
    }
    const steppingStones=[[1.39,.48,.74,.56,.062,-.43],[1.33,1.53,.88,.50,.066,-.18],
      [.98,2.53,.88,.60,.061,-.69],[.55,3.46,.85,.54,.055,-.49]];
    steppingStones.forEach(([x,z,w,d,h,heading])=>slate(x,z,w,d,h,heading,.025));
    function onPath(x,z,padding=0) {
      return steppingStones.some(([cx,cz,w,d,,angle])=>{
        const dx=x-cx,dz=z-cz,c=Math.cos(angle),s=Math.sin(angle);
        return Math.abs(dx*c+dz*s)<w*.52+padding && Math.abs(-dx*s+dz*c)<d*.52+padding;
      });
    }
    function clast(center,size,pigment,material) {
      const rows=compactMesh?3:4,sides=compactMesh?5:7,start=materials.length,phase=random()*TAU,shear=between(-.27,.27);
      for(let row=0;row<=rows;row++) {
        const e=(row/rows-.5)*Math.PI;
        for(let i=0;i<sides;i++) {
          const a=i*TAU/sides+phase,nx=Math.cos(e)*Math.cos(a),ny=Math.sin(e),nz=Math.cos(e)*Math.sin(a);
          const irregular=1+.15*Math.sin(a*3.1+e*2.3+phase)+.09*Math.cos(a*2-e*3.1);
          const p=add(center,[(nx+shear*ny)*size[0]*irregular,ny*size[1]*irregular,nz*size[2]*irregular]);
          const n=unit([nx/size[0],ny/size[1],nz/size[2]]);
          vertex(p,n,scale(pigment,.94+.11*Math.sin(3.5*a+e+phase)),material);
          if(row<rows){
            const j=start+row*sides+i,k=start+row*sides+(i+1)%sides;
            faces[material].push(j,j+sides,k,k,j+sides,k+sides);
          }
        }
      }
    }
    for(let i=0;i<(compactMesh?70:156);i++) {
      const a=random()*TAU, depth=between(.11,.84), size=between(.021,.073)*(i%7===0?1.8:1);
      const p=plotPoint(a,soilLip(depth)-size*.055,-depth), shade=between(.24,.39);
      clast(p,[size*between(.78,1.40),size*between(.63,.97),size],[shade,shade*.91,shade*.77],STONE);
    }
    // Cushions over stones and intermittent moss draping over the cut edge.
    for(let i=0;i<86;i++) {
      const a=random()*TAU,r=i<52?between(.938,1.0):between(.38,.93);
      const p=plotPoint(a,r),size=between(.075,.28);
      if(laneWeight(p[0],p[2])>.25 || onPath(p[0],p[2],size*.56))continue;
      const moss=between(.22,.38);
      p[1]-=size*.12;
      clast(p,[size,size*between(.27,.42),size*.82],[moss*.85,moss,moss*.36],MOSS);
    }
    const boulders=[[-2.24,1.61,.42],[-1.82,1.77,.24],[-3.15,-1.39,.35],
      [2.52,-2.16,.31]];
    boulders.forEach(([x,z,k])=>{
      const y=soilTop(x,z);
      clast([x,y-.02,z],[k,k*.70,k*.87],[.34,.325,.268],STONE);
      clast([x-.05*k,y+k*.39,z-.13*k],[k*.88,k*.33,k*.79],[.299,.352,.125],MOSS);
    });
    // Fine moss stems break the top silhouette, particularly where the
    // green mat curls over the dark cross-section at the forest floor.
    for(let patch=0;patch<(compactMesh?68:160);patch++) {
      const a=random()*TAU, r=patch<100 ? between(.953,1.002) : between(.32,.94);
      const center=plotPoint(a,r), color=mix([.195,.263,.074],[.438,.474,.138],random());
      const length=between(.028,.085), density=6+Math.floor(random()*10);
      for(let tuft=0;tuft<density;tuft++) {
        const spin=random()*TAU, d=between(.009,.109);
        const x=center[0]+Math.cos(spin)*d,z=center[2]+Math.sin(spin)*d;
        if(laneWeight(x,z)>.42 || onPath(x,z,.02))continue;
        const base=[x,soilTop(x,z)+.008,z], l=length*between(.65,1.31);
        const above=add(base,polar(spin,l*.48,l)),w=l*.135;
        const n=unit(polar(spin,.53,1));
        const a0=vertex(add(base,polar(spin-1.57,w,0)),n,scale(color,.74),MOSS);
        const a1=vertex(add(base,polar(spin+1.57,w,0)),n,scale(color,.74),MOSS);
        const a2=vertex(above,n,scale(color,1.13),MOSS);
        faces[MOSS].push(a0,a1,a2);
      }
    }
    for(let i=0;i<(compactMesh?45:91);i++) {
      const a=random()*TAU,p=plotPoint(a,between(.25,.97),.02);
      if(onPath(p[0],p[2],.02))continue;
      const spin=random()*TAU,l=between(.11,.31),w=l*between(.18,.25);
      const pigment=mix([.257,.167,.077],[.468,.308,.116],random());
      fallenLeaf(p[0],p[2],spin,l,w,pigment,soilTop);
    }
    // Ferns are concentrated in the plot's corners, leaving the bark flares
    // and slate path readable. Pinnae shorten toward the curved frond tips.
    function pinna(origin,tangent,side,reach,width,forward,pigment) {
      const heading=unit(add(side,scale(tangent,forward)));
      const widthAxis=unit(sub(tangent,scale(heading,dot(tangent,heading))));
      let normal=unit(cross(heading,widthAxis));
      if(normal[1]<0)normal=scale(normal,-1);
      const rows=[], start=vertex(origin,normal,scale(pigment,.81),MOSS);
      for(const [t,w] of (compactMesh ? [[.31,1],[.67,.64]] : [[.17,.82],[.39,1],[.55,.55],[.64,.65],[.83,.30]])) {
        const center=add(add(origin,scale(heading,t*reach)),scale(normal,Math.sin(t*Math.PI)*.06*reach));
        const half=w*width;
        rows.push([
          vertex(add(center,scale(widthAxis,-half)),normal,scale(pigment,.91),MOSS),
          vertex(add(center,scale(normal,half*.17)),normal,scale(pigment,1.10),MOSS),
          vertex(add(center,scale(widthAxis,half)),normal,pigment,MOSS)]);
      }
      const tip=vertex(add(add(origin,scale(heading,reach)),scale(normal,-.06*reach)),normal,pigment,MOSS);
      const group=faces[MOSS];
      group.push(start,rows[0][0],rows[0][1],start,rows[0][1],rows[0][2]);
      for(let i=1;i<rows.length;i++){
        const a=rows[i-1],b=rows[i];
        group.push(a[0],b[0],a[1],a[1],b[0],b[1],a[1],b[1],a[2],a[2],b[1],b[2]);
      }
      const last=rows[rows.length-1];
      group.push(last[0],tip,last[1],last[1],tip,last[2]);
    }
    const fernBeds=[[-2.48,1.57,.96],[-3.01,1.04,.58],[2.78,-1.85,1.10],[-1.19,-2.75,.86]];
    fernBeds.forEach(([x,z,plantSize])=>{
      const base=[x,soilTop(x,z)+.018,z], angle=random()*TAU;
      for(let f=0;f<8;f++) {
        const heading=angle+f*TAU/8+between(-.19,.19),length=plantSize*between(.66,1.01);
        const path=[base,add(base,polar(heading,length*.14,length*.46)),
          add(base,polar(heading-.09,length*.57,length*.86)),add(base,polar(heading-.06,length,length*.73))];
        tube(path,[.011,.008,.004,.0015],4,6,ROOT);
        const lateral=polar(heading+Math.PI/2,1,0);
        const green=mix([.225,.335,.087],[.463,.549,.157],between(.2,.81));
        for(let j=0;j<15;j++) {
          const t=.105+.058*j, spread=length*.30*Math.sin(Math.PI*t)**.57*(1-.56*t);
          const tangent=unit(sub(at(path,t+.007),at(path,t-.007)));
          for(const side of [-1,1]) {
            const from=at(path,t+(side>0?.009:0)),ell=spread*between(.92,1.06);
            pinna(from,tangent,scale(lateral,side),ell,ell*.18,.26+t*.62,green);
          }
        }
      }
    });
    // Small broadleaf shoots nest between the ferns and larger surface roots.
    const shoots=[[-2.37,.95,.72],[-1.31,-2.41,.94],[2.97,-1.71,.78]];
    shoots.forEach(([x,z,h])=>{
      const base=[x,soilTop(x,z)+.01,z], spin=random()*TAU;
      const crown=add(base,polar(spin,.09,h)),bend=add(base,polar(spin+.3,.035,h*.55));
      tube([base,bend,crown],[.012,.009,.004],5,6,WOOD);
      for(let j=0;j<6;j++) {
        const t=.39+j*.105, length=h*(.46-.017*j), angle=spin+j*2.58;
        blade(at([base,bend,crown],t),angle,between(.16,.68),length,length*.24,.47+j*.039,MOSS);
      }
    });
    for(let i=0;i<(compactMesh?52:135);i++) {
      const p=plotPoint(random()*TAU,between(.26,.96));
      if(laneWeight(p[0],p[2])>.30 || onPath(p[0],p[2],.05))continue;
      const size=between(.065,.19), spin=random()*TAU, leaves=4+Math.floor(random()*3);
      for(let j=0;j<leaves;j++) {
        const ell=size*between(.7,1.15);
        blade(p,spin+j*TAU/leaves,between(.12,.78),ell,ell*.19,between(.20,.64),MOSS);
      }
    }

    // Discontinuous lenses of silt and thin slate chips sit in the exposed
    // soil profile. They follow its undulating edge and taper into the bank.
    state=0xaf27947b;
    for(let i=0;i<48;i++) {
      const start=i<17?between(-.40,.71):between(0,TAU);
      const run=between(.035,.18),deep=i%3===0,depth=deep?between(.44,.72):between(.17,.43);
      const slope=between(-.055,.055),height=between(.006,.030),phase=random()*TAU;
      const pigment=deep ? mix([.253,.214,.162],[.392,.318,.227],random())
        : mix([.238,.181,.132],[.439,.352,.246],random());
      let previous;
      for(let j=0;j<=8;j++) {
        const t=j/8,angle=start+t*run,body=Math.max(.035,Math.sin(Math.PI*t)**.69);
        const d=depth+slope*t+.013*Math.sin(6*t+phase)+.006*Math.sin(14*t+phase);
        const [x0,z0]=perimeter(angle-.002),[x1,z1]=perimeter(angle+.002);
        const normal=unit([z1-z0,.04,x0-x1]),row=[];
        for(let edge=-1;edge<=1;edge++) {
          const fall=d+edge*height*body*(1+.26*Math.sin(12*t+edge+phase));
          const relief=(.003+.008*body*(1-Math.abs(edge)))*body;
          const p=plotPoint(angle,soilLip(fall)+relief,-fall);
          const n=unit(add(normal,[0,-edge*.41,0]));
          row.push(vertex(p,n,scale(pigment,1.03-.18*edge),deep?STONE:EARTH));
        }
        if(previous)for(let k=0;k<2;k++)faces[deep?STONE:EARTH]
          .push(previous[k],row[k],previous[k+1],previous[k+1],row[k],row[k+1]);
        previous=row;
      }
    }

    // Index low wood triangles once. The fused trunk has an irregular fluted
    // surface, so a radius estimate would put pieces of the trace inside it.
    const surfaceCells=new Map(),surfaceFaces=[];
    const cellKey=(x,z)=>128*x+z;
    for(const group of [faces[WOOD],faces[ROOT]]) for(let i=0;i<group.length;i+=3) {
      const a=3*group[i],b=3*group[i+1],c=3*group[i+2];
      if(Math.min(positions[a+1],positions[b+1],positions[c+1])>2.2)continue;
      const x0=Math.floor(Math.min(positions[a],positions[b],positions[c])*3);
      const x1=Math.floor(Math.max(positions[a],positions[b],positions[c])*3);
      const z0=Math.floor(Math.min(positions[a+2],positions[b+2],positions[c+2])*3);
      const z1=Math.floor(Math.max(positions[a+2],positions[b+2],positions[c+2])*3);
      const id=surfaceFaces.length/3;
      surfaceFaces.push(a,b,c);
      for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++) {
        const key=cellKey(x,z);
        if(!surfaceCells.has(key))surfaceCells.set(key,[]);
        surfaceCells.get(key).push(id);
      }
    }
    const checked=new Int32Array(surfaceFaces.length/3);
    let rayNumber=0;
    function surfaceHit(center,direction,reach) {
      const outer=add(center,scale(direction,reach));
      const x0=Math.floor(3*Math.min(center[0],outer[0])),x1=Math.floor(3*Math.max(center[0],outer[0]));
      const z0=Math.floor(3*Math.min(center[2],outer[2])),z1=Math.floor(3*Math.max(center[2],outer[2]));
      const y0=Math.min(center[1],outer[1])-.002,y1=Math.max(center[1],outer[1])+.002;
      let hit=0;
      rayNumber++;
      for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++) {
        const bin=surfaceCells.get(cellKey(x,z));
        if(!bin)continue;
        for(const id of bin) {
          if(checked[id]===rayNumber)continue;
          checked[id]=rayNumber;
          const a=surfaceFaces[id*3],b=surfaceFaces[id*3+1],c=surfaceFaces[id*3+2];
          if(Math.max(positions[a+1],positions[b+1],positions[c+1])<y0 ||
            Math.min(positions[a+1],positions[b+1],positions[c+1])>y1)continue;
          const e1=[positions[b]-positions[a],positions[b+1]-positions[a+1],positions[b+2]-positions[a+2]];
          const e2=[positions[c]-positions[a],positions[c+1]-positions[a+1],positions[c+2]-positions[a+2]];
          const h=cross(direction,e2),det=dot(e1,h);
          if(Math.abs(det)<1e-10)continue;
          const delta=[center[0]-positions[a],center[1]-positions[a+1],center[2]-positions[a+2]];
          const u=dot(delta,h)/det;
          if(u<0 || u>1)continue;
          const q=cross(delta,e1),v=dot(direction,q)/det;
          if(v<0 || u+v>1)continue;
          const d=dot(e2,q)/det;
          if(d>hit && d<=reach)hit=d;
        }
      }
      return add(center,scale(direction,hit+Math.min(.004,.065*reach)));
    }

    function exposedSide(p) {
      const above=p[1]-soilTop(p[0],p[2]);
      // Outward on upright flares, upward over the hummock, outward again
      // on the exposed cut. The two axes vary smoothly around its shoulder.
      const upright=clamp((above-.16)/.62,0,1),bank=clamp((.06-above)/.24,0,1);
      const radial=unit([p[0],0,p[2]]);
      const side=Math.max(upright,bank);
      return unit([radial[0]*side,1-.90*side,radial[2]*side]);
    }
    function ringSurface(section,row,center,direction) {
      const {first,steps,sides,path}=section,t=row/steps;
      const tangent=unit(sub(shapedPoint(at(path,Math.min(1,t+.003))),shapedPoint(at(path,Math.max(0,t-.003)))));
      let across=unit(cross(tangent,direction));
      if(dot(across,across)<.5)across=unit(cross(tangent,[1,0,0]));
      const outward=unit(cross(across,tangent));
      const base=first+row*(sides+1);
      let previous=positions.slice(3*base,3*base+3),height=dot(sub(previous,center),across);
      for(let k=1;k<=sides;k++) {
        const index=3*(base+k),next=positions.slice(index,index+3);
        const h=dot(sub(next,center),across);
        if((h<0)!==(height<0)) {
          const edge=mix(previous,next,height/(height-h));
          if(dot(sub(edge,center),outward)>0)return add(edge,scale(outward,.001));
        }
        height=h;previous=next;
      }
      return previous;
    }

    function makeNetwork() {
      const built=new Map(),paths=[];
      const bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
      let longest=0;
      // All eight collars are primary entries; each subsequent curve knows
      // which of the already-built woody roots it branches from.
      const ordered=[...rootRuns.filter(r=>!r.parent),...rootRuns.filter(r=>r.parent)];
      for(const run of ordered) {
        const samples=[];
        for(const section of run.sections) {
          const from=section.from ?? 0,to=section.to ?? 1;
          const intervals=section.steps ? Math.max(1,Math.round(Math.abs(to-from)*section.steps)) : 50;
          for(let j=0;j<=intervals;j++) {
            const t=from+(to-from)*j/intervals;
            const row=section.steps ? Math.round(t*section.steps) : 0;
            const p=at(section.path,section.steps ? row/section.steps : t),center=shapedPoint(p);
            const direction=exposedSide(p);
            const thickness=run.depth===0 ? .72 : .058+.145*clamp(t/.24,0,1);
            const surface=section.steps ? ringSurface(section,row,center,direction) : surfaceHit(center,direction,thickness);
            samples.push({center,surface,distance:0});
          }
        }
        // Aim for the parent's centerline at the actual fork, then pin the
        // child's surface stroke to the corresponding point on its parent.
        const parent=built.get(run.parent);
        let parentT=0;
        if(parent) {
          const joint=samples[0].center;
          let best=Infinity;
          for(let i=1;i<parent.samples.length;i++) {
            const a=parent.samples[i-1],b=parent.samples[i],edge=sub(b.center,a.center);
            const t=clamp(dot(sub(joint,a.center),edge)/(dot(edge,edge)||1),0,1);
            const gap=sub(joint,mix(a.center,b.center,t)),squared=dot(gap,gap);
            if(squared<best) {
              best=squared;
              parentT=(a.distance+t*(b.distance-a.distance))/parent.length;
            }
          }
          const cursor=clamp(parentT,0,1)*(parent.points.length-1);
          const i=Math.min(parent.points.length-2,Math.floor(cursor));
          samples[0].surface=mix(parent.points[i],parent.points[i+1],cursor-i);
        }
        let length=0;
        for(let i=1;i<samples.length;i++) {
          length+=Math.hypot(...sub(samples[i].surface,samples[i-1].surface));
          samples[i].distance=length;
        }
        const count=Math.max(3,Math.ceil(length/(run.depth===0?.041:.035))),points=[];
        let j=1;
        for(let i=0;i<=count;i++) {
          const distance=length*i/count;
          while(j<samples.length-1 && samples[j].distance<distance)j++;
          const a=samples[j-1],b=samples[j];
          const p=mix(a.surface,b.surface,(distance-a.distance)/(b.distance-a.distance||1));
          points.push(p);
          for(let k=0;k<3;k++){
            bounds.min[k]=Math.min(bounds.min[k],p[k]);bounds.max[k]=Math.max(bounds.max[k],p[k]);
          }
        }
        const start=parent ? parent.start+parentT*parent.length : 0;
        built.set(run,{samples,length,points,start,index:paths.length});
        const end=start+length;
        longest=Math.max(longest,end);
        paths.push({points,start,end,depth:run.depth,kind:run.kind,parent:parent?.index ?? -1,parentT});
      }
      for(const path of paths) {path.start/=longest;path.end/=longest;}
      return {paths,bounds,surfaceRanges:rootSurfaceRanges};
    }
    const rootNetwork=makeNetwork();
    // Vertices are already in shaped world coordinates. In the soil zone
    // the model has a constant horizontal expansion and no vertical warp.
    const smooth = (a,b,x) => { const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };
    rootNetwork.bankWeight = (x,y,z) => {
      if(y>.88 || y<-.88) return 0;
      x/=1.155; z/=1.155;
      const depth=soilTop(x,z)-y;
      const dx=x-.13,dz=z-.16;
      const theta=Math.atan2((-dx*plotSin+dz*plotCos)/plotDepth,(dx*plotCos+dz*plotSin)/plotWidth);
      const edge=perimeter(theta,soilLip(Math.max(0,depth)));
      const outside=Math.hypot(dx,dz)-Math.hypot(edge[0]-.13,edge[1]-.16);
      return (1-smooth(.17,.39,-depth))*(1-smooth(.68,.84,depth))*(1-smooth(.025,.10,outside));
    };
    plantCrops();
    const count=faces.reduce((n,list)=>n+list.length,0);
    const indices=materials.length>65535 ? new Uint32Array(count) : new Uint16Array(count);
    const ranges={}, names=["wood","leaves","soil","moss","roots","stone","fruit"];
    let offset=0;
    faces.forEach((list,id)=>{
      indices.set(list,offset);
      ranges[names[id]]={start:offset,count:list.length};
      offset+=list.length;
    });
    model = {
      positions:new Float32Array(positions), normals:new Float32Array(normals), colors:new Float32Array(colors),
      surfaceUVs:new Float32Array(surfaceUVs),
      indices, materials:new Uint8Array(materials), ranges, bounds:{min:minimum,max:maximum}, leafCount,
      anchors,rootNetwork,leafFrames,focalPodRange
    };
    return model;
  }
  window.SproutlyTreeModel = {create};
})();
