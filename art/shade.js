// Light and surfaces: the painted detail layers, the one shader every solid thing uses, sun shadows, water, ground, particles, and the final picture (glow, depth blur, colour).
(() => {
const T = THREE, { LAY, noise, fbm, h2, clamp, lerp, rnd } = ART, N = 256;
// ---------- detail layers: red = tone, green = height, blue = gloss, alpha = shape ----------
function paintLayers() {
  const L = 12, d = new Uint8Array(N * N * 4 * L), wrapN = (x, y, f, s) => { const X = x / N * f, Y = y / N * f, w = (i, j) => h2((i % f + f) % f, (j % f + f) % f, s), i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(w(i, j), w(i + 1, j), a), lerp(w(i, j + 1), w(i + 1, j + 1), a), b); };
  const cloud = (x, y, f, s, n = 4) => { let v = 0, a = .5, t = 0; for (let i = 0; i < n; i++) { v += wrapN(x, y, f, s + i) * a; t += a; a *= .55; f *= 2; } return v / t; }, layer = (l, fn) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const [r, g = r, b = .5, a = 1] = fn(x, y), o = ((l * N + y) * N + x) * 4; d[o] = clamp(r) * 255; d[o + 1] = clamp(g) * 255; d[o + 2] = clamp(b) * 255; d[o + 3] = clamp(a) * 255; } };
  layer(LAY.plain, (x, y) => { const c = cloud(x, y, 8, 1); return [.42 + c * .16, c, .5]; });
  layer(LAY.wood, (x, y) => { const g = wrapN(x * .12, y, 64, 3) * .5 + cloud(x * .25, y, 16, 5) * .5, k = Math.pow(Math.abs(Math.sin(y * .1 + cloud(x, y, 4, 9) * 9)), 6); return [.3 + g * .4 - k * .06, g - k * .2, .4 + g * .3]; });
  layer(LAY.cloth, (x, y) => { const w = (Math.sin(x * Math.PI / 4) * .5 + .5) * ((x + y) >> 3 & 1 ? .6 : 1), q = Math.sin((x + y) * Math.PI / 4) * .5 + .5, c = cloud(x, y, 6, 21); return [.37 + q * .1 + c * .18, q * .6 + c * .4, .4]; });
  layer(LAY.metal, (x, y) => { const c = cloud(x, y, 6, 31), s = wrapN(x, y * .1, 128, 37), ch = Math.pow(cloud(x, y, 20, 41), 3); return [.36 + c * .24 + (s > .86 ? .1 : 0) - (ch > .26 ? .16 : 0), c, .35 + c * .4 - (ch > .26 ? .3 : 0)]; });
  layer(LAY.stone, (x, y) => { const c = cloud(x, y, 8, 51, 5), p = Math.pow(cloud(x, y, 24, 57), 2); return [.3 + c * .36 - p * .12, c - p * .5, .4]; });
  layer(LAY.burlap, (x, y) => { const a = Math.sin(x * Math.PI / 4), b = Math.sin(y * Math.PI / 4), c = cloud(x, y, 8, 61); return [.36 + a * b * .08 + c * .22, a * b * .4 + .5, .4]; });
  layer(LAY.slate, (x, y) => { const r = y >> 5, o = (r & 1) * 16, cx = (x + o) >> 5 & 7, fx = (x + o & 31) / 31, fy = (y & 31) / 31, v = h2(cx, r, 71), c = cloud(x, y, 16, 73), e = Math.min(fx, 1 - fx) < .06 || fy < .12 ? .4 : 1; return [(.36 + v * .22 + c * .1) * (.55 + .45 * e), (.3 + fy * .6) * e, .3 + v * .5]; });
  layer(LAY.brick, (x, y) => { const r = y >> 4, o = (r & 1) * 16, cx = (x + o) >> 5 & 7, fx = x + o & 31, fy = y & 15, m = fx < 2 || fy < 2, c = cloud(x, y, 16, 83); return m ? [.62 + c * .1, .2, .2] : [.36 + h2(cx, r, 81) * .24 + c * .1, .7 + c * .3, .4]; });
  layer(LAY.fur, (x, y) => { const c = cloud(x, y * .4, 24, 91), b = cloud(x, y, 4, 95); return [.36 + c * .18 + b * .12, c, .4 + c * .3]; });
  layer(LAY.dirt, (x, y) => { const c = cloud(x, y, 10, 101, 5), p = wrapN(x, y, 40, 107); return [.3 + c * .34 + (p > .8 ? .1 : 0), c + (p > .8 ? .3 : 0), .3]; });
  const leafy = (l, n, shape) => { const A = new Float32Array(N * N), R = new Float32Array(N * N).fill(.45), r = rnd(l + 5); for (let i = 0; i < n; i++) shape(r, i / n, (px, py, a, tone) => { const x = Math.round(px), y = Math.round(py); if (x < 0 || y < 0 || x >= N || y >= N) return; const o = y * N + x; if (a > .02) { A[o] = Math.max(A[o], a); R[o] = lerp(R[o], tone, a); } }); layer(l, (x, y) => [R[y * N + x], R[y * N + x], .5, A[y * N + x]]); };
  leafy(LAY.leaf, 64, (r, k, put) => { const q = Math.sqrt(r()) * 100 * (.45 + .55 * k + .1), a = r() * 6.28, cx = N / 2 + Math.cos(a) * q, cy = N / 2 + Math.sin(a) * q * .92, b = a + (r() - .5) * 1.6, L = 19 + r() * 9, W = L * .5, t = .3 + r() * .36; for (let y = -L; y <= L; y++) for (let x = -L; x <= L; x++) { const u = (x * Math.cos(b) + y * Math.sin(b)) / L, v = (-x * Math.sin(b) + y * Math.cos(b)) / W, w = 1 - Math.pow(Math.abs(u), 1.6) - Math.abs(v); put(cx + x, cy + y, clamp(w * 9), t + (Math.abs(v) < .08 ? .12 : 0) + (v > 0 ? .05 : -.03)); } });
  leafy(LAY.grass, 26, (r, k, put) => { const x0 = 40 + r() * 176, h = 90 + r() * 150, b = (x0 - 128) * .5 + (r() - .5) * 70, w = 5 + r() * 4, t = .3 + r() * .3; for (let i = 0; i <= h; i += .5) { const u = i / h, x = x0 + b * u * u, y = i, W = w * (1 - u * u); for (let j = -W; j <= W; j += .5) put(x + j, y, clamp((W - Math.abs(j)) * .8 + .3), t + u * .22); } });
  const t = new T.DataArrayTexture(d, N, N, L); t.format = T.RGBAFormat; t.type = T.UnsignedByteType; t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
// ---------- smoke and fire: four puffs. rg = which way the surface faces, blue = inner detail, alpha = how thick ----------
function paintPuffs() {
  const S = 128, d = new Uint8Array(S * S * 4 * 4); for (let l = 0; l < 4; l++) { const H = new Float32Array(S * S), r = rnd(l * 9 + 3), B = []; for (let i = 0; i < 15; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * .5; B.push([Math.cos(a) * q, Math.sin(a) * q, .24 + r() * .26]); } for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let u = x / S * 2 - 1, v = y / S * 2 - 1; const wx = fbm(u * 3 + 9, v * 3 + l * 5, 3) - .5, wy = fbm(u * 3 + 40, v * 3 + l * 5, 7) - .5; u += wx * .4; v += wy * .4; let h = 0; for (const b of B) { const q = 1 - ((u - b[0]) ** 2 + (v - b[1]) ** 2) / (b[2] * b[2]); if (q > 0) h = Math.max(h, Math.sqrt(q) * b[2] * 1.7 + .12) ; } H[y * S + x] = h + fbm(u * 5, v * 5, l) * .16 * (h > 0 ? 1 : 0); }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const g = (i, j) => H[Math.max(0, Math.min(S - 1, y + j)) * S + Math.max(0, Math.min(S - 1, x + i))], nx = (g(-2, 0) - g(2, 0)) * 5, ny = (g(0, -2) - g(0, 2)) * 5, n = Math.hypot(nx, ny, 1), o = (l * S * S + y * S + x) * 4, e = 1 - Math.max(0, Math.hypot(x / S * 2 - 1, y / S * 2 - 1) - .7) / .3; d[o] = (nx / n * .5 + .5) * 255; d[o + 1] = (ny / n * .5 + .5) * 255; d[o + 2] = fbm(x / S * 7 + l * 3, y / S * 7, 77) * 255; d[o + 3] = clamp(Math.pow(Math.min(1, H[y * S + x] * 1.25), 1.5) * clamp(e) ** 1.4) * 255; } }
  const t = new T.DataArrayTexture(d, S, S, 4); t.format = T.RGBAFormat; t.type = T.UnsignedByteType; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
// ---------- things every shader knows ----------
const U = { uVP: { value: new T.Matrix4() }, uSVP: { value: new T.Matrix4() }, uCam: { value: new T.Vector3() }, uSun: { value: new T.Vector3(-.5, .7, -.4) }, uSunC: { value: new T.Vector3(3, 2.6, 2) }, uSky: { value: new T.Vector3() }, uGnd: { value: new T.Vector3() }, uHaze: { value: new T.Vector4() }, uHazeD: { value: new T.Vector2(900, 2600) }, uTime: { value: 0 }, uWind: { value: new T.Vector2(1, .25) }, uWet: { value: 0 }, uLP: { value: Array.from({ length: 10 }, () => new T.Vector4(0, -999, 0, 1)) }, uLC: { value: Array.from({ length: 10 }, () => new T.Vector3()) }, uDet: { value: null }, uPuff: { value: null }, uSh: { value: null }, uShPx: { value: 1 / 2048 }, uBones: { value: null }, uNight: { value: 0 }, uBump: { value: 1 }, uCloud: { value: .3 },
  uGlow: { value: null }, uGlowB: { value: new T.Vector4() }, uBeam: { value: new T.Vector4() } }; // night: a map of lamplight on the ground, where it lies, and the lighthouse beam (x, z, angle, reach)
const noGlow = new T.DataTexture(new Uint8Array(1), 1, 1, T.RedFormat); noGlow.needsUpdate = true; U.uGlow.value = noGlow;
const HEAD = `precision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DArray;precision highp sampler2DShadow;
uniform mat4 uVP,uSVP;uniform vec3 uCam,uSun,uSunC,uSky,uGnd;uniform vec4 uHaze;uniform vec2 uHazeD,uWind;uniform float uTime,uWet,uShPx,uNight,uBump,uCloud;uniform vec4 uLP[10];uniform vec3 uLC[10];`;
const VNOISE = `float hh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){return vn(p)*.5+vn(p*2.03+7.)*.27+vn(p*4.1+3.)*.15+vn(p*8.3)*.08;}`;
const LAMPS = `uniform sampler2D uGlow;uniform vec4 uGlowB,uBeam;vec3 lamps(vec3 P,vec3 N,float wrap){vec3 c=vec3(0);if(uGlowB.z>0.){float g=texture(uGlow,(P.xz-uGlowB.xy)/uGlowB.zw).r;c+=vec3(3.1,1.95,.92)*g*g*(.62+.38*N.y)*exp(-max(P.y,0.)*.012);}if(uBeam.w>0.){vec2 b=P.xz-uBeam.xy;float r=length(b),q=dot(b,vec2(cos(uBeam.z),sin(uBeam.z)))/max(r,1.);c+=vec3(3.3,2.95,2.1)*smoothstep(.945,.972,q)*smoothstep(uBeam.w,uBeam.w*.86,r)*(.55+.45*N.y);}for(int i=0;i<10;i++){vec3 d=uLP[i].xyz-P;float r=uLP[i].w,q=dot(d,d);if(q>r*r*9.)continue;float k=r*r/(q+r*r*.12)*max(0.,1.-q/(r*r*9.));c+=uLC[i]*k*.12*clamp((dot(N,d)/sqrt(q+1.)+wrap)/(1.+wrap),0.,1.);}return c/(1.+max(c.r,max(c.g,c.b))*.16);}`;
const LIGHT = VNOISE + `uniform sampler2DShadow uSh;
float shadowAt(vec3 P,vec3 N){vec4 s=uSVP*vec4(P+N*1.1,1.);vec3 q=s.xyz*.5+.5;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.||q.z>1.)return 1.;q.z-=.0012;float r=0.;float a=hh(gl_FragCoord.xy)*6.28;vec2 d=vec2(cos(a),sin(a))*uShPx*1.6,e=vec2(-d.y,d.x);
r+=texture(uSh,vec3(q.xy+d,q.z));r+=texture(uSh,vec3(q.xy-d,q.z));r+=texture(uSh,vec3(q.xy+e,q.z));r+=texture(uSh,vec3(q.xy-e,q.z));r+=texture(uSh,q);return r*.2;}
float clouds(vec3 P){if(uCloud<.01)return 1.;return 1.-uCloud*smoothstep(.45,.72,fb((P.xz-P.y*uSun.xz/max(uSun.y,.2))*.0032-vec2(uTime*.018,uTime*.007)));}
${LAMPS}
vec3 surface(vec3 P,vec3 N,vec3 alb,float ao,float gl,float me,float wrap,float sh){vec3 V=normalize(uCam-P);float nl=dot(N,uSun),d=clamp((nl+wrap)/(1.+wrap),0.,1.);float cl=clouds(P);sh*=cl;
vec3 sun=uSunC*d*sh*mix(1.,ao,.45),amb=mix(uGnd,uSky,N.y*.5+.5)*ao;vec3 lp=lamps(P,N,.3)*mix(1.,ao,.6);vec3 df=alb*(1.-me*.8);vec3 c=df*(sun+amb+lp);
vec3 H=normalize(uSun+V);float e=exp2(gl*8.+1.),s=pow(max(dot(N,H),0.),e)*(e+6.)*.035;vec3 F=mix(vec3(.045),alb*1.5,me);float fr=pow(1.-max(dot(N,V),0.),4.);
c+=F*s*uSunC*sh*step(0.,nl)*(.25+gl)*2.;vec3 R=reflect(-V,N);vec3 env=mix(uGnd*.9,uSky*1.5,smoothstep(-.35,.5,R.y))+uSunC*.12*pow(max(dot(R,uSun),0.),6.)*cl;c+=env*(F+(1.-F)*fr*.8*gl)*mix(.12,1.,gl)*ao;c+=lp*F*2.;
c+=uSky*fr*.35*ao*(N.y*.4+.6)*alb;return c;}
vec3 haze(vec3 c,vec3 P){c=clamp(c,0.,40.);float d=distance(uCam,P);float k=uHaze.w*smoothstep(uHazeD.x,uHazeD.y,d);return mix(c,uHaze.rgb,k);}`;
const LIN = `vec3 lin(vec3 c){return c*c*(c*.305306+.682171)+c*.012522;}`;
// ---------- the one material of all solid things ----------
const VSOLID = d => `${d}\n${HEAD}
in vec3 position;in vec4 aN,aC,aM,aB;in vec2 aU;out vec3 vP,vN,vC;out vec4 vM;out vec2 vU;out float vA;flat out vec4 vI;
#ifdef BONES
in vec4 iA;uniform sampler2D uBones;mat4x3 bone(int i){int k=i*3;ivec2 p=ivec2(k&255,k>>8);vec4 a=texelFetch(uBones,p,0),b=texelFetch(uBones,ivec2((k+1)&255,(k+1)>>8),0),c=texelFetch(uBones,ivec2((k+2)&255,(k+2)>>8),0);return mat4x3(a.xyz,b.xyz,c.xyz,vec3(a.w,b.w,c.w));}
#endif
#ifdef INST
in vec4 iP;in vec4 iQ;
#endif
${LIN}void main(){vec3 p,n;vI=vec4(0);vec3 col=aC.rgb;
#ifdef BONES
int o=int(iA.x);mat4x3 A=bone(o+int(aB.x)),B=bone(o+int(aB.y));float w=aB.z/255.;p=A*vec4(position,1)*w+B*vec4(position,1)*(1.-w);n=A*vec4(aN.xyz,0)*w+B*vec4(aN.xyz,0)*(1.-w);vI=iA;
#elif defined(INST)
float c=cos(iQ.x),s=sin(iQ.x);vec3 q=position*vec3(iP.w,iP.w*iQ.y,iP.w);p=vec3(q.x*c-q.z*s,q.y,q.x*s+q.z*c)+iP.xyz;n=vec3(aN.x*c-aN.z*s,aN.y,aN.x*s+aN.z*c);col*=iQ.w>1.5?vec3(1):mix(vec3(1),vec3(1.22,.92,.66),iQ.w);col*=.8+iQ.z*.4;
#else
p=position;n=aN.xyz;
#endif
float fl=aB.w/255.;if(fl>0.){float g=sin(uTime*1.3+p.x*.021+p.z*.017)*.6+.4,t=uTime*3.6+p.x*.05+p.z*.043+position.y*.06;float a=fl*(1.4+g*2.2)*length(uWind);p.xz+=normalize(uWind)*a*(1.+.8*sin(t))+vec2(-uWind.y,uWind.x)*a*.5*sin(t*1.37+2.);p.y+=fl*sin(t*1.9)*.7;}
vP=p;vN=n;vC=lin(col);vA=aC.a;vM=aM;vU=aU;
#ifdef SHADOW
gl_Position=uSVP*vec4(p,1);
#else
gl_Position=uVP*vec4(p,1);
#endif
}`;
const FSOLID = d => `${d}\n${HEAD}${LIGHT}
in vec3 vP,vN,vC;in vec4 vM;in vec2 vU;in float vA;flat in vec4 vI;out vec4 o;uniform sampler2DArray uDet;uniform float uGhost;
const float SC[12]=float[12](.05,.06,.12,.05,.045,.1,.055,.045,1.,1.,.09,.03);
void main(){int L=int(vM.x+.5);float sc=SC[L];vec4 t=texture(uDet,vec3(vU*sc,vM.x));float al=1.;
#ifdef LEAF
al=clamp((t.a-.42)/max(fwidth(t.a),.001)+.5,0.,1.);if(al<.08)discard;
#endif
if(vI.w>0.&&hh(floor(gl_FragCoord.xy))<vI.w)discard;
vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;
#ifndef LEAF
if(uBump>0.){vec2 dx=dFdx(vU*sc),dy=dFdy(vU*sc);float h=t.g,hx=texture(uDet,vec3(vU*sc+dx,vM.x)).g-h,hy=texture(uDet,vec3(vU*sc+dy,vM.x)).g-h;vec3 px=dFdx(vP),py=dFdy(vP),r1=cross(py,N),r2=cross(N,px);float det=dot(px,r1);vec3 g=sign(det)*(hx*r1+hy*r2);N=normalize(abs(det)*N-g*.55*uBump);}
#endif
float gl=clamp(vM.y/255.*(.6+t.b*.8),0.,1.),me=vM.z/255.,em=vM.w/255.;vec3 a=vC*(.32+t.r*1.36);
float w=uWet*(.45+.55*max(N.y,0.));a*=1.-.35*w*(1.-me);gl=mix(gl,max(gl,.62),w*.8);
a=mix(a,vec3(.018,.015,.014)*(.5+t.r),vI.z*.93);gl*=1.-vI.z*.6;
#ifdef LEAF
vec3 G=N;N=normalize(vN);float sh=shadowAt(vP,N*2.);vec3 c=surface(vP,N,a,vA,.12,0.,.55,mix(.35,1.,sh));c+=a*uSunC*sh*.22*pow(clamp(dot(normalize(uCam-vP),-uSun)*.5+.6,0.,1.),2.)*clouds(vP);
#else
float sh=shadowAt(vP,normalize(vN));vec3 c=surface(vP,N,a,vA,gl,me,L==2||L==5||L==10?.28:.08,sh);
#endif

#ifdef BONES
float who=floor(fract(vI.x)*8.+.5);{vec3 V=normalize(uCam-vP);float rim=pow(1.-max(dot(N,V),0.),3.),live=1.-vI.z,on=step(.5,who);vec3 key=uSunC*.10+uSky*.34+vec3(.10,.11,.15)*uNight;c+=a*key*vA*live*(1.+on*.75);c+=(uSunC*.10+uSky*.12+vec3(.05,.045,.03))*rim*max(N.y*.6+.5,0.)*vA*live*(.35+a*2.)*(1.+on*1.2);}
#endif
c+=vC*em*em*mix(.6,9.,uNight);c+=vec3(1.,.8,.55)*vI.y*.2;
c=haze(c,vP);
#ifdef BONES
if(who>.5)al=2.;// a quiet edge is drawn round everything marked here
#endif
o=vec4(c,al);}`;
const FSHADOW = d => `${d}\n${HEAD}uniform sampler2DArray uDet;in vec4 vM;in vec2 vU;flat in vec4 vI;in vec3 vP,vN,vC;in float vA;out vec4 o;void main(){
#ifdef LEAF
if(texture(uDet,vec3(vU,vM.x)).a<.45)discard;
#endif
o=vec4(1);}`;
const made = {}; ART.noGlow = noGlow;
function solid(kind, leaf) { // kind: BONES (moving things), INST (trees, grass), FIXED
  const k = kind + (leaf ? 'L' : ''); if (made[k]) return made[k]; const def = `#define ${kind} 1${leaf ? '\n#define LEAF 1' : ''}`, own = { uGhost: { value: 0 } };
  const m = new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: VSOLID(def), fragmentShader: FSOLID(def), uniforms: { ...U, ...own }, side: leaf ? T.DoubleSide : T.FrontSide }); m.alphaToCoverage = !!leaf;
  const s = new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: VSOLID(def + '\n#define SHADOW 1'), fragmentShader: FSHADOW(def), uniforms: { ...U, ...own }, side: T.DoubleSide }); m.userData.shared = s.userData.shared = true; return made[k] = { m, s };
}
// ---------- the final picture ----------
const VFULL = `precision highp float;in vec3 position;out vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,0,1);}`;
const full = (fs, un) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: VFULL, fragmentShader: 'precision highp float;precision highp sampler2D;in vec2 vU;out vec4 o;' + fs, uniforms: un, depthTest: false, depthWrite: false });
const min_ = Math.min;
class Picture {
  constructor(gl) { this.gl = gl; const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.mesh = new T.Mesh(g); this.mesh.frustumCulled = false; this.scene = new T.Scene(); this.scene.add(this.mesh); this.cam = new T.PerspectiveCamera(); const v = x => ({ value: x });
    this.down = full(`uniform sampler2D a;uniform vec2 px;void main(){vec3 c=texture(a,vU).rgb*4.;c+=texture(a,vU+px*vec2(1,1)).rgb;c+=texture(a,vU+px*vec2(-1,1)).rgb;c+=texture(a,vU+px*vec2(1,-1)).rgb;c+=texture(a,vU-px).rgb;o=vec4(min(c*.125,vec3(24)),1);}`, { a: v(null), px: v(new T.Vector2()) });
    this.up = full(`uniform sampler2D a;uniform vec2 px;uniform float k;void main(){vec3 c=vec3(0);c+=texture(a,vU+px*vec2(2,0)).rgb+texture(a,vU-px*vec2(2,0)).rgb+texture(a,vU+px*vec2(0,2)).rgb+texture(a,vU-px*vec2(0,2)).rgb;c+=2.*(texture(a,vU+px).rgb+texture(a,vU-px).rgb+texture(a,vU+px*vec2(1,-1)).rgb+texture(a,vU+px*vec2(-1,1)).rgb);o=vec4(c/12.*k,1);}`, { a: v(null), px: v(new T.Vector2()), k: v(1) }); this.up.blending = T.CustomBlending; this.up.blendSrc = T.OneFactor; this.up.blendDst = T.OneFactor;
    const look = lite => full(`${lite ? '\n#define LITE 1\n' : ''}uniform sampler2D a,b,s;uniform vec2 px;uniform float glow,blur,expo,time,sat,warm,cool,red,gray,edge;uniform vec2 focus;
vec3 aces(vec3 x){const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=A*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(B*x,0.,1.);}
float h(vec2 p){return fract(sin(dot(p,vec2(12.99,78.23)))*43758.5);}
float who(vec2 d){return clamp(texture(a,vU+d*px*edge).a-1.,0.,1.);}
void main(){vec4 c0=texture(a,vU);vec3 c=c0.rgb;
#ifndef LITE
vec3 n=texture(a,vU+vec2(px.x,0)).rgb+texture(a,vU-vec2(px.x,0)).rgb+texture(a,vU+vec2(0,px.y)).rgb+texture(a,vU-vec2(0,px.y)).rgb;c=max(vec3(0),c+(c-n*.25)*.35*step(dot(c,vec3(1)),6.));
#endif
#ifndef LITE
if(blur>0.){float q=abs(vU.y-focus.x)/focus.y;float k=blur*smoothstep(1.,2.1,q);c=mix(c,texture(s,vU).rgb,k);}
#endif
c+=texture(b,vU).rgb*glow;c*=expo;vec2 e=vU-.5;c*=1.-dot(e,e)*.75;c=aces(c);c=pow(c,vec3(1./2.2));
float l=dot(c,vec3(.3,.6,.1));c=mix(vec3(l),c,sat);c+=vec3(-.012,.004,.022)*cool*(1.-smoothstep(0.,.5,l))+vec3(.03,.012,-.022)*warm*smoothstep(.35,.9,l);c=mix(c,c*c*(3.-2.*c),.28);
#ifdef LITE
{float m=clamp(c0.a-1.,0.,1.),h1=max(max(who(vec2(1.4,.4)),who(vec2(-1.4,-.4))),max(who(vec2(-.4,1.4)),who(vec2(.4,-1.4))));c=mix(c,c*vec3(.30,.27,.30),max(0.,h1-m)*.8);}
#else
if(edge>0.){float m=clamp(c0.a-1.,0.,1.),h1=max(max(who(vec2(1.2,0)),who(vec2(-1.2,0))),max(who(vec2(0,1.2)),who(vec2(0,-1.2)))),h2=max(max(who(vec2(1.7,1.7)),who(vec2(-1.7,1.7))),max(who(vec2(1.7,-1.7)),who(vec2(-1.7,-1.7))));float out1=max(0.,max(h1,h2*.6)-m),in1=max(0.,m-min(who(vec2(-1.1,1.1)),who(vec2(0,1.4))));c=mix(c,c*vec3(.30,.27,.30),out1*.8);c=mix(c,vec3(1.,.95,.82),in1*.30);}
#endif
c=mix(c,vec3(.62,.1,.06)*(l+.25),red*smoothstep(.25,.75,length(e)));c+=(h(vU*917.+fract(time))-.5)*.018;o=vec4(c,1);}`, { a: v(null), b: v(null), s: v(null), px: v(new T.Vector2()), glow: v(.06), blur: v(1), expo: v(1), time: v(0), sat: v(1.08), warm: v(1), cool: v(1), red: v(0), gray: v(0), edge: v(1), focus: v(new T.Vector2(.47, .3)) }); this.rich = look(false); this.lean = null; this.look = look; this.last = this.rich;
    this.rts = []; }
  // The blurred copies take half the memory of the usual float picture. The main one needs its alpha: that is where figures are marked for their edge.
  size(w, h, msaa, post) { if (this.main && w === this.w && h === this.h && msaa === this.msaa && post === this.post) return; this.w = w; this.h = h; this.post = post; this.msaa = msaa; this.drop(); const lean = 1 ? { format: 1022, internalFormat: 'R11F_G11F_B10F' } : { format: T.RGBAFormat }, o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, ...lean }; if (!this.gl.extensions.has('EXT_color_buffer_float')) { o.format = T.RGBAFormat; delete o.internalFormat; } this.main = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, samples: w * h > 2.6e6 ? min_(msaa, 2) : msaa, depthBuffer: true }); this.few = null; this.chain = []; let a = w, b = h; for (let i = 0; i < (post ? 6 : 4); i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.chain.push(new T.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })); } this.soft = post ? new T.WebGLRenderTarget(w >> 1, h >> 1, { ...o, depthBuffer: false }) : this.chain[0]; this.rts = [this.main, ...(post ? [this.soft] : []), ...this.chain]; }
  drop() { for (const r of this.rts) r.dispose(); this.rts = []; }
  free() { this.drop(); this.main = null; this.mesh.geometry.dispose(); for (const m of [this.down, this.up, this.rich, this.lean]) if (m) m.dispose(); }
  pass(mat, to, clear = true) { this.mesh.material = mat; this.gl.setRenderTarget(to); this.gl.autoClear = clear; this.gl.render(this.scene, this.cam); }
  finish(look) { this.last = look.lite ? this.lean || (this.lean = this.look(true)) : this.rich; this.gl.setClearColor(0, 0); const d = this.down.uniforms, u = this.up.uniforms, f = this.last.uniforms, C = look.lite ? this.few || (this.few = this.chain.slice(1, 3)) : this.chain; let src = this.main;
    for (const c of C) { d.a.value = src.texture; d.px.value.set(.75 / c.width * .5 * 2, .75 / c.height); this.pass(this.down, c); src = c; }
    if (this.post && look.blur > .01) { u.a.value = C[1].texture; u.px.value.set(1 / C[1].width, 1 / C[1].height); u.k.value = 1; this.pass(this.up, this.soft, true); }
    for (let i = C.length - 2; i >= 0; i--) { u.a.value = C[i + 1].texture; u.px.value.set(.8 / C[i + 1].width, .8 / C[i + 1].height); u.k.value = .82; this.pass(this.up, C[i], false); }
    f.a.value = this.main.texture; f.b.value = C[0].texture; f.s.value = this.soft.texture; f.px.value.set(1 / this.w, 1 / this.h); f.blur.value = this.post ? look.blur : 0; f.glow.value = look.glow; f.expo.value = look.expo; f.sat.value = look.sat; f.warm.value = look.warm; f.cool.value = look.cool; f.red.value = look.red || 0; f.time.value = look.time; f.edge.value = look.edge == null ? 1 : look.edge; f.focus.value.set(look.fy == null ? .47 : look.fy, look.fw || .3); this.pass(this.last, null); this.gl.autoClear = false; }
}
Object.assign(ART, { U, HEAD, LIGHT, LAMPS, LIN, VNOISE, solid, Picture, full, paintLayers, paintPuffs });
})();
