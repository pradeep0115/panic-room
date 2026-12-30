export const NPL = 12;

export const MAIN_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aCol;
layout(location=3) in float aEm; layout(location=4) in float aMat;
uniform mat4 uVP; uniform mat4 uLVP;
out vec3 vPos; out vec3 vN; out vec3 vCol; out float vEm; out float vMat; out vec4 vLP;
void main(){
  vPos=aPos; vN=aNrm; vCol=aCol; vEm=aEm; vMat=aMat;
  vLP=uLVP*vec4(aPos,1.0);
  gl_Position=uVP*vec4(aPos,1.0);
}`;

export const MAIN_FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vN; in vec3 vCol; in float vEm; in float vMat; in vec4 vLP;
out vec4 outC;
uniform vec3 uCam; uniform vec3 uTgt; uniform float uOccR; uniform float uOccOn;
uniform vec3 uAmbUp; uniform vec3 uAmbDn; uniform vec3 uFog; uniform float uFogD;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uShadowOn; uniform sampler2D uShadow; uniform float uShadowTexel;
uniform vec4 uPL[${NPL}]; uniform vec3 uPLC[${NPL}]; uniform int uNPL;
uniform vec3 uFlPos; uniform vec3 uFlDir; uniform vec3 uFlCol; uniform float uFlCos; uniform float uFlOn;
uniform float uTime; uniform vec3 uPlayer; uniform float uSight; uniform float uFx;
uniform float uAlpha; uniform float uHdr;

float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1.0,0.0)),f.x), mix(h21(i+vec2(0.0,1.0)),h21(i+vec2(1.0,1.0)),f.x), f.y);
}
float fbm(vec2 p){
  float v=0.0, a=0.5;
  for(int i=0;i<3;i++){ v+=a*vn(p); p=p*2.07+vec2(13.7,7.3); a*=0.5; }
  return v;
}

// Cook-Torrance GGX specular helper
vec3 pbrLight(vec3 N, vec3 V, vec3 L, vec3 lCol, vec3 albedo, float rough, float metal){
  vec3 H=normalize(L+V);
  float ndl=max(dot(N,L),0.0);
  float ndv=max(dot(N,V),0.001);
  float ndh=max(dot(N,H),0.0);
  float vdh=max(dot(V,H),0.0);
  float a=max(0.04, rough*rough);
  float a2=a*a;
  float denom=ndh*ndh*(a2-1.0)+1.0;
  float D=a2/(3.14159*denom*denom+0.0001);
  vec3 F0=mix(vec3(0.04), albedo, metal);
  vec3 F=F0+(1.0-F0)*pow(1.0-vdh,5.0);
  float k=(rough+1.0)*(rough+1.0)*0.125;
  float G=(ndl/(ndl*(1.0-k)+k+0.0001))*(ndv/(ndv*(1.0-k)+k+0.0001));
  vec3 spec=(D*F*G)/(4.0*ndl*ndv+0.001);
  vec3 kD=(vec3(1.0)-F)*(1.0-metal);
  return (kD*albedo/3.14159 + spec)*lCol*ndl;
}

void main(){
  // Cut-away occlusion fade between camera and player
  if (uOccOn>0.5 && vMat<3.5 && vPos.y>uTgt.y-0.38){
    vec3 ab=uTgt-uCam; float L=length(ab); vec3 d=ab/max(L,0.001);
    float t=dot(vPos-uCam,d);
    if (t>0.5 && t<L-0.15){
      vec3 q=uCam+d*t; float dist=length(vPos-q);
      float r=uOccR*(0.55+0.45*t/L);
      if (dist<r){
        float k=smoothstep(r*0.55,r,dist);
        float dith=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
        if (dith>k) discard;
      }
    }
  }

  vec3 N=normalize(vN);
  vec3 V=normalize(uCam-vPos);
  vec3 col=vCol;
  float rough=0.65;
  float metal=0.05;
  float ao=1.0;
  float em=vEm;
  int matId=int(floor(vMat+0.5));

  // Procedural PBR materials + analytical normal perturbation
  if (matId==1){ // Polished architectural concrete & slate tile floor with beveled grout
    vec2 g=fract(vPos.xz);
    vec2 dg=min(g,1.0-g);
    float edge=min(dg.x,dg.y);
    float seam=smoothstep(0.0,0.026,edge);
    float bev=smoothstep(0.026,0.068,edge);
    float n1=fbm(vPos.xz*2.2);
    float macro=fbm(vPos.xz*0.42+vec2(2.7,5.3));
    float n2=vn(vPos.xz*24.0);
    float wet=smoothstep(0.56,0.84,fbm(vPos.xz*0.65+vec2(4.2,9.1)));
    // Crisp tile edge bevel + subtle fine concrete grit (matching sampling frequency!)
    vec2 bevelSlope=vec2(
      (smoothstep(0.068,0.018,g.x)-smoothstep(0.068,0.018,1.0-g.x)),
      (smoothstep(0.068,0.018,g.y)-smoothstep(0.068,0.018,1.0-g.y))
    )*(1.0-bev)*0.18;
    vec2 micro=vec2(vn(vPos.xz*24.0+vec2(0.12,0.0))-n2, vn(vPos.xz*24.0+vec2(0.0,0.12))-n2)*0.075;
    N=normalize(N+vec3(bevelSlope.x+micro.x, 0.0, bevelSlope.y+micro.y));
    col*=(0.80+0.26*n1)*(0.88+0.24*macro)*(0.95+0.09*n2)*(0.52+0.48*seam);
    col=mix(col, col*0.78, wet*0.36);
    rough=mix(0.46-0.14*n1, 0.14, wet);
    metal=0.07+wet*0.18;
    ao=0.60+0.40*seam;
  } else if (matId==2){ // Architectural paneled concrete/steel bulkhead walls + rivets
    float u=abs(N.x)>0.5 ? vPos.z : vPos.x;
    float v=vPos.y;
    vec2 uv=vec2(u,v);
    float n1=fbm(uv*vec2(2.2,2.8));
    float n2=vn(uv*16.0);
    float hSeam=smoothstep(0.0,0.025,abs(fract(v*1.12)-0.5)-0.465+0.025);
    float vSeam=smoothstep(0.0,0.025,0.5-abs(fract(u)-0.5));
    // Rivets near panel corners
    vec2 ruv=fract(vec2(u*2.0, v*2.24))-0.5;
    float rivet=smoothstep(0.075,0.03,length(ruv-vec2(0.36,0.34)))+smoothstep(0.075,0.03,length(ruv-vec2(-0.36,0.34)));
    float streak=fbm(vec2(u*5.5, v*0.7));
    float baseGrime=smoothstep(0.62,0.0,v);
    float ceilAo=smoothstep(1.38,1.82,v);
    col*=(0.74+0.44*n1)*(0.94+0.10*n2)*(0.74+0.26*hSeam)*(0.82+0.18*vSeam);
    col=mix(col, col*vec3(1.08,0.78,0.62), 0.30*smoothstep(0.52,0.88,streak)*(1.0-clamp(v/1.8,0.0,1.0)));
    col=mix(col, col*0.48, baseGrime*0.52);
    col=mix(col, col*0.64, ceilAo*0.38);
    col=mix(col, col*1.32, clamp(rivet,0.0,1.0)*0.4);
    float bdx=vn(uv*16.0+vec2(0.08,0.0))-n2;
    float bdy=vn(uv*16.0+vec2(0.0,0.08))-n2;
    vec3 T=abs(N.x)>0.5 ? vec3(0.0,0.0,1.0) : vec3(1.0,0.0,0.0);
    N=normalize(N + T*bdx*0.22 + vec3(0.0,1.0,0.0)*bdy*0.22);
    rough=mix(0.62-0.16*n1, 0.28, clamp(rivet,0.0,1.0));
    metal=0.14+clamp(rivet,0.0,1.0)*0.45;
    ao=(0.74+0.26*hSeam)*(1.0-baseGrime*0.28)*(1.0-ceilAo*0.22);
  } else if (matId==3){ // Machined brushed gunmetal / anodized steel
    float u=abs(N.x)>0.5 ? vPos.z : vPos.x;
    float v=vPos.y;
    float brush=vn(vec2(u*26.0, v*5.0));
    float wear=fbm(vec2(u*3.5, v*3.5));
    float seamH=smoothstep(0.0,0.03,abs(fract(v*1.5)-0.5)-0.46+0.03);
    col*=(0.86+0.18*brush)*(0.86+0.14*seamH);
    vec3 T=abs(N.y)>0.5 ? vec3(1.0,0.0,0.0) : vec3(0.0,1.0,0.0);
    N=normalize(N+T*(brush-0.5)*0.055);
    rough=0.28+0.24*wear;
    metal=0.66;
    ao=0.82+0.18*seamH;
  } else if (matId==5){ // Skin with soft warmth
    rough=0.52; metal=0.0;
  } else if (matId==6){ // Tactical cloth weave
    float weave=vn((vPos.xz+vPos.xy)*44.0);
    col*=0.90+0.16*weave;
    rough=0.78; metal=0.05;
  } else if (matId==9){ // Timber wood crates with plank seams & grain
    float u=abs(N.y)>0.5 ? vPos.x : (abs(N.x)>0.5 ? vPos.z : vPos.x);
    float v=abs(N.y)>0.5 ? vPos.z : vPos.y;
    float grain=sin((u*22.0 + fbm(vec2(u*4.0,v*2.0))*5.5)*3.14159)*0.5+0.5;
    float plank=smoothstep(0.0,0.04,abs(fract(v*4.0)-0.5)-0.45+0.04);
    col*=(0.76+0.36*grain)*(0.58+0.42*plank);
    float b=vn(vec2(u*20.0, v*4.0))-0.5;
    N=normalize(N+vec3(b*0.14, (1.0-plank)*0.20, b*0.14));
    rough=0.68-0.12*grain;
    metal=0.02;
    ao=0.68+0.32*plank;
  } else if (matId==10){ // Subtle dark glossy wet water/oil puddle with micro-ripples (grounded, never flat cyan sticker!)
    vec2 rp=fract(vPos.xz*0.85)-0.5;
    float distR=length(rp);
    float wave=sin(distR*28.0 - uTime*3.8)*exp(-distR*4.2);
    float wA=vn(vPos.xz*8.5 + vec2(uTime*0.28, -uTime*0.20));
    float wB=vn(vPos.xz*8.5 + vec2(0.10+uTime*0.28, -uTime*0.20));
    float wC=vn(vPos.xz*8.5 + vec2(uTime*0.28, 0.10-uTime*0.20));
    N=normalize(vec3(rp.x*wave*0.18 + (wB-wA)*0.22, 1.0, rp.y*wave*0.18 + (wC-wA)*0.22));
    rough=0.09;
    metal=0.18;
    float glint=smoothstep(0.62, 0.96, 0.5+0.5*wave);
    col=col*(0.32+0.24*wA) + vec3(0.015,0.025,0.032)*glint;
  } else if (matId==12){ // Razor-sharp diagonal industrial hazard stripes
    float u=abs(N.y)>0.5 ? (vPos.x+vPos.z) : (vPos.x+vPos.z+vPos.y);
    float stripe=step(0.5, fract(u*3.2));
    col=mix(vec3(0.07,0.08,0.10), col, stripe);
    rough=mix(0.46, 0.34, stripe);
    metal=0.24;
  } else if (matId==14){ // Organic dappled pine foliage & mossy bark with subtle midnight wind shimmer
    float leaf=fbm(vPos.xz*6.5 + vec2(vPos.y*3.2, sin(uTime*1.4 + vPos.x)*0.12));
    float fine=vn(vPos.xz*26.0 + vPos.y*14.0);
    col*=mix(0.56, 1.24, leaf)*(0.86+0.26*fine);
    N=normalize(N+vec3((fine-0.5)*0.28, (leaf-0.5)*0.18, (vn(vPos.xz*22.0)-0.5)*0.28));
    rough=0.84;
    metal=0.0;
    ao=0.66+0.34*leaf;
  } else if (matId==15){ // Glossy clinical ceramic / linoleum tiles with hairline cracks & wet specular reflections
    vec2 g=fract(vPos.xz*2.0);
    vec2 dg=min(g, 1.0-g);
    float seam=smoothstep(0.0, 0.032, min(dg.x, dg.y));
    float stain=fbm(vPos.xz*1.4+vec2(3.1, 7.7));
    float crack=smoothstep(0.025, 0.0, abs(fbm(vPos.xz*5.2)-0.5));
    float gloss=smoothstep(0.42, 0.82, fbm(vPos.xz*0.95));
    col*=(0.76+0.24*seam)*(0.86+0.20*stain)*(1.0-crack*0.32);
    N=normalize(N+vec3((vn(vPos.xz*18.0)-0.5)*0.05, 0.0, (vn(vPos.xz*18.0+3.3)-0.5)*0.05));
    rough=mix(0.24, 0.09, gloss)+crack*0.35;
    metal=0.08+gloss*0.14;
    ao=0.72+0.28*seam;
  }

  vec3 lit;
  if (matId==4){ // Pure HDR emissive glow
    lit=col*(1.05+em*1.65);
  } else if (matId==11){ // High-contrast swirling dimensional energy portal (Exit / Cryo Core)
    float u=abs(N.x)>0.5 ? fract(vPos.z) : fract(vPos.x);
    float v=clamp(vPos.y/1.6, 0.0, 1.0);
    vec2 p2=vec2(u-0.5, v-0.5);
    float r=length(p2);
    float ang=atan(p2.y, p2.x);
    float s1=pow(0.5+0.5*sin(ang*3.0 + r*15.0 - uTime*4.2), 2.2);
    float s2=pow(0.5+0.5*sin(-ang*2.0 + r*9.0 + uTime*2.8), 2.5);
    float rim=smoothstep(0.28, 0.50, r);
    float center=smoothstep(0.24, 0.0, r);
    float scan=0.90+0.10*sin(v*64.0 - uTime*8.0);
    float energy=(0.24 + 0.95*s1 + 0.55*s2 + 0.65*rim + 0.75*center)*scan;
    vec3 deepCol=col*vec3(0.22, 0.52, 0.68);
    vec3 hotCol=mix(col, vec3(1.0), 0.35);
    lit=mix(deepCol, hotCol, clamp(s1*0.65+center*0.7+rim*0.45, 0.0, 1.0))*energy*(0.65+em*0.85);
  } else {
    // Ambient hemisphere + subtle AO
    float hemi=N.y*0.5+0.5;
    vec3 amb=mix(uAmbDn, uAmbUp, hemi)*ao;
    // Soft shadow map with slope-scaled bias
    float ndl=max(dot(N,uSunDir),0.0);
    float sh=1.0;
    if (uShadowOn>0.5){
      vec3 lp=vLP.xyz/vLP.w*0.5+0.5;
      if (lp.x>0.0&&lp.x<1.0&&lp.y>0.0&&lp.y<1.0&&lp.z<1.0){
        float bias=max(0.0042*(1.0-ndl), 0.0016);
        float acc=0.0;
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          float dd=texture(uShadow, lp.xy+vec2(i,j)*uShadowTexel).r;
          acc+=(lp.z-bias>dd)?0.0:1.0;
        }
        sh=mix(0.24, 1.0, acc/9.0);
      }
    }
    vec3 Lsum=col*amb*(1.0-metal*0.45);
    // Directional light
    Lsum+=pbrLight(N, V, uSunDir, uSunCol*sh*2.4, col, rough, metal);
    // Environment Fresnel sheen + procedural overhead ceiling reflection on puddles & wet surfaces
    float fres=pow(1.0-max(dot(N,V),0.0), 4.0);
    vec3 R=reflect(-V, N);
    vec3 envRefl=mix(uAmbDn, uAmbUp*1.5, clamp(R.y*0.5+0.5, 0.0, 1.0));
    if (matId==10){
      // Grounded wet-floor specular bounce (attenuated by ambient light so dark rooms stay dark & moody!)
      vec2 ceilHit=vPos.xz + R.xz*(2.4/max(R.y, 0.18));
      float strip=smoothstep(0.84, 0.98, abs(sin(ceilHit.x*1.1))*abs(cos(ceilHit.y*0.9)));
      vec3 dampRefl = uAmbDn*0.28 + uAmbUp*(0.48 + 0.55*strip);
      Lsum += dampRefl*(0.14 + 0.42*fres);
    } else {
      Lsum+=envRefl*fres*mix(0.05, 0.65, (1.0-rough)*0.7+metal*0.3)*ao;
    }

    // Point lights (PBR diffuse + GGX specular)
    for(int i=0;i<${NPL};i++){
      if(i>=uNPL)break;
      vec3 d=uPL[i].xyz-vPos; float dist=length(d); float r=uPL[i].w;
      if(dist<r){
        vec3 l=d/max(dist,0.001);
        float a=1.0-dist/r; a*=a;
        Lsum+=pbrLight(N, V, l, uPLC[i]*a*2.8, col, rough, metal);
        Lsum+=col*uPLC[i]*a*0.14; // soft fill bounce
      }
    }

    // Tactical volumetric flashlight with soft outer spill & crisp hot core
    if(uFlOn>0.0){
      vec3 d=uFlPos-vPos; float dist=length(d); vec3 l=d/max(dist,0.001);
      float c=dot(-l,uFlDir);
      if(c>uFlCos-0.12){
        float outer=smoothstep(uFlCos-0.12, mix(uFlCos,1.0,0.28), c);
        float inner=smoothstep(mix(uFlCos,1.0,0.35), mix(uFlCos,1.0,0.82), c);
        float cone=outer*0.65+inner*0.75;
        float att=clamp(1.0-dist/13.5, 0.0, 1.0); att*=att;
        float grain=0.94+0.06*vn(vPos.xz*16.0+uTime*2.5);
        Lsum+=pbrLight(N, V, l, uFlCol*cone*att*uFlOn*grain*3.2, col, rough, metal);
        Lsum+=col*uFlCol*cone*att*uFlOn*0.16;
      }
    }

    // Subsurface/rim accent on characters for dramatic hero lighting
    if(matId==5) Lsum+=vec3(0.28,0.12,0.08)*fres*0.45;
    if(matId>=5 && matId<=6) Lsum+=uAmbUp*fres*0.5;

    lit=Lsum + col*em*1.4;
  }

  // Sight falloff in darkness + exponential depth & ground mist fog
  float pd=length(vPos.xz-uPlayer.xz);
  float sight=smoothstep(uSight*0.52, uSight*1.22, pd);
  float sightK=(matId==4 || matId==11) ? 0.35 : 1.0;
  lit=mix(lit, lit*0.12, sight*uFx*sightK);

  float fd=length(vPos-uCam);
  float heightMist=smoothstep(1.3, -0.3, vPos.y)*0.22;
  float fog=1.0-exp(-fd*fd*uFogD*uFogD*(1.0+heightMist));
  lit=mix(lit, uFog, clamp(fog*((matId==4 || matId==11) ? 0.55 : 1.0), 0.0, 1.0));

  if (uHdr>0.5){
    outC=vec4(max(lit, vec3(0.0)), uAlpha);
  } else {
    vec3 tm=(lit*(2.51*lit+0.03))/(lit*(2.43*lit+0.59)+0.14);
    outC=vec4(pow(clamp(tm,0.0,1.0), vec3(0.4545)), uAlpha);
  }
}`;

export const DEPTH_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aCol;
layout(location=3) in float aEm; layout(location=4) in float aMat;
uniform mat4 uLVP;
void main(){ gl_Position=uLVP*vec4(aPos,1.0); }`;

export const DEPTH_FS = `#version 300 es
precision highp float; out vec4 o; void main(){ o=vec4(1.0); }`;

// Additive effects: beams, volumetric cones, glowing particles, contact shadows
export const FX_FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vN; in vec3 vCol; in float vEm; in float vMat; in vec4 vLP;
out vec4 outC;
uniform vec3 uCam; uniform vec3 uFog; uniform float uFogD; uniform float uTime;
void main(){
  float fd=length(vPos-uCam); float fog=1.0-exp(-fd*fd*uFogD*uFogD);
  vec3 c=vCol*vEm*(1.0-clamp(fog,0.0,1.0)*0.8);
  if (vMat>12.5){ // Volumetric light shaft / flashlight beam cone with silky Fresnel edge falloff
    vec3 V=normalize(uCam-vPos);
    vec3 N=normalize(vN);
    float fres=pow(abs(dot(N, V)), 2.45);
    float dust=0.82+0.18*sin(vPos.x*4.5+vPos.y*2.8+uTime*1.1)*cos(vPos.z*4.5-uTime*0.8);
    outC=vec4(max(c*fres*dust, vec3(0.0)), 1.0);
    return;
  }
  if (vMat>7.5 && vMat<8.5){ // Contact shadow (multiplied into scene)
    float a=pow(clamp(1.0-length(vN.xy),0.0,1.0), 1.5);
    outC=vec4(mix(vec3(1.0), vCol, a), 1.0);
    return;
  }
  if (vMat>6.5 && vMat<7.5){ // Soft radial billboard glow / dust mote
    float r=length(vN.xy);
    float a=clamp(1.0-r, 0.0, 1.0);
    c*=a*a;
  }
  outC=vec4(max(c, vec3(0.0)), 1.0);
}`;

// ---- Fullscreen Post-Processing Shaders (HDR Bloom + ACES + Grading + Chromatic Aberration + Film Grain)
export const POST_VS = `#version 300 es
precision highp float;
out vec2 vUV;
void main(){
  vec2 p=vec2((gl_VertexID==1)?3.0:-1.0, (gl_VertexID==2)?3.0:-1.0);
  vUV=p*0.5+0.5;
  gl_Position=vec4(p, 0.0, 1.0);
}`;

export const BLOOM_PRE_FS = `#version 300 es
precision highp float;
in vec2 vUV; out vec4 outC;
uniform sampler2D uTex; uniform float uThresh;
void main(){
  vec3 c=texture(uTex, vUV).rgb;
  float br=max(c.r, max(c.g, c.b));
  float soft=clamp((br-uThresh+0.35)/0.7, 0.0, 1.0);
  float w=max(br-uThresh, 0.0) + soft*soft*0.18;
  outC=vec4(c*(w/max(br,0.001)), 1.0);
}`;

export const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUV; out vec4 outC;
uniform sampler2D uTex; uniform vec2 uDir;
void main(){
  vec3 s=texture(uTex, vUV).rgb*0.227027;
  s+=texture(uTex, vUV+uDir*1.384615).rgb*0.316216;
  s+=texture(uTex, vUV-uDir*1.384615).rgb*0.316216;
  s+=texture(uTex, vUV+uDir*3.230769).rgb*0.070270;
  s+=texture(uTex, vUV-uDir*3.230769).rgb*0.070270;
  outC=vec4(s, 1.0);
}`;

export const POST_FS = `#version 300 es
precision highp float;
in vec2 vUV; out vec4 outC;
uniform sampler2D uScene; uniform sampler2D uBloom;
uniform float uBloomI; uniform float uChroma; uniform float uGrain; uniform float uTime;
uniform float uTension; uniform float uGlitch;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }

void main(){
  vec2 uv=vUV;
  // Subtle horizontal scanline jitter during control-reversal glitch
  if (uGlitch>0.01){
    float band=step(0.86, hash(vec2(floor(uv.y*28.0), floor(uTime*16.0))));
    uv.x+=(hash(vec2(floor(uv.y*40.0), floor(uTime*22.0)))-0.5)*0.025*band*uGlitch;
  }
  // Radial chromatic aberration (subtle normally, intensifies in high tension / glitch)
  vec2 d=uv-0.5;
  float r2=dot(d,d);
  float ca=uChroma*(0.25+r2*2.6);
  vec3 scene;
  if (ca>0.0002){
    scene.r=texture(uScene, clamp(uv+d*ca, 0.001, 0.999)).r;
    scene.g=texture(uScene, clamp(uv, 0.001, 0.999)).g;
    scene.b=texture(uScene, clamp(uv-d*ca, 0.001, 0.999)).b;
  } else {
    scene=texture(uScene, uv).rgb;
  }

  vec3 bloom=texture(uBloom, uv).rgb*uBloomI;
  vec3 hdr=scene+bloom;

  // Exposure & ACES Filmic tonemapping
  hdr*=1.06;
  vec3 col=(hdr*(2.51*hdr+0.03))/(hdr*(2.43*hdr+0.59)+0.14);
  col=clamp(col, 0.0, 1.0);

  // Subtle cinema color grading: cool teal shadows, crisp neutral-warm highlights, gentle S-curve
  float luma=dot(col, vec3(0.2126, 0.7152, 0.0722));
  vec3 shadowTint=vec3(0.92, 0.99, 1.05);
  vec3 hiTint=vec3(1.03, 1.01, 0.97);
  col*=mix(shadowTint, hiTint, smoothstep(0.15, 0.8, luma));
  col=mix(col, col*col*(3.0-2.0*col), 0.14);

  // Gamma encode
  col=pow(clamp(col, 0.0, 1.0), vec3(0.4545));

  // Subtle optical vignette
  float vig=1.0-r2*(0.38+uTension*0.08);
  col*=clamp(vig, 0.35, 1.0);

  // Delicate cinema film grain (eliminates dark corridor banding)
  if (uGrain>0.001){
    float g=(hash(uv*vec2(1280.0,720.0)+fract(uTime*13.7)*100.0)-0.5)*uGrain;
    col=clamp(col+g, 0.0, 1.0);
  }
  outC=vec4(col, 1.0);
}`;
