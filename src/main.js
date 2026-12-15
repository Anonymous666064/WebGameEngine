// Three.js Engine Testbench
// Systems: terrain chunks, sky/day-night, water shader, instanced grass, trees/rocks,
// particle fire/smoke/sparks, explosions, weather, verlet cloth, rigid bodies, adaptive quality.
import * as THREE from 'three';
window.__ok=true;
// Build form inputs at runtime (some page hosts strip static <input> tags)
document.querySelectorAll('span.in').forEach(sp=>{const i=document.createElement('input');i.type=sp.dataset.type;i.id=sp.dataset.id;
for(const k of ['min','max','step'])if(sp.dataset[k]!==undefined)i[k]=sp.dataset[k];if(sp.dataset.value!==undefined)i.value=sp.dataset.value;
if(sp.dataset.checked)i.checked=true;sp.replaceWith(i);});
const _ui=document.getElementById('ui');if(innerWidth<700)_ui.classList.add('hide');document.getElementById('toggle').onclick=()=>_ui.classList.toggle('hide');
const $=id=>document.getElementById(id);
// ---------- renderer ----------
const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'low-power'});
document.body.appendChild(renderer.domElement);
renderer.shadowMap.type=THREE.PCFShadowMap;
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(65,1,0.1,1000);
camera.position.set(0,6,20);
let quality=1,renderScale=1;
const Q=[{pr:0.6,grass:6000,shadow:512,part:150},{pr:0.85,grass:16000,shadow:1024,part:300},{pr:1.25,grass:36000,shadow:2048,part:600}];
function resize(){const pr=Math.min(devicePixelRatio,Q[quality].pr)*renderScale;renderer.setPixelRatio(pr);renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}
addEventListener('resize',resize);
// ---------- noise / terrain ----------
function hash(x,y){const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s);}
function vnoise(x,y){const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
const a=hash(xi,yi),b=hash(xi+1,yi),c=hash(xi,yi+1),d=hash(xi+1,yi+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
function height(x,z){let h=0,a=1,f=0.008;for(let i=0;i<4;i++){h+=vnoise(x*f,z*f)*a;a*=0.5;f*=2.1;}
h=(h-0.9)*28;const d=Math.hypot(x,z);h*=Math.min(1,d/60);return h;}
// procedural texture
function makeTex(fn,size=128){const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d');const im=g.createImageData(size,size);
for(let y=0;y<size;y++)for(let x=0;x<size;x++){const [r,gr,b]=fn(x,y);const i=(y*size+x)*4;im.data[i]=r;im.data[i+1]=gr;im.data[i+2]=b;im.data[i+3]=255;}
g.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;return t;}
const groundTex=makeTex((x,y)=>{const n=vnoise(x*.15,y*.15)*.6+hash(x,y)*.4;return[60+n*50,95+n*60,40+n*30];});groundTex.repeat.set(60,60);
const crateTex=makeTex((x,y)=>{const e=(x<8||y<8||x>119||y>119||Math.abs(x-y)<5)?0.6:1;const n=hash(x>>1,y*.2|0)*.3+.7;return[150*n*e,105*n*e,60*n*e];});
const rockTex=makeTex((x,y)=>{const n=vnoise(x*.1,y*.1)*.7+hash(x,y)*.3;return[110*n+30,108*n+30,105*n+30];});
// chunked terrain (follows camera)
const CH=64,SEG=[16,24,32];const chunks=new Map();const terrainMat=new THREE.MeshLambertMaterial({map:groundTex});
function buildChunk(cx,cz){const seg=SEG[quality];const g=new THREE.PlaneGeometry(CH,CH,seg,seg);g.rotateX(-Math.PI/2);
const p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i)+cx*CH,z=p.getZ(i)+cz*CH;p.setY(i,height(x,z));}
g.computeVertexNormals();const m=new THREE.Mesh(g,terrainMat);m.position.set(cx*CH,0,cz*CH);m.receiveShadow=true;scene.add(m);return m;}
let viewDist=300;
function updateChunks(){const r=Math.ceil(viewDist/CH);const ccx=Math.round(camera.position.x/CH),ccz=Math.round(camera.position.z/CH);const keep=new Set();
let built=0;for(let dz=-r;dz<=r;dz++)for(let dx=-r;dx<=r;dx++){if(dx*dx+dz*dz>r*r+1)continue;const k=(ccx+dx)+','+(ccz+dz);keep.add(k);
if(!chunks.has(k)&&built<2){chunks.set(k,buildChunk(ccx+dx,ccz+dz));built++;}}
for(const [k,m] of chunks)if(!keep.has(k)){scene.remove(m);m.geometry.dispose();chunks.delete(k);}}
function rebuildChunks(){for(const [k,m] of chunks){scene.remove(m);m.geometry.dispose();}chunks.clear();}
// ---------- lighting / sky ----------
const hemi=new THREE.HemisphereLight(0xbfd8ff,0x4a5a30,0.7);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffffff,1.6);sun.shadow.camera.left=sun.shadow.camera.bottom=-40;sun.shadow.camera.right=sun.shadow.camera.top=40;sun.shadow.camera.far=200;scene.add(sun,sun.target);
scene.fog=new THREE.Fog(0xa8c8e8,50,300);
const skyMat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{top:{value:new THREE.Color()},bot:{value:new THREE.Color()},sunDir:{value:new THREE.Vector3()}},
vertexShader:`varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
fragmentShader:`uniform vec3 top,bot,sunDir;varying vec3 vP;void main(){float h=clamp(vP.y*1.5+.2,0.,1.);vec3 c=mix(bot,top,h);float s=pow(max(dot(vP,sunDir),0.),400.);c+=vec3(1.,.9,.7)*s*2.+vec3(1.,.6,.3)*pow(max(dot(vP,sunDir),0.),8.)*.25;gl_FragColor=vec4(c,1.);}`});
const sky=new THREE.Mesh(new THREE.SphereGeometry(900,16,8),skyMat);scene.add(sky);
const cDay=new THREE.Color(0x4a8fe0),cNight=new THREE.Color(0x050a1a),cHor=new THREE.Color(0xbcd6f0),cSet=new THREE.Color(0xf09050),tmpC=new THREE.Color();
let tod=10,fogAmt=0.3;
function applyTime(){const a=(tod-6)/12*Math.PI;const sy=Math.sin(a),sx=Math.cos(a);const dir=new THREE.Vector3(sx,sy,0.35).normalize();
const day=THREE.MathUtils.clamp(sy*3+0.3,0,1);const set=THREE.MathUtils.clamp(1-Math.abs(sy)*4,0,1)*(sy>-0.2?1:0);
skyMat.uniforms.sunDir.value.copy(dir);skyMat.uniforms.top.value.copy(cNight).lerp(cDay,day);
tmpC.copy(cNight).lerp(cHor,day).lerp(cSet,set*0.6);skyMat.uniforms.bot.value.copy(tmpC);
scene.fog.color.copy(tmpC);sun.intensity=1.8*day;sun.color.setHSL(0.1,0.6,0.5+0.45*(1-set));hemi.intensity=0.15+0.6*day;
const lp=dir.y>0?dir:dir.clone().negate();sun.userData.dir=lp;
renderer.toneMappingExposure=1;waterMat.uniforms.sunDir.value.copy(dir);waterMat.uniforms.skyCol.value.copy(tmpC);
const near=10+ (1-fogAmt)*150, far=Math.min(viewDist, 60+(1-fogAmt)*viewDist*1.2);scene.fog.near=near;scene.fog.far=Math.max(far,near+20);
fireLight.intensity=($('fire').checked?1:0)*(1.5+ (1-day)*3);}
// ---------- wind ----------
const wind={s:1,d:0.6,vec:new THREE.Vector2()};
function updWind(){wind.vec.set(Math.cos(wind.d),Math.sin(wind.d)).multiplyScalar(wind.s);}
// ---------- water ----------
const waterMat=new THREE.ShaderMaterial({transparent:true,fog:true,uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{t:{value:0},wind:{value:new THREE.Vector2()},sunDir:{value:new THREE.Vector3(0,1,0)},skyCol:{value:new THREE.Color()}}]),
vertexShader:`#include <fog_pars_vertex>
uniform float t;uniform vec2 wind;varying vec3 vW;varying vec3 vN;
float w(vec2 p){float s=.6+length(wind)*.4;return (sin(p.x*.15+t*1.3)*.35+sin(p.y*.21+t*1.7+p.x*.05)*.25+sin((p.x+p.y)*.4+t*2.3)*.1)*s;}
void main(){vec4 wp=modelMatrix*vec4(position,1.);wp.xz+=0.;float h=w(wp.xz);wp.y+=h;
float e=.5;vN=normalize(vec3(w(wp.xz-vec2(e,0.))-w(wp.xz+vec2(e,0.)),2.*e,w(wp.xz-vec2(0.,e))-w(wp.xz+vec2(0.,e))));
vW=wp.xyz;vec4 mvPosition=viewMatrix*wp;gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
fragmentShader:`#include <fog_pars_fragment>
uniform vec3 sunDir,skyCol;varying vec3 vW;varying vec3 vN;
void main(){vec3 V=normalize(cameraPosition-vW);float f=pow(1.-max(dot(V,vN),0.),3.);vec3 deep=vec3(.02,.12,.18);
vec3 c=mix(deep,skyCol,.2+.7*f);vec3 R=reflect(-sunDir,vN);c+=vec3(1.,.95,.8)*pow(max(dot(R,V),0.),80.)*max(sunDir.y,0.)*2.;
gl_FragColor=vec4(c,.82+f*.15);
#include <fog_fragment>
}`});
const water=new THREE.Mesh(new THREE.PlaneGeometry(1600,1600,96,96).rotateX(-Math.PI/2),waterMat);water.position.y=-4;scene.add(water);
// ---------- grass (instanced, shader sway) ----------
let grass=null;const grassUniforms={t:{value:0},wind:{value:new THREE.Vector2()},camPos:{value:new THREE.Vector3()}};
function buildGrass(){if(grass){scene.remove(grass);grass.geometry.dispose();}
const n=Q[quality].grass;const blade=new THREE.PlaneGeometry(0.12,1,1,3);blade.translate(0,0.5,0);
const pos=blade.attributes.position;for(let i=0;i<pos.count;i++){const y=pos.getY(i);pos.setX(i,pos.getX(i)*(1-y*0.9));}
const geo=new THREE.InstancedBufferGeometry();geo.index=blade.index;geo.attributes.position=blade.attributes.position;geo.attributes.uv=blade.attributes.uv;
const off=new Float32Array(n*4);const R=45;let k=0;
for(let i=0;i<n*3&&k<n;i++){const a=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*R;const x=Math.cos(a)*r,z=Math.sin(a)*r;const h=height(x,z);
if(h<-3.2)continue;off[k*4]=x;off[k*4+1]=h;off[k*4+2]=z;off[k*4+3]=Math.random();k++;}
geo.setAttribute('off',new THREE.InstancedBufferAttribute(off,4));geo.instanceCount=k;
const mat=new THREE.ShaderMaterial({side:THREE.DoubleSide,fog:true,uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{}]),
vertexShader:`#include <fog_pars_vertex>
uniform float t;uniform vec2 wind;uniform vec3 camPos;attribute vec4 off;varying float vY;varying float vR;
void main(){vec3 p=position;float r=off.w;float ang=r*6.283;float s=.6+r*.8;p*=vec3(1.,s,1.);
p=vec3(p.x*cos(ang),p.y,p.x*sin(ang));vec3 wp=p+off.xyz;
float d=distance(wp.xz,camPos.xz);float fade=1.-smoothstep(28.,45.,d);wp.y=off.y+p.y*fade;
float sway=(sin(t*2.+off.x*.3+off.z*.2)*.5+.6)*p.y*p.y;wp.xz+=wind*sway*.35+vec2(sin(t*3.+r*10.)*.03)*p.y;
vY=position.y;vR=r;vec4 mvPosition=viewMatrix*vec4(wp,1.);gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
fragmentShader:`#include <fog_pars_fragment>
varying float vY;varying float vR;void main(){vec3 c=mix(vec3(.12,.25,.05),vec3(.45,.65,.2)+vR*.1,vY);gl_FragColor=vec4(c,1.);
#include <fog_fragment>
}`});
mat.uniforms.t=grassUniforms.t;mat.uniforms.wind=grassUniforms.wind;mat.uniforms.camPos=grassUniforms.camPos;
grass=new THREE.Mesh(geo,mat);grass.frustumCulled=false;scene.add(grass);grass.visible=$('grass').checked;}
// ---------- props: trees + rocks (instanced) ----------
{const trunkG=new THREE.CylinderGeometry(0.2,0.35,3,5);trunkG.translate(0,1.5,0);const leafG=new THREE.ConeGeometry(1.6,4,6);leafG.translate(0,4.5,0);
const N=160;const tr=new THREE.InstancedMesh(trunkG,new THREE.MeshLambertMaterial({color:0x5a3b20}),N);const lf=new THREE.InstancedMesh(leafG,new THREE.MeshLambertMaterial({color:0x2d5a27}),N);
const rk=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,0),new THREE.MeshLambertMaterial({map:rockTex}),80);
const m=new THREE.Matrix4(),q=new THREE.Quaternion(),s=new THREE.Vector3(),p=new THREE.Vector3();let i=0,j=0;
for(let t=0;t<2000&&(i<N||j<80);t++){const x=(Math.random()-.5)*400,z=(Math.random()-.5)*400;if(Math.hypot(x,z)<14)continue;const h=height(x,z);if(h<-2.5)continue;
if(i<N&&Math.random()<.7){const sc=.8+Math.random()*.8;m.compose(p.set(x,h-.2,z),q.setFromEuler(new THREE.Euler(0,Math.random()*6,0)),s.set(sc,sc,sc));tr.setMatrixAt(i,m);lf.setMatrixAt(i,m);i++;}
else if(j<80){const sc=.5+Math.random()*1.8;m.compose(p.set(x,h,z),q.setFromEuler(new THREE.Euler(Math.random(),Math.random(),Math.random())),s.set(sc,sc*.7,sc));rk.setMatrixAt(j,m);j++;}}
tr.count=i;lf.count=i;rk.count=j;[tr,lf,rk].forEach(o=>{o.castShadow=true;o.receiveShadow=true;scene.add(o);});}
// ---------- fire (pooled additive particles) ----------
function spriteTex(){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');const gr=g.createRadialGradient(32,32,0,32,32,32);
gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.4,'rgba(255,255,255,.5)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);}
const spr=spriteTex();
class Particles{constructor(max,blend,size){this.max=max;this.p=new Float32Array(max*3);this.v=new Float32Array(max*3);this.life=new Float32Array(max);this.ml=new Float32Array(max);this.col=new Float32Array(max*3);this.sz=new Float32Array(max);this.base=size;this.n=0;
const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(this.p,3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('color',new THREE.BufferAttribute(this.col,3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('size',new THREE.BufferAttribute(this.sz,1).setUsage(THREE.DynamicDrawUsage));
const mat=new THREE.ShaderMaterial({uniforms:{map:{value:spr},scale:{value:innerHeight}},transparent:true,depthWrite:false,blending:blend,vertexColors:true,
vertexShader:`attribute float size;varying vec3 vC;uniform float scale;void main(){vC=color;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=size*scale/-mv.z;gl_Position=projectionMatrix*mv;}`,
fragmentShader:`uniform sampler2D map;varying vec3 vC;void main(){vec4 t=texture2D(map,gl_PointCoord);gl_FragColor=vec4(vC*t.a,t.a);}`});
this.mesh=new THREE.Points(g,mat);this.mesh.frustumCulled=false;scene.add(this.mesh);this.g=g;}
emit(x,y,z,vx,vy,vz,life){if(this.n>=this.max)return;const i=this.n++;this.p[i*3]=x;this.p[i*3+1]=y;this.p[i*3+2]=z;this.v[i*3]=vx;this.v[i*3+1]=vy;this.v[i*3+2]=vz;this.life[i]=life;this.ml[i]=life;}
update(dt,fn){for(let i=0;i<this.n;i++){this.life[i]-=dt;if(this.life[i]<=0){const l=--this.n;
for(let k=0;k<3;k++){this.p[i*3+k]=this.p[l*3+k];this.v[i*3+k]=this.v[l*3+k];}this.life[i]=this.life[l];this.ml[i]=this.ml[l];i--;continue;}
const t=1-this.life[i]/this.ml[i];fn(this,i,t,dt);this.p[i*3]+=this.v[i*3]*dt;this.p[i*3+1]+=this.v[i*3+1]*dt;this.p[i*3+2]+=this.v[i*3+2]*dt;}
this.g.setDrawRange(0,this.n);for(const a of ['position','color','size'])this.g.attributes[a].needsUpdate=true;}}
const fire=new Particles(1500,THREE.AdditiveBlending,1),smoke=new Particles(600,THREE.NormalBlending,1),sparks=new Particles(2000,THREE.AdditiveBlending,1);
const firePos=new THREE.Vector3(6,height(6,4),4);
const fireLight=new THREE.PointLight(0xff7722,2,25,1.5);fireLight.position.copy(firePos).add(new THREE.Vector3(0,1.5,0));scene.add(fireLight);
{const logG=new THREE.CylinderGeometry(.15,.15,1.6,5);const lm=new THREE.MeshLambertMaterial({color:0x2a1a0c});for(let i=0;i<4;i++){const l=new THREE.Mesh(logG,lm);l.rotation.set(Math.PI/2.4,i*Math.PI/2,0);l.position.copy(firePos).add(new THREE.Vector3(0,.3,0));scene.add(l);}}
// ---------- weather ----------
let weather='clear';const WN=6000;const wpos=new Float32Array(WN*3);
for(let i=0;i<WN;i++){wpos[i*3]=(Math.random()-.5)*60;wpos[i*3+1]=Math.random()*30;wpos[i*3+2]=(Math.random()-.5)*60;}
const wg=new THREE.BufferGeometry();wg.setAttribute('position',new THREE.BufferAttribute(wpos,3).setUsage(THREE.DynamicDrawUsage));
const wm=new THREE.PointsMaterial({size:.08,color:0xaabbdd,transparent:true,opacity:.7,depthWrite:false});
const wpts=new THREE.Points(wg,wm);wpts.frustumCulled=false;wpts.visible=false;scene.add(wpts);let wCount=0;
function setWeather(w){weather=w;wpts.visible=w!=='clear';wm.size=w==='snow'?.18:.07;wm.color.set(w==='snow'?0xffffff:0x9fb4d8);wm.map=w==='snow'?spr:null;wm.needsUpdate=true;
wCount=Math.floor(WN*[0.25,0.55,1][quality]);wg.setDrawRange(0,wCount);if(w!=='clear'&&fogAmt<.45){fogAmt=.45;$('fog').value=.45;}
document.querySelectorAll('[data-w]').forEach(b=>b.classList.toggle('on',b.dataset.w===w));applyTime();}
// ---------- cloth (verlet flag) ----------
const CW=20,CHh=12,REST=0.15;const cloth={p:[],o:[],c:[]};
const pole=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,6,6),new THREE.MeshLambertMaterial({color:0x999999}));const poleX=-6,poleZ=2,poleY=height(-6,2);pole.position.set(poleX,poleY+3,poleZ);pole.castShadow=true;scene.add(pole);
for(let y=0;y<=CHh;y++)for(let x=0;x<=CW;x++){const v=new THREE.Vector3(poleX+x*REST,poleY+6-y*REST,poleZ);cloth.p.push(v);cloth.o.push(v.clone());}
const idx=(x,y)=>y*(CW+1)+x;
for(let y=0;y<=CHh;y++)for(let x=0;x<=CW;x++){if(x<CW)cloth.c.push([idx(x,y),idx(x+1,y),REST]);if(y<CHh)cloth.c.push([idx(x,y),idx(x,y+1),REST]);}
const clothGeo=new THREE.PlaneGeometry(1,1,CW,CHh);
const flagTex=makeTex((x,y)=>{const s=((y>>4)%2)?[200,30,40]:[240,240,240];if(x<50&&y<56)return[30,50,140];return s;});
const clothMesh=new THREE.Mesh(clothGeo,new THREE.MeshLambertMaterial({map:flagTex,side:THREE.DoubleSide}));clothMesh.castShadow=true;clothMesh.frustumCulled=false;scene.add(clothMesh);
const _d=new THREE.Vector3();
function stepCloth(dt,t){const wx=wind.vec.x,wz=wind.vec.y;const g=-9.8*dt*dt;
for(let i=0;i<cloth.p.length;i++){if(i%(CW+1)===0)continue;const p=cloth.p[i],o=cloth.o[i];const gust=(Math.sin(t*3+i*.13)*.5+.8);
const vx=(p.x-o.x)*.98,vy=(p.y-o.y)*.98,vz=(p.z-o.z)*.98;o.copy(p);
p.x+=vx+wx*gust*dt*dt*14;p.y+=vy+g;p.z+=vz+wz*gust*dt*dt*14+Math.sin(t*5+i*.3)*dt*dt*3*wind.s;}
for(let it=0;it<[2,3,4][quality];it++)for(const [a,b,r] of cloth.c){const pa=cloth.p[a],pb=cloth.p[b];_d.subVectors(pb,pa);const L=_d.length()||1e-6;const k=(L-r)/L*0.5;
const fa=a%(CW+1)===0,fb=b%(CW+1)===0;if(fa&&fb)continue;if(fa){pb.addScaledVector(_d,-k*2);}else if(fb){pa.addScaledVector(_d,k*2);}else{pa.addScaledVector(_d,k);pb.addScaledVector(_d,-k);}}
const pa=clothGeo.attributes.position;for(let i=0;i<cloth.p.length;i++)pa.setXYZ(i,cloth.p[i].x,cloth.p[i].y,cloth.p[i].z);pa.needsUpdate=true;clothGeo.computeVertexNormals();}
// ---------- rigid bodies (lightweight sphere-approx physics) ----------
const bodies=[];const boxG=new THREE.BoxGeometry(1,1,1),ballG=new THREE.IcosahedronGeometry(.5,1);
const boxM=new THREE.MeshLambertMaterial({map:crateTex}),ballM=new THREE.MeshPhongMaterial({color:0xd04040,shininess:60});
function spawn(type,pos){if(bodies.length>=120){const b=bodies.shift();scene.remove(b.m);}
const m=new THREE.Mesh(type==='box'?boxG:ballG,type==='box'?boxM:ballM);const s=type==='box'?0.6+Math.random()*.8:0.6+Math.random()*.6;m.scale.setScalar(s);m.castShadow=true;m.receiveShadow=true;
const f=new THREE.Vector3();camera.getWorldDirection(f);const p=pos||camera.position.clone().addScaledVector(f,6).add(new THREE.Vector3((Math.random()-.5)*2,4,(Math.random()-.5)*2));
m.position.copy(p);scene.add(m);bodies.push({m,v:new THREE.Vector3(0,0,0),w:new THREE.Vector3(Math.random(),Math.random(),Math.random()),r:.5*s,type});}
const _n=new THREE.Vector3(),_q=new THREE.Quaternion(),_e=new THREE.Euler();
function stepBodies(dt){for(const b of bodies){b.v.y-=9.8*dt;b.v.x+=wind.vec.x*dt*0.15;b.v.z+=wind.vec.y*dt*0.15;
const p=b.m.position;p.addScaledVector(b.v,dt);const h=height(p.x,p.z);
if(p.y<-4+b.r*0.3){b.v.multiplyScalar(0.96);b.v.y+=(-4-p.y)*dt*20;}
if(p.y-b.r<h){p.y=h+b.r;const e=.6;_n.set(height(p.x-.5,p.z)-height(p.x+.5,p.z),1,height(p.x,p.z-.5)-height(p.x,p.z+.5)).normalize();
const vn=b.v.dot(_n);if(vn<0)b.v.addScaledVector(_n,-(1+.35)*vn);b.v.multiplyScalar(b.type==='box'?0.9:0.985);b.w.multiplyScalar(b.type==='box'?0.85:0.98);
if(b.type==='ball'){b.w.set(b.v.z,0,-b.v.x).divideScalar(b.r);}}
_e.set(b.w.x*dt,b.w.y*dt,b.w.z*dt);_q.setFromEuler(_e);b.m.quaternion.premultiply(_q);}
// simple sphere-sphere collisions
for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){const a=bodies[i],c=bodies[j];_d.subVectors(c.m.position,a.m.position);const r=a.r+c.r,d2=_d.lengthSq();
if(d2<r*r&&d2>1e-6){const d=Math.sqrt(d2);_d.divideScalar(d);const pen=(r-d)*.5;a.m.position.addScaledVector(_d,-pen);c.m.position.addScaledVector(_d,pen);
const rv=_n.subVectors(c.v,a.v).dot(_d);if(rv<0){a.v.addScaledVector(_d,rv*.8);c.v.addScaledVector(_d,-rv*.8);}}}}
// ---------- explosions ----------
const shocks=[];const shockG=new THREE.RingGeometry(.8,1,32).rotateX(-Math.PI/2);
function explode(p){const N=Q[quality].part;
for(let i=0;i<N;i++){const a=Math.random()*6.283,u=Math.random()*2-1,s=6+Math.random()*14,r=Math.sqrt(1-u*u);sparks.emit(p.x,p.y+.5,p.z,Math.cos(a)*r*s,Math.abs(u)*s+3,Math.sin(a)*r*s,.6+Math.random()*.9);}
for(let i=0;i<N*.6;i++){const a=Math.random()*6.283,s=Math.random()*5;fire.emit(p.x,p.y+.5,p.z,Math.cos(a)*s,2+Math.random()*5,Math.sin(a)*s,.5+Math.random()*.6);}
for(let i=0;i<40;i++){const a=Math.random()*6.283,s=Math.random()*3;smoke.emit(p.x,p.y+1,p.z,Math.cos(a)*s,1.5+Math.random()*2,Math.sin(a)*s,2+Math.random()*2);}
const m=new THREE.Mesh(shockG,new THREE.MeshBasicMaterial({color:0xffcc88,transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
m.position.set(p.x,p.y+.3,p.z);scene.add(m);shocks.push({m,t:0});
const fl=new THREE.PointLight(0xffaa55,30,40,2);fl.position.set(p.x,p.y+2,p.z);scene.add(fl);shocks.push({m:fl,t:0,light:true});
for(const b of bodies){_d.subVectors(b.m.position,p);const d=_d.length();if(d<14){_d.normalize();_d.y+=.6;b.v.addScaledVector(_d,(14-d)*2.2);b.w.set(Math.random()*20-10,Math.random()*20-10,Math.random()*20-10);}}
for(const c of cloth.p){_d.subVectors(c,p);const d=_d.length();if(d<14)c.addScaledVector(_d.normalize(),(14-d)*.02);}
shake=Math.min(1,1.2-camera.position.distanceTo(p)/40);}
let shake=0;
// ---------- controls ----------
const keys={};addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='Space'){spawn(Math.random()<.5?'box':'ball');e.preventDefault();}});addEventListener('keyup',e=>keys[e.code]=false);
let yaw=0,pitch=-0.15,drag=null,moved=0;const cv=renderer.domElement;
cv.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY};moved=0;cv.setPointerCapture(e.pointerId);});
cv.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;moved+=Math.abs(dx)+Math.abs(dy);yaw-=dx*.005;pitch=THREE.MathUtils.clamp(pitch-dy*.005,-1.4,1.4);drag={x:e.clientX,y:e.clientY};});
const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
cv.addEventListener('pointerup',e=>{drag=null;if(moved<6){ndc.set(e.clientX/innerWidth*2-1,-(e.clientY/innerHeight)*2+1);ray.setFromCamera(ndc,camera);
const hits=ray.intersectObjects([...chunks.values()],false);if(hits[0])explode(hits[0].point);}});
// touch joystick: two-finger = move forward
let touchFwd=0;cv.addEventListener('touchstart',e=>{if(e.touches.length>=2)touchFwd=1;},{passive:true});cv.addEventListener('touchend',e=>{if(e.touches.length<2)touchFwd=0;},{passive:true});
function moveCam(dt){const sp=(keys.ShiftLeft||keys.ShiftRight?40:12)*dt;const f=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw)),r=new THREE.Vector3(-f.z,0,f.x);
if(keys.KeyW||keys.ArrowUp||touchFwd)camera.position.addScaledVector(f,sp);if(keys.KeyS||keys.ArrowDown)camera.position.addScaledVector(f,-sp);
if(keys.KeyD||keys.ArrowRight)camera.position.addScaledVector(r,sp);if(keys.KeyA||keys.ArrowLeft)camera.position.addScaledVector(r,-sp);
if(keys.KeyE)camera.position.y+=sp;if(keys.KeyQ)camera.position.y-=sp;
const minY=Math.max(height(camera.position.x,camera.position.z),-4)+1.8;if(camera.position.y<minY)camera.position.y=minY;
camera.rotation.set(pitch,yaw,0,'YXZ');}
// ---------- UI ----------
function setQuality(q){quality=q;document.querySelectorAll('[data-q]').forEach(b=>b.classList.toggle('on',+b.dataset.q===q));
sun.shadow.mapSize.set(Q[q].shadow,Q[q].shadow);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}
if(q===0&&$('shadows').checked){$('shadows').checked=false;setShadows(false);}renderScale=1;resize();buildGrass();rebuildChunks();setWeather(weather);}
function setShadows(on){renderer.shadowMap.enabled=on;sun.castShadow=on;scene.traverse(o=>{if(o.material)o.material.needsUpdate=true;});}
document.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{$('auto').checked=false;setQuality(+b.dataset.q);});
document.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>setWeather(b.dataset.w));
$('shadows').onchange=e=>setShadows(e.target.checked);
$('grass').onchange=e=>grass.visible=e.target.checked;$('water').onchange=e=>water.visible=e.target.checked;$('cloth').onchange=e=>{clothMesh.visible=pole.visible=e.target.checked;};
$('fire').onchange=applyTime;$('wind').oninput=e=>{wind.s=+e.target.value;updWind();};$('windDir').oninput=e=>{wind.d=+e.target.value;updWind();};
$('fog').oninput=e=>{fogAmt=+e.target.value;applyTime();};$('tod').oninput=e=>{tod=+e.target.value;applyTime();};
$('view').oninput=e=>{viewDist=+e.target.value;camera.far=viewDist+600;camera.updateProjectionMatrix();applyTime();};
$('box').onclick=()=>spawn('box');$('ball').onclick=()=>spawn('ball');
$('boom').onclick=()=>{const f=new THREE.Vector3();camera.getWorldDirection(f);f.y=0;f.normalize();const p=camera.position.clone().addScaledVector(f,12);p.y=height(p.x,p.z);explode(p);};
$('clear').onclick=()=>{for(const b of bodies)scene.remove(b.m);bodies.length=0;};
// initial quality guess for low-end
const lowEnd=(navigator.hardwareConcurrency||4)<=4||/Mobi|Android/i.test(navigator.userAgent);
updWind();setQuality(lowEnd?0:1);applyTime();
for(let i=0;i<8;i++)spawn(i%2?'box':'ball',new THREE.Vector3(-2+i*.8,8+i,-4));
// ---------- loop ----------
const clock=new THREE.Clock();let acc=0,time=0,fpsT=0,frames=0,fps=60,chunkT=0,slowT=0,fastT=0;const STEP=1/60;
function frame(){requestAnimationFrame(frame);let dt=Math.min(clock.getDelta(),0.1);time+=dt;
if($('cycle').checked){tod=(tod+dt*0.4)%24;$('tod').value=tod;applyTime();}
moveCam(dt);
acc+=dt;let sub=0;while(acc>=STEP&&sub<3){stepBodies(STEP);if(clothMesh.visible)stepCloth(STEP,time);acc-=STEP;sub++;}if(sub===3)acc=0;
// fire emission
if($('fire').checked){const rate=[40,80,140][quality];for(let i=0;i<rate*dt;i++){fire.emit(firePos.x+(Math.random()-.5)*.8,firePos.y+.3,firePos.z+(Math.random()-.5)*.8,(Math.random()-.5)*.6,2+Math.random()*2,(Math.random()-.5)*.6,.6+Math.random()*.6);
if(Math.random()<.25)smoke.emit(firePos.x,firePos.y+1.8,firePos.z,(Math.random()-.5)*.4,1.2,(Math.random()-.5)*.4,2.5+Math.random()*2);if(Math.random()<.05)sparks.emit(firePos.x,firePos.y+.5,firePos.z,(Math.random()-.5)*2,4+Math.random()*3,(Math.random()-.5)*2,1);}
fireLight.intensity=(1.5+Math.random()*.8)*(sun.intensity<.5?2.5:1);}
const wx=wind.vec.x,wz=wind.vec.y;
fire.update(dt,(P,i,t,d)=>{P.v[i*3]+=wx*d*1.5;P.v[i*3+2]+=wz*d*1.5;P.v[i*3+1]+=d*1.5;const c=1-t;P.col[i*3]=c*1.0;P.col[i*3+1]=c*c*.55;P.col[i*3+2]=c*c*c*.15;P.sz[i]=(1.4-t*.9);});
smoke.update(dt,(P,i,t,d)=>{P.v[i*3]+=wx*d*2;P.v[i*3+2]+=wz*d*2;const a=Math.sin(t*3.14)*.25;P.col[i*3]=P.col[i*3+1]=P.col[i*3+2]=a;P.sz[i]=1+t*4;});
sparks.update(dt,(P,i,t,d)=>{P.v[i*3+1]-=9.8*d;P.v[i*3]+=wx*d;P.v[i*3+2]+=wz*d;const c=1-t;P.col[i*3]=c;P.col[i*3+1]=c*.7;P.col[i*3+2]=c*.3;P.sz[i]=.35;});
smoke.mesh.material.blending=THREE.NormalBlending;
// shocks
for(let i=shocks.length-1;i>=0;i--){const s=shocks[i];s.t+=dt;if(s.light){s.m.intensity=30*Math.max(0,1-s.t*3);if(s.t>.4){scene.remove(s.m);shocks.splice(i,1);}continue;}
s.m.scale.setScalar(1+s.t*30);s.m.material.opacity=Math.max(0,1-s.t*2);if(s.t>.5){scene.remove(s.m);s.m.material.dispose();shocks.splice(i,1);}}
// weather
if(weather!=='clear'){const cx=camera.position.x,cy=camera.position.y,cz=camera.position.z;const fall=weather==='rain'?22:2.5;
for(let i=0;i<wCount;i++){let y=wpos[i*3+1]-fall*dt;let x=wpos[i*3]+wx*dt*(weather==='snow'?2:3)+(weather==='snow'?Math.sin(time+i)*dt*.5:0),z=wpos[i*3+2]+wz*dt*(weather==='snow'?2:3);
if(y<cy-10){y+=30;}let rx=x-cx,rz=z-cz;if(rx>30)x-=60;else if(rx<-30)x+=60;if(rz>30)z-=60;else if(rz<-30)z+=60;wpos[i*3]=x;wpos[i*3+1]=y<cy-10||y>cy+20?cy+Math.random()*20:y;wpos[i*3+2]=z;}
wg.attributes.position.needsUpdate=true;}
// uniforms
waterMat.uniforms.t.value=time;waterMat.uniforms.wind.value.copy(wind.vec);grassUniforms.t.value=time;grassUniforms.wind.value.copy(wind.vec);grassUniforms.camPos.value.copy(camera.position);
water.position.x=Math.round(camera.position.x/25)*25;water.position.z=Math.round(camera.position.z/25)*25;sky.position.copy(camera.position);
// grass follows camera in 45m tiles
if(grass){const gx=Math.round(camera.position.x/90)*90,gz=Math.round(camera.position.z/90)*90;if(grass.userData.gx!==gx||grass.userData.gz!==gz){grass.userData.gx=gx;grass.userData.gz=gz;}}
// sun shadow follows camera
const sd=sun.userData.dir||new THREE.Vector3(0,1,0);sun.target.position.copy(camera.position);sun.position.copy(camera.position).addScaledVector(sd,80);
chunkT-=dt;if(chunkT<=0){updateChunks();chunkT=0.15;}
if(shake>0){camera.position.x+=(Math.random()-.5)*shake*.4;camera.position.y+=(Math.random()-.5)*shake*.4;shake-=dt*2;}
renderer.render(scene,camera);
// stats + adaptive quality
frames++;fpsT+=dt;if(fpsT>=0.5){fps=frames/fpsT;frames=0;fpsT=0;const i=renderer.info.render;
$('stats').textContent=`FPS ${fps.toFixed(0)}  ${['LOW','MED','HIGH'][quality]} x${renderScale.toFixed(2)}\ncalls ${i.calls}  tris ${(i.triangles/1000).toFixed(1)}k\nparticles ${fire.n+smoke.n+sparks.n}  bodies ${bodies.length}`;
if($('auto').checked){if(fps<40){slowT++;fastT=0;}else if(fps>57){fastT++;slowT=0;}else{slowT=fastT=0;}
if(slowT>=3){slowT=0;if(renderScale>0.6){renderScale-=0.15;resize();}else if(quality>0)setQuality(quality-1);}
if(fastT>=8){fastT=0;if(renderScale<1){renderScale=Math.min(1,renderScale+0.1);resize();}else if(quality<2&&!lowEnd)setQuality(quality+1);}}}}
frame();
