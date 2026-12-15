(() => {
  "use strict";

  const world = document.getElementById("world");
  const valley = document.getElementById("valley");
  const clamp = x => Math.max(0,Math.min(1,x));
  function fade(a,b,x) {
    const t=clamp((x-a)/(b-a));
    return t*t*(3-2*t);
  }

  // Keep the far horizon in the camera's coordinate system. The close views
  // lose the landscape to humid air, then regain it from the opposite bearing.
  function light({detail}) {
    const p = detail.reduced ? (detail.still ?? Math.round(detail.chapter)) : detail.chapter;
    const pose = window.SproutlyTreeCamera.sample(p, innerWidth/innerHeight);
    const x=pose.eye[0]-pose.target[0], y=pose.eye[1]-pose.target[1], z=pose.eye[2]-pose.target[2];
    const heading=Math.atan2(x,z), elevation=y/Math.hypot(x,y,z);
    const soil=fade(1.25,1.78,p)*(1-fade(2.23,2.46,p));
    const record=fade(.57,.9,p)*(1-fade(1.11,1.45,p));
    const survey=fade(2.52,2.66,p)*(1-fade(2.72,2.95,p));
    const text=1-fade(.14,.32,Math.abs(p-Math.round(p)));
    const lens=pose.aperture;
    const pan=.070*Math.sin(heading-.22), lift=-.061*elevation+soil*.04;
    valley.style.transform="translate3d("+(100*pan).toFixed(2)+"%,"+
      (100*lift).toFixed(2)+"%,0) scale("+(1+.105*lens).toFixed(3)+")";
    valley.style.opacity=(clamp(.93-.91*soil-.43*lens-.22*record)*(1-.97*survey)).toFixed(3);
    valley.style.setProperty("--lens-blur",fade(.12,.75,lens).toFixed(3));
    // Translation of the lens separates the near hillside from the horizon.
    const lateral = detail.reduced ? 0 : -2.3 * Math.tanh(pose.eye[0]/9);
    const vertical = detail.reduced ? 0 : 1.05 * Math.tanh((pose.eye[1]-4)/5);
    valley.style.setProperty("--ridge-x", lateral.toFixed(2)+"%");
    valley.style.setProperty("--ridge-y", vertical.toFixed(2)+"%");
    const sunAcross = -.72*Math.cos(heading)-.47*Math.sin(heading);
    world.style.setProperty("--sky-shift",(24*sunAcross).toFixed(2)+"%");
    world.style.setProperty("--near-soil",Math.max(.95*soil+.37*record,survey).toFixed(3));
    world.style.setProperty("--daylight",clamp(1-.72*soil-.43*record-survey).toFixed(3));
    world.style.setProperty("--left-ink",((1-record*.95)*(.19+.81*text)).toFixed(3));
    world.style.setProperty("--mobile-ink",(.29+.71*text).toFixed(3));
    world.style.setProperty("--right-ink",record.toFixed(3));
  }
  window.addEventListener("grove:frame",light);
})();
