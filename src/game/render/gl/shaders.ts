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
uniform float uAlpha;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
void main(){
  // cut-away: fade geometry between camera and the player (dither, so no alpha sorting needed)
  if (uOccOn>0.5 && vMat<3.5 && vPos.y>uTgt.y-0.4){
    vec3 ab=uTgt-uCam; float L=length(ab); vec3 d=ab/L;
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
  vec3 col=vCol;
  float spec=0.0;
  if (vMat==1.0){ // floor: tile seams, grime, wear
    vec2 g=fract(vPos.xz); float seam=smoothstep(0.0,0.032,min(min(g.x,1.0-g.x),min(g.y,1.0-g.y)));
    float n=vn(vPos.xz*3.1)*0.6+vn(vPos.xz*11.0)*0.4;
    col*= (0.85+0.26*n)*(0.74+0.26*seam);
    spec=0.28;
  } else if (vMat==2.0){ // wall: panels, rust streaks, rivets
    float n=vn(vec2(vPos.x+vPos.z,vPos.y)*vec2(1.7,2.3))*0.5+vn(vec2(vPos.x+vPos.z,vPos.y)*5.0)*0.5;
    float band=smoothstep(0.0,0.03,abs(fract(vPos.y*2.2)-0.5)-0.46+0.03);
    float vs=abs(fract((vPos.x+vPos.z)*1.0)-0.5);
    col*=(0.74+0.48*n)*(0.78+0.22*band)*(0.88+0.12*smoothstep(0.0,0.05,0.5-vs));
    float streak=vn(vec2((vPos.x+vPos.z)*7.0,vPos.y*0.8));
    col=mix(col,col*vec3(1.1,0.8,0.65),0.32*smoothstep(0.55,0.9,streak)*(1.0-clamp(vPos.y/1.8,0.0,1.0)));
    spec=0.08;
  } else if (vMat==3.0){ // metal
    float br=vn(vec2(vPos.x*40.0+vPos.z*40.0,vPos.y*3.0));
    col*=0.85+0.25*br; spec=0.72;
  } else if (vMat==5.0){ spec=0.14; }
  else if (vMat==6.0){ spec=0.08; }
  vec3 lit;
  if (vMat==4.0){ lit=col*(1.0+vEm); }
  else {
    float hemi=N.y*0.5+0.5;
    vec3 amb=mix(uAmbDn,uAmbUp,hemi);
    float ndl=max(dot(N,uSunDir),0.0);
    float sh=1.0;
    if (uShadowOn>0.5){
      vec3 lp=vLP.xyz/vLP.w*0.5+0.5;
      if (lp.x>0.0&&lp.x<1.0&&lp.y>0.0&&lp.y<1.0&&lp.z<1.0){
        float bias=max(0.0045*(1.0-ndl),0.0018);
        float acc=0.0;
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          float dd=texture(uShadow,lp.xy+vec2(i,j)*uShadowTexel).r;
          acc+= (lp.z-bias>dd)?0.0:1.0;
        }
        sh=mix(0.28,1.0,acc/9.0);
      }
    }
    vec3 L=amb+uSunCol*ndl*sh;
    vec3 V=normalize(uCam-vPos);
    // point lights
    for(int i=0;i<${NPL};i++){
      if(i>=uNPL)break;
      vec3 d=uPL[i].xyz-vPos; float dist=length(d); float r=uPL[i].w;
      if(dist<r){
        vec3 l=d/dist; float a=1.0-dist/r; a*=a;
        float nd=max(dot(N,l),0.0)*0.85+0.15;
        L+=uPLC[i]*a*nd;
        if(spec>0.0){ vec3 hv=normalize(l+V); L+=uPLC[i]*a*pow(max(dot(N,hv),0.0),24.0)*spec; }
      }
    }
    // flashlight
    if(uFlOn>0.0){
      vec3 d=uFlPos-vPos; float dist=length(d); vec3 l=d/dist;
      float c=dot(-l,uFlDir);
      if(c>uFlCos){
        float cone=smoothstep(uFlCos,mix(uFlCos,1.0,0.45),c);
        float att=clamp(1.0-dist/12.5,0.0,1.0); att*=att;
        float nd=max(dot(N,l),0.0)*0.8+0.2;
        float grain=0.93+0.07*vn(vPos.xz*15.0+uTime*3.0);
        L+=uFlCol*cone*att*nd*uFlOn*grain;
        if(spec>0.0){ vec3 hv=normalize(l+V); L+=uFlCol*cone*att*pow(max(dot(N,hv),0.0),30.0)*spec*uFlOn; }
      }
    }
    // subtle rim highlight on characters & props for clear silhouettes in dim rooms
    float rim=pow(1.0-max(dot(N,V),0.0),3.0);
    if(vMat>=5.0) L+=uAmbUp*rim*0.45;
    lit=col*L+col*vEm;
  }
  // darkness closes in around the player; fog tints the distance
  float pd=length(vPos.xz-uPlayer.xz);
  float sight=smoothstep(uSight*0.55,uSight*1.25,pd);
  float sightK=vMat==4.0 ? 0.45 : 1.0;
  lit=mix(lit,lit*0.14,sight*uFx*sightK);
  float fd=length(vPos-uCam);
  float fog=1.0-exp(-fd*fd*uFogD*uFogD);
  lit=mix(lit,uFog,clamp(fog*(vMat==4.0 ? 0.65 : 1.0),0.0,1.0));
  // crisp filmic curve
  lit=(lit*(2.51*lit+0.03))/(lit*(2.43*lit+0.59)+0.14);
  outC=vec4(pow(clamp(lit,0.0,1.0),vec3(0.4545)),uAlpha);
}`;

export const DEPTH_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aCol;
layout(location=3) in float aEm; layout(location=4) in float aMat;
uniform mat4 uLVP;
void main(){ gl_Position=uLVP*vec4(aPos,1.0); }`;
export const DEPTH_FS = `#version 300 es
precision highp float; out vec4 o; void main(){ o=vec4(1.0); }`;

// additive effects (beams, glows, particles)
export const FX_FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vN; in vec3 vCol; in float vEm; in float vMat; in vec4 vLP;
out vec4 outC;
uniform vec3 uCam; uniform vec3 uFog; uniform float uFogD; uniform float uTime;
void main(){
  float fd=length(vPos-uCam); float fog=1.0-exp(-fd*fd*uFogD*uFogD);
  vec3 c=vCol*vEm*(1.0-clamp(fog,0.0,1.0)*0.85);
  if (vMat>7.5){ float a=pow(clamp(1.0-length(vN.xy),0.0,1.0),1.4); outC=vec4(mix(vec3(1.0),vCol,a),1.0); return; }
  if (vMat>6.5){ float r=length(vN.xy); float a=clamp(1.0-r,0.0,1.0); c*=a*a; }
  outC=vec4(c,1.0);
}`;
