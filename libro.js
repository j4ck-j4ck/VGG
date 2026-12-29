/* Leporello a serpentina: 36 pannelli in catena.
   0-1 primo risguardo (0 porta la copertina), 2-33 pagine, 34-35 secondo risguardo (35 porta la quarta).
   Unita' di misura: centimetri. x a destra, y verso l'alto del libro, z fuori dal tavolo. */
{
const W=17,H=23.5,N=36,T=.05,PI=Math.PI;
const $=id=>document.getElementById(id);
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t, smooth=t=>{t=clamp(t);return t*t*(3-2*t)}, ease=t=>{t=clamp(t);return .5-.5*Math.cos(Math.PI*t)};
const quieto=matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- scena ---------- */
const cv=$('c');
const R=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true});
R.outputEncoding=THREE.sRGBEncoding; R.shadowMap.enabled=true; R.shadowMap.type=THREE.PCFShadowMap; R.shadowMap.autoUpdate=false;
const S=new THREE.Scene(), cam=new THREE.PerspectiveCamera(26,1,1,900);
S.add(new THREE.HemisphereLight(0xffffff,0xdcd9d3,.6));
/* una finestra ampia: piu' luci vicine danno ombre morbide */
const leggero=matchMedia('(max-width:860px)').matches, luci=(leggero?[[-.62,-.5],[-.5,-.6]]:[[-.66,-.46],[-.56,-.55],[-.46,-.64],[-.75,-.36]]).map(([a,b],_,l)=>{
  const s=new THREE.DirectionalLight(0xfffaf2,.44/l.length);s.castShadow=true;s.shadow.mapSize.set(leggero?1024:1536,leggero?1024:1536);s.userData={a,b};S.add(s,s.target);return s});
const pavMat=new THREE.ShadowMaterial({opacity:.34,color:0x1c2430});
const pav=new THREE.Mesh(new THREE.PlaneGeometry(900,900),pavMat); pav.rotation.x=-PI/2; pav.receiveShadow=true; S.add(pav);

const gruppo=new THREE.Group(); S.add(gruppo); // il leporello, per poterlo inclinare tutto insieme

/* ---------- pannelli ---------- */
const G=22,V=G+1, passo=[...Array(V)].map((_,i)=>{const u=i/G;return u-.82*Math.sin(2*PI*u)/(2*PI)});
const passoB=passo.map(u=>Math.min(u,1-u));
const bordo=new THREE.MeshStandardMaterial({color:0xefe9d6,roughness:.95,vertexColors:true});
const bordoM=new THREE.MeshStandardMaterial({color:0x6b5a48,roughness:.95,vertexColors:true});
const pan=[];
for(let i=0;i<N;i++){
  const n=V*V, g=new THREE.BufferGeometry(), pos=new Float32Array(n*6+n*0), nor=new Float32Array(n*6), uv=new Float32Array(n*4), col=new Float32Array(n*6).fill(1);
  const id=(a,b,f)=>(f?n:0)+b*V+a, fr=[],bk=[],ed=[];
  for(let b=0;b<V;b++)for(let a=0;a<V;a++){
    const u=passo[a],v=passo[b],k=b*V+a;
    uv[k*2]=1-u;uv[k*2+1]=v; uv[(n+k)*2]=u;uv[(n+k)*2+1]=v;
    if(a<G&&b<G){fr.push(id(a,b,0),id(a,b+1,0),id(a+1,b,0),id(a+1,b,0),id(a,b+1,0),id(a+1,b+1,0));
      bk.push(id(a,b,1),id(a+1,b,1),id(a,b+1,1),id(a+1,b,1),id(a+1,b+1,1),id(a,b+1,1));}
  }
  /* i dorsi delle pieghe a valle mostrano la grafica, gli altri tagli la carta */
  const valle=i%2?G:0;
  for(let j=0;j<G;j++){
    for(const a of [0,G]){const l=a===valle&&i>1&&i<34?bk:ed;
      const q=[id(a,j,0),id(a,j+1,0),id(a,j,1),id(a,j,1),id(a,j+1,0),id(a,j+1,1)]; l.push(...(a?q.reverse():q));}
    for(const b of [0,G]){const q=[id(j,b,0),id(j,b,1),id(j+1,b,0),id(j+1,b,0),id(j,b,1),id(j+1,b,1)]; ed.push(...(b?q.reverse():q));}
  }
  g.setIndex([...fr,...bk,...ed]);
  g.addGroup(0,fr.length,0);g.addGroup(fr.length,bk.length,1);g.addGroup(fr.length+bk.length,ed.length,2);
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setAttribute('color',new THREE.BufferAttribute(col,3));
  const mk=()=>new THREE.MeshStandardMaterial({roughness:.94,vertexColors:true});
  const m=new THREE.Mesh(g,[mk(),mk(),i<2||i>33?bordoM:bordo]);
  m.material[2]=m.material[2].clone(); m.material[2].side=THREE.DoubleSide;
  m.castShadow=m.receiveShadow=true;m.frustumCulled=false;m.userData.i=i;gruppo.add(m);pan.push({m,pos,nor,col,g,arco:[.32,-.4,.18,.44,-.22,.36,-.46,.12,.4,-.3][(i<10?i-2:i<18?17-i:i<26?i-18:33-i)+2]});
}

/* il taglio della carta: mezzo millimetro, da lontano, e' meno di un pixel. Un filo color carta corre lungo i bordi
   e si accende solo quando la pagina e' vista di taglio, cosi' non sparisce mai.
   Sulle pagine impilate resta spento: li' il taglio deve mostrare i colori della stampa che arrivano al bordo */
const tagli=(()=>{const q=[];for(let j=0;j<G;j++)for(const z of[0,G])q.push([j,z],[j+1,z],[z,j],[z,j+1]);
  const n=N*q.length,p=new Float32Array(n*3),r=new Float32Array(n*3),t=new Float32Array(n*3),sola=new Float32Array(n),g=new THREE.BufferGeometry();
  for(let i=0;i<N;i++)for(let j=0;j<q.length;j++)t.set(i<2||i>33?[.36,.29,.22]:[.70,.67,.59],(i*q.length+j)*3);
  g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('normal',new THREE.BufferAttribute(r,3));g.setAttribute('tinta',new THREE.BufferAttribute(t,3));g.setAttribute('sola',new THREE.BufferAttribute(sola,1));
  const m=new THREE.LineSegments(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:'attribute vec3 tinta;attribute float sola;varying float vS;varying vec3 vT,vN,vP;void main(){vT=tinta;vS=sola;vN=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*p;gl_Position.z-=.00003*gl_Position.w;}',
    fragmentShader:'varying float vS;varying vec3 vT,vN,vP;void main(){float a=vS*(1.-smoothstep(.05,.2,abs(dot(normalize(vN),normalize(vP)))));if(a<.01)discard;gl_FragColor=vec4(vT,a);}'}));
  m.frustumCulled=false;m.renderOrder=1;gruppo.add(m);const M=V*V*3;
  const cc=((V>>1)*V+(V>>1))*3,vicino=i=>{const a=pan[i].pos,b=pan[i+1].pos;return Math.hypot(a[cc]-b[cc],a[cc+1]-b[cc+1],a[cc+2]-b[cc+2])};
  return()=>{const d=[];for(let i=0;i<N-1;i++)d.push(vicino(i));for(let i=0;i<N;i++)sola.fill(smooth((Math.min(d[i-1]??1e3,d[i]??1e3)-.2)/1.5),i*q.length,(i+1)*q.length);g.attributes.sola.needsUpdate=true;
    let o=0;for(const{pos,nor}of pan)for(const[a,b]of q){const k=(b*V+a)*3;for(let c=0;c<3;c++,o++){p[o]=(pos[k+c]+pos[k+c+M])/2;r[o]=nor[k+c+M]}}
    g.attributes.position.needsUpdate=g.attributes.normal.needsUpdate=true}})();

/* ---------- percorso del testo ----------
   Colori campionati dalla grafica: il rosso corallo per le parole, il nero delle macchie per il filo a china.
   I paragrafi sono i limiti del labirinto (sagome tinte), il filo e' l'ordine di lettura. */
const perc={on:false,av:0,forza:0,filo:0,corre:1,largo:0};
const uPerc={value:0},uAv={value:0},uPareti={value:null},uPareti2={value:null},uLampo={value:0},uVoce={value:0};
new THREE.TextureLoader().load('grafica/pareti.webp',t=>{t.minFilter=THREE.LinearFilter;t.generateMipmaps=false;uPareti.value=t;dis=true});
new THREE.TextureLoader().load('grafica/pareti2.webp',t=>{t.minFilter=THREE.LinearFilter;t.generateMipmaps=false;uPareti2.value=t;dis=true});
const DORSI=[7,11,16,18,22,28];
/* la pagina 33 e' bianca: la sua casella ospita le sagome dell'introduzione */
const uViv={value:1}; // colori pieni, sempre
for(let i=0;i<N;i++)for(const lato of[0,1]){const m=pan[i].m.material[lato],si=lato===0&&i>=1&&i<33,k=i===1?31:Math.max(0,i-2),dq=lato?DORSI.indexOf(i):-1,
  u={uPerc,uAv,uPareti:dq<0?uPareti:uPareti2,uViv,uLampo,uVoce,uDo:{value:si||dq>=0?1:0},uSi:{value:si?1:0},uTinta:{value:i===1?new THREE.Vector3(2.3,.98,.72):new THREE.Vector3(1,.50,.37)},uCella:{value:dq<0?new THREE.Vector4((k%8)/8,1-((k>>3)+1)/4,1/8,1/4):new THREE.Vector4(dq/6,0,1/6,1)}};
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);
    s.fragmentShader='uniform float uPerc,uAv,uViv,uSi,uLampo,uVoce,uDo;uniform sampler2D uPareti;uniform vec4 uCella;uniform vec3 uTinta;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    {vec3 c=pow(diffuseColor.rgb,vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11)),o=smoothstep(.14,.4,c.r-c.b)*smoothstep(.52,.68,c.r)*step(c.b,c.g+.12);
      diffuseColor.rgb=pow(clamp(mix(c,vec3(l),.13*o),0.,1.),vec3(2.2));}
    if(uViv>0.){ /* piu' saturazione dove c'e' colore, neri piu' fondi, carta intatta */
      vec3 c=pow(diffuseColor.rgb,vec3(1./2.2));float a=max(c.r,max(c.g,c.b)),b=min(c.r,min(c.g,c.b)),l=dot(c,vec3(.3,.59,.11));
      vec3 v=mix(vec3(l),c,1.+.28*smoothstep(.12,.36,a-b)*(1.-.75*smoothstep(.1,.35,c.r-c.b)));v=mix(v,v*v*(3.-2.*v),.28*(1.-smoothstep(.55,.86,b)));
      diffuseColor.rgb=pow(clamp(mix(c,v,uViv),0.,1.),vec3(2.2));}
    if(uPerc*uSi>0.){vec2 w=texture2D(uPareti,uCella.xy+clamp(vUv,.002,.998)*uCella.zw).rg;float e=w.r*(1.-smoothstep(uAv*1.012-.01,uAv*1.012-.002,w.g));
      diffuseColor.rgb*=mix(vec3(1.),uTinta,e*uPerc);}
    if(uLampo*uDo>0.){vec3 w=texture2D(uPareti,uCella.xy+clamp(vUv,.002,.998)*uCella.zw).rgb;diffuseColor.rgb*=mix(vec3(1.),uTinta,w.r*uLampo*step(abs(w.b*255.-uVoce),2.5));}`)}}
const FD=window.PERCORSO||[],FN=FD.length/4,fg=new THREE.BufferGeometry(),fp=new Float32Array(FN*6),fc=new Float32Array(FN*3);
{const ix=[];for(let i=0;i<FN-1;i++)ix.push(i*2,i*2+1,i*2+2,i*2+2,i*2+1,i*2+3);fg.setIndex(ix);fg.setAttribute('position',new THREE.BufferAttribute(fp,3))}
/* pressione del pennino: pieno sulle parole, un filo nei salti; il tremito e' fisso, non cambia a ogni disegno */
const caso=i=>{const v=Math.sin(i*127.1)*43758.5453;return v-Math.floor(v)},onde=(x)=>{const i=Math.floor(x),f=smooth(x-i);return lerp(caso(i),caso(i+1),f)};
const pres=new Float32Array(FN);{const R0=7;for(let i=0;i<FN;i++){let a=0,n=0;for(let k=-R0;k<=R0;k++){const j=clamp(i+k,0,FN-1),w=R0+1-Math.abs(k);a+=w*(FD[j*4+3]?.13:1);n+=w}
  pres[i]=a/n*(.62+.62*onde(i*.09))*Math.min(1,.25+i/10,.12+(FN-1-i)/10)}}
const filoM=new THREE.MeshBasicMaterial({color:new THREE.Color(0x15181a).convertSRGBToLinear(),transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false});
const filo=new THREE.Mesh(fg,filoM);filo.frustumCulled=false;filo.visible=false;filo.renderOrder=2;gruppo.add(filo);
const testa=new THREE.Mesh(new THREE.CircleGeometry(1,28),new THREE.MeshBasicMaterial({color:new THREE.Color(0x15181a).convertSRGBToLinear(),transparent:true,depthTest:false}));testa.rotation.x=-PI/2;testa.renderOrder=3;testa.visible=false;gruppo.add(testa);
let ultimoC=null;
function stendiFilo(){
  if(!ultimoC||!FN)return;const{c,f}=ultimoC,L=perc.largo=clamp(ce.d*.00115,.045,.5),a0=st.eng===2?primo[st.a]:0,b0=st.eng===2?ultimo[st.b]:35;
  for(let i=0;i<FN;i++){const k=i*4;posa(f,c,FD[k],W*(1-FD[k+1]/2000),H*FD[k+2]/2000);const q=i*3,o=T*.49+.035;fc[q]=P[0]-P[3]*o;fc[q+1]=P[2]-P[5]*o;fc[q+2]=-(P[1]-P[4]*o)}
  for(let i=0;i<FN;i++){const p=Math.max(0,i-1)*3,n=Math.min(FN-1,i+1)*3,q=i*3,pg=FD[i*4];let tx=fc[n]-fc[p],tz=fc[n+2]-fc[p+2];const l=Math.hypot(tx,tz)||1;
    const w=(pg<a0||pg>b0)?0:Math.max(L*.12,L*.72*pres[i])/l,wa=w*(.86+.28*caso(i)),wb=w*(.86+.28*caso(i+9001));
    fp[i*6]=fc[q]-tz*wa;fp[i*6+1]=fc[q+1];fp[i*6+2]=fc[q+2]+tx*wa;fp[i*6+3]=fc[q]+tz*wb;fp[i*6+4]=fc[q+1];fp[i*6+5]=fc[q+2]-tx*wb}
  fg.attributes.position.needsUpdate=true;
}
/* la voce scelta nell'indice si accende quando il foglio e' fermo, poi si spegne */
const lampo={attesa:0,t:-1};
function accendi(id){lampo.attesa=id;lampo.t=-1;uLampo.value=0}
function giraLampo(dt,fermo){
  if(lampo.attesa&&fermo){uVoce.value=lampo.attesa;lampo.attesa=0;lampo.t=0}
  if(lampo.t<0)return false;lampo.t+=dt;const t=lampo.t;uLampo.value=t<.45?smooth(t/.45):t<2.3?1:1-smooth((t-2.3)/1.5);if(t>3.8){lampo.t=-1;uLampo.value=0}return true}
function giraPerc(dt){ // true se c'e' qualcosa da ridisegnare
  const v=st.modo==='mappa'&&perc.on,ferma=v&&!anima&&st.eng>0&&st.f===1;let m=false;
  const va=(k,o,s)=>{const a=perc[k];if(a===o)return;perc[k]=a<o?Math.min(o,a+dt*s):Math.max(o,a-dt*s);m=true};
  va('forza',v?1:0,1.4);const f0=perc.filo;va('filo',ferma?1:0,2.2);
  if(ferma&&perc.av<1){perc.av=quieto?1:Math.min(1,perc.av+dt*perc.corre/26);m=true;const i=FD[Math.min(FN-1,perc.av*FN|0)*4];$('dove').textContent=perc.av<1?'Lettura, '+(i===1?'introduzione':i===32?'indice':'pagina '+i):scritta();if(perc.av===1)perc.corre=1}
  if(!v&&perc.forza===0)perc.av=0;
  if(perc.filo>0&&(f0===0||Math.abs(perc.largo-clamp(ce.d*.00115,.045,.5))>perc.largo*.06)){stendiFilo();m=true}
  uPerc.value=smooth(perc.forza);uAv.value=perc.av;filo.visible=perc.filo>0;filoM.opacity=.97*smooth(perc.filo);
  const n=Math.min(FN-1,perc.av*FN|0);fg.setDrawRange(0,n*6);
  const g=FD[n*4],vis=st.eng===1||(g>=primo[st.a]&&g<=ultimo[st.b]);testa.visible=filo.visible&&perc.av<1&&vis;if(testa.visible){testa.position.set(fc[n*3],fc[n*3+1]+.05,fc[n*3+2]);testa.scale.setScalar(perc.largo*(.5+.7*pres[n]))}
  return m;
}

/* ---------- stato ---------- */
const fogli=[[[0]],[[0,1]]];
for(let i=1;i<35;i+=2)fogli[0].push([i,i+1]); fogli[0].push([35]);
for(let i=2;i<36;i+=2)fogli[1].push([i,i+1]);
const st={modo:'testo',pos:0,mpos:{testo:0,grafica:0},faccia:0, par:0,asse:'L',t:Array(19).fill(0),q:0,p:0,f:0,psi:0,eng:0,a:0,b:0,op:null,ta:0,tb:3,fuoco:0,gir:0,l:[1,1,1],k:[0,0,0,0],off:[0,0,0,0],anc:0,v:[],nb:0,chiude:false,rig:Array(19).fill(false)};
/* il prototipo in mano: q = com'e' girato, qT = dove lo porta il dito. fase: mano, torna (si posa).
   lato: i paralleli ripiegati stanno sempre dietro a chi guarda; passano dall'altra parte quando il foglio e' di taglio, e non si vede */
const capo={on:false,sotto:false,lato:1,fase:'',q:new THREE.Quaternion(),qT:new THREE.Quaternion(),da:new THREE.Quaternion(),d:0,v:0,verso:1,io:false},centro={mx:0,my:0,lx:1,ly:1,r:1,bz:0,suolo:0},asseV=new THREE.Vector3(1,0,0);
const fermoQ=new THREE.Quaternion(),mezzoGiro=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),Math.PI),giroPiano=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI),qa=new THREE.Quaternion(),va=new THREE.Vector3(),vb=new THREE.Vector3();
let presa=null,sporco=true,vel=1,velM=1,anima=false,comando=0; const vc={x:0,y:0,z:0,d:0,yaw:0,pit:0};
const asseDi=(par,pos)=>{if(!par)return'L';const h=2*pos-1;return h===9||h===25?'B':h===17?'T':'R'};
const quanti=()=>fogli[st.par].length;

/* ---------- geometria: libro sfogliato ---------- */
const K=48;
function curva(t,S0,mole){ // profilo di un foglio in rotazione attorno alla piega
  const x=new Float32Array(K+1),z=new Float32Array(K+1),a=new Float32Array(K+1);
  for(let i=0;i<=K;i++){const s=i/K; a[i]=PI*smooth(clamp(t*(1+mole)-mole*(1-s)));
    if(i){const m=(a[i]+a[i-1])/2;x[i]=x[i-1]+Math.cos(m)*S0/K;z[i]=z[i-1]+Math.sin(m)*S0/K}}
  return{x,z,a};
}
const P=[0,0,0,0,0,0,1,1,0];
function preparaLibro(){
  const F=fogli[st.par], fo=new Array(N), S0=st.asse==='L'||st.asse==='R'?W:H; let voltati=0,quota=0;
  F.forEach((f,j)=>{const t=j<st.t.length?st.t[j]:0; for(const i of f){fo[i]=j;voltati+=t}});
  const cur=F.map((f,j)=>{const t=st.t[j];return t>0&&t<1?curva(t,S0,(st.rig[j]?.05:f.length===1?.1:.42)):null});
  const ap=smooth(Math.min(voltati,N-voltati)/1), z0=(N-voltati)*T, z1=voltati*T, gola=.42*(z0+z1);
  return{fo,S0,cur,ap,k0:z0>0?gola/z0:1,k1:z1>0?gola/z1:1,voltati};
}
function libro(c,i,X,Y){
  const x=i%2?W-X:X,y=Y,A=st.asse, s=A==='L'?x:A==='R'?W-x:A==='B'?y:H-y, t=st.t[c.fo[i]], S0=c.S0;
  let cx,cz,ph; const C=c.cur[c.fo[i]];
  if(C){const u=s/S0*K,k=Math.min(K-1,u|0),w=u-k;cx=lerp(C.x[k],C.x[k+1],w);cz=lerp(C.z[k],C.z[k+1],w);ph=lerp(C.a[k],C.a[k+1],w)}
  else{ph=t>.5?PI:0;cx=t>.5?-s:s;cz=0}
  const e0=Math.exp(-s/1.5),e1=e0;
  const su0=N-c.voltati, prof0=Math.max(0,i-c.voltati), prof1=Math.max(0,c.voltati-1-i);
  /* la copertina e' rigida: cio' che le sta sotto resta piatto quanto lei, e si gonfia solo quando si scopre */
  const libera=(cop,altra)=>i===cop||c.fo[i]===c.fo[cop]?0:smooth(altra), am0=c.ap*(.05+.29*libera(0,st.t[c.fo[0]]-t)), am1=c.ap*(.05+.29*libera(35,t-st.t[c.fo[35]]));
  const forma=(q,am,pr)=>am*Math.exp(-pr/3)*(q/S0)*Math.exp(1-3*q/S0)*2.7;
  const d0=(N-i-.5)*T*(1-c.ap*(1-c.k0)*e0)+forma(s,am0,prof0), d1=(i+.5)*T*(1-c.ap*(1-c.k1)*e1)+forma(s,am1,prof1);
  const cc=Math.cos(ph),sc=Math.sin(ph), d=d0*(1+cc)/2-d1*(1-cc)/2;
  /* la radice del foglio in moto resta all'altezza della gola, non affonda nella pila */
  const g0=(N-c.voltati)*T*(1-c.ap*(1-c.k0)), g1=c.voltati*T*(1-c.ap*(1-c.k1)), alza=Math.max(g0,g1)*sc*sc;
  let q=cx-sc*d, z=cz+cc*d+alza, nq=-sc, nz=cc;
  /* dove la pila si stringe, si assottigliano anche i fogli */
  P[7]=Math.min(1,(1-c.ap*(1-c.k0)*e0)*(1+cc)/2+(1-c.ap*(1-c.k1)*e1)*(1-cc)/2);
  /* pendenza delle ondulazioni a riposo */
  if(!C){const ds=.05,E0=Math.exp(-(s+ds)/1.5),f=t>.5?1:0,pr=f?prof1:prof0,b=(f?(i+.5):(N-i-.5))*T,k=f?c.k1:c.k0;
    const o2=forma(s+ds,f?am1:am0,pr);
    const z2=b*(1-c.ap*(1-k)*E0)+o2, sl=(z2-(f?d1:d0))/ds; const L=1/Math.hypot(1,sl); nq=(f?1:-1)*sl*L; nz=(f?-1:1)*L;}
  const segno=i%2?-1:1; // pari: retro verso l'alto
  if(A==='L'){P[0]=q;P[1]=y;P[3]=nq*segno;P[4]=0}
  else if(A==='R'){P[0]=W-q;P[1]=y;P[3]=-nq*segno;P[4]=0}
  else if(A==='B'){P[0]=x;P[1]=q;P[3]=0;P[4]=nq*segno}
  else{P[0]=x;P[1]=H-q;P[3]=0;P[4]=-nq*segno}
  P[2]=z;P[5]=nz*segno;
  P[6]=1-.36*c.ap*Math.exp(-s/.6);
}

/* ---------- geometria: nastro dispiegato ---------- */
const riga=i=>i<10?0:i<18?1:i<26?2:3, base=[26,18,10,0], conta=[10,8,8,10];
const RES=.06; // le pieghe non si stendono mai del tutto
/* la carta s'incurva solo quando le pagine hanno spazio: nel pacchetto chiuso restano parallele */
const bomba=f=>{const o=clamp((f-PI/2)/(PI/2-RES));return 7*o*o*(1-o)};
/* Un gesto in due tempi: il pacchetto si alza tutto insieme fino a meta', poi le pieghe si aprono una dopo l'altra.
   s = posto nella fila (0 la prima); la prima raccoglie la velocita' del pacchetto, cosi' non c'e' sosta */
function onda(u,s,alto,basso_,P1,LL){
  if(u<=P1){const x=clamp(u/P1);return basso_+(PI/2-basso_)*x*x*(2.4-1.4*x)}
  const y=clamp((u-P1-(1-P1-LL)*s)/LL),v=.6*LL/P1*clamp(1-s*5);
  return PI/2+(alto-PI/2)*clamp((y*y*y-2*y*y+y)*v+y*y*(3-2*y));
}
const spess=f=>f<=PI/2?1:Math.max(0,1-(f-PI/2)/(PI/2-RES)), ombraP=f=>clamp(1-2.4*Math.abs(Math.cos(f)))*Math.sin(f);
/* posto di ogni tenda lungo il nastro: fascia 1 dalla copertina, poi 2, 3 e 4; le due pagine di ogni svolta si muovono insieme */
const posto=(r,m)=>(4-m)/4; // le quattro fasce insieme: le pieghe restano allineate e nessuna pagina finisce davanti alle altre
function preparaMappa(){
  const c={ah:onda(st.p,0,PI-RES,0,.3,.42)},AV=[0,1].map(s=>onda(st.q,s,PI,0,.34,.52));
  c.F=[];c.X=[];
  for(let r=0;r<4;r++){const F=[],X=[];let x=0;for(let k=0;k<10;k++){const a=c.ah<=PI/2?c.ah:onda(st.p,posto(r,k>>1),PI-RES,0,.3,.42);F.push(a);X.push(x);x+=W*Math.cos(PI-a)+T*spess(a)}c.F.push(F);c.X.push(X)}
  /* le svolte 9|10, 17|18, 25|26 restano unite: ogni fascia si appoggia alla precedente */
  const s1=c.X[0][0]-c.X[1][0],s2=s1+c.X[1][7]-c.X[2][7],s3=s2+c.X[2][0]-c.X[3][0];[0,s1,s2,s3].forEach((s,r)=>{for(let k=0;k<10;k++)c.X[r][k]+=s+W+.5*T});
  c.AV=AV;c.WV=AV.map(a=>a<=PI/2?1:Math.sin(a));c.AY=[0,2*H*Math.max(0,-Math.cos(AV[0]))];
  c.fu=st.f; return c;
}
function mappa(c,i,X,Y){
  P[8]=0;
  const r=riga(i),j=3-r,odd=r%2; let k; if(r===0)k=9-i;else if(r===1)k=i-10;else if(r===2)k=25-i;else k=i-26;
  const ah=c.F[r][k],xl=odd?W-X:X, yl=odd?H-Y:Y, a1=ah<PI/2?ah:PI-ah, b1=PI-ah, tb=k%2===0;
  /* piega orizzontale */
  let x,z=tb?0:W*Math.sin(b1);
  const dx=Math.cos(tb?b1:a1), dz=tb?Math.sin(b1):-Math.sin(a1), kk=bomba(ah)*pan[i].arco, arco=kk*Math.sin(PI*xl/W);
  if(c.ah<=PI/2){const off=(k+.5)*T;x=W+(tb?0:W*Math.cos(b1))+Math.sin(ah)*off;z+=Math.cos(ah)*off}else x=c.X[r][k];
  x+=dx*xl-dz*arco; z+=dz*xl+dx*arco;
  let nx=-dz,nz=dx; const da=kk*Math.cos(PI*xl/W)*PI/W; {const a=nx-da*dx,b=nz-da*dz;nx=a;nz=b}
  const alt=Math.max(.1,W*Math.sin(b1)); P[6]=1-.5*ombraP(ah)*Math.pow(1-clamp(z/alt),1.4);
  /* piega verticale tra le fasce: anche qui la seconda coppia segue la prima */
  const g=j>>1,av=c.AV[g],va=av<PI/2?av:PI-av, vb=PI-av, tv=j%2===0;
  let y=H+c.AY[g]+(tv?0:H*Math.cos(vb)), zz=tv?0:H*Math.sin(vb);
  const dy=Math.cos(tv?vb:va), dzy=tv?Math.sin(vb):-Math.sin(va);
  y+=dy*yl-dzy*z; zz+=dzy*yl+dy*z;
  const bo=(base[r]+(tv?conta[r]:0))*T;
  if(c.AV[0]<=PI/2){y+=Math.sin(av)*bo;zz+=Math.cos(av)*bo}else y+=g?18*T*c.WV[0]+(bo-18*T)*c.WV[1]:bo*c.WV[0];
  let ny=-dzy*nz; nz=dy*nz;
  P[0]=x;P[1]=y;P[2]=zz;P[3]=nx;P[4]=ny;P[5]=nz;
}

/* ---------- geometria: una o piu' fasce aperte, il resto ripiegato dietro ----------
   Vista dal lato dei testi. Le tre svolte (9|10, 17|18, 25|26) sono pieghe a monte:
   cio' che non e' aperto resta in pacchetto sul rovescio della pagina d'estremita'. */
const primo=[0,10,18,26], ultimo=[9,17,25,35], colonna=i=>{const r=riga(i);return r===0?i-2:r===1?17-i:r===2?i-18:33-i};
const op=()=>st.op, su90=f=>f<=PI/2?f:PI-f;
/* telaio di una pagina distesa o in piega: origine sinistra (x,z), direzione, normale lato testo */
const Q={x:0,z:0,dx:1,dz:0,nx:0,nz:1,r:0,ao:1,arco:0,kd:0};
function telaio(i,c){
  const r=riga(i),k=colonna(i),o=c.o; Q.r=r;Q.arco=0;Q.ao=1;
  if(o&&o.k==='esce'&&o.r===r){ // la fascia nasce dal libro chiuso, in piedi sulle pieghe
    const m=i-primo[r],f=c.fT[(m+1)>>1],a=Math.max(f<PI/2?0:RES,su90(f)),b=PI-f,pari=i%2===0;
    /* nel verso di lettura della fascia le pagine vanno da sinistra a destra */
    const d=pari?b:a; let ox,oz=pari?W*Math.sin(b):0;
    let ux=Math.cos(d),uz=pari?-Math.sin(d):Math.sin(d);
    const off=(35-i+.5)*T; if(c.fT[0]<=PI/2){ox=(pari?0:W*Math.cos(b))-Math.sin(f)*off;oz+=Math.cos(f)*off}
    else{ox=-(35-primo[r]+.5)*T*spess(c.fT[0]);for(let j=0;j<m;j++){const g=c.fT[(j+1)>>1];ox+=W*Math.cos(PI-g)+T*spess(g)}}
    let nx=-uz,nz=ux; Q.arco=bomba(f); Q.piega=ombraP(f);
    if(r%2){ox=-ox-W*ux;ox=ox;Q.x=ox;Q.z=oz+W*uz;Q.dx=ux;Q.dz=-uz;Q.nx=-nx;Q.nz=nz}
    else{Q.x=ox;Q.z=oz;Q.dx=ux;Q.dz=uz;Q.nx=nx;Q.nz=nz}
    return;
  }
  Q.piega=0;
  const cs=Math.cos(RES),sn=Math.sin(RES),pari=((k%2)+2)%2===0;
  Q.x=k*W*cs;Q.z=pari?W*sn:0;Q.dx=cs;Q.dz=pari?-sn:sn;Q.nx=-Q.dz;Q.nz=cs;
}
/* Una fascia si chiude in un gesto solo: gira sotto la vicina e intanto si raccoglie a fisarmonica verso la pagina che le unisce.
   st.l = quanto e' aperta ogni piega tra due fasce, st.anc = la fascia che sta ferma. */
const fuori=r=>{let v=1;for(let k=Math.min(r,st.anc);k<Math.max(r,st.anc);k++)v*=smooth(st.l[k]);return v};
const RC=Math.cos(RES)*W, quotaB=m=>((m%2)+2)%2===0?W*Math.sin(RES):0; // quota della carta al bordo tra due pagine
/* fisarmonica della fascia legata alla piega n: per ogni pagina, da dove parte e dove arriva (s dalla pagina di raccordo in fuori, v verso chi guarda) */
function fisarmonica(n,t,sg,ul=4){
  const ce=n===1?0:7,u=clamp((t-.06)/.94),F=[0,1,2,3,4].map(p=>onda(u,Math.max(0,ul-p)/ul,PI-RES,0,.32,.44)),a0=F[ul],G=[];let s=0,v=0;
  for(let d=0;d<10;d++){
    const m0=ce?8-d:d,m1=ce?7-d:d+1,A=[d*RC,sg*quotaB(m0)],b=Math.atan2(sg*(quotaB(m1)-quotaB(m0)),RC);
    if(!d){G.push([A[0],A[1],1,0,A[0],A[1],0]);s=RC;v=sg*quotaB(m1);continue}
    const f=F[(d-1)>>1],su=d%2===1,k=smooth((f-PI/2)/(PI/2-RES)),be=lerp(su?PI-f:f>=PI/2?f-PI:-f,b,k*k*k);
    if(a0<=PI/2){const o=su?0:W,e=PI-a0;G.push([A[0],A[1],Math.cos(be-b),Math.sin(be-b),RC+o*Math.cos(e)+Math.sin(a0)*d*T,sg*quotaB(ce?7:1)+o*Math.sin(e)+Math.cos(a0)*d*T,ombraP(a0),be,b]);continue}
    s+=T*spess(f);G.push([A[0],A[1],Math.cos(be-b),Math.sin(be-b),s,v,ombraP(f),be,b]);s+=W*Math.cos(be);v+=W*Math.sin(be);
  }
  return G;
}
/* un parallelo di mezzo raccolto su un lato: le sue pagine si chiudono a fisarmonica sotto quella dell'aletta (k = quanto);
   cio' che viene dopo resta attaccato all'ultima pagina e si volta con lei, incurvandosi */
const NC=60;
function raccolta(r,sg){
  const giu=r>st.anc,l=giu?r-1:r,k=st.k[r],G=fisarmonica(l,1-k,-sg,3),g=G[7],v=clamp((g[7]-g[8])/(PI-g[8])),th=[],cx=[g[4]],cz=[g[5]],ds=10*RC/NC;
  const sp=sg<0?1.15*W*Math.sin(RES)*smooth(clamp((k-.45)/.4)):0;
  for(let n=0;n<=NC;n++)th.push(PI*clamp(v+.3*Math.sin(PI*v)*smooth(n/NC*1.3>1?1:n/NC*1.3)));
  for(let n=0;n<NC;n++){const h=(th[n]+th[n+1])/2;cx.push(cx[n]-Math.cos(h)*ds);cz.push(cz[n]-Math.sin(h)*ds)}
  return{ce:l===1?0:7,s2:-sg,G,th,cx,cz,ds,sp};
}
function raccogli(R,i,r){
  const v=R.ce?-1:1,s=R.ce?8*RC-P[0]:P[0],w=R.s2*P[2],a=v*P[3],b=R.s2*P[5],mia=riga(i)===r,d=mia?Math.abs(colonna(i)-R.ce):7;
  if(mia&&!d)return;const g=R.G[d];let S,w2,c,n;
  if(mia||s>=7*RC){c=g[2];n=g[3];S=g[4]+(s-g[0])*c-(w-g[1])*n;w2=g[5]+(s-g[0])*n+(w-g[1])*c}
  else{const u=(7*RC-s)/R.ds,m=Math.min(NC-1,u|0),q=u-m,h=lerp(R.th[m],R.th[m+1],q),e=w-g[1];c=Math.cos(h);n=Math.sin(h);S=lerp(R.cx[m],R.cx[m+1],q)-e*n;w2=lerp(R.cz[m],R.cz[m+1],q)+e*c}
  if(mia)P[6]*=1-.18*g[6]*(d%2?1-clamp((s-g[0])/W):clamp((s-g[0])/W));
  P[0]=R.ce?8*RC-S:S;P[2]=R.s2*(w2+R.sp);P[3]=v*(a*c-b*n);P[5]=R.s2*(a*n+b*c);
}
/* quante volte una fascia e' stata voltata dai paralleli raccolti tra lei e quella ferma */
const voltata=r=>{let v=0;for(let q=1;q<3;q++)if(q>Math.min(r,st.anc)&&q<Math.max(r,st.anc))v+=smooth(st.k[q]);return v>1?2-v:v};
function preparaFasce(){
  const o=st.op,c={o,fh:PI,fT:Array(6).fill(PI),fu:1-st.f,sg:(st.f>.5?1:-1)*(st.eng===2?capo.lato:1)};
  if(o){c.fT=c.fT.map((_,s)=>onda(o.t,s/5,PI-RES,0,.3,.46));c.fh=c.fT[0]}
  /* misura di cio' che si vede: cambia con dolcezza insieme alle pieghe */
  else{const e=Math.max(fuori(0)*(1-voltata(0)),fuori(3)*(1-voltata(3))),de=Math.max(fuori(0)*voltata(0),fuori(3)*voltata(3));let su=0,giu=0;for(let r=0;r<4;r++)if(r<st.anc)su+=fuori(r);else if(r>st.anc)giu+=fuori(r);
    c.rac=st.k.map((k,r)=>k>0?raccolta(r,c.sg):null);c.box=[-2*RC*e,(8+2*de)*RC,(3-st.anc-giu)*H,(4-st.anc+su)*H];
    c.fis=st.l.map((t,n)=>t>0&&t<1?fisarmonica(n,t,c.sg):null)}
  return c;
}
/* piega morbida: d = distanza dalla linea, z verso chi guarda; la carta s'incurva tra l'angolo alla piega e quello al lembo */
const G4=[0,0,0,0];
function gira(d,zr,zs,sg,a0,a1,L,nd,nz,spost){
  if(a0>=PI&&a1>=PI){G4[0]=-d;P[8]=-zs-spost;G4[1]=-zr;G4[2]=-nd;G4[3]=-nz;return}
  const k=(a1-a0)/L,h=a0+k*d; let o,g;
  if(Math.abs(k)<1e-5){o=d*Math.cos(a0);g=d*Math.sin(a0)}else{o=(Math.sin(h)-Math.sin(a0))/k;g=(Math.cos(a0)-Math.cos(h))/k}
  const zv=sg*zr+zs,nv=sg*nz,a=Math.cos(h),b=Math.sin(h);
  G4[0]=o+zv*b;G4[1]=sg*(-g+zv*a-spost*h/PI);P[8]=0;G4[2]=nd*a+nv*b;G4[3]=sg*(-nd*b+nv*a);
}
function fasce(c,i,X,Y){
  const o=c.o,sg=c.sg,rr=riga(i);P[6]=1;P[8]=0;
  /* q = l'ultima fascia che si vede o si muove andando verso la pagina; cio' che sta oltre e' un pacchetto dietro la sua estremita' */
  let e=o?o.r:st.anc;if(!o){while(e<rr&&st.l[e]>0)e++;while(e>rr&&st.l[e-1]>0)e--}
  const h=i<primo[e]?primo[e]:i>ultimo[e]?ultimo[e]:i,n=Math.abs(i-h);
  telaio(h,c);
  const pari=n%2===0,odd=e%2,u=pari?W-X:X,xl=odd?W-u:u,yl=odd?H-Y:Y,ar=Q.arco*pan[h].arco,k=(o?-n*T:0)+ar*Math.sin(PI*xl/W),da=ar*Math.cos(PI*xl/W)*PI/W,ve=pari?-1:1;
  let x=Q.x+Q.dx*xl+Q.nx*k,y=(3-e)*H+yl,z=Q.z+Q.dz*xl+Q.nz*k,nx=ve*(Q.nx-da*Q.dx),ny=0,nz=ve*(Q.nz-da*Q.dz);
  if(o)P[6]=1-.45*Q.piega*Math.pow(1-clamp(z/(W*.9)),1.4);
  else{
    P[8]=-n*T;let xm=x;
    for(let r=e;r!==st.anc;){
      const giu=r>st.anc,l=giu?r-1:r,t=st.l[l],ce=l===1?0:7;if(r!==e)xm=x; // il pacchetto gira insieme alla pagina che lo porta
      if(t<1){
        /* a fisarmonica: chi e' appeso all'ultima pagina la segue */
        const d=r===e?Math.abs(colonna(h)-ce):7,g=c.fis[l][d],v=ce?-1:1;
        if(d){const s=(ce?8*RC-x:x)-g[0],w=sg*z+P[8]-g[1],a=v*nx,b=sg*nz;P[8]=0;P[6]*=1-.3*g[6]*(d%2?s/W:1-s/W)*.6;
          const S=g[4]+s*g[2]-w*g[3],w2=g[5]+s*g[3]+w*g[2];x=ce?8*RC-S:S;z=sg*w2;nx=v*(a*g[2]-b*g[3]);nz=sg*(a*g[3]+b*g[2])}
        /* e intanto gira sotto, prima dal lato della pagina di raccordo */
        const m=clamp(xm/(8*RC)),B=.2,D=l===1?m:1-m,uu=clamp(t/.86),a=q=>PI*(1-smooth(clamp(q*(1+B)-B*D))),ye=(3-l)*H,w=giu?-1:1;
        gira(w*(y-ye),z,P[8],sg,a(uu),a(uu-.07*(1-uu)*Math.min(1,uu*6)),H,w*ny,nz,T+(sg<0?W*Math.sin(RES)*2.4:0));y=ye+w*G4[0];z=G4[1];ny=w*G4[2];nz=G4[3];
      }
      /* negli ultimi istanti il pacchetto si adagia, parallelo, dietro la pagina di raccordo */
      if(t<.12){const nn=Math.abs(i-(giu?ultimo[r-1]:primo[r+1])),B=smooth(1-t/.12),m=x/RC,k=Math.floor(m),cu=Q.arco*pan[giu?ultimo[r-1]:primo[r+1]].arco*Math.sin(PI*clamp(m-k));
        z=sg*lerp(sg*z+P[8],-nn*T+sg*(lerp(quotaB(k),quotaB(k+1),m-k)+cu),B);P[8]=0}
      const R=c.rac[r];if(R){P[0]=x;P[2]=z;P[3]=nx;P[5]=nz;raccogli(R,i,r);x=P[0];z=P[2];nx=P[3];nz=P[5]}
      r+=giu?-1:1;
    }
  }
  P[0]=x;P[1]=y;P[2]=z;P[3]=nx;P[4]=ny;P[5]=nz;
}
/* centra il foglio sul tavolo, lo volta (fl) e lo ruota (psi) */
const CN=96;
function voltacarta(c){
  const u=c.fu,B=.6,ds=c.L/CN;c.th=[];c.cx=[0];c.cz=[0];
  for(let n=0;n<=CN;n++)c.th.push(PI*smooth(clamp(u*(1+B)-B*n/CN)));
  for(let n=0;n<CN;n++){const h=(c.th[n]+c.th[n+1])/2;c.cx.push(c.cx[n]+Math.cos(h)*ds);c.cz.push(c.cz[n]-Math.sin(h)*ds)}
  const m=c.cx.reduce((a,b)=>a+b)/c.cx.length,g=Math.min(...c.cz);c.cx=c.cx.map(v=>v-m);c.cz=c.cz.map(v=>v-g);
}
function posa(fn,c,i,X,Y){
  fn(c,i,X,Y);if(st.eng===2)P[8]*=capo.lato; let x=P[0]-c.mx,y=P[1]-c.my,z=P[2]+P[8],nx=P[3],ny=P[4],nz=P[5];
  if(c.fu>0){let a=-1,b=0,x0=-x,z0=0;if(c.fu===1)z-=2*P[8]; // tutto voltato
    if(c.fu<1){const g=clamp((x/c.L+.5))*CN,n=Math.min(CN-1,g|0),k=g-n,h=lerp(c.th[n],c.th[n+1],k);a=Math.cos(h);b=Math.sin(h);z+=P[8]*(a-1);x0=lerp(c.cx[n],c.cx[n+1],k);z0=lerp(c.cz[n],c.cz[n+1],k)}
    x=x0+z*b;z=z0+z*a;const m=nx;nx=m*a+nz*b;nz=-m*b+nz*a}
  if(c.ps){const a=Math.cos(c.ps),b=Math.sin(c.ps),q=x;x=q*a-y*b;y=q*b+y*a;const m=nx;nx=m*a-ny*b;ny=m*b+ny*a}
  P[0]=x+W/2;P[1]=y+H/2;P[2]=z+c.dz;P[3]=nx;P[4]=ny;P[5]=nz;
}
function preparaPosa(fn,c){
  let ax=1e9,bx=-1e9,ay=1e9,by=-1e9,m=1e9,t=1e9; c.mx=c.my=c.dz=0;c.ps=smooth(st.psi)*PI;
  for(let i=0;i<N;i++)for(const X of[0,W])for(const Y of[0,H]){fn(c,i,X,Y);ax=Math.min(ax,P[0]);bx=Math.max(bx,P[0]);ay=Math.min(ay,P[1]);by=Math.max(by,P[1])}
  if(c.box)[ax,bx,ay,by]=c.box;c.mx=(ax+bx)/2;c.my=(ay+by)/2;c.L=bx-ax;if(c.fu>0&&c.fu<1)voltacarta(c);
  for(let i=0;i<N;i++)for(const X of[0,W])for(const Y of[0,H]){posa(fn,c,i,X,Y);if(!c.box||riga(i)===st.anc)m=Math.min(m,P[2]);t=Math.min(t,P[2])}
  c.dz=T/2-m;c.suolo=c.box?Math.min(0,t+c.dz-T/2):0;return c;
}
const inMappa=()=>st.eng>0;
/* ogni pagina e' unita alla successiva: di lato, o sopra e sotto alle tre svolte. I due bordi si incontrano a meta' strada e la carta li segue dolcemente */
const molla=passo.map(t=>Math.pow(1-t,4));
/* c: libro sfogliato. Il leporello e' un foglio solo, quindi anche mentre una pagina gira resta attaccata a quella accanto.
   Il foglio in volo conserva forma e spessore: e' la pagina ferma a seguirlo vicino alla piega. Da fermo non si tocca nulla, e il taglio tiene i suoi colori */
function cuci(c){
  const volo=j=>{const t=st.t[j]||0;return t>0&&t<1&&!st.rig[j]&&!st.blocco?smooth(Math.min(1,t*(1-t)*9)):0};
  /* tutti i fogli in volo nascono dalla stessa linea, come un ventaglio, alla quota della pila piu' alta: ognuno si sposta tutto intero.
     Le pagine ferme accanto li raggiungono, ma solo alzandosi o sporgendosi verso la piega: la pila non si schiaccia e non arretra */
  const V2=V*V*3,fuori=[],perVerticale=st.asse==='B'||st.asse==='T'; // conta solo la piega attorno a cui si gira
  if(c){const rad={},volano=[],ferme=[],pt=(j,k)=>[0,1,2].map(z=>(pan[j].pos[k*3+z]+pan[j].pos[k*3+V2+z])/2);
    for(let i=0;i<N-1;i++){const a=c.fo[i],b=c.fo[i+1];if(a===b)continue;const va=volo(a),vb=volo(b);if(!va&&!vb)continue;
      const sv=i===9||i===17||i===25;if(sv!==perVerticale)continue;const y0=i===17?G:0,m=G/2,ia=t=>sv?(y0?G-t:t)*V+m:m*V+t,ib=t=>sv?(y0?G-t:t)*V+G-m:m*V+G-t;
      const lato=(j,x0,p,v)=>{if(v){if(!rad[j]){rad[j]={v,l:[]};volano.push(j)}rad[j].l.push({i:x0?i+1:i,sv,y0,x0,p})}};
      const A=pt(i,ia(0)),B=pt(i+1,ib(0));lato(a,0,A,va);lato(b,G,B,vb);
      if(va&&vb)continue;const F=va?B:A,I=va?pt(i+1,ib(4)):pt(i,ia(4)),x=F[0]-I[0],z=F[2]-I[2],l=Math.hypot(x,z)||1;fuori[i]=[x/l,z/l];ferme.push({p:F,o:fuori[i],dopo:!!va})}
    if(volano.length&&ferme.length){const n=ferme.length,R=[0,1,2].map(k=>k===1?Math.max(...ferme.map(f=>f.p[1])):ferme.reduce((s,f)=>s+f.p[k],0)/n),o=ferme[0].dopo?ferme[0].o.map(v=>-v):ferme[0].o; // o: verso le pagine successive
      volano.sort((a,b)=>a-b).forEach((j,m)=>{const{v,l}=rad[j],k=(m-(volano.length-1)/2)*2*T,M=[0,1,2].map(z=>l.reduce((s,e)=>s+e.p[z],0)/l.length),d=[R[0]+o[0]*k-M[0],R[1]-M[1],R[2]+o[1]*k-M[2]].map(x=>x*v);
        d[perVerticale?0:2]=0;if(Math.hypot(...d)>2.5)return;
        for(const{i,sv,y0,x0}of l){const A=pan[i].pos;for(let t=0;t<V&&molla[t]>=.002;t++)for(let e=0;e<V;e++){const p=(sv?(y0?G-t:t)*V+e:e*V+(x0?G-t:t))*3;for(const L of[0,V2])for(let z=0;z<3;z++)A[p+L+z]+=d[z]*molla[t]}}})}}
  const M=V*V,D=[0,0,0];
  for(let i=0;i<N-1;i++){
    const sv=i===9||i===17||i===25,y0=i===17?G:0,A=pan[i].pos,B=pan[i+1].pos;let fA=1,fB=1,stretta=false;
    if(c){if(c.fo[i]===c.fo[i+1]||sv!==perVerticale)continue;const va=volo(c.fo[i]),vb=volo(c.fo[i+1]);if(!(va+vb))continue;stretta=!!(va&&vb);const m=Math.max(va,vb)*2/(va+vb);fA=vb*m;fB=va*m}
    for(let e=0;e<V;e++){
      const a=(sv?y0*V+e:e*V)*3,b=(sv?y0*V+G-e:e*V+G)*3;let q=0;
      for(let k=0;k<3;k++){D[k]=(B[b+k]+B[b+k+M*3]-A[a+k]-A[a+k+M*3])/4;q+=D[k]*D[k]}
      if(q<1e-7||q>4||stretta&&q>.01)continue;const pz=c?1-smooth(clamp(Math.sqrt(q)-1)):1,sporge=c&&fuori[i]?+((fA>fB?1:-1)*(D[0]*fuori[i][0]+D[2]*fuori[i][1])>0):1;
      for(let t=0;t<V;t++){const f=molla[t]*pz;if(molla[t]<.002)break;
        const p=(sv?(y0?G-t:t)*V+e:e*V+t)*3,r=(sv?(y0?G-t:t)*V+G-e:e*V+G-t)*3;
        for(let k=0;k<3;k++){const d=D[k]*f;const u=!c?[d*fA,-d*fB]:k===1?(d>0?[d*fA,0]:[0,-d*fB]):fuori[i]?[d*fA*sporge,-d*fB*sporge]:[d*fA,-d*fB];A[p+k]+=u[0];A[p+k+M*3]+=u[0];B[r+k]+=u[1];B[r+k+M*3]+=u[1]}}
    }
  }
}
function aggiorna(){
  const mp=inMappa(), f0=st.eng===1?mappa:fasce, c=mp?preparaPosa(f0,st.eng===1?preparaMappa():preparaFasce()):preparaLibro(), fn=mp?(c,i,X,Y)=>posa(f0,c,i,X,Y):libro, n=V*V, h0=T*.49;
  ultimoC=mp?{c,f:f0}:null; const suolo=mp&&c.suolo||0;
  let ax=1e9,bx=-1e9,ay=1e9,by=-1e9,bz=0;
  for(let i=0;i<N;i++){const{pos,nor,col,g}=pan[i];
    for(let b=0;b<V;b++)for(let a=0;a<V;a++){
      P[7]=1;fn(c,i,passo[a]*W,passo[b]*H);
      const h=h0*P[7],k=(b*V+a)*3,k2=k+n*3,x=P[0],y=P[1],z=P[2],nx=P[3],ny=P[4],nz=P[5],o=P[6]*(1-.1*Math.exp(-passoB[a]*W/.2));
      pos[k]=x-nx*h;pos[k+1]=z-nz*h;pos[k+2]=-(y-ny*h);nor[k]=-nx;nor[k+1]=-nz;nor[k+2]=ny;
      pos[k2]=x+nx*h;pos[k2+1]=z+nz*h;pos[k2+2]=-(y+ny*h);nor[k2]=nx;nor[k2+1]=nz;nor[k2+2]=-ny;
      col[k]=col[k+1]=col[k+2]=col[k2]=col[k2+1]=col[k2+2]=o;
      if(x<ax)ax=x;if(x>bx)bx=x;if(y<ay)ay=y;if(y>by)by=y;if(z>bz)bz=z;
    }
    if(!mp)g.attributes.position.needsUpdate=g.attributes.normal.needsUpdate=g.attributes.color.needsUpdate=true; g.boundingSphere=null;
  }
  if(!mp)cuci(c);
  if(mp){cuci();for(const p of pan)p.g.attributes.position.needsUpdate=p.g.attributes.normal.needsUpdate=p.g.attributes.color.needsUpdate=true}
  tagli();
  Object.assign(centro,{mx:(ax+bx)/2,my:(ay+by)/2,lx:bx-ax,ly:by-ay,r:Math.hypot(bx-ax,by-ay)/2+(bz-suolo)*1.1+2,bz,suolo});
  ampio=Math.max(bx-ax,by-ay);illumina();
}
/* gira il leporello attorno al suo centro; e' il piano a scendere, non il foglio a salire. Poi luci e ombre */
function illumina(){
  const{mx,my,lx,ly}=centro,lz=(centro.bz-centro.suolo)/2,zc=centro.suolo+lz,e=new THREE.Matrix4().makeRotationFromQuaternion(capo.q).elements,
    mezza=Math.abs(e[1])*lx/2+Math.abs(e[5])*lz+Math.abs(e[9])*ly/2,s=Math.max(0,mezza-lz),suolo=centro.suolo-s,r=centro.r+2.2*s,alt=centro.bz+s-suolo,alto=smooth((alt-1.5)/26);
  gruppo.quaternion.copy(capo.q);gruppo.position.set(mx,zc,-my).applyQuaternion(capo.q).multiplyScalar(-1).add(va.set(mx,zc,-my));
  pav.position.y=suolo;pavMat.opacity=ombraBase*(1-.62*alto)*(1-.88*smooth((alt-22)/60));
  for(const l of luci){const sc=l.shadow.camera;l.target.position.set(mx,suolo,-my);l.position.set(mx+r*l.userData.a,suolo+r*1.7,-my+r*l.userData.b);
    sc.left=sc.bottom=-r;sc.right=sc.top=r;sc.near=.1;sc.far=r*4;sc.updateProjectionMatrix();
    l.shadow.radius=clamp(150/r,1.6,7)*(1+1.6*alto);l.shadow.bias=-.0004;l.shadow.normalBias=.014*r/20}
  R.shadowMap.needsUpdate=true;
}
const chiuso=()=>st.modo!=='mappa'&&(st.pos===0||st.pos===quanti());
/* passa alla modalita' della faccia opposta. Atlante: fronte e retro. Libro chiuso: copertina e quarta */
/* libro chiuso, subito in posizione */
function chiusoFermo(){st.asse=asseDi(st.par,st.pos||1);for(let j=0;j<st.t.length;j++)st.t[j]=j<st.pos?1:0;st.rig.fill(false);st.v.length=0;st.blocco=st.chiude=false;st.nb=st.pos}
/* a libro chiuso le due sezioni sono lo stesso oggetto: si passa dall'una all'altra senza che cambi nulla */
function sezioneChiusa(m){if(m===st.modo)return;const x0=centro.mx,y0=centro.my,fine=st.pos>0;st.modo=m;st.par=m==='testo'?0:1;st.pos=fine?quanti():0;chiusoFermo();capo.io=true;cambia();capo.io=false;
  aggiorna();sporco=false;ce.x+=centro.mx-x0;ce.y+=centro.my-y0;panx=pany=0;poni();cam.updateMatrixWorld(true)}
/* da che parte si apre: copertina verso sinistra = testi, verso destra = suminagashi; la quarta al contrario */
const daCheParte=(copertina,dx)=>copertina===dx<0?'testo':'grafica';
const riposo=()=>capo.sotto?mezzoGiro:fermoQ;
function altraFaccia(){
  const x0=centro.mx,y0=centro.my;
  if(st.modo==='mappa'){st.faccia=1-st.faccia;st.f=st.faccia;st.psi=giro_();panx=-panx}
  else{st.pos=st.pos?0:quanti();chiusoFermo()}
  capovolto=false;capo.io=true;cambia();capo.io=false;aggiorna();ce.x+=centro.mx-x0;ce.y+=centro.my-y0;
}
const destra=()=>{asseV.setFromMatrixColumn(cam.matrixWorld,0);asseV.y=0;return asseV.normalize()},
  suV=()=>vb.set(0,1,0).applyQuaternion(capo.q), // verso dove guarda la faccia di sopra
  rovescio=()=>suV().dot(va.copy(cam.position).sub(vb.clone().set(centro.mx,0,-centro.my)))<0;
/* si posa: parte dalla posizione esatta in cui e' stato lasciato e arriva dritto, senza salti */
function posati(v){comando=1.2;capo.fretta=false;capo.on=true;capo.fase='torna';capo.da.copy(capo.q);capo.d=1;capo.v=-Math.min(5,Math.abs(v||0))/Math.max(.6,2*Math.acos(clamp(Math.abs(capo.da.dot(riposo())))))}
function lascia(volta,v){
  if(!volta){posati(0);return}
  if(chiuso()||st.modo==='mappa'){const psi=st.psi;capo.lato*=-1;altraFaccia();capo.q.multiply(mezzoGiro);if(st.psi!==psi)capo.q.multiply(giroPiano);posati(v);return} // stesso oggetto, visto dall'altra parte: non cambia nulla sullo schermo
  capo.sotto=!capo.sotto;posati(v);capo.io=true;cambia();capo.io=false;if(capo.sotto)avviso('Volta di nuovo per tornare alla pagina che stavi guardando')} // libro aperto: resta com'e', se ne vede il dietro
function giraCapo(dt){
  if(!capo.on)return false;
  if(capo.fase==='mano')capo.q.slerp(capo.qT,1-Math.exp(-dt*24));
  else{const om=quieto?40:(capo.fretta?9:5.6)*Math.sqrt(vel),e=Math.exp(-om*dt),t=(capo.v+om*capo.d)*dt;capo.v=(capo.v-om*t)*e;capo.d=Math.max(0,(capo.d+t)*e-.07*dt); // si posa davvero, senza una coda infinita
    capo.q.copy(capo.da).slerp(riposo(),1-capo.d);
    if(!capo.d){capo.on=capo.fretta=false;capo.fase='';capo.q.copy(riposo())}}
  if(st.eng===2){const s=rovescio()?-1:1;if(s!==capo.lato){capo.lato=s;aggiorna()}}else capo.lato=1;
  illumina();return true}
let ampio=20,ombraBase=.34;

/* ---------- immagini ---------- */
const TL=new THREE.TextureLoader(), aniso=Math.min(8,R.capabilities.getMaxAnisotropy()), pochi=matchMedia('(max-width:860px)').matches, MAXHD=pochi?6:14;
const fig={}, hd=new Map();
const cfg=t=>{t.encoding=THREE.sRGBEncoding;t.anisotropy=aniso;return t};
let pronti=0;
const tutte=[];for(let i=0;i<N;i++)tutte.push('f'+i,'b'+i);
const mat=n=>pan[+n.slice(1)].m.material[n[0]==='f'?0:1];
const attesa=Promise.all(tutte.map(n=>new Promise(ok=>{
  const fine=()=>{pronti++;$('carica').querySelector('b').style.width=pronti/72*100+'%';ok()};
  TL.load((n[0]==='f'?'testi/':'grafica/')+n+'s.webp',t=>{fig[n]=cfg(t);mat(n).map=t;mat(n).needsUpdate=true;fine()},undefined,fine)})));
function chiediHD(l){
  l=l.slice(0,MAXHD);
  for(const n of l){ if(hd.has(n)){const e=hd.get(n);hd.delete(n);hd.set(n,e);continue}
    const e={t:null};hd.set(n,e);
    TL.load((n[0]==='f'?'testi/':'grafica/')+n+'.webp',t=>{if(hd.get(n)!==e){t.dispose();return}e.t=cfg(t);mat(n).map=t;dis=true},undefined,()=>{if(hd.get(n)===e)hd.delete(n)});}
  for(const[n,e]of hd){if(hd.size<=MAXHD+4)break;if(l.includes(n))continue;hd.delete(n);if(e.t){mat(n).map=fig[n];e.t.dispose()}}
}
const v3=new THREE.Vector3();
function visibili(){
  if(st.modo!=='mappa'&&!inMappa()){
    const F=fogli[st.par],p=st.pos,l=[],h=p?F[p-1].at(-1):-1;
    if(!p)l.push('b0');else if(p===F.length)l.push('b35');else{const s=st.par?'b':'f';l.push(s+h,s+(h+1));for(const d of[2,3,-1,-2])if(h+d>=0&&h+d<N)l.push(s+(h+d));}
    for(const n of['b0','b35'])if(!l.includes(n))l.push(n);return l;
  }
  if(st.eng===1&&(st.q<1||st.p<.98)||st.op)return[];
  const l=[];for(let i=0;i<N;i++){const a=pan[i].pos,k=((G/2)*V+G/2)*3;v3.set(a[k],a[k+1],a[k+2]);const d=v3.distanceTo(cam.position);v3.project(cam);
    const px=W/(2*d*Math.tan(cam.fov*PI/360))*innerHeight, sx=px/innerWidth*2;
    if(px>210&&Math.abs(v3.x)<1+sx&&Math.abs(v3.y)<1+px*1.4/innerHeight*1.2)l.push([Math.hypot(v3.x,v3.y),((st.f>.5)!==(st.eng===2&&voltata(riga(i))>.5)?'f':'b')+i,i]);}
  return l.filter(e=>st.eng===1||(e[2]>=primo[st.a]&&e[2]<=ultimo[st.b]&&(st.k[riga(e[2])]<1||e[2]===17||e[2]===18||e[2]===10||e[2]===25))).sort((a,b)=>a[0]-b[0]).map(e=>e[1]);
}

/* ---------- camera ---------- */
const co={x:W/2,y:H/2,z:0,d:90,yaw:0,pit:.95}, ce={...co}; let zoom=1,panx=0,pany=0,yaw=0,pit=null;
const stretto=()=>innerWidth/innerHeight<.8, basso=()=>innerHeight<=520, piccolo=()=>innerWidth<=860||basso();
function quadro(){ // inquadratura di partenza per ogni stato
  let x=W/2,y=H/2,w=W,h=H,p=1.0,ya=0;
  /* l'inquadratura cresce insieme al foglio */
  const apertura=()=>{const a=smooth(clamp(st.p*1.15)),b=smooth(st.q);w=lerp(2.2*W,10*W,a);h=lerp(1.5*H,4*H,b);p=lerp(1.02,1.32,a);if(stretto()){ya=PI/2*a;const s=Math.sin(ya),k=Math.cos(ya);[w,h]=[w*k+h*s,w*s+h*k]}};
  if(st.modo==='mappa'){ if(!modoPronto()){w=W*2;h=H*1.4;p=.8}
    else{const nr=st.tb-st.ta+1,es=st.op&&st.op.k==='esce'?Math.sin(PI*st.op.t):0;w=lerp((st.ta===0||st.tb===3?10:8)*W+(st.off.some(o=>o)&&st.ta===0&&st.tb===3&&!(st.off[1]&&st.off[2])?2*W:0),11*W,es);h=Math.min(4,nr+.8*es)*H;
      if(st.eng===2&&!st.op&&(st.a<st.ta||st.b>st.tb||st.a>st.ta||st.b<st.tb)){w=10*W;h=(Math.max(st.b,st.tb)-Math.min(st.a,st.ta)+1)*H} // si avvicina solo a pieghe finite
      p=lerp(1.32,1.02,es);if(st.eng===1)apertura();else if(stretto()){ya=PI/2;[w,h]=[h,w]}}}
  else{const F=fogli[st.par],n=st.pos; if(st.eng===1)apertura();else if(inMappa()){w=10*W;h=4*H;p=1.1}
    else if(n>0&&n<F.length){const a=asseDi(st.par,n);w=2*W;if(a==='L')x=0;if(a==='R')x=W;if(a==='B'){w=W;h=2*H;y=0}if(a==='T'){w=W;h=2*H;y=H}p=1.08}
    else if(n===F.length){x=st.par?1.5*W:-W/2;p=.92}
    else{p=.86;ya=-.32;w=W*1.25;h=H*1.14}
    if(stretto()){p=Math.max(p,1.12);if(!n||n===F.length)w=W*1.55}}
  {const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw));[w,h]=[w*c+h*s,w*s+h*c]}
  const tn=Math.tan(cam.fov*PI/360),mp=st.modo==='mappa',
    alto=basso()?(mp?.72:.74):stretto()?(mp?.66:.6):piccolo()?(mp?.62:.6):mp?.68:.66,
    largo=basso()?(mp?.74:.7):stretto()?(mp?lerp(.62,.88,Math.abs(Math.sin(yaw))):.9):piccolo()?(mp?.72:.8):mp?.76:.84,
    dd=Math.max(h*Math.sin(p)/2/tn/alto,w/2/tn/cam.aspect/largo)+h*(basso()?.1:.18);
  /* mentre il foglio si volta la camera arretra appena quanto serve */
  const v=Math.sin(PI*st.f);
  return{x,y,z:0,d:dd*(1+.78*v+.34*(st.eng===2?Math.max(0,...st.k.map(k=>Math.sin(PI*k))):0)),yaw:ya-(st.op?.07*Math.sin(PI*st.op.t):0),pit:p};
}
function mira(){const q=quadro();co.x=q.x+panx;co.y=q.y+pany;co.d=q.d/zoom*(1+(capo.on?.16*Math.sqrt(1-clamp(suV().y*vb.y))+(st.modo==='mappa'?.5:.1)*Math.abs(va.set(1,0,0).applyQuaternion(capo.q).z):0));co.yaw=q.yaw+yaw;co.pit=clamp(pit??(q.pit+.25*smooth((zoom-1)/1.4)),.18,1.55)}
function centra(){zoom=1;panx=pany=0;pit=null} // intero e al centro, senza perdere la rotazione scelta
function azzera(){centra();yaw=0}
/* giri completi tolti insieme a bersaglio e camera, cosi' non si riavvolge mai */
function normale(){while(yaw>PI+.01){yaw-=2*PI;ce.yaw-=2*PI}while(yaw<-PI+.01){yaw+=2*PI;ce.yaw+=2*PI}}
function poni(){const cp=Math.cos(ce.pit),sp=Math.sin(ce.pit),giu=ce.d*(basso()?.03:piccolo()?(st.modo==='mappa'?.02:.03):st.modo==='mappa'?-.004:.026)*sp;
  const tx=ce.x+Math.sin(ce.yaw)*giu,ty=ce.y-Math.cos(ce.yaw)*giu;
  cam.position.set(tx+ce.d*cp*Math.sin(ce.yaw),ce.d*sp,-ty+ce.d*cp*Math.cos(ce.yaw));cam.up.set(-Math.sin(ce.yaw)*sp,cp+.0001,-Math.cos(ce.yaw)*sp);cam.lookAt(tx,.3,-ty);cam.near=Math.max(.5,ce.d*.05);cam.far=ce.d*6;cam.updateProjectionMatrix();cam.updateMatrixWorld()}

/* ---------- regia ---------- */
const modoPronto=()=>st.t.every(t=>t===0);
function vai(dt){
  const D=quieto?20:.72*vel; let m=false;
  const verso=(k,o,dur)=>{const a=st[k];if(a===o)return false;const s=dt*D/dur;st[k]=a<o?Math.min(o,a+s):Math.max(o,a-s);m=true;return true};
  const tutte=st.ta===0&&st.tb===3&&!st.off.some(o=>o);
  if(st.modo==='mappa'){
    if(st.eng===0){
      if(!modoPronto()){chiudi(dt*D);m=true}
      else{m=true;if(tutte){st.eng=1;st.q=st.p=st.f=st.psi=0}
        else{const r=clamp(st.fuoco,st.ta,st.tb);st.eng=2;st.a=st.b=st.anc=r;st.l=[0,0,0];st.f=1;st.psi=r%2;st.op={k:'esce',r,t:0}}}
    }else if(st.eng===1){
      verso('q',1,2);if(st.q>.975)verso('p',1,3.4);const ok=st.q===1&&st.p===1;if(tutte){if(st.p>.9)verso('f',st.faccia,2.3);if(ok&&(st.f===0||st.f===1))verso('psi',giro_(),1.6)}else if(ok&&(st.f===0||st.f===1)){st.eng=2;st.a=0;st.b=3;st.op=null;st.l=[1,1,1];st.anc=clamp(st.fuoco,st.ta,st.tb);m=true}else if(ok)verso('f',st.f>.5?1:0,2.3)
    }else m=muovi(dt*D,verso,st.ta,st.tb,false)||m;
  }else if(st.eng===2){m=true;
    if(st.k.some(k=>k>0))stendi(dt*D,()=>0);else if(!st.op&&st.l.every(t=>t===1)){if(!verso('psi',0,1.2)){st.eng=1;st.q=st.p=1}}
    else{const r=clamp(st.fuoco,st.a,st.b);if(!muovi(dt*D,verso,r,r,true)&&st.op===null){st.eng=0;st.op=null;st.f=st.psi=0}}
  }else if(st.eng===1){m=true;if(!verso('psi',0,1.3)){verso('f',0,1.9);if(st.f<.14)verso('p',0,2.8);if(st.p<.02)verso('q',0,1.7);if(!st.f&&!st.p&&!st.q)st.eng=0}}
  else{
    const par=st.modo==='testo'?0:1, asse=asseDi(par,st.pos);
    const cambio=(par!==st.par||(asse!==st.asse&&st.pos>0))&&!modoPronto();
    if(!cambio)st.chiude=false;
    /* prima di richiudere il pacchetto si posano i fogli gia' in aria */
    if(cambio&&(st.chiude||!st.t.some(t=>t>0&&t<1))){st.chiude=true;st.v.length=0;chiudi(dt*D);m=true}
    else{ if(!cambio&&(par!==st.par||asse!==st.asse)){st.par=par;st.asse=asse;st.nb=st.pos;st.blocco=st.pos>0;m=true}
      const F=quanti();let tot=0,attesa=0;for(let j=0;j<F;j++){const o=j<st.pos?1:0;tot+=Math.abs(st.t[j]-o);if(st.t[j]===1-o)attesa++}
      /* la distanza regola solo la partenza, piu' fitta se i fogli in attesa sono tanti: chi e' in volo non si ferma mai,
         e tutti hanno la stessa velocita', quindi non si raggiungono */
      const gap=clamp(.26-.045*attesa,.07,.215), passo=dt*D/(st.blocco?1.25:1.1)*(cambio?1.5:1), t0=st.t.slice();
      for(let j=0;j<F;j++){if(presa&&presa.j===j){st.v[j]=0;continue}const o=j<st.pos?1:0,d=o?1:-1;if(t0[j]===o){st.v[j]=undefined;continue}
        if(t0[j]===1-o){ // fermo: parte quando il vicino si e' staccato
          const b=st.blocco&&o&&j<st.nb;
          if(cambio||!(b||(o?j===0||t0[j-1]>=gap:j===F-1||t0[j+1]<=1-gap)))continue;
          st.rig[j]=b;st.v[j]=d}
        /* se si torna indietro a meta' giro il foglio rallenta e inverte, senza scatti */
        const v=st.v[j]=st.v[j]===undefined?d:st.v[j]+(d-st.v[j])*(1-Math.exp(-dt*9*Math.max(1,vel)));
        st.t[j]=clamp(t0[j]+v*passo)}
      for(let j=1;j<F;j++)if(st.t[j]>st.t[j-1]&&!(presa&&(presa.j===j||presa.j===j-1)))st.t[j]=st.t[j-1];
      if(tot>0)m=true;
      if(st.blocco&&!st.t.some((t,j)=>j<st.nb&&t<1&&j<st.pos))st.blocco=false;
    }}
  return m;
}
const giro_=()=>((st.faccia===1&&!(st.ta===0&&st.tb===3)?st.fuoco%2:0)+st.gir)%2;
/* porta le fasce aperte a ta..tb. Ogni piega ha il suo tempo: si sovrappongono, ma le esterne si chiudono prima e si aprono dopo.
   rientra: la fascia rimasta torna nel libro */
/* paralleli di mezzo: si raccolgono e si ridistendono */
function stendi(dt,meta){let m=false;for(const r of[1,2]){const o=meta(r),k=st.k[r];if(k!==o){m=true;st.k[r]=k<o?Math.min(o,k+dt/3.6):Math.max(o,k-dt/3.6)}}return m}
function muovi(dt,verso,ta,tb,rientra){
  const o=st.op;
  if(o){o.t=clamp(o.t+(rientra?-dt:dt)/3);if(o.t===1){st.op=null;return true}if(o.t===0){st.op=null;return false}return true}
  const A=st.anc,via=r=>+(!rientra&&!!st.off[r]&&r>ta&&r<tb),v1=via(1),v2=via(2);
  /* sta ferma la parte piu' grande: si volta una fascia sola */
  const lontana=v1&&!v2&&A<2?2:v2&&A>1?(v1?ta:1):v1&&v2&&A!==ta?ta:A<ta?ta:A>tb?tb:A,l0=st.l.slice();let m=false;
  /* si riapre il parallelo raccolto solo se la piega da muovere sta oltre */
  const oltre=n=>[1,2].some(r=>st.k[r]>0&&(n>=A?r>A&&r<=n:r<A&&r>n));
  if(st.k.some(k=>k>0)&&(lontana!==A||l0.some((v,n)=>v!==+(n>=ta&&n<tb)&&oltre(n)))){stendi(dt,()=>0);return true}
  if((st.k[1]>0&&!v1)||(st.k[2]>0&&!v2)){stendi(dt,r=>Math.min(via(r),st.k[r]));return true}
  /* se la fascia ferma non serve piu', prima si apre la strada verso quella nuova */
  const meta=n=>+(lontana!==A&&n>=Math.min(A,lontana)&&n<Math.max(A,lontana)||n>=ta&&n<tb);
  for(let n=0;n<3;n++){const g=meta(n),v=l0[n];if(v===g)continue;m=true;
    const est=n<A?n-1:n+1,int_=n<A?n+1:n-1,haE=est>=0&&est<3,haI=n<A?int_<A:int_>=A;
    /* non ancora partita: aprendo aspetta quella interna, chiudendo quella esterna */
    if(v===(g?0:1)&&(g?haI&&l0[int_]<.62:haE&&!meta(est)&&l0[est]>.38))continue;
    st.l[n]=v<g?Math.min(g,v+dt/2.7):Math.max(g,v-dt/2.7)}
  if(!m&&lontana!==A){st.anc=lontana;m=true}
  let a=st.anc,b=st.anc;while(a>0&&st.l[a-1]>.5)a--;while(b<3&&st.l[b]>.5)b++;st.a=a;st.b=b;
  if(m)return true;
  if(rientra){if(verso('f',1,2.1)||verso('psi',st.anc%2,1.4))return true;st.op={k:'esce',r:st.anc,t:1};return true}
  return verso('f',st.faccia,2.3)||verso('psi',giro_(),1.6)||stendi(dt,via);
}
function chiudi(dt){const fermo=st.t.every(t=>t===0||t===1);if(fermo)st.rig.fill(true);for(let j=0;j<st.t.length;j++)st.t[j]=Math.max(0,st.t[j]-dt/.95)}

const nomi=[[1,'Introduzione'],[2,'Tra gli Hac'],[5,'Gli Emangloni'],[14,'La tribù degli Aravì'],[14,'Gli Omobolli'],[15,'Gli Orbusi'],[16,'In Langhedina'],[17,'Gli Omanvusi'],[17,'Le Ecoravette'],[17,'I Rocodi e i Nijidui'],[18,'Gli Arnadisi'],[18,'I Garinaveti'],[18,'I Bordeti'],[19,'I Mirni'],[19,'Mazaniti e Hulaburi'],[19,'Gli Ossopeti'],[20,'I Baulari'],[20,'I Palan'],[20,'I Vibri'],[20,'I Mastadar'],[20,'I Kalaki'],[20,'Gli Arpedri'],[21,'I Nan'],[21,'Nella penisola Assulina'],[22,'Gli Ecaliti'],[22,'Gli Urgugli'],[22,'Gli Halalà'],[22,'I Cordobi'],[23,'I Gauri'],[26,'I Nonesi e gli Oliaberi'],[26,'Murni ed Eglambi'],[27,'Gli Hiviniziki'],[29,'Dovobo, imperatore di Gran Garabagna']];
const nomiG=[[7,'Gli Epalusi'],[11,'Nel Paese di Hebboria'],[16,'La Gabedra'],[18,'I Gulari'],[22,'I Cordobi'],[28,'La diarrea degli Urgugli']];
/* ogni fascia porta il nome del primo popolo che vi si incontra */
/* al tocco il comando si accende di rosso, poi torna com'era */
{let acceso=null,via=0;const spegni=()=>{if(acceso)acceso.classList.remove('tocco');acceso=null};
 addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;clearTimeout(via);spegni();const b=e.target.closest&&e.target.closest('button,summary,a');if(b&&!b.disabled){acceso=b;b.classList.add('tocco')}},true);
 addEventListener('pointerup',()=>{clearTimeout(via);via=setTimeout(spegni,220)},true);addEventListener('pointercancel',spegni,true)}
const FASCE=['1° parallelo','2° parallelo','3° parallelo','4° parallelo'];
const accesa=r=>r>=st.ta&&r<=st.tb&&!st.off[r];
function scritta(){if(capo.sotto&&st.modo!=='mappa')return'Copertina e quarta';
  const p=st.pos,F=st.modo==='testo'?19:18;
  if(st.modo==='mappa'){const a=st.ta,b=st.tb;if(st.off.some(o=>o))return'Paralleli '+[0,1,2,3].filter(accesa).map(r=>r+1).join(', ').replace(/, (\d)$/,' e $1');return a===0&&b===3?'Foglio intero':(a===b?FASCE[a]+', ':(stretto()?'Pagine ':'Atlante, pagine '))+`${2+a*8}–${9+b*8}`}
  if(!p)return'Copertina'; if(p===F)return'Quarta di copertina';
  if(st.modo==='testo'){const h=2*p-2;return h===0?'Introduzione':h===34?'Colophon':`Pagine ${h}–${h+1}`}
  return`Suminagashi, ${p} di 17`;
}
function ui(){const p0=st.pos;$('tutela').hidden=!(st.modo==='testo'?!capo.sotto&&st.pos>0&&st.pos<19:st.modo==='mappa'&&st.faccia===1);
  document.body.classList.toggle('spiega',st.modo==='mappa');
  document.querySelectorAll('#modi button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===st.modo));
  const mp=st.modo==='mappa';$('dove').textContent=scritta();$('fasce').hidden=$('gira').hidden=$('ruota').hidden=$('perc').hidden=!mp;$('perc').setAttribute('aria-pressed',perc.on);$('disp').hidden=capo.sotto||st.modo!=='testo'||p0===0||p0===19;
  document.querySelectorAll('#fasce [data-r]').forEach(b=>b.setAttribute('aria-pressed',accesa(+b.dataset.r)));
  $('ind').firstElementChild.style.transform=mp?'':'rotate(-90deg)';$('ava').firstElementChild.style.transform=mp?'rotate(180deg)':'rotate(90deg)';$('ind').disabled=mp?st.ta===0:st.pos===0;$('ava').disabled=mp?st.tb===3:st.pos===(st.modo==='testo'?19:18);
}
/* i comandi: ci sono mentre il prototipo si muove nello spazio, e lasciano libero lo schermo quando e' fermo.
   Tornano toccando lo sfondo, portando il mouse verso i bordi o con la tastiera */
const colMouse=matchMedia('(hover:hover)').matches,comandi={fino:performance.now()+6000,detto:false},mostra=ms=>{comandi.fino=Math.max(comandi.fino,performance.now()+ms)};
let topo=null; // dov'e' il mouse
document.documentElement.addEventListener('mouseleave',()=>topo=null);
function regolaComandi(){
  const ora=performance.now(),g=gesto&&gesto.mosso!==false&&gesto.t;
  if(capo.on||(g&&gesto.mosso&&(g==='ruota'||g==='sposta'||g==='orbita'))||g==='pizzico'||g==='volta'||(anima&&(st.modo==='mappa'||inMappa())))mostra(st.modo==='mappa'?3500:1800);
  if(!$('storia').hidden||!$('indice').hidden||document.querySelector('.menu :focus-visible,.icone.aperto'))mostra(1800);
  if(topo&&ora<=comandi.fino&&(document.elementFromPoint(topo.x,topo.y)||cv).closest('.menu'))mostra(1500);
  const via=ora>comandi.fino;if(via!==document.body.classList.contains('libera')){document.body.classList.toggle('libera',via);
    if(via&&!comandi.detto){comandi.detto=true;avviso(colMouse?'Clicca sullo sfondo, o vai verso i bordi, per ritrovare i comandi':'Tocca lo sfondo per ritrovare i comandi')}}
}
for(const t of['pointerdown','pointermove'])addEventListener(t,e=>{topo=e.pointerType==='mouse'?{x:e.clientX,y:e.clientY}:null;if(e.target.closest&&e.target.closest('.menu'))mostra(2500);
  else if(e.pointerType==='mouse'&&!gesto&&(e.clientX<90||e.clientX>innerWidth-90||e.clientY<70||e.clientY>innerHeight-90))mostra(1500)},true);
function avviso(t){const a=$('aiuto');a.style.opacity=1;a.textContent=t;clearTimeout(aiuto.h);aiuto.h=setTimeout(()=>a.style.opacity=0,6500)}
function aiuto(){avviso(st.modo==='mappa'?'Trascina lo sfondo di lato per ruotare il leporello, in verticale per voltarlo':'Trascina una pagina per sfogliare, lo sfondo di lato per ruotare, in verticale per voltare')}
function cambia(){if((capo.on||capo.sotto)&&!capo.io){capo.sotto=false;posati(0);if(gesto&&gesto.t==='volta')gesto=null}ui();dis=true;sporco=true}
function passoA(p){const F=st.modo==='testo'?19:18;p=clamp(p,0,F);if(capovolto){capovolto=false;yaw=0;dis=true}if(p===st.pos)return;
  const a=asseDi(+(st.modo!=='testo'),st.pos||1),b=asseDi(+(st.modo!=='testo'),p||1);st.pos=p;panx=pany=0;if(a!==b)centra();cambia();}
const rigaDi=p=>riga(clamp(2*p-2,0,35));
function modo(m,r0){if(m===st.modo)return;if(st.modo!=='mappa')st.mpos[st.modo]=st.pos;
  const da=st.modo;st.modo=m;capovolto=false;azzera();
  if(m==='mappa'){st.faccia=da==='testo'?1:0;st.gir=0;st.off=[0,0,0,0];st.ta=r0===undefined?0:r0;st.tb=r0===undefined?3:r0;st.fuoco=r0||0}
  else{st.pos=st.mpos[m]||1;if(m==='testo'&&da==='mappa'&&rigaDi(st.pos)!==st.fuoco)st.pos=(2+8*st.fuoco)/2+1}
  cambia();aiuto()}
document.querySelectorAll('#modi button').forEach(b=>b.onclick=()=>modo(b.dataset.m));
function apriFasce(a,b,f){a=clamp(a,0,3);b=clamp(b,a,3);st.ta=a;st.tb=b;st.off=[0,0,0,0];st.fuoco=clamp(f??a,a,b);st.gir=0;azzera();cambia()}
const scorri=d=>{const a=st.ta+d,b=st.tb+d;if(a<0||b>3)return;apriFasce(a,b,d>0?b:a)};
const avanti=d=>st.modo==='mappa'?scorri(d):passoA(st.pos+d);
$('ava').onclick=()=>avanti(1);$('ind').onclick=()=>avanti(-1);
$('disp').onclick=()=>{const r=rigaDi(st.pos);modo('mappa');st.fuoco=r};
/* ogni parallelo si accende e si spegne da solo; con due clic resta soltanto quello */
document.querySelectorAll('#fasce [data-r]').forEach(b=>{const r=+b.dataset.r;
  b.onclick=()=>{const s=[0,1,2,3].filter(q=>q===r?!accesa(q):accesa(q));if(!s.length)return;const a=s[0],z=s.at(-1),off=[0,1,2,3].map(q=>+(q>a&&q<z&&!s.includes(q)));
    apriFasce(a,z,s.includes(st.fuoco)?st.fuoco:s.includes(r)?r:off[1]&&!off[2]?z:a);st.off=off;cambia()};
  b.ondblclick=()=>apriFasce(r,r)});
/* sul touch il nome compare al tocco e poi il menu si richiude */
for(const m of document.querySelectorAll('.menu.icone')){let h;m.addEventListener('pointerup',e=>{const b=e.target.closest('button');if(!b||e.pointerType==='mouse')return;
  document.querySelectorAll('.aperto,.nome').forEach(x=>x.classList.remove('aperto','nome'));m.classList.add('aperto');b.classList.add('nome');clearTimeout(h);h=setTimeout(()=>{m.classList.remove('aperto');b.classList.remove('nome')},1900)})}
$('ruota').onclick=()=>{st.gir=1-st.gir;panx=-panx;pany=-pany;cambia()};
$('perc').onclick=()=>{perc.on=!perc.on;if(perc.on){perc.av=0;perc.corre=1;st.faccia=1;st.gir=0}cambia()};
$('gira').onclick=()=>{st.faccia=1-st.faccia;panx=-panx;cambia()};
const zooma=k=>{comando=1.2;if(zoom*k<1.1)centra();else zoom=clamp(zoom*k,1,14);dis=true};
/* sfondo scuro: la scena e' trasparente, cambia solo l'ombra a terra */
function notte(o){document.documentElement.classList.toggle('scuro',o);$('notte').setAttribute('aria-pressed',o);pavMat.color.setHex(o?0x000000:0x1c2430);ombraBase=o?.6:.34;sporco=true;dis=true}
$('notte').onclick=()=>{const o=!document.documentElement.classList.contains('scuro');notte(o);try{localStorage.setItem('sfondo',o?'scuro':'chiaro')}catch(e){}};
addEventListener('keydown',e=>{if(!$('tesi').hidden){if(e.key==='Escape'){tesi(false);document.activeElement.blur()}return}if(e.key==='Escape'){menu(false);document.activeElement.blur();return}if(e.target.closest('nav,.pannello'))return;
  const f={ArrowRight:()=>st.modo==='mappa'?(panx+=9/zoom,dis=true):passoA(st.pos+1),ArrowLeft:()=>st.modo==='mappa'?(panx-=9/zoom,dis=true):passoA(st.pos-1),ArrowUp:()=>{if(st.modo==='mappa')scorri(-1)},ArrowDown:()=>{if(st.modo==='mappa')scorri(1)},'+':()=>zooma(1.3),'-':()=>zooma(1/1.3)}[e.key];if(f){f();e.preventDefault()}});

/* indice */
function pannello(id,chi,o){$(id).hidden=!o;$(chi).setAttribute('aria-expanded',o);if(o)$(id).scrollTop=0}
function menu(o){pannello('indice','apri',o);if(o||!$('storia').hidden)pannello('storia','logo',false)}
// una voce aperta alla volta: se quella chiusa stava sopra, il titolo scelto resta in vista
for(const d of $('storia').querySelectorAll('details'))d.addEventListener('toggle',()=>{if(!d.open)return;const p=$('storia'),y=d.getBoundingClientRect().top-p.getBoundingClientRect().top;if(y<0||y>p.clientHeight*.6)p.scrollTop+=y-10});
$('logo').onclick=()=>{const o=$('storia').hidden;menu(false);pannello('storia','logo',o)};
/* la tesi: le pagine si caricano solo quando si apre il lettore */
function tesi(o){const t=$('tesi');if(o&&!t.querySelector('img')){const f=document.createDocumentFragment();
    for(let i=1;i<=39;i++){const m=new Image();m.loading=i<3?'eager':'lazy';m.width=i%38===1?1000:1900;m.height=i%38===1?1414:1344;m.alt=i===1?'Tesi, frontespizio':'Tesi, tavola '+i+(i>5&&i<35||i===39?', contenuto riservato':'');m.src='tesi/'+String(i).padStart(2,'0')+'.webp';f.append(m)}t.querySelector('div').append(f)}
  t.hidden=!o;if(o){t.scrollTop=0;$('chiudi').focus({preventScroll:true})}else $('logo').focus({preventScroll:true})}
$('nota').onclick=()=>{const d=$('diritti'),o=d.hidden;d.hidden=!o;$('nota').setAttribute('aria-expanded',o);if(o)d.scrollIntoView({block:'nearest'})};$('leggi').onclick=()=>tesi(true);$('chiudi').onclick=()=>tesi(false);
let capovolto=false;
function voce(i,n,lato,id,k){const b=document.createElement('button');b.innerHTML='<span></span><span></span>';b.children[0].textContent=n;b.children[1].textContent=lato?'':(i===1?'':i);
  b.onclick=()=>{menu(false);const testo=!lato;
    if(st.modo==='mappa'){st.faccia=lato?0:1;const r=riga(i);if(r<st.ta||r>st.tb)apriFasce(r,r);else if(st.off.some(o=>o))apriFasce(st.ta,st.tb,r);azzera();st.fuoco=r;
      /* la fascia capovolta: si ruota tutto il leporello finche' il testo e' dritto */
      const intero=st.ta===0&&st.tb===3;st.gir=testo&&intero?r%2:0;
      const largo=st.ta===0||st.tb===3,[pi,u,v]=(lato?window.VOCIG:window.VOCI)[k]||[i,.5,.5],rr=riga(pi),ux=rr%2?1-u:u,vy=rr%2?1-v:v,x=(colonna(pi)+ux-(largo?3:4))*W,y=((st.ta+st.tb)/2-rr-.5+vy)*H,g=giro_()?-1:1;
      panx=(lato?-x:x)*g;pany=y*g;const nr=st.tb-st.ta+1;zoom=stretto()?(nr>2?7:6.5):(nr>2?4.4:3.6);if(stretto()){const d=quadro().d;yaw=-PI/2;zoom*=quadro().d/d}cambia()}
    else{const m=lato?'grafica':'testo',p=lato?(i>>1)+(i%2):(i>>1)+1;if(m!==st.modo)modo(m);passoA(p);
      if(lato&&(i===11||i===16||i===28)){yaw=PI;capovolto=true;dis=true}}
    accendi(id)};
  $('indice').append(b)}
const tit=t=>{const h=document.createElement('h2');h.textContent=t;$('indice').append(h)};
tit('Testi');nomi.forEach(([i,n],k)=>voce(i,n,0,(k+1)*7,k));if(nomiG.length){tit('Suminagashi');nomiG.forEach(([i,n],k)=>voce(i,n,1,(k+40)*4,k))}
$('apri').onclick=()=>menu($('indice').hidden);

/* ---------- puntatore ---------- */
const ray=new THREE.Raycaster(),nd=new THREE.Vector2(),piano=new THREE.Plane(new THREE.Vector3(0,1,0),-.6),dita=new Map();let gesto=null;
const punta=e=>{nd.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);ray.setFromCamera(nd,cam);const o=ray.ray.intersectPlane(piano,new THREE.Vector3());return o?{x:o.x,y:-o.z}:null};
function zona(p){ // +1 lato da sfogliare avanti, -1 indietro, 0 fuori
  if(!p||st.modo==='mappa'||inMappa())return 0;const F=quanti(),A=st.pos>0?asseDi(st.par,st.pos):asseDi(st.par,1);
  const lato=(A==='L'||A==='R')?(p.y>-1&&p.y<H+1):(p.x>-1&&p.x<W+1);if(!lato)return 0;
  const s=A==='L'?p.x:A==='R'?W-p.x:A==='B'?p.y:H-p.y,S0=A==='L'||A==='R'?W:H;if(Math.abs(s)>S0+1)return 0;
  return s>0?(st.pos<F?1:0):(st.pos>0?-1:0)}
/* il dito e' sul foglio o sullo sfondo? */
function suFoglio(p){if(!p)return false;const m=st.eng===2,a=m?primo[st.a]:0,b=m?ultimo[st.b]:N-1,k=((G/2)*V+G/2)*3;
  for(let i=a;i<=b;i++){const o=pan[i].pos;if(Math.abs(p.x-o[k])<W/2+.7&&Math.abs(p.y+o[k+2])<H/2+.7)return true}return false}
/* angolo del dito attorno al centro del libro, corretto per la prospettiva */
function angolo(e){v3.set(ce.x,.3,-ce.y).project(cam);const x=e.clientX-(v3.x+1)/2*innerWidth,y=(e.clientY-(1-v3.y)/2*innerHeight)/Math.max(.5,Math.sin(ce.pit));return Math.hypot(x,y)<30?null:Math.atan2(y,x)}
const quota=(p)=>{const A=st.asse;return A==='L'?p.x:A==='R'?W-p.x:A==='B'?p.y:H-p.y};
cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);dita.set(e.pointerId,e);menu(false);
  if(dita.size===2){rilascia(true);if(gesto&&gesto.t==='volta')posati(0);const[a,b]=[...dita.values()];gesto={t:'pizzico',d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),z:zoom,mx:(a.clientX+b.clientX)/2,my:(a.clientY+b.clientY)/2,a:Math.atan2(b.clientY-a.clientY,b.clientX-a.clientX)};return}
  /* durante un movimento il clic sul foglio lo accelera soltanto */
  const p=punta(e),z=zona(p),orb=e.button===2||e.shiftKey,dentro=st.modo==='mappa'||inMappa()?suFoglio(p):z!==0;
  const sfoglia=st.modo!=='mappa'&&st.eng===0&&!st.blocco&&st.par===(st.modo==='testo'?0:1);
  if(capo.on&&!orb){if(capo.fase==='torna'&&Math.abs(capo.q.dot(riposo()))>.8&&dentro&&sfoglia&&!ingrandito())capo.fretta=true;else{prendi(e);return}}
  if(anima&&!presa&&!orb&&dentro&&sfoglia)velM=2.2; // le pagine in volo si affrettano, e intanto se ne prende un'altra
  else if(anima&&!presa&&!orb&&dentro){velM=4;gesto={t:'corri'};return}
  gesto={t:orb?'orbita':ingrandito()?'sposta':!dentro?'ruota':z?'foglio':'sposta',an:angolo(e),y0a:yaw,x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,z,p};
  if(gesto.t==='foglio'&&capo.sotto)gesto.t='retro';
  if(gesto.t==='foglio')comandi.fino=0;
  if(gesto.t==='foglio'&&prendibile(z)){
    const n=st.pos+z,stesso=st.pos===0||n===0||asseDi(st.par,n)===asseDi(st.par,st.pos);
    if(stesso&&(st.pos>0||asseDi(st.par,1)===st.asse)){const s=Math.max(3,Math.abs(quota(p)));gesto.j=z>0?st.pos:st.pos-1;gesto.s=s}
  }
  cv.classList.add('trascina')});
function prendi(e){if(!capo.on)capo.q.copy(riposo());capo.on=true;capo.fase='mano';capo.qT.copy(capo.q);gesto={t:'volta',x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,vy:0,tot:0,ora:e.timeStamp}}
/* la pagina da prendere e' ferma, e quella girata prima si e' gia' staccata abbastanza */
function prendibile(z){if(inMappa()||st.blocco||st.par!==(st.modo==='testo'?0:1))return false;const j=z>0?st.pos:st.pos-1,t=st.t;
  return z>0?t[j]===0&&(j===0||t[j-1]>.3):t[j]===1&&(j+1>=quanti()||t[j+1]<.7)}
const modoFermo=()=>!inMappa()&&st.t.every((t,j)=>t===(j<st.pos?1:0));
cv.addEventListener('pointermove',e=>{
  if(!gesto){cv.classList.toggle('su',!!zona(punta(e))&&!ingrandito());return}
  if(dita.has(e.pointerId))dita.set(e.pointerId,e);
  if(gesto.t==='pizzico'){if(dita.size<2)return;const[a,b]=[...dita.values()],d=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),mx=(a.clientX+b.clientX)/2,my=(a.clientY+b.clientY)/2;
    zoomSu(gesto.z*d/gesto.d,mx,my);trasla(mx-gesto.mx,my-gesto.my);gesto.mx=mx;gesto.my=my;dis=true;return}
  const dx=e.clientX-gesto.x,dy=e.clientY-gesto.y;gesto.x=e.clientX;gesto.y=e.clientY;
  if(Math.hypot(e.clientX-gesto.x0,e.clientY-gesto.y0)>6)gesto.mosso=true; if(!gesto.mosso)return;
  if(gesto.t==='orbita'){yaw-=dx*.005;pit=clamp((pit??co.pit)+dy*.004,.18,1.55);dis=true}
  else if(gesto.t==='ruota'&&!gesto.via&&!anima&&!presa&&Math.abs(e.clientY-gesto.y0)>1.15*Math.abs(e.clientX-gesto.x0)){ // in verticale si volta
    prendi(e)}
  else if(gesto.t==='retro'){const vx=e.clientX-gesto.x0,vy=e.clientY-gesto.y0;
    if(Math.abs(vy)>1.15*Math.abs(vx))prendi(e);
    else if(Math.abs(vx)>24){const p=punta(e);if(!p)return; // sotto il dito c'e' la copertina o la quarta?
      const d=i=>{const k=((G/2)*V+G/2)*3,o=pan[i].pos;va.set(o[k],o[k+1],o[k+2]).applyQuaternion(gruppo.quaternion).add(gruppo.position);return Math.hypot(va.x-gesto.p.x,va.z+gesto.p.y)},m=daCheParte(d(0)<d(35),p.x-gesto.p.x);
      gesto=null;cv.classList.remove('trascina');if(m===st.modo)cambia();else modo(m)}}
  else if(gesto.t==='volta'){const t=Math.max(1,e.timeStamp-gesto.ora),k=PI/(innerHeight*.6);gesto.ora=e.timeStamp;gesto.vy=lerp(gesto.vy,dy/t,.6);gesto.tot+=dy;
    /* come una sfera sotto il dito: in verticale si solleva, di lato gira */
    capo.qT.premultiply(qa.setFromAxisAngle(destra(),dy*k)).premultiply(qa.setFromAxisAngle(va.setFromMatrixColumn(cam.matrixWorld,1).normalize(),dx*k)).normalize();dis=true}
  else if(gesto.t==='ruota'){if(!gesto.via){gesto.via=true;centra();capovolto=false}
    const a=angolo(e);if(a!==null&&gesto.an!==null){const d=a-gesto.an;yaw+=Math.atan2(Math.sin(d),Math.cos(d))}if(a!==null)gesto.an=a;dis=true}
  else if(gesto.t==='sposta'){trasla(dx,dy);dis=true}
  else if(gesto.j!==undefined){let p=punta(e);if(!p)return;
    /* dal libro chiuso e' la direzione a scegliere la sezione */
    if(!presa&&!gesto.scelto&&chiuso()&&modoFermo()){const d=p.x-gesto.p.x;if(Math.abs(d)<.4)return;gesto.scelto=true;const m=daCheParte(st.pos===0,d);
      if(m!==st.modo){sezioneChiusa(m);const a=e.clientX,b=e.clientY;gesto.p=punta({clientX:gesto.x0,clientY:gesto.y0});p=punta({clientX:a,clientY:b});if(!p||!gesto.p)return;gesto.j=st.pos?st.pos-1:0;gesto.s=Math.max(3,Math.abs(quota(gesto.p)))}}
    if(!presa){presa={j:gesto.j,t:st.t[gesto.j]};st.rig[gesto.j]=false}presa.t=clamp(Math.acos(clamp(quota(p)/gesto.s,-1,1))/PI,.001,.999);dis=true}
});
/* mezze misure di cio' che si sta guardando, e della parte inquadrata */
const meta=()=>st.modo==='mappa'?[(st.ta===0||st.tb===3?5:4)*W,(st.tb-st.ta+1)*H/2]:st.asse==='B'||st.asse==='T'?[W/2,H]:[W,H/2];
const ingrandito=()=>zoom>1.2;
/* al rilascio lo zoom resta; se il centro e' uscito dal foglio si torna al bordo, se il foglio e' sparito si torna alla vista intera */
function assesta(){comando=1.2;dis=true;if(!ingrandito()){centra();return}
  const[a,b]=meta(),vh=co.d*Math.tan(cam.fov*PI/360),vw=vh*cam.aspect,s=Math.abs(Math.sin(co.yaw))>.7,ox=Math.abs(panx)-a,oy=Math.abs(pany)-b;
  if(ox>(s?vh:vw)*.8||oy>(s?vw:vh)*.8){centra();return}
  panx=clamp(panx,-a,a);pany=clamp(pany,-b,b)}
/* ingrandisce tenendo fermo il punto sotto le dita o il puntatore */
function zoomSu(z,px,py){z=clamp(z,.6,14);const k=1-zoom/z,x=panx,y=pany;trasla(-(px-innerWidth/2)*k,-(py-innerHeight/2)*k);zoom=z;mira();dis=true}
function trasla(dx,dy){const k=2*co.d*Math.tan(cam.fov*PI/360)/innerHeight,c=Math.cos(co.yaw),s=Math.sin(co.yaw),a=-dx*k,b=dy*k/Math.max(.4,Math.sin(co.pit));panx+=a*c-b*s;pany+=a*s+b*c;
  const[mx,my]=meta(),e=1.2*co.d*Math.tan(cam.fov*PI/360)*Math.max(1,cam.aspect);panx=clamp(panx,-mx-e,mx+e);pany=clamp(pany,-my-e,my+e)}
function rilascia(annulla){if(presa){const{j}=presa,t=st.t[j];presa=null;const soglia=gesto&&gesto.z<0?.68:.32;st.pos=(annulla?j<st.pos:t>soglia)?j+1:j;cambia()}}
function su(e){dita.delete(e.pointerId);cv.classList.remove('trascina');if(!gesto)return;
  if(gesto.t==='pizzico'){if(!dita.size){gesto=null;assesta()}return}
  /* al rilascio: la rotazione si ferma sul quarto di giro piu' vicino (bastano 30 gradi), il foglio torna intero al centro */
  if(gesto.t==='ruota'&&gesto.mosso){const d=yaw-gesto.y0a;yaw=Math.round(gesto.y0a/(PI/2))*(PI/2)+Math.sign(d)*Math.floor(Math.abs(d)/(PI/2)+2/3)*(PI/2);normale();comando=1.2;dis=true}
  else if(gesto.t==='sposta'&&gesto.mosso)assesta();
  /* voltato abbastanza, o con un colpo deciso: si passa di la'. Altrimenti torna com'era */
  if(gesto.t==='volta'){capo.q.copy(capo.qT);const y=suV().y*(capo.sotto?-1:1),fermo=e.timeStamp-gesto.ora>90,v=fermo?0:gesto.vy;
    lascia(e.type==='pointerup'&&(y<.5||y<.955&&Math.abs(v)>.42),v*1000*PI/(innerHeight*.6))}
  if(gesto.t==='retro'&&!gesto.mosso&&e.type==='pointerup')cambia();
  if((gesto.t==='ruota'||gesto.t==='sposta'&&st.modo==='mappa')&&!gesto.mosso&&e.type==='pointerup')mostra(4500);
  if(gesto.t==='foglio'){if(presa)rilascia();else{const d=Math.abs(e.clientX-gesto.x0)+Math.abs(e.clientY-gesto.y0);if(e.type==='pointerup'&&(d<8||d>30))passoA(st.pos+gesto.z)}}
  else if((gesto.t==='sposta'||gesto.t==='ruota')&&!gesto.mosso&&perc.on&&perc.filo>0&&perc.av<1&&perc.corre<6)perc.corre=6;
  else if(gesto.t==='sposta'&&!gesto.mosso&&e.type==='pointerup'){const n=Date.now();if(n-(su.u||0)<350){const q=quadro();if(!ingrandito()&&gesto.p){panx=gesto.p.x-q.x;pany=gesto.p.y-q.y;zoom=5}else centra();dis=true;su.u=0}else su.u=n}
  gesto=null}
cv.addEventListener('pointerup',su);cv.addEventListener('pointercancel',su);cv.addEventListener('contextmenu',e=>e.preventDefault());
cv.addEventListener('wheel',e=>{e.preventDefault();comando=1.2;const z=zoom*Math.exp(-e.deltaY*(e.ctrlKey?.01:.0014));if(z<=1){centra();dis=true}else zoomSu(z,e.clientX,e.clientY)},{passive:false});

/* ---------- ciclo ---------- */
let dis=true,prima=0,ultHD=0;
notte(document.documentElement.classList.contains('scuro'));
function misura(){if(innerWidth<2||innerHeight<2)return;R.setPixelRatio(Math.min(devicePixelRatio,2));R.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;dis=true}
addEventListener('resize',misura);new ResizeObserver(misura).observe(document.documentElement);
cv.addEventListener('webglcontextlost',e=>e.preventDefault());cv.addEventListener('webglcontextrestored',()=>{for(const n of tutte)if(mat(n).map)mat(n).map.needsUpdate=true;sporco=true});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){misura();sporco=true}});
function giro(dt){if(R.domElement.width<2)misura();
  if(presa){const j=presa.j;st.t[j]=lerp(st.t[j],presa.t,1-Math.exp(-dt*18));sporco=true}
  vel+=(velM-vel)*(1-Math.exp(-dt*6)); anima=vai(dt); if(anima)sporco=true;else velM=vel=1;
  if(innerWidth<2||innerHeight<2)return false;
  mira();for(const a in ce)if(!Number.isFinite(ce[a]))ce[a]=co[a];
  /* telecamera: molla smorzata, parte e si ferma senza strappi */
  let mv=0;const pag=gesto&&(gesto.t==='foglio'||gesto.t==='retro'),om=(gesto&&!pag?16:pag||comando>0?7.5:(st.modo==='mappa'?2.6:3.8)*Math.sqrt(vel));comando=Math.max(0,comando-dt);for(const a in co){const d=ce[a]-co[a];if(quieto){ce[a]=co[a];vc[a]=0}else{const e=Math.exp(-om*dt),t=(vc[a]+om*d)*dt;vc[a]=(vc[a]-om*t)*e;const n=(d+t)*e,c=dt*(a==='yaw'||a==='pit'?.045:co.d*.014);ce[a]=co[a]+Math.sign(n)*Math.max(0,Math.abs(n)-c)}mv+=Math.abs(d)*(a==='yaw'||a==='pit'?20:1)}
  regolaComandi();
  if(sporco){aggiorna();dis=true}
  if(giraCapo(dt))dis=true;
  if(mv>.002)dis=true;
  if(giraPerc(dt))dis=true;
  if(giraLampo(dt,!anima&&mv<(st.modo==='mappa'?6:1.5)))dis=true;
  if(dis){poni();if(!window.SALTA)R.render(S,cam)}
  const m=sporco||mv>.002;sporco=false;dis=false;return m}
function ciclo(ora){const dt=Math.min(.05,(ora-prima)/1000);prima=ora;giro(dt);if(ora-ultHD>250){ultHD=ora;chiediHD(visibili())}requestAnimationFrame(ciclo)}
window.libroProva={disegna:()=>R.render(S,cam),vista:()=>({zoom,panx,pany,yaw,gesto:gesto&&gesto.t}),lampo,perc,pan,get vel(){return vel},get anima(){return anima},st,passoA,modo,giro,visibili,chiediHD,cam,ce,co,hd,mat,capo,imposta:o=>{if('zoom'in o)zoom=o.zoom;if('panx'in o)panx=o.panx;if('pany'in o)pany=o.pany;dis=true}};
misura();ui();attesa.then(()=>{$('carica').hidden=true;Object.assign(ce,quadro());sporco=true;aiuto();if(!window.SENZACICLO)requestAnimationFrame(t=>{prima=t;ciclo(t)})});
}
