const precision = `#version 300 es
precision highp float;`;
export const screenVertex = `${precision}
out vec2 uv;
void main() {
  uv = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;
const colors = `
uniform float uDay, uCloud, uTime, uSunHeight, uSunAngle, uHeading, uFlash, uInside;
uniform vec2 uView;
uniform float uRoll, uTilt;
vec3 horizonTint() {
  float twilight = exp(-5.8 * abs(uSunHeight - .036));
  vec3 dusk = vec3(.97,.56,.37);
  vec3 clear = mix(vec3(.056,.103,.205), vec3(.67,.82,.90), uDay);
  return mix(mix(clear, dusk, twilight*.62), vec3(.44,.55,.65), uCloud*.72);
}
vec3 overhead() {
  vec3 clear = mix(vec3(.013,.027,.076), vec3(.22,.52,.78), uDay);
  return mix(clear, vec3(.24,.33,.44), uCloud*.76);
}
float hash(vec2 p) {
  p = fract(p * vec2(.1031,.11369));
  p += dot(p,p.yx+19.19);
  return fract((p.x+p.y)*p.x);
}
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
}
`;
export const skyFragment = `${precision}
in vec2 uv;
out vec4 outColor;
uniform float uRain, uSnow, uThunder, uAurora;
${colors}
float clouds(vec2 p) {
  return noise(p)*.58+noise(p*2.04+vec2(1.41,2.7))*.28+noise(p*4.11)*.14;
}
void main() {
  vec2 tilted = uv - .5;
  tilted.x *= uView.x/uView.y;
  float up = tilted.y*cos(uRoll)-tilted.x*sin(uRoll);
  // The ocean fills the lower part of the screen, including at different aspect ratios.
  float skyElevation=up-tan(uTilt)*1.039;
  float band = smoothstep(0.0,.45,skyElevation);
  vec3 sky = mix(horizonTint(),overhead(),pow(band,.72));
  float s = sin(uSunAngle);
  float sunY = tan(uTilt)*1.039 + uSunHeight*.35;
  vec2 lightPos = vec2(s*.84,sunY);
  vec2 p = tilted-lightPos;
  float distanceToSun=length(p);
  float sunVisible=smoothstep(-.12,.05,uSunHeight);
  float glow=exp(-4.0*distanceToSun)*sunVisible;
  float orb=(1.0-smoothstep(.046,.050,distanceToSun))*sunVisible;
  vec3 sunColor=mix(vec3(1.0,.63,.29),vec3(1.0,.92,.68),smoothstep(.0,.72,uSunHeight));
  sky = mix(sky,sunColor,glow*.34+orb*.65);

  vec2 moonPos=vec2(-s*.89,tan(uTilt)*1.039-uSunHeight*.32);
  float moon=length(tilted-moonPos);
  float lunar=1.0-smoothstep(-.20,-.028,uSunHeight);
  sky += vec3(.49,.64,.87)*lunar*(exp(-13.0*moon)*.13+(1.0-smoothstep(.032,.035,moon))*.57);
  vec2 starGrid=vec2(tilted.x+uHeading*.38,tilted.y)*108.0;
  vec2 starCell=floor(starGrid);
  vec2 starCenter=vec2(hash(starCell),hash(starCell+31.7))*.66+.17;
  float star=1.0-smoothstep(.017,.137,length(fract(starGrid)-starCenter));
  sky += vec3(.49,.61,.84)*star*step(.927,hash(starCell+2.0))*(1.0-smoothstep(.05,.45,uDay))*(1.0-uCloud*.84)*smoothstep(-.17,.10,up);
  if(uAurora>.01){
    float x=tilted.x+uHeading*.30;
    float top=.19+.057*sin(x*5.0+.17*uTime)+.041*cos(12.0*x);
    float rays=.27+.73*pow(.5+.5*sin(130.0*x+2.3*sin(x*14.0)),3.0);
    float curtain=smoothstep(top-.17,top-.055,up)*(1.0-smoothstep(top-.025,top+.032,up));
    float fold=.53+.47*cos(11.0*x+.11*uTime);
    sky += mix(vec3(.34,.19,.63),vec3(.11,.68,.46),fold)*curtain*rays*uAurora*.48;
  }

  vec2 q=vec2(tilted.x*4.3 + uHeading*.72 + uTime*.017,up*9.4);
  float layer=clouds(q+vec2(0,2.51));
  float stack=clouds(q*.78+vec2(8.6,uRain*.013));
  float cloudBand=smoothstep(-.035,.147,skyElevation);
  float cloudsAlpha=smoothstep(.53-uCloud*.15,.74-uCloud*.11,layer)*cloudBand;
  float bottomShade=clouds(q+vec2(.018,-.09));
  vec3 silver = mix(vec3(.081,.134,.237), vec3(.87,.909,.923), uDay);
  vec3 cold = mix(vec3(.044,.078,.138), vec3(.36,.46,.58), uDay);
  vec3 cloudColor=mix(cold,silver,clamp((layer-bottomShade)*6.5+.57,0.0,1.0));
  cloudColor=mix(cloudColor,vec3(.31,.38,.50),uThunder*.0036);
  cloudColor=mix(cloudColor,vec3(.80,.86,.92)*mix(.28,1.0,uDay),uSnow*.00285);
  float stormBank = smoothstep(.53,.75,stack)*uCloud*.76*cloudBand;
  sky=mix(sky,mix(cold,silver,.29),stormBank);
  sky=mix(sky,cloudColor,cloudsAlpha*mix(.46,.72,uDay));
  sky += vec3(.22,.28,.43)*uFlash*.22;
  outColor=vec4(sky*(1.0-uInside*.32),1.0);
}`;
export const projection = `
uniform vec3 uCamera;
uniform float uFocal;
float depthOf(vec3 p) {
  return (uCamera.z-p.z)*cos(uTilt)-(p.y-uCamera.y)*sin(uTilt);
}
vec4 project(vec3 p) {
  float y=p.y-uCamera.y, z=uCamera.z-p.z;
  float depth=depthOf(p);
  float up=y*cos(uTilt)+z*sin(uTilt);
  float x=p.x-uCamera.x;
  vec2 rotated=vec2(x*cos(uRoll)-up*sin(uRoll),up*cos(uRoll)+x*sin(uRoll));
  return vec4(rotated * (2.0*uFocal/uView), depth*1.002-11.0, depth);
}
`;
export const waves = `
uniform vec4 uWaves[6];
vec3 heightSlope(vec2 xz) {
  vec3 value=vec3(0.0);
  for (int i=0;i<6;i++) {
    vec4 w=uWaves[i];
    float phase=dot(xz,w.xy)+w.z;
    value.x+=sin(phase)*w.w;
    value.yz+=cos(phase)*w.w*w.xy;
  }
  return value;
}
`;
export const seaVertex = `${precision}
layout(location=0) in vec2 grid;
out vec3 place;
out vec2 slope;
out vec2 reflectedEdge;
uniform vec2 uView;
uniform float uRoll,uTilt,uFront;
${projection}
${waves}
void main(){
  float depth = uFront > .5 ? 14.0+grid.y*(uCamera.z-18.0-14.0) :
      14.0-4930.0*grid.y*grid.y;
  float span = max(340.0, (uCamera.z-depth) * uView.x/(2.0*uFocal)+145.0);
  float x = uCamera.x+grid.x*span;
  vec3 height = heightSlope(vec2(x,depth));
  place=vec3(x,height.x,depth);
  slope=height.yz;
  reflectedEdge=vec2(0.0);
  if(uFront>.5) {
    vec4 waterline=project(vec3(x,heightSlope(vec2(x,14.0)).x,14.0));
    reflectedEdge=(waterline.xy/waterline.w+1.0)*.5;
  }
  gl_Position=project(place);
}`;
export const seaFragment = `${precision}
in vec3 place;
in vec2 slope;
in vec2 reflectedEdge;
out vec4 outColor;
uniform vec3 uCamera;
uniform vec2 uWind;
uniform mat2 uBasis;
uniform vec2 uOrigin;
uniform float uEnergy;
uniform vec4 uWaterLamps[3];
uniform sampler2D uArt;
uniform vec2 uBufferSize;
uniform float uFront;
${colors}
void main() {
  vec2 world=uBasis*place.xz+uOrigin;
  vec2 dr=world*.062-uTime*uWind*.10;
  float a=dr.x*.86+dr.y*.37+sin(dr.y*.48+uTime*.68)*.94-uTime*1.52;
  float b=dr.x*1.31-dr.y*.93+sin(dr.x*.55-uTime*.71)*.62+uTime*1.22;
  float c=dr.x*2.26+dr.y*2.71-uTime*2.39;
  float dist=length(uCamera-place);
  float rippleFade=1.0-smoothstep(440.0,2950.0,dist);
  vec2 rippleWorld=vec2(cos(a)*.075+cos(b)*.049+cos(c)*.021,
                         cos(a)*.038-cos(b)*.048+cos(c)*.025);
  vec2 ripple=transpose(uBasis)*rippleWorld*rippleFade*(.55+.58*uEnergy);
  vec3 N=normalize(vec3(-slope.x-ripple.x,1.0,-slope.y-ripple.y));
  vec3 V=normalize(uCamera-place);
  vec3 reflected=reflect(-V,N);
  float horizon=max(0.0,reflected.y);
  vec3 sky=mix(horizonTint(),overhead(),smoothstep(0.0,.52,horizon));
  float reflectedCloud=noise(reflected.xz*4.7+vec2(uHeading*.75,uTime*.017));
  sky=mix(sky,vec3(.71,.78,.84)*mix(.20,1.0,uDay),smoothstep(.30,.85,reflectedCloud)*.25);
  float halfWave=clamp(.5 + place.y/(52.0+uEnergy*57.0),0.0,1.0);
  vec3 deep=mix(vec3(.012,.034,.074),vec3(.020,.202,.292),uDay);
  vec3 crest=mix(vec3(.017,.062,.100),vec3(.029,.405,.451),uDay);
  float fineRipples=sin(c+.9*sin(a*1.17))*sin(a*1.59 + .6*sin(b));
  float scattered=(.34+halfWave*.66)*(.84+.18*sin(a+b*.43)*rippleFade);
  float streak = pow(max(0.0,.5+.5*sin(a*1.87+.56*sin(b*1.29))),4.0)*rippleFade;
  vec3 sea=mix(deep,crest,scattered*.76);
  sea *= .87+.17*clamp(N.y*.74+N.z*.50,0.0,1.0);
  float fresnel=.035+.67*pow(1.0-max(0.0,dot(N,V)),4.05);
  vec3 sun=normalize(vec3(sin(uSunAngle)*.70,max(.035,uSunHeight),-.56));
  vec3 moon=normalize(vec3(-sin(uSunAngle)*.62,max(.1,-uSunHeight),-.68));
  float glint=pow(max(0.0,dot(reflected,sun)),105.0);
  float spread=pow(max(0.0,dot(reflected,sun)),12.0);
  vec3 golden=mix(vec3(1.0,.59,.21),vec3(.98,.87,.61),smoothstep(.03,.86,uSunHeight));
  vec3 tint=mix(sea,sky,fresnel);
  float skySheen = pow(clamp(dot(N,normalize(vec3(.085,.93,.31))),0.0,1.0),19.0);
  tint += vec3(.053,.112,.133) * skySheen * streak * mix(.36,1.0,uDay);
  tint += vec3(.016,.037,.052) * fineRipples * rippleFade * mix(.31,1.0,uDay);
  tint+=golden*(glint*.57+spread*.075)*smoothstep(-.015,.16,uSunHeight)*(1.0-uCloud*.74);
  tint+=vec3(.30,.52,.80)*pow(max(0.0,dot(reflected,moon)),39.0)*.30*(1.0-uDay);

  float crestFoam=smoothstep(.58,1.02,place.y/max(.8,46.0*uEnergy)) * smoothstep(.16,.83,uEnergy);
  float rough=smoothstep(.44,.72,noise(world*.082+vec2(sin(a),cos(b))*.75));
  float foam=crestFoam*rough*rippleFade*.50;
  tint=mix(tint,mix(vec3(.21,.34,.47),vec3(.79,.91,.93),uDay),foam);
  for(int i=0;i<3;i++) {
    vec4 lamp=uWaterLamps[i];
    vec2 delta=(place.xz-lamp.xy)/vec2(21.0,112.0);
    float light=exp(-dot(delta,delta))*lamp.w;
    tint+=vec3(1.0,.59,.25)*light*(.11+.25*pow(max(0.0,dot(reflected,normalize(vec3(-delta.x,.74,.51)))),12.0));
  }
  if(uFront>.5 && place.z<226.0) {
    vec2 perspective=gl_FragCoord.xy/uBufferSize;
    vec2 mirrored=vec2(reflectedEdge.x+ripple.x*.106,1.0-2.0*reflectedEdge.y+perspective.y+ripple.y*.092);
    if(all(greaterThan(mirrored,vec2(.001))) && all(lessThan(mirrored,vec2(.999)))) {
      vec4 boat=texture(uArt,mirrored);
      float shaft=exp(-(place.z-14.0)/95.0)*(1.0-smoothstep(142.0,224.0,place.z));
      float hullShadow=boat.a*shaft*(.12+.19*fresnel);
      vec3 warped=mix(boat.rgb*vec3(.39,.54,.63),boat.rgb*vec3(.67,.77,.87),uDay);
      tint=mix(tint,warped,hullShadow);
    }
  }
  float fog=smoothstep(540.0,3810.0,dist);
  tint=mix(tint,horizonTint(),fog);
  tint+=vec3(.09,.12,.20)*uFlash*.27;
  outColor=vec4(tint*(1.0-uInside*.31),1.0);
}`;
export const spriteFragment = `${precision}
in vec2 uv;
out vec4 outColor;
uniform sampler2D uArt;
uniform vec4 uLamps[3];
uniform vec4 uRails[2];
uniform vec2 uView;
uniform float uDay,uCloud,uFlash,uSunHeight,uInside;
float cross2(vec2 a,vec2 b) {return a.x*b.y-a.y*b.x;}
float shadow(vec2 from,vec2 target,vec4 rail) {
  vec2 beam=target-from, along=rail.zw-rail.xy;
  float den=cross2(beam,along);
  if(abs(den)<.001) return 1.0;
  float t=cross2(rail.xy-from,along)/den;
  float u=cross2(rail.xy-from,beam)/den;
  float blurred=smoothstep(-.075,.075,u)*(1.0-smoothstep(.935,1.07,u));
  return 1.0-.52*blurred*smoothstep(.035,.19,t)*(1.0-smoothstep(.94,1.08,t));
}
void main(){
  vec2 texel=vec2(uv.x,1.0-uv.y);
  vec4 base=texture(uArt,texel);
  if(base.a < .003) discard;
  vec2 p=texel*uView;
  float dawn=exp(-8.0*abs(uSunHeight-.071));
  vec3 ambient=mix(vec3(.18,.25,.40),vec3(.98,.99,1.01),uDay);
  ambient=mix(ambient,vec3(1.07,.81,.60),dawn*.31);
  ambient*=1.0-uCloud*.15;
  ambient=mix(ambient,ambient*.58 + vec3(.045,.037,.028),uInside);
  vec3 lampColor=vec3(1.00,.59,.26);
  vec3 light=ambient+vec3(.32,.41,.60)*uFlash*.64;
  for(int i=0;i<3;i++){
    vec4 l=uLamps[i];
    vec2 delta=p-l.xy;
    float distance=length(delta);
    vec2 axis=vec2(sin(l.z),cos(l.z));
    float onAxis=dot(delta/max(distance,1.0),axis);
    float cone=smoothstep(.41,.81,onAxis);
    float shadowed=shadow(l.xy,p,uRails[0])*shadow(l.xy,p,uRails[1]);
    float directional=exp(-distance/94.0)*cone*shadowed;
    float bounce=exp(-dot(delta/vec2(76.0,65.0),delta/vec2(76.0,65.0)));
    light+=lampColor*l.w*(1.04*directional+.44*bounce);
  }
  vec3 tinted=pow(max(vec3(.001),pow(base.rgb,vec3(2.2))*light),vec3(1.0/2.2));
  outColor=vec4(tinted*base.a,base.a);
}`;
export const foamVertex = `${precision}
layout(location=0)in vec3 point;
layout(location=1)in vec3 detail;
out vec3 mask;
uniform vec2 uView;
uniform float uTilt,uRoll;
${projection}
void main(){
  mask=detail;
  gl_Position=project(point);
}`;
export const foamFragment = `${precision}
in vec3 mask;
out vec4 outColor;
uniform float uDay;
void main(){
  vec2 t=mask.xy;
  float ends=sin(clamp(t.x,0.0,1.0)*3.14159);
  float streak=exp(-pow((t.y-.50)*3.2,2.0))*ends;
  float textureBits=.76+.24*sin(163.0*t.x+cos(t.y*17.0)*1.5)*sin(36.0*t.y);
  float opacity=mask.z*streak*textureBits;
  vec3 color=mix(vec3(.35,.49,.62),vec3(.87,.96,1.0),uDay);
  outColor=vec4(color*opacity,opacity);
}`;
