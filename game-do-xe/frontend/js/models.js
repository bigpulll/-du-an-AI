// Nhân vật và xe, lấy từ trang mẫu 3D. Muốn thay hình sau này thì chỉ cần thay file này, giữ các hàm xuất ở cuối.
import xeMoi from './bikes.js'
const T=THREE,PI=Math.PI,V=(x,y,z)=>new T.Vector3(x,y,z);
/* ---------- vật liệu hoạt hình ---------- */
const ramp=new T.DataTexture(new Uint8Array([120,185,255,255]),4,1,T.LuminanceFormat);
ramp.minFilter=ramp.magFilter=T.NearestFilter;ramp.needsUpdate=true;
function mat(color,gloss=0,o={}){
  const m=new T.MeshToonMaterial({color,gradientMap:ramp,...o});
  if(gloss)m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('gl_FragColor = vec4( outgoingLight',
    `#if NUM_DIR_LIGHTS > 0
     float hl=dot(normal,normalize(directionalLights[0].direction+normalize(vViewPosition)));
     outgoingLight+=vec3(${gloss.toFixed(2)})*smoothstep(.955,.965,hl);
     #endif
     gl_FragColor = vec4( outgoingLight`)};
  m.customProgramCacheKey=()=>'toon'+gloss;
  return m;
}
const M={black:mat(0x24262e,.16),rubber:mat(0x2b2b31),metal:mat(0xb9c0ca,.5),steel:mat(0x7d8592,.35),seat:mat(0x3a2b2a,.12),
  white:mat(0xf6f3ea,.3),lens:mat(0xfff6c9,.5),red:mat(0xe02b2b,.5),amber:mat(0xff9a1f,.4),gold:mat(0xe0a92e,.5),
  glass:mat(0x35506e,.6,{transparent:true,opacity:.5}),visor:mat(0x22344c,.7,{transparent:true,opacity:.42,side:T.DoubleSide}),
  ink:mat(0x1b1a22),eye:mat(0xffffff),mouth:mat(0x5a2620),sole:mat(0xf2efe6),jeans:mat(0x35558f),cargo:mat(0x4a4a50),blue:mat(0x2d63b8),brown:mat(0x6b4326,.15)};
const lines=new Map();
function line(w=.0062){
  if(!lines.has(w)){const l=new T.MeshBasicMaterial({color:0x1a1420,side:T.BackSide});
    l.onBeforeCompile=s=>{s.vertexShader='attribute vec3 sn;\n'+s.vertexShader.replace('#include <begin_vertex>','vec3 transformed=position+sn*'+w.toFixed(5)+';')};
    l.customProgramCacheKey=()=>'line'+w;lines.set(w,l)}
  return lines.get(w)}

/* ---------- gộp khối, làm mượt cạnh ---------- */
function finish(list){
  let n=0;for(const g of list)n+=g.attributes.position.count;
  const P=new Float32Array(n*3),N=new Float32Array(n*3),S=new Float32Array(n*3);let o=0;
  for(const g of list){
    const p=g.attributes.position.array,c=p.length/3,fn=new Float32Array(p.length),map=new Map(),key=new Array(c);
    const a=V(),b=V(),d=V();
    for(let i=0;i<c;i+=3){
      a.fromArray(p,i*3);b.fromArray(p,i*3+3).sub(a);d.fromArray(p,i*3+6).sub(a);b.cross(d);
      if(b.lengthSq()>1e-16)b.normalize();
      for(let k=0;k<3;k++){b.toArray(fn,(i+k)*3);const q=(i+k)*3,h=Math.round(p[q]*4000)+'_'+Math.round(p[q+1]*4000)+'_'+Math.round(p[q+2]*4000);key[i+k]=h;map.has(h)?map.get(h).push(i+k):map.set(h,[i+k])}
    }
    for(let i=0;i<c;i++){
      a.fromArray(fn,i*3);b.set(0,0,0);d.set(0,0,0);
      for(const j of map.get(key[i])){const x=fn[j*3],y=fn[j*3+1],z=fn[j*3+2];d.x+=x;d.y+=y;d.z+=z;if(x*a.x+y*a.y+z*a.z>.72){b.x+=x;b.y+=y;b.z+=z}}
      b.normalize();d.normalize();b.toArray(N,(o+i)*3);d.toArray(S,(o+i)*3);
    }
    P.set(p,o*3);o+=c;
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('normal',new T.BufferAttribute(N,3));g.setAttribute('sn',new T.BufferAttribute(S,3));
  return g;
}
class Kit{
  constructor(){this.b=new Map()}
  add(g,m,p=[0,0,0],r=[0,0,0],s=[1,1,1]){
    if(g.index)g=g.toNonIndexed();else g=g.clone();
    g.applyMatrix4(new T.Matrix4().compose(V(...p),new T.Quaternion().setFromEuler(new T.Euler(...r)),V(...s)));
    this.b.has(m)?this.b.get(m).push(g):this.b.set(m,[g]);return this;
  }
  both(f){f(1);f(-1);return this}
  panel(pts,w,m,{z=0,smooth=1,bevel=.02,holes}={}){           // mảng vỏ nhìn từ bên hông, dày w theo bề ngang
    const v=pts.map(p=>new T.Vector2(...p)),sh=new T.Shape();
    if(smooth)sh.setFromPoints(new T.CatmullRomCurve3(v.map(q=>V(q.x,q.y,0)),true,'centripetal').getPoints(pts.length*5).slice(0,-1).map(q=>new T.Vector2(q.x,q.y)));
    else sh.setFromPoints(v);
    const b=Math.min(bevel,w*.45);
    const g=new T.ExtrudeGeometry(sh,{depth:w-2*b,bevelEnabled:true,bevelThickness:b,bevelSize:b*.8,bevelOffset:-b*.8,bevelSegments:3,steps:1});
    return this.add(g,m,[0,0,z-w/2+b]);
  }
  tube(pts,r,m,seg=20){
    const c=new T.CatmullRomCurve3(pts.map(p=>V(...p)),false,'centripetal');
    this.add(new T.TubeGeometry(c,pts.length>2?seg:1,r,10),m);
    for(const p of[pts[0],pts[pts.length-1]])this.add(new T.SphereGeometry(r,10,6),m,p);return this;
  }
  rod(a,b,r,m,r2=r){const A=V(...a),d=V(...b).sub(A),g=new T.CylinderGeometry(r2,r,d.length(),16);g.translate(0,d.length()/2,0);
    g.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),d.normalize())));return this.add(g,m,a)}
  ball(p,r,m,s=[1,1,1],rot){return this.add(new T.SphereGeometry(r,22,16),m,p,rot,s)}
  box(p,s,m,r){return this.add(new T.BoxGeometry(...s),m,p,r)}
  disc(p,r,w,m,seg=24){return this.add(new T.CylinderGeometry(r,r,w,seg),m,p,[PI/2,0,0])}
  arc(c,r1,r2,a,b,w,m,z=0){const n=18,p=[];for(let i=0;i<=n;i++){const t=a+(b-a)*i/n;p.push([c[0]+r2*Math.cos(t),c[1]+r2*Math.sin(t)])}
    for(let i=n;i>=0;i--){const t=a+(b-a)*i/n;p.push([c[0]+r1*Math.cos(t),c[1]+r1*Math.sin(t)])}return this.panel(p,w,m,{smooth:0,bevel:.008,z})}
  build(shadow=true,ol=.0062){
    const G=new T.Group(),all=[];
    for(const[m,l]of this.b){const g=finish(l),o=new T.Mesh(g,m);o.castShadow=shadow&&!m.transparent;o.receiveShadow=!m.transparent;G.add(o);if(!m.transparent)all.push(g)}
    if(ol)for(const g of all)G.add(new T.Mesh(g,line(ol)));
    return G;
  }
}
const free=g=>g.traverse(o=>o.geometry&&o.geometry.dispose());

/* ---------- bánh xe ---------- */
function wheel(K,x0,r,t,style,o={}){
  const k=new Kit(),x=0,y=0,z=o.wide||1,R=r-t;(K.wheels=K.wheels||[]).push({k,x:x0,r,t,z});
  k.add(new T.TorusGeometry(R,t,14,44),M.rubber,[x,y,0],[0,0,0],[1,1,z]);
  k.add(new T.TorusGeometry(R-t*.75,.014,8,40),o.rim||M.metal,[x,y,0],[0,0,0],[1,1,2.6*z]);
  k.disc([x,y,0],.045,.13,M.steel);
  const ri=R-t*.75;
  if(style=='nan')for(let i=0;i<18;i++){const a=i/18*2*PI,s=i%2?1:-1;k.rod([x+.035*Math.cos(a+.5*s),y+.035*Math.sin(a+.5*s),.035*s],[x+ri*Math.cos(a),y+ri*Math.sin(a),0],.0045,M.metal)}
  else for(let i=0;i<5;i++){const a=i/5*2*PI+.3;for(const e of[-.17,.17])k.rod([x+.03*Math.cos(a),y+.03*Math.sin(a),0],[x+ri*Math.cos(a+e),y+ri*Math.sin(a+e),0],.019,o.rim||M.black,.013)}
  if(o.knob)for(let i=0;i<30;i++){const a=i/30*2*PI,s=(i%3-1)*t*.62;k.box([x+(r-.004)*Math.cos(a),y+(r-.004)*Math.sin(a),s],[.03,.034,.034],M.rubber,[0,0,a])}
  for(const s of o.disc||[]){k.disc([x,y,s*.07],ri*.6,.008,M.metal,32);k.disc([x,y,s*.072],ri*.3,.01,M.steel,24);K.box([x0-ri*.55*(o.cal||1),r+ri*.45,s*.075],[.05,.09,.045],o.calm||M.gold,[0,0,.7*(o.cal||1)])}
}
const mirrors=(k,x,y,z,h,round)=>k.both(s=>{k.tube([[x,y,s*z],[x+.03,y+h*.6,s*(z+.03)],[x,y+h,s*(z+.08)]],.007,M.black,8);
  round?k.add(new T.CylinderGeometry(.052,.052,.022,24),M.metal,[x-.005,y+h+.035,s*(z+.09)],[0,0,PI/2]):k.ball([x,y+h+.02,s*(z+.1)],.055,M.black,[.35,.62,1.15])});
const blink=(k,x,y,z)=>k.both(s=>k.ball([x,y,s*z],.026,M.amber,[1.3,.9,1]));

/* ---------- sáu mẫu xe (x: phía trước, y: lên, +z: bên phải xe) ---------- */
const BIKES=[
{id:'bopho',name:'Cubello',cc:'50 cc, xe số',color:0x1f8fa8,about:'Xe khởi đầu, cân bằng. Yếm trắng, đèn tròn, baga sau.',
 eng:[-.01,.33,.13],sus:[[-.59,.34],[-.49,.59],.1],
 ride:{hip:[-.2,.87],lean:.06,grip:[.27,1.035,.3],peg:[.08,.33,.2]},
 make(k,P){
  wheel(k,-.61,.285,.042,'nan');wheel(k,.62,.285,.038,'nan');
  k.arc([.62,.285],.305,.335,.35,2.75,.13,P);
  k.both(s=>{k.rod([.6,.3,s*.075],[.42,.84,s*.075],.019,M.metal);H.shock(k,[-.61,.285],[-.47,.64],M.steel,s*.1,.027)});H.axles(k,-.61,.62,.285,.1);H.stem(k,[.5,.66],[.41,.9],.075);
  k.panel([[.43,.9],[.4,.7],[.33,.5],[.24,.37],[.14,.3],[.09,.33],[.17,.43],[.26,.57],[.32,.74],[.35,.9]],.38,M.white,{bevel:.025});
  k.panel([[.38,.8],[.3,.6],[.18,.45],[.02,.4],[-.1,.43],[-.2,.56],[-.28,.73],[-.1,.72],[.0,.58],[.13,.58],[.24,.7],[.33,.86]],.15,P,{bevel:.04});
  k.panel([[-.14,.72],[-.16,.5],[-.24,.42],[-.31,.48],[-.38,.57],[-.5,.62],[-.66,.62],[-.8,.56],[-.92,.43],[-.97,.47],[-.9,.64],[-.76,.74],[-.45,.76]],.2,P,{bevel:.045});
  k.panel([[-.17,.6],[-.24,.49],[-.36,.56],[-.34,.66]],.23,M.white,{bevel:.02});
  k.panel([[0,.77],[-.08,.84],[-.25,.83],[-.42,.86],[-.62,.84],[-.64,.77],[-.35,.74],[-.1,.73]],.27,M.seat,{bevel:.04});
  for(const s of[-1,1])k.tube([[-.58,.8,s*.1],[-.9,.8,s*.1],[-.95,.8,0]],.012,M.metal);
  for(const x of[-.68,-.78,-.88])k.rod([x,.8,-.1],[x,.8,.1],.009,M.metal);
  k.rod([-.85,.8,.08],[-.82,.66,.08],.009,M.metal).rod([-.85,.8,-.08],[-.82,.66,-.08],.009,M.metal);
  k.ball([-.93,.62,0],.045,M.red,[.8,1,1.3]);blink(k,-.87,.64,.14);
  k.panel([[.5,1.04],[.52,.94],[.46,.87],[.36,.9],[.3,.99],[.36,1.05]],.17,P,{bevel:.05});
  k.ball([.485,.96,0],.082,M.metal,[.6,1,1]).ball([.505,.96,0],.07,M.lens,[.62,1,1]);
  k.tube([[.25,1.03,-.36],[.35,1.04,-.14],[.37,1.02,0],[.35,1.04,.14],[.25,1.03,.36]],.014,M.metal);
  k.both(s=>k.rod([.24,1.03,s*.38],[.3,1.035,s*.25],.022,M.black));blink(k,.43,.98,.13);mirrors(k,.31,1.04,.22,.17,1);
  H.single(k,-.04,.33,1.38,{h:.22,fins:5,r:.07,w:.2});k.rod([-.1,.38,0],[-.1,.5,0],.05,M.steel).rod([.06,.36,0],[.06,.47,0],.03,M.steel);H.rear(k,[-.61,.285],[-.12,.33],{z:.082,m:M.steel,w:.04});
  k.tube([[.2,.33,.05],[.14,.24,.09],[-.1,.2,.13],[-.35,.25,.15]],.018,M.metal).rod([-.32,.245,.15],[-.9,.31,.16],.03,M.metal,.042);
  k.panel([[-.02,.38],[-.1,.28],[-.6,.235],[-.66,.285],[-.6,.34]],.03,P,{z:-.1,bevel:.01});
  k.rod([.06,.25,-.25],[.06,.25,.25],.012,M.steel);k.both(s=>k.rod([.06,.255,s*.17],[.06,.255,s*.27],.022,M.rubber));
  k.rod([-.05,.25,-.08],[-.12,.01,-.2],.012,M.steel);
 }},
{id:'traucon',name:'Winzor',cc:'100 cc, côn tay',color:0x1d6b4f,about:'Xe khởi đầu, chắc tay lái, chuyên thồ hàng. Bình xăng vuông, yên dài, baga to.',
 eng:[.01,.37,.13],sus:[[-.6,.38],[-.52,.69],.11],
 ride:{hip:[-.22,.9],lean:.1,grip:[.24,1.05,.32],peg:[-.02,.37,.2]},
 make(k,P){
  wheel(k,-.62,.3,.047,'nan');wheel(k,.64,.3,.041,'nan');
  k.arc([.64,.3],.315,.335,.5,2.6,.11,M.metal);k.arc([-.62,.3],.33,.352,.35,2.9,.14,M.metal);
  k.both(s=>{k.rod([.63,.31,s*.085],[.53,.6,s*.085],.026,M.metal);k.rod([.54,.58,s*.085],[.41,.95,s*.085],.02,M.metal);H.shock(k,[-.62,.3],[-.5,.77],M.black,s*.11,.03)});H.axles(k,-.62,.64,.3,.11);H.stem(k,[.5,.7],[.41,.95],.085);k.rod([.43,.92,-.16],[.43,.92,.16],.009,M.black);
  k.panel([[.37,.9],[.35,.74],[.1,.69],[-.04,.72],[-.05,.79],[.04,.88],[.2,.94],[.33,.95]],.22,P,{smooth:0,bevel:.06});
  k.both(s=>k.panel([[.3,.86],[.28,.78],[.1,.745],[.04,.79],[.1,.85]],.02,M.metal,{smooth:0,z:s*.112,bevel:.007}));
  k.rod([.16,.92,0],[.155,.965,0],.035,M.metal);
  k.panel([[-.02,.8],[-.04,.76],[-.72,.76],[-.76,.82],[-.7,.86],[-.1,.855]],.25,M.seat,{smooth:0,bevel:.035});
  k.both(s=>k.panel([[-.08,.72],[-.06,.52],[-.3,.5],[-.42,.7]],.04,P,{smooth:0,z:s*.1,bevel:.015}));
  k.both(s=>{k.tube([[.38,.86,s*.03],[.3,.5,s*.05],[.18,.27,s*.07],[-.2,.27,s*.08],[-.28,.45,s*.08],[-.42,.74,s*.09],[-.8,.76,s*.09]],.017,M.black);k.rod([-.22,.34,s*.09],[-.62,.3,s*.09],.02,M.black)});
  k.both(s=>{k.tube([[-.6,.88,s*.13],[-1.0,.88,s*.13],[-1.06,.88,0]],.012,M.black);k.rod([-.95,.88,s*.13],[-.72,.7,s*.11],.011,M.black)});
  for(const x of[-.7,-.8,-.9,-.99])k.rod([x,.88,-.13],[x,.88,.13],.01,M.black);
  k.box([-.86,.995,0],[.27,.19,.3],M.brown);k.box([-.86,1.0,0],[.285,.03,.315],M.gold);k.box([-.86,.995,0],[.03,.2,.315],M.gold);
  k.panel([[-.8,.78],[-.99,.74],[-1.0,.55],[-.97,.55],[-.95,.68],[-.78,.72]],.07,M.black,{smooth:0,bevel:.01});k.rod([-.93,.72,-.13],[-.93,.72,.13],.009,M.black);k.box([-.98,.7,0],[.05,.07,.1],M.red,[0,0,.25]);k.box([-1.0,.58,0],[.015,.11,.17],M.white,[0,0,-.3]);blink(k,-.93,.72,.13);
  k.ball([.45,.93,0],.095,P,[.72,1,1]).rod([.45,.93,0],[.4,.9,0],.05,M.black).add(new T.TorusGeometry(.086,.012,8,28),M.metal,[.505,.93,0],[0,PI/2,0]).ball([.505,.93,0],.082,M.lens,[.42,1,1]);
  k.both(s=>k.add(new T.CylinderGeometry(.042,.042,.05,20),M.black,[.39,1.035,s*.052],[0,0,-.9]));
  k.tube([[.21,1.05,-.37],[.33,1.06,-.16],[.36,1.01,0],[.33,1.06,.16],[.21,1.05,.37]],.014,M.metal);k.both(s=>k.rod([.2,1.05,s*.39],[.26,1.055,s*.26],.022,M.rubber));
  blink(k,.43,.92,.15);mirrors(k,.29,1.06,.2,.17,1);
  H.single(k,-.02,.37,.33,{h:.27,fins:6,r:.082,w:.2});k.rod([.06,.62,0],[.08,.73,0],.035,M.black).rod([-.12,.42,0],[-.12,.72,0],.05,M.black);
  k.rod([-.8,.755,-.1],[-.8,.755,.1],.016,M.black);k.tube([[.09,.6,.05],[.22,.585,.07],[.28,.5,.09],[.22,.3,.12],[-.02,.235,.14]],.019,M.metal).rod([-.02,.235,.14],[-.88,.3,.15],.034,M.metal,.04);
  k.panel([[-.02,.43],[-.02,.31],[-.6,.235],[-.68,.3],[-.6,.36]],.03,M.black,{z:-.11,bevel:.01});
  k.rod([-.04,.3,-.25],[-.04,.3,.25],.012,M.steel);k.both(s=>k.rod([-.04,.305,s*.17],[-.04,.305,s*.27],.022,M.rubber));k.rod([-.12,.27,-.08],[-.2,.01,-.22],.013,M.steel);
 }},
{id:'socl',name:'Wavero',cc:'110 cc, xe số',color:0xff7a1f,about:'Xe khởi đầu, vọt nhanh. Thân mảnh, mặt nạ nhọn, mâm đúc, pô dài.',
 eng:[-.03,.34,.13],sus:[[-.59,.33],[-.47,.6],.11],
 ride:{hip:[-.2,.87],lean:.1,grip:[.28,1.02,.29],peg:[.04,.33,.2]},
 make(k,P){
  wheel(k,-.61,.285,.043,'duc',{rim:M.steel});wheel(k,.63,.285,.037,'duc',{rim:M.steel,disc:[1]});
  k.panel([[.93,.43],[.86,.54],[.7,.62],[.52,.59],[.4,.48],[.36,.34],[.4,.34],[.46,.46],[.55,.54],[.7,.57],[.82,.5],[.89,.42]],.12,P,{bevel:.014});
  k.both(s=>{k.rod([.62,.29,s*.08],[.45,.84,s*.08],.021,M.metal);H.shock(k,[-.61,.285],[-.44,.66],M.red,s*.11,.028)});H.axles(k,-.61,.63,.285,.11);H.stem(k,[.53,.63],[.45,.84],.08);H.rear(k,[-.61,.285],[-.14,.34],{z:.085,w:.04});
  k.both(s=>k.panel([[.43,.88],[.46,.7],[.37,.5],[.26,.36],[.14,.29],[.1,.33],[.2,.48],[.3,.66],[.35,.88]],.05,P,{z:s*.14,bevel:.018}));
  k.both(s=>k.panel([[.41,.76],[.36,.58],[.24,.42],[.22,.45],[.32,.62]],.018,M.white,{z:s*.168,bevel:.006}));
  k.panel([[.4,.86],[.34,.62],[.2,.46],[.02,.44],[-.14,.5],[-.18,.68],[-.02,.64],[.14,.63],[.25,.74],[.33,.88]],.18,M.black,{bevel:.04});
  k.both(s=>k.panel([[-.02,.72],[-.14,.54],[-.28,.52],[-.44,.62],[-.66,.7],[-.93,.78],[-.94,.83],[-.6,.8],[-.3,.77]],.05,P,{z:s*.09,bevel:.018}));
  k.both(s=>k.panel([[-.14,.64],[-.28,.58],[-.6,.72],[-.8,.78],[-.5,.755]],.018,M.white,{smooth:0,z:s*.116,bevel:.006}));
  k.panel([[-.16,.74],[-.2,.6],[-.5,.66],[-.88,.77],[-.6,.79]],.16,M.black,{smooth:0,bevel:.03});
  k.panel([[.02,.76],[-.1,.81],[-.3,.81],[-.45,.845],[-.72,.86],[-.76,.82],[-.45,.78],[-.12,.74]],.24,M.seat,{bevel:.03});
  k.both(s=>k.tube([[-.66,.83,s*.1],[-.9,.89,s*.09],[-.97,.89,0]],.013,M.metal));
  k.panel([[-.88,.84],[-.97,.83],[-.95,.76],[-.87,.76]],.14,M.red,{smooth:0,bevel:.02});k.panel([[-.84,.74],[-.91,.74],[-1.0,.52],[-.96,.52]],.11,M.black,{smooth:0,bevel:.008});blink(k,-.92,.79,.1);
  k.panel([[.58,.9],[.55,1.0],[.44,1.08],[.31,1.07],[.29,.99],[.38,.89],[.5,.84]],.2,P,{bevel:.06});
  k.panel([[.6,.91],[.55,.99],[.48,.97],[.52,.88]],.15,M.lens,{smooth:0,bevel:.03});
  k.tube([[.26,1.02,-.35],[.34,1.03,-.14],[.34,1.03,.14],[.26,1.02,.35]],.014,M.metal);k.both(s=>k.rod([.25,1.02,s*.37],[.31,1.025,s*.24],.022,M.rubber));
  k.both(s=>k.panel([[.45,.8],[.49,.74],[.45,.67],[.42,.72]],.03,M.amber,{smooth:0,z:s*.155,bevel:.01}));mirrors(k,.31,1.03,.21,.15);
  H.single(k,-.06,.34,1.36,{h:.22,fins:5,r:.072,w:.2});k.rod([-.1,.4,0],[-.1,.54,0],.05,M.steel).rod([.06,.37,0],[.06,.5,0],.03,M.steel);
  k.tube([[.19,.35,.05],[.12,.25,.09],[-.1,.21,.13],[-.34,.26,.15]],.018,M.metal).rod([-.3,.25,.155],[-.9,.42,.17],.03,M.black,.046).rod([-.66,.352,.17],[-.84,.403,.172],.05,M.metal,.051);
  k.panel([[-.04,.38],[-.1,.29],[-.6,.24],[-.66,.285],[-.6,.33]],.03,M.black,{z:-.1,bevel:.01});
  k.rod([.02,.255,-.25],[.02,.255,.25],.012,M.steel);k.both(s=>k.rod([.02,.26,s*.17],[.02,.26,s*.27],.022,M.rubber));k.rod([-.07,.25,-.08],[-.14,.01,-.2],.012,M.steel);
 }},
{id:'tiachop',name:'Excalibro',cc:'150 cc, côn tay',color:0x2456d6,about:'Xe mua thêm. Đầu nhọn, đuôi vểnh, nhiều mảng vỏ để độ.',
 eng:[-.05,.37,.135],sus:[[-.285,.43],[-.25,.58],0],
 ride:{hip:[-.22,.91],lean:.2,grip:[.3,1.0,.29],peg:[-.06,.36,.2]},
 make(k,P){
  wheel(k,-.63,.29,.056,'duc',{disc:[1],cal:-1});wheel(k,.65,.285,.046,'duc',{disc:[1]});
  k.both(s=>k.rod([.64,.29,s*.085],[.45,.86,s*.085],.023,M.steel));H.axles(k,-.63,.65,.288,.11);H.stem(k,[.54,.6],[.45,.86],.085);
  k.panel([[.98,.44],[.88,.56],[.7,.63],[.5,.58],[.42,.45],[.47,.44],[.54,.52],[.68,.575],[.84,.51],[.93,.42]],.12,P,{smooth:0,bevel:.015});
  k.both(s=>k.panel([[.47,.88],[.52,.68],[.44,.5],[.3,.36],[.12,.3],[.06,.36],[.16,.5],[.1,.62],[.24,.72],[.36,.9]],.05,P,{smooth:0,z:s*.145,bevel:.018}));
  k.both(s=>k.panel([[.4,.72],[.42,.58],[.28,.44],[.2,.44],[.28,.56],[.26,.66]],.03,M.black,{smooth:0,z:s*.172,bevel:.01}));
  k.panel([[.42,.88],[.34,.6],[.1,.5],[-.14,.5],[-.24,.7],[-.08,.78],[.1,.72],[.26,.76],[.35,.92]],.2,M.black,{smooth:0,bevel:.04});
  k.panel([[.33,.9],[.25,.76],[.08,.7],[-.06,.77],[-.02,.81],[.1,.8],[.22,.88]],.16,P,{smooth:0,bevel:.03});
  k.both(s=>k.panel([[-.02,.72],[-.16,.55],[-.34,.58],[-.6,.72],[-.92,.9],[-.86,.94],[-.5,.84],[-.2,.79]],.05,P,{smooth:0,z:s*.1,bevel:.018}));
  k.both(s=>k.panel([[-.14,.62],[-.34,.63],[-.58,.75],[-.3,.73]],.02,M.white,{smooth:0,z:s*.125,bevel:.006}));
  k.panel([[-.2,.76],[-.22,.62],[-.55,.72],[-.88,.9],[-.6,.84]],.17,M.black,{smooth:0,bevel:.03});
  k.panel([[.0,.8],[-.1,.85],[-.32,.85],[-.44,.9],[-.66,.94],[-.8,.95],[-.74,.89],[-.4,.81],[-.1,.77]],.24,M.seat,{smooth:0,bevel:.03});
  k.panel([[-.84,.94],[-.95,.94],[-.93,.88],[-.84,.87]],.13,M.red,{smooth:0,bevel:.02});
  k.panel([[-.82,.86],[-.9,.84],[-1.02,.62],[-.97,.62]],.1,M.black,{smooth:0,bevel:.01});blink(k,-.95,.74,.09);
  k.panel([[.69,.86],[.62,1.0],[.46,1.1],[.34,1.06],[.34,.94],[.48,.84],[.62,.8]],.2,P,{smooth:0,bevel:.05});
  k.both(s=>k.panel([[.7,.9],[.6,.99],[.5,.99],[.58,.89]],.05,M.lens,{smooth:0,z:s*.075,bevel:.015}));
  k.panel([[.66,.88],[.64,.83],[.5,.84],[.56,.9]],.16,M.black,{smooth:0,bevel:.02});
  k.panel([[.6,1.03],[.5,1.16],[.47,1.15],[.5,1.06]],.14,M.glass,{smooth:0,bevel:.01});
  k.tube([[.28,1.0,-.35],[.36,1.02,-.14],[.38,1.02,.14],[.28,1.0,.35]],.014,M.black);k.both(s=>k.rod([.27,1.0,s*.37],[.325,1.01,s*.24],.022,M.rubber));
  blink(k,.55,.86,.13);mirrors(k,.33,1.02,.22,.14);
  H.single(k,-.08,.37,.75,{h:.24,fins:5,r:.084,w:.21});k.rod([-.12,.44,0],[-.12,.56,0],.05,M.steel);
  k.panel([[-.1,.4],[-.64,.26],[-.68,.29],[-.64,.33],[-.1,.47]],.045,M.black,{smooth:0,z:-.1,bevel:.012}).panel([[-.1,.4],[-.64,.26],[-.68,.29],[-.64,.33],[-.1,.47]],.045,M.black,{smooth:0,z:.085,bevel:.012});
  H.shock(k,[-.3,.36],[-.24,.64],M.red);k.rod([-.3,.36,-.1],[-.3,.36,.1],.02,M.black).rod([-.13,.43,-.09],[-.13,.43,.09],.028,M.steel);
  k.tube([[.14,.5,.06],[.2,.34,.1],[.02,.22,.13],[-.25,.27,.17]],.02,M.metal).rod([-.25,.28,.18],[-.78,.5,.2],.048,M.black,.06).rod([-.76,.492,.2],[-.8,.508,.2],.062,M.metal);
  k.both(s=>{k.rod([-.06,.31,s*.1],[-.06,.31,s*.26],.016,M.rubber)});k.rod([-.12,.27,-.09],[-.2,.01,-.22],.012,M.steel);
 }},
{id:'denui',name:'Krossor',cc:'150 cc, địa hình',color:0xf2f0e6,about:'Xe mua thêm. Gầm cao, lốp gai, chắn bùn nhô ra trước, pô vắt cao.',
 eng:[.02,.43,.13],sus:[[-.24,.5],[-.19,.74],0],
 ride:{hip:[-.18,1.03],lean:.08,grip:[.27,1.15,.33],peg:[-.04,.46,.2]},
 make(k,P){
  wheel(k,-.67,.315,.055,'nan',{knob:1,rim:M.gold,disc:[1],cal:-1,calm:M.steel});wheel(k,.76,.345,.045,'nan',{knob:1,rim:M.gold,disc:[-1],calm:M.steel});
  k.both(s=>{k.rod([.75,.36,s*.085],[.62,.68,s*.085],.022,M.metal);k.rod([.645,.62,s*.085],[.45,1.08,s*.085],.03,M.black);k.rod([.6,.95,s*.06],[.49,.98,s*.085],.014,M.black)});H.axles(k,-.67,.76,.345,.1,.315);H.stem(k,[.61,.7],[.45,1.08],.085);k.both(s=>k.rod([.45,1.07,s*.035],[.41,1.14,s*.035],.018,M.black));k.rod([.56,.94,-.15],[.56,.94,.15],.009,M.black);
  for(let i=0;i<5;i++)k.both(s=>k.add(new T.TorusGeometry(.027,.009,6,14),M.rubber,[.655-i*.016,.6+i*.038,s*.085],[PI/2,-.4,0]));
  k.panel([[1.12,.79],[.9,.86],[.62,.84],[.42,.76],[.44,.73],[.64,.79],[.9,.82]],.15,P,{bevel:.014});
  k.panel([[.66,1.1],[.7,.96],[.66,.86],[.56,.86],[.5,1.0],[.55,1.13]],.2,P,{smooth:0,bevel:.04});
  k.ball([.675,.985,0],.066,M.lens,[.5,1,1.15]);
  k.panel([[.43,1.06],[.4,.84],[.28,.7],[.1,.78],[-.02,.92],[.08,.99],[.26,1.08]],.2,P,{bevel:.06});
  k.both(s=>k.panel([[.5,1.0],[.5,.78],[.36,.6],[.27,.64],[.24,.8],[.1,.92],[.3,.98]],.04,M.blue,{smooth:0,z:s*.125,bevel:.015}));
  k.rod([.27,1.07,0],[.27,1.1,0],.035,M.black);
  k.panel([[.12,1.0],[.0,.94],[-.3,.9],[-.66,.94],[-.72,.97],[-.64,1.01],[-.3,.985],[-.04,1.0]],.18,M.seat,{bevel:.035});
  k.both(s=>k.panel([[-.08,.9],[-.12,.66],[-.28,.64],[-.44,.82],[-.66,.92],[-.3,.9]],.035,P,{smooth:0,z:s*.105,bevel:.012}));
  k.panel([[-.5,.92],[-.72,.95],[-1.04,.86],[-1.06,.83],[-.74,.88],[-.52,.87]],.15,P,{bevel:.014});
  k.box([-.95,.885,0],[.07,.035,.1],M.red,[0,0,.25]);k.panel([[-.92,.84],[-.98,.84],[-1.06,.66],[-1.02,.66]],.1,M.black,{smooth:0,bevel:.008});blink(k,-.93,.82,.11);
  k.both(s=>{k.tube([[.42,.98,s*.03],[.34,.55,s*.07],[.22,.34,s*.08],[-.12,.33,s*.08],[-.2,.5,s*.07],[-.2,.84,s*.06]],.019,M.blue);k.rod([-.2,.84,s*.06],[.38,.96,s*.03],.016,M.blue);k.rod([-.14,.42,s*.1],[-.66,.315,s*.1],.022,M.metal)});
  H.shock(k,[-.26,.4],[-.17,.84],M.amber,0,.034);k.rod([-.26,.395,-.11],[-.26,.395,.11],.02,M.black).rod([-.17,.83,-.07],[-.17,.83,.07],.018,M.blue).rod([-.14,.42,-.12],[-.14,.42,.12],.026,M.steel);
  H.single(k,-.01,.43,.3,{h:.3,fins:7,r:.085,w:.2});k.rod([.1,.72,0],[.12,.82,0],.035,M.black);
  k.panel([[.28,.36],[.2,.29],[-.08,.29],[-.08,.32],[.18,.33],[.25,.4]],.17,M.black,{smooth:0,bevel:.01});
  k.tube([[.17,.68,.05],[.27,.62,.1],[.2,.56,.135],[-.05,.66,.14],[-.25,.74,.14]],.021,M.steel).rod([-.22,.73,.15],[-.72,.86,.16],.042,M.metal,.05).rod([-.7,.855,.16],[-.75,.868,.16],.03,M.black);
  k.tube([[.26,1.14,-.4],[.38,1.15,-.16],[.42,1.12,0],[.38,1.15,.16],[.26,1.14,.4]],.014,M.metal);k.rod([.4,1.16,-.1],[.4,1.16,.1],.024,M.blue);
  k.both(s=>{k.rod([.25,1.14,s*.42],[.31,1.145,s*.28],.022,M.rubber);k.panel([[.42,1.2],[.44,1.1],[.38,1.08],[.37,1.19]],.17,P,{z:s*.35,bevel:.012})});
  blink(k,.56,.94,.15);mirrors(k,.33,1.15,.2,.17,1);
  k.rod([-.04,.41,-.24],[-.04,.41,.24],.012,M.steel);k.both(s=>k.box([-.04,.42,s*.19],[.07,.02,.12],M.steel));k.rod([-.06,.36,-.1],[-.14,.01,-.25],.013,M.steel);
 }},
{id:'rong',name:'Fyrax R',cc:'1.000 cc, thể thao',color:0xe8402c,about:'Xe mạnh nhất nhóm này. Áo gió kín, lốp sau bản rộng, hai đĩa phanh trước.',
 eng:[-.0,.3,.225],sus:[[-.28,.54],[-.23,.7],0],
 ride:{hip:[-.24,.99],lean:.62,grip:[.33,.9,.27],peg:[-.2,.45,.2]},
 make(k,P){
  wheel(k,-.66,.315,.075,'duc',{wide:1.35,rim:M.gold,disc:[1],cal:-1});wheel(k,.72,.3,.056,'duc',{wide:1.2,rim:M.gold,disc:[1,-1],calm:M.red});
  k.both(s=>{k.rod([.71,.3,s*.11],[.6,.56,s*.11],.024,M.steel);k.rod([.62,.52,s*.11],[.45,.92,s*.11],.031,M.gold)});H.axles(k,-.66,.72,.3,.14,.315);H.stem(k,[.57,.64],[.45,.92],.11);H.signal(k,-.91,.85,.12);
  k.arc([.72,.3],.315,.345,.5,2.6,.15,P);
  k.both(s=>{
   k.panel([[.72,.84],[.66,.7],[.5,.62],[.44,.44],[.3,.25],[-.14,.2],[-.2,.25],[-.02,.38],[.06,.56],[-.02,.68],[.14,.8],[.4,.92],[.6,.96]],.07,P,{smooth:0,z:s*.185,bevel:.028});
   k.panel([[.42,.74],[.34,.6],[.18,.5],[.13,.55],[.22,.7]],.02,M.black,{smooth:0,z:s*.222,bevel:.006});
   k.panel([[.36,.4],[.26,.3],[-.08,.245],[.04,.34],[.14,.44]],.02,M.white,{smooth:0,z:s*.222,bevel:.006});
   k.panel([[.66,.9],[.5,.82],[.24,.77],[.46,.88]],.02,M.white,{smooth:0,z:s*.222,bevel:.006})});
  k.panel([[.42,.84],[.4,.4],[.26,.26],[-.12,.24],[-.22,.5],[-.12,.74],[.1,.82]],.3,M.black,{smooth:0,bevel:.05});
  k.panel([[.93,.82],[.84,.92],[.66,1.04],[.48,1.0],[.5,.84],[.66,.74],[.84,.75]],.27,P,{smooth:0,bevel:.075});
  k.both(s=>k.panel([[.91,.85],[.8,.93],[.7,.91],[.8,.84]],.07,M.lens,{smooth:0,z:s*.085,bevel:.02}));
  k.panel([[.9,.81],[.82,.755],[.72,.76],[.8,.83]],.13,M.black,{smooth:0,bevel:.03});
  k.panel([[.78,.97],[.64,1.13],[.5,1.19],[.47,1.17],[.56,1.03]],.2,M.glass,{smooth:0,bevel:.06});
  k.panel([[.38,.97],[.3,.8],[.06,.76],[-.06,.84],[-.1,.9],[.02,1.0],[.2,1.07],[.33,1.05]],.25,P,{bevel:.085});
  k.rod([.17,1.06,0],[.165,1.085,0],.045,M.metal);
  k.panel([[-.02,.9],[-.12,.84],[-.3,.86],[-.42,.9],[-.44,.98],[-.38,.99],[-.28,.93],[-.12,.92]],.23,M.seat,{bevel:.03});
  k.panel([[-.14,.85],[-.24,.72],[-.5,.84],[-.94,1.03],[-.98,1.08],[-.7,1.09],[-.44,1.0],[-.36,.9]],.19,P,{smooth:0,bevel:.05});
  k.panel([[-.43,1.0],[-.7,1.1],[-.84,1.1],[-.66,1.05],[-.44,.97]],.14,M.seat,{smooth:0,bevel:.02});
  k.box([-.965,1.055,0],[.03,.04,.13],M.red);k.panel([[-.78,.95],[-.86,.98],[-1.0,.74],[-.95,.74]],.1,M.black,{smooth:0,bevel:.01});
  k.both(s=>k.panel([[-.12,.5],[-.3,.46],[-.66,.27],[-.72,.31],[-.66,.37],[-.38,.56],[-.14,.6]],.05,M.metal,{smooth:0,z:s*.135,bevel:.015}));
  H.shock(k,[-.3,.47],[-.2,.78],M.gold,0,.036);k.rod([-.3,.48,-.15],[-.3,.48,.15],.022,M.steel).rod([-.17,.5,-.15],[-.17,.5,.15],.03,M.steel);
  k.tube([[.1,.24,.06],[-.12,.19,.1],[-.3,.3,.2]],.03,M.steel).rod([-.28,.3,.2],[-.68,.58,.235],.052,M.steel,.07).rod([-.67,.573,.235],[-.72,.608,.235],.072,M.black,.055);
  k.both(s=>{k.rod([.43,.91,s*.1],[.31,.89,s*.33],.014,M.black);k.rod([.36,.9,s*.235],[.3,.888,s*.35],.022,M.rubber);
   k.rod([.66,1.02,s*.1],[.6,1.1,s*.25],.009,M.black);k.ball([.59,1.12,s*.29],.06,M.black,[.3,.6,1.3]);
   k.rod([-.2,.42,s*.14],[-.2,.42,s*.27],.016,M.metal)});
  k.rod([-.1,.24,-.14],[-.2,.01,-.28],.014,M.steel);
 }}];

const H=xeMoi({T,PI,M,mat,wheel,mirrors,blink});BIKES.push(...H.list);

/* ---------- nhân vật: khung xương tay chân giải bằng IK ---------- */
const capsule=(l,r1,r2)=>{const p=[];for(let i=0;i<=6;i++){const a=-PI/2+i/6*PI/2;p.push(new T.Vector2(Math.max(1e-4,r1*Math.cos(a)),r1*Math.sin(a)))}for(let i=0;i<=6;i++){const a=i/6*PI/2;p.push(new T.Vector2(Math.max(1e-4,r2*Math.cos(a)),l+r2*Math.sin(a)))}return new T.LatheGeometry(p,16)};
const UP=V(0,1,0),L={ua:.235,fa:.225,th:.31,sh:.3};
const sph=(r,ps,pl,ts,tl)=>new T.SphereGeometry(r,30,20,ps,pl,ts,tl);

function makeHero(o){
  const C={hair:mat(o.hairC,.14),skin:mat(o.skin),top:mat(o.top),shell:mat(o.shell??0xffd23f,.5)};
  const root=new T.Group(),torso=new T.Group(),head=new T.Group();root.add(torso);torso.add(head);head.position.set(.01,.44,0);
  const fit=o.outfit,lower=fit=='tho'?M.blue:fit=='khoac'?M.black:fit=='giap'?C.top:M.jeans,sleeve=fit=='khoac'||fit=='giap'?C.top:C.skin;
  let k=new Kit();                                                  // thân
  const prof=[[.001,-.06],[.1,-.055],[.145,0],[.14,.08],[.135,.16],[.155,.26],[.15,.33],[.1,.385],[.055,.41],[.001,.415]].map(p=>new T.Vector2(...p));
  k.add(new T.LatheGeometry(new T.SplineCurve(prof).getPoints(30).map(p=>(p.x=Math.max(p.x,1e-4),p)),26),C.top,[0,0,0],[0,0,0],[.8,1,1.06]);
  k.add(capsule(.05,.125,.135),lower,[0,-.045,0],[0,0,0],[.9,.8,1.12]);
  k.rod([0,.38,0],[.01,.47,0],.055,C.skin);
  if(fit=='thun'){k.add(new T.TorusGeometry(.066,.014,8,22),M.white,[.002,.395,0],[PI/2,0,0]);k.add(new T.TorusGeometry(.125,.014,8,26),M.brown,[0,.02,0],[PI/2,0,0],[.97,1.13,1]);
    k.ball([.117,.25,0],.05,M.white,[.22,1,1.25])}
  if(fit=='tho'){k.panel([[.13,.02],[.145,.02],[.143,.25],[.125,.25]],.17,M.blue,{smooth:0,bevel:.006});k.box([.146,.17,0],[.012,.07,.1],M.white);k.both(s=>{k.tube([[.128,.24,s*.07],[.1,.36,s*.085],[0,.405,s*.085],[-.1,.35,s*.06],[-.125,.2,s*.03],[-.12,.05,s*.02]],.017,M.blue);k.ball([.143,.235,s*.07],.016,M.gold)})}
  if(fit=='khoac'){k.add(new T.TorusGeometry(.078,.027,10,22),C.top,[-.002,.4,0],[PI/2,0,0]);k.panel([[.12,.0],[.136,.0],[.14,.25],[.1,.39],[.08,.39],[.12,.25]],.055,M.white,{smooth:0,bevel:.006});k.add(new T.TorusGeometry(.126,.022,8,26),M.black,[0,.005,0],[PI/2,0,0],[.95,1.12,1]);
    k.both(s=>k.box([.118,.08,s*.085],[.02,.012,.06],M.metal,[0,s*.4,s*.3]))}
  if(fit=='giap'){k.add(new T.TorusGeometry(.07,.022,10,22),M.black,[0,.4,0],[PI/2,0,0]);k.both(s=>{k.panel([[.11,.06],[.13,.06],[.135,.28],[.11,.33],[.1,.28]],.03,M.white,{smooth:0,z:s*.07,bevel:.006});k.ball([.0,.345,s*.165],.075,M.black,[1,.62,.9])});k.ball([-.1,.27,0],.1,M.black,[.6,1.3,.9]);k.add(new T.TorusGeometry(.126,.018,8,26),M.black,[0,.02,0],[PI/2,0,0],[.95,1.12,1])}
  torso.add(k.build());

  k=new Kit();                                                      // đầu, mặt
  const y=.225;
  k.ball([0,y,0],.215,C.skin,[.95,1,.97]).ball([.03,y-.085,0],.155,C.skin,[1,.85,1.02]);
  if(o.helmet=='khong'||o.helmet=='nua')k.both(s=>k.ball([-.01,y-.02,s*.208],.045,C.skin,[.7,1,.55]));
  k.both(s=>{k.ball([.184,y-.005,s*.082],.04,M.ink,[.42,1.28,.86]);k.ball([.2,y+.016,s*.082-.012],.0135,M.eye,[.5,1,1]);k.ball([.197,y-.022,s*.082+.012],.007,M.eye,[.6,1,1]);
    k.rod([.193,y+.073,s*.05],[.172,y+.078,s*.117],.0095,C.hair,.006)});
  k.ball([.207,y-.055,0],.02,C.skin,[.9,.8,1]);
  k.tube([[.18,y-.103,-.045],[.187,y-.12,0],[.18,y-.1,.05]],.0042,M.mouth,10);
  const cap=(r,e,t)=>k.add(sph(r,0,2*PI,0,e),C.hair,[-.008,y+.008,0],[0,0,t],[.97,1,.98]),hel=o.helmet!='khong',bare=!hel;
  const lock=(p,r,s,rot)=>k.ball(p,r,C.hair,s,rot);
  if(o.hair=='ngan'){if(bare){cap(.232,1.62,.5);for(const[z,a]of[[-.13,.3],[-.07,.12],[0,-.08],[.07,-.25],[.13,-.4]])lock([.165-Math.abs(z)*.35,y+.155,z],.062,[.75,.95,.95],[a,0,-.35]);lock([.06,y+.215,.02],.1,[1.15,.5,1.1])}else cap(.226,1.75,.75)}
  if(o.hair=='vuot'){if(bare){cap(.228,1.45,.62);lock([.07,y+.215,0],.13,[1.25,.55,.98],[0,0,.18]);lock([.165,y+.2,.02],.07,[.95,.85,1.5],[0,0,.5]);lock([-.06,y+.2,0],.13,[1.1,.5,1])}else cap(.224,1.7,.8)}
  if(o.hair=='duoi'||o.hair=='bob'){if(bare){cap(.234,1.62,.45);lock([.135,y+.15,-.085],.085,[.75,.8,1.15],[.55,0,-.35]);lock([.14,y+.16,.06],.09,[.72,.75,1.3],[-.4,0,-.35])}else cap(.226,1.8,.7)}
  if(o.hair=='duoi'){k.both(s=>lock([.07,y-.03,s*.198],.045,[.55,2,.45],[s*.08,0,0]));const b=hel?-.13:.2;k.add(new T.TorusGeometry(.04,.018,8,16),C.top,[-.235+(hel?.04:0),y+b,0],[0,PI/2-.3,0]);
    lock([-.285+(hel?.05:0),y+b-.08,0],.085,[.8,1.35,.9],[0,0,-.25]);lock([-.285+(hel?.05:0),y+b-.2,0],.062,[.75,1.7,.85],[0,0,.15])}
  if(o.hair=='bob'){k.add(sph(.236,-1.75,3.5,1.3,1.05),C.hair,[-.012,y+.005,0],[0,0,0],[1,1.1,1.02]);k.both(s=>lock([.035,y-.11,s*.2],.082,[.95,1.75,.62],[s*.06,0,0]));lock([-.13,y-.15,0],.14,[.72,.6,1.28])}
  const H=C.shell;
  if(o.helmet=='nua'){k.add(sph(.262,0,2*PI,0,1.5),H,[-.008,y+.03,0],[0,0,.16]);k.add(new T.TorusGeometry(.261,.012,8,36),M.black,[-.014,y+.048,0],[PI/2,.16,0]);k.panel([[.235,y+.1],[.33,y+.075],[.335,y+.085],[.24,y+.125]],.24,M.black,{smooth:0,bevel:.008});
    k.both(s=>k.tube([[.0,y+.04,s*.252],[.03,y-.09,s*.2],[.09,y-.205,s*.07],[.1,y-.215,0]],.009,M.black,12));k.panel([[.1,y+.25],[.0,y+.285],[-.14,y+.25],[-.14,y+.2],[.08,y+.22]],.07,M.white,{bevel:.01})}
  if(o.helmet=='baphan'||o.helmet=='kin'){const R=.272,c=[-.006,y+.012,0];
    k.add(sph(R,0,2*PI,0,1.17),H,c).add(sph(R,-2.02,4.04,1.15,1.15),H,c);
    k.add(new T.TorusGeometry(R*Math.sin(2.3),.016,8,40,4.04),M.black,[c[0],y+.012+R*Math.cos(2.3),0],[PI/2,0,PI-2.02]);
    k.both(s=>k.disc([.03,y+.035,s*.268],.032,.02,M.black));
    if(o.helmet=='kin'){k.add(sph(R+.006,1.98,2*PI-3.96,1.93,.44),H,c);k.add(sph(R-.004,1.98,2*PI-3.96,1.1,.86),M.visor,c);k.panel([[.28,y-.11],[.3,y-.13],[.25,y-.2],[.23,y-.17]],.1,M.black,{smooth:0,bevel:.01});k.panel([[.1,y+.265],[-.05,y+.295],[-.24,y+.22],[-.25,y+.14],[-.1,y+.245]],.06,M.white,{smooth:0,bevel:.012})}
    else{k.add(sph(R+.008,1.99,2*PI-3.98,.72,.5),M.visor,c);k.add(new T.TorusGeometry(.264,.01,8,40),M.white,[c[0],y+.1,0],[PI/2,0,0])}}
  head.add(k.build());

  const seg=(l,a,b,m,ex)=>{const q=new Kit();q.add(capsule(l,a,b),m);ex&&ex(q);const g=q.build();root.add(g);return g};
  const limbs=[];
  for(const s of[1,-1]){
    const short=fit=='thun'||fit=='tho';
    limbs.push({s,
      ua:seg(L.ua,.062,.05,short?C.skin:C.top,q=>short&&q.add(capsule(.1,.072,.07),C.top)),
      fa:seg(L.fa,.05,.041,sleeve,q=>{if(fit=='giap')q.ball([0,.01,0],.056,M.black)}),
      hand:seg(.035,.046,.05,fit=='giap'?M.black:C.skin,q=>q.ball([.035,.03,-.012*s],.021,fit=='giap'?M.black:C.skin,[1,1.5,1])),
      th:seg(L.th,.088,.07,lower),
      sh:seg(L.sh,.07,.06,lower,q=>{q.add(new T.TorusGeometry(.06,.012,8,20),lower,[0,L.sh-.02,0],[PI/2,0,0]);if(fit=='giap')q.ball([.03,.0,0],.065,M.black,[.9,1.2,.95])}),
      foot:seg(.001,.001,.001,M.sole,q=>{const b=fit=='giap'||fit=='khoac'?M.black:fit=='tho'?M.brown:C.top;q.ball([.045,-.005,0],.07,b,[1.45,.72,.88]).ball([-.02,.01,0],.06,b,[1,.95,.9]);q.add(new T.CylinderGeometry(.064,.064,.026,26),M.sole,[.035,-.049,0],[0,0,0],[1.72,1,1])})});
  }
  root.userData={torso,head,limbs};return root;
}
const X=V(),Y=V(),K=V(),Ed=V();
function place(g,a,b){g.position.copy(a);g.quaternion.setFromUnitVectors(UP,X.copy(b).sub(a).normalize())}
function ik(a,t,pole,l1,l2,m1,m2){
  const d=Y.copy(t).sub(a),len=Math.min(d.length(),(l1+l2)*.998);d.normalize();
  const m=(l1*l1-l2*l2+len*len)/(2*len),h=Math.sqrt(Math.max(0,l1*l1-m*m)),p=pole.clone().addScaledVector(d,-pole.dot(d)).normalize();
  K.copy(a).addScaledVector(d,m).addScaledVector(p,h);Ed.copy(a).addScaledVector(d,len);place(m1,a,K);place(m2,K,Ed);return Ed;
}
// r: dáng ngồi của xe (null là đứng). m: {walk: 0..1, phase, act: 'luc'|'cau'|'vay'|'', turn}
function pose(h,r,t,m={}){
  const{torso,head,limbs}=h.userData,br=Math.sin(t*2)*.006,w=r?0:m.walk||0,ph=m.phase||0,act=r?'':m.act||'';
  const low=act=='luc'?.2:0,hip=r?V(r.hip[0],r.hip[1]+br*.4,0):V(-low*.5,.69-low+br*.5+Math.abs(Math.cos(ph))*.035*w-.02*w,0),lean=r?r.lean:act=='luc'?.75:.1*w;
  torso.position.copy(hip);torso.rotation.set(0,Math.sin(ph)*.12*w,-lean);head.rotation.set(Math.sin(t*.7)*.04*(1-w),Math.sin(t*.5)*.16*(r?.15:1-w)+(m.turn||0),lean*.85+Math.sin(t*1.1)*.02);
  for(const l of limbs){const s=l.s,sw=Math.sin(ph+(s>0?0:PI));
    const sh=V(0,.335+br,s*.16).applyAxisAngle(V(0,0,1),-lean).add(hip),hp=V(.0,-.03,s*.078).add(hip);
    const wave=act=='vay'&&s>0;
    const gt=r?V(r.grip[0]-.03,r.grip[1]+.03,s*r.grip[2]):wave?V(.12,1.32,.36+Math.sin(t*9)*.05):act=='luc'?V(.42+Math.sin(t*14+s)*.07,.42+Math.cos(t*11+s*2)*.07,s*.13):act=='cau'?V(.34,.86+br*2+(m.pull||0)*.14,s*.05+.04):V(.06-sw*.24*w,.68+br+.06*w,s*.27);
    let e=ik(sh,gt,r?V(-.5,-.6,s*.7):wave?V(-.2,-1,.9):act=='cau'?V(-.3,-1,s*.8):V(-1,-.1,s*.5),L.ua,L.fa,l.ua,l.fa).clone();
    l.hand.position.copy(e);l.hand.quaternion.copy(l.fa.quaternion);if(r)l.hand.quaternion.setFromUnitVectors(UP,V(.8,-.45,0).normalize());
    const ft=r?(m.foot&&s<0?V(r.peg[0]+.02,.065,-.3):V(r.peg[0]-.03,r.peg[1]+.07,s*r.peg[2])):V(sw*.27*w,.065+Math.max(0,Math.cos(ph+(s>0?0:PI)))*.13*w,s*.1);
    e=ik(hp,ft,V(1,r?.25:0,s*(r?.3:.12)),L.th,L.sh,l.th,l.sh);l.foot.position.copy(e);l.foot.rotation.set(0,-s*(r?.1:.28)*(1-w),0);
  }
}

// Dựng khối một lần cho mỗi mẫu xe, các chiếc sau dùng lại khối và chỉ đổi màu sơn.
const shapes=new Map();
function makeBike(id,paint){
  const B=BIKES.find(b=>b.id==id);
  if(!shapes.has(id)){const k=new Kit(),P=mat(0xffffff,.55);B.make(k,P);shapes.set(id,{P,body:k.build(),wheels:k.wheels.map(w=>({x:w.x,r:w.r,g:w.k.build()}))})}
  const S=shapes.get(id),P=mat(paint??B.color,.55),root=new T.Group(),tilt=new T.Group();root.add(tilt);
  const copy=g=>{const c=g.clone();c.traverse(o=>{if(o.material===S.P)o.material=P});return c};
  tilt.add(copy(S.body));const wheels=S.wheels.map(w=>{const g=copy(w.g);g.position.set(w.x,w.r,0);tilt.add(g);return{g,r:w.r}});
  root.userData={tilt,wheels,ride:B.ride,P,id,eng:B.eng,sus:B.sus};return root;
}
export{T,PI,V,mat,M,Kit,BIKES as MODELS,makeBike,makeHero,pose,free};
