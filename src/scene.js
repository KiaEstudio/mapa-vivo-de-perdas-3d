import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ZONES } from './data.js';

const C={floor:0x1a2a39,pad:0x203344,line:0x45576a,orange:0xff873d,teal:0x42ddc9,yellow:0xf3b94d,red:0xee707b,white:0xe5edf4,wall:0x334254,dark:0x14222f};

function material(color,opts={}) { return new THREE.MeshStandardMaterial({color,metalness:.22,roughness:.63,...opts}); }
function box(parent,x,y,z,w,h,d,color,opts={}) {
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material(color,opts));
  mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function edgeBox(parent,x,y,z,w,h,d,color,opacity=.9) {
  const e=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w,h,d)),new THREE.LineBasicMaterial({color,transparent:true,opacity}));
  e.position.set(x,y,z);parent.add(e);return e;
}
function cylinder(parent,x,y,z,r,h,color,segments=12) {
  const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,segments),material(color));
  m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;
}
function sphere(parent,x,y,z,r,color) {
  const m=new THREE.Mesh(new THREE.SphereGeometry(r,12,9),material(color));
  m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;
}
function worker(parent,x,z,rotation=0) {
  const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=rotation;parent.add(g);
  cylinder(g,0,1.2,0,.32,.95,0xf4772e);
  sphere(g,0,1.96,0,.29,0xd6a77f);
  cylinder(g,0,2.28,0,.32,.12,0x174562);
  for(const side of [-1,1]) {
    const leg=box(g,side*.16,.41,0,.21,.8,.25,0x253b55);leg.rotation.z=side*.08;
    const arm=box(g,side*.42,1.25,.14,.16,.72,.17,0xd1a077);arm.rotation.z=side*.2;
  }
  box(g,0,1.18,.29,.4,.55,.07,0xf9bd57,{emissive:0x632707,emissiveIntensity:.25});
  return g;
}
function parcel(parent,x,y,z,scale=1,color=0xc58b51) {
  const g=new THREE.Group();g.position.set(x,y,z);g.scale.setScalar(scale);parent.add(g);
  box(g,0,0,0,.82,.62,.67,color);
  box(g,0,.32,0,.86,.035,.69,0x93643d);
  box(g,0,0,.35,.22,.32,.01,0xf0e0b6);
  return g;
}
function truck(parent,x,z,rot=0) {
  const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=rot;parent.add(g);
  box(g,-1.4,1.62,0,4.7,3.12,2.35,0xdce4e9,{metalness:.28});
  edgeBox(g,-1.4,1.62,0,4.7,3.12,2.35,0x97aab6,.64);
  box(g,2,1.02,0,2.1,1.96,2.24,0xf0f0ec);
  box(g,2.45,1.84,1.13,1.05,.65,.04,0x23415c);
  box(g,2.45,1.84,-1.13,1.05,.65,.04,0x23415c);
  for(const xx of [-2.9,-.5,2.4])for(const zz of [-1.18,1.18]) {
    const w=new THREE.Mesh(new THREE.CylinderGeometry(.45,.45,.22,14),material(0x0d141e));
    w.rotation.x=Math.PI/2;w.position.set(xx,.43,zz);g.add(w);
  }
  box(g,-1.4,2.8,1.2,3.2,.13,.05,0xff9037,{emissive:0xb3460b,emissiveIntensity:.5});
  return g;
}
function shelf(parent,x,z,rotation=0) {
  const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=rotation;parent.add(g);
  for(const side of [-1,1])for(const depth of [-1,1])box(g,side*1.65,1.65,depth*.82,.11,3.25,.11,0x607486);
  for(const y of [.45,1.4,2.38]) {
    box(g,0,y,0,3.55,.12,1.85,0x637888,{metalness:.58});
    for(let i=0;i<3;i++)parcel(g,-1.1+i*1.1,y+.37,(i%2?-.29:.22),.72,i===1?0xad7849:0xc58d50);
  }
}
function house(parent,x,z) {
  const g=new THREE.Group();g.position.set(x,0,z);parent.add(g);
  box(g,0,1.8,0,4.1,3.6,3.75,0xdfd6c5);
  box(g,0,3.72,-1.02,4.72,.2,2.65,0x8b4d4a).rotation.x=-.42;
  box(g,0,3.72,1.02,4.72,.2,2.65,0x8b4d4a).rotation.x=.42;
  box(g,1.48,1.1,1.91,.86,2.1,.08,0x925f4c);
  box(g,-1.14,2.13,1.91,.83,.84,.08,0xffd583,{emissive:0xc86c19,emissiveIntensity:.5});
  box(g,1.6,1.8,0,1.1,1.1,.08,0xffc476,{emissive:0xb8681a,emissiveIntensity:.4});
  return g;
}
function line(parent,pts,color,width=.07) {
  const curve=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p)));
  const m=new THREE.Mesh(new THREE.TubeGeometry(curve,Math.max(12,pts.length*8),width,5,false),material(color,{emissive:color,emissiveIntensity:color===C.orange?1.4:.4}));
  parent.add(m);return curve;
}
function conveyor(parent,pts) {
  const curve=new THREE.CatmullRomCurve3(pts.map(([x,z])=>new THREE.Vector3(x,1.05,z)));
  for(let i=0;i<43;i++) {
    const t=i/43,p=curve.getPointAt(t),tan=curve.getTangentAt(t);
    const segment=box(parent,p.x,.83,p.z,1.12,.32,1.32,0x33495b,{metalness:.55});
    segment.rotation.y=-Math.atan2(tan.z,tan.x);
    if(i%2===0){const r=box(parent,p.x,1.02,p.z,.13,.08,1.31,0x8293a1);r.rotation.y=segment.rotation.y;}
  }
  line(parent,pts.map(([x,z])=>[x,1.15,z+1.0]),C.orange,.07);
  line(parent,pts.map(([x,z])=>[x,1.15,z-1.0]),C.orange,.07);
  return curve;
}
function lamp(parent,x,z,color=0xffa852) {
  cylinder(parent,x,3.2,z,.05,6.2,0x63788a);
  sphere(parent,x,6.3,z,.33,color);
  const light=new THREE.PointLight(color,3,10,2);light.position.set(x,6.1,z);parent.add(light);
}

export function createPlant(container,{onSelect}) {
  let renderer;
  try {renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});} catch(err) {
    // Pages can be opened in embedded browsers without WebGL. Keep the physical
    // layout and all analytical interactions available in that environment.
    container.setAttribute('aria-label','Planta isométrica ilustrada com áreas selecionáveis');
    const hint=container.parentElement.querySelector('.scene-hint');
    if(hint)hint.innerHTML='<span class="hint-icon">✥</span> Clique nos marcadores para investigar cada área';
    container.innerHTML='<svg viewBox="0 0 1672 941" preserveAspectRatio="xMidYMid meet" style="position:absolute;inset:0;width:100%;height:100%" aria-label="Planta de referência navegável"><image href="./plant-fallback.png" x="0" y="0" width="1672" height="941"/></svg><div style="position:absolute;left:15px;top:71px;background:#0b1729d9;border:1px solid #46617a;border-radius:6px;padding:5px 8px;color:#b8c8d8;font-size:10px">Visualização de referência · selecione uma área</div>';
    const anchors=[[-25,.195,.37],[-9,.378,.39],[5,.546,.36],[20,.726,.33],[35,.926,.34]];
    return {setSelection(){},setStation(){},update(){},reset(){},project(position,fallbackAnchor){
      const anchor=fallbackAnchor?[null,...fallbackAnchor]:anchors.find(([x])=>x===position[0]);
      if(!anchor)return null;
      const w=container.clientWidth,h=container.clientHeight;
      const renderW=Math.min(w,h*1672/941),renderH=renderW*941/1672;
      return {x:(w-renderW)/2+anchor[1]*renderW,y:(h-renderH)/2+anchor[2]*renderH,visible:true};
    },dispose(){container.replaceChildren();}};
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.7));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.82;
  container.appendChild(renderer.domElement);
  const scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0x0b1729,.005);
  const camera=new THREE.OrthographicCamera(-39,39,23,-23,.1,250);
  camera.position.set(47,53,72);camera.lookAt(2,0,0);
  const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.055;controls.minZoom=.8;controls.maxZoom=2.4;controls.maxPolarAngle=Math.PI*.45;controls.minPolarAngle=.45;controls.enablePan=false;
  controls.target.set(2,1,0);
  scene.add(new THREE.AmbientLight(0xa7c3e8,3));
  const sun=new THREE.DirectionalLight(0xffffff,4.1);sun.position.set(-18,42,30);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-60;sun.shadow.camera.right=60;sun.shadow.camera.top=60;sun.shadow.camera.bottom=-60;sun.shadow.bias=-.0007;scene.add(sun);
  const warm=new THREE.PointLight(0xff9f51,48,48,2);warm.position.set(-10,9,6);scene.add(warm);
  const cool=new THREE.PointLight(0x5acbdc,24,45,2);cool.position.set(23,11,-10);scene.add(cool);
  const plant=new THREE.Group();plant.position.set(0,0,0);scene.add(plant);
  box(plant,0,-.46,0,68,.8,24,0x14222e);
  edgeBox(plant,0,-.46,0,68,.8,24,0x405366,.8);
  box(plant,35,-.45,-1,12,.75,13,0x192a37);
  for(const x of [-32,-16,0,16,32])line(plant,[[x,.03,-11],[x,.03,11]],0x3e4851,.025);
  for(const z of [-10,-4,2,8])line(plant,[[-33,.03,z],[33,.03,z]],0x384b58,.027);
  // A cutaway keeps the interior visible while retaining the industrial silhouette.
  box(plant,0,4.2,-11.65,68,8,.28,C.wall,{transparent:true,opacity:.48});
  box(plant,-33.8,3.25,0,.3,6.5,24,C.wall,{transparent:true,opacity:.55});
  box(plant,33.8,3.25,0,.3,6.5,24,C.wall,{transparent:true,opacity:.45});
  for(const x of [-30,-20,-10,0,10,20,30])box(plant,x,7.75,-11.5,.18,.15,.45,0x6b7a89);
  for(const x of [-30,-18,0,15,27]) {
    box(plant,x,3,-11.35,4.6,4.8,.2,0x293a49,{transparent:true,opacity:.4});
    edgeBox(plant,x,3,-11.15,4.6,4.8,.15,0x9aafbf,.65);
  }
  const zonePads={};
  const pads=[['receiving',-25,0,14,21],['conveyor',-10,0,16,21],['backlog',4.5,2,12,16],['dispatch',21,0,20,21],['destination',35,0,11,12]];
  for(const [id,x,z,w,d] of pads) {
    const color=ZONES.find(zone=>zone.id===id).color;
    const m=box(plant,x,.02,z,w,.11,d,0x203243,{emissive:new THREE.Color(color),emissiveIntensity:.05});
    m.userData.zone=id;m.material.transparent=true;m.material.opacity=.91;
    edgeBox(plant,x,.08,z,w,.12,d,new THREE.Color(color),.67);
    zonePads[id]=m;
  }
  // Receiving dock, goods and truck.
  truck(plant,-30,-5,Math.PI/2);
  for(let i=0;i<9;i++)parcel(plant,-29+(i%3)*1.8,.4,-.3+Math.floor(i/3)*1.8,.75+(i%2)*.12);
  box(plant,-20,1.1,-3,4.4,1.9,2.4,0x627786,{metalness:.5});
  worker(plant,-24,3,-.5);worker(plant,-27,5,.5);worker(plant,-19,-6,1.2);
  lamp(plant,-17,-8);
  // Two intertwined animated conveyor lanes and sort stations.
  const beltA=conveyor(plant,[[-18,-5],[-13,-5],[-8,-4],[-4,-2],[1,-2],[7,-4],[15,-4]]);
  const beltB=conveyor(plant,[[-17,3],[-12,3],[-8,2],[-4,1],[1,1],[5,1],[11,2]]);
  for(const [x,z] of [[-15,5],[-10,-7],[-4,5],[0,-7],[11,-6]]) {
    box(plant,x,.78,z,1.7,1.5,1.1,0x334f65);
    box(plant,x,1.57,z-.18,1.1,.68,.06,0x4fd6e4,{emissive:0x1b8ca3,emissiveIntensity:.8});
    worker(plant,x+1.75,z+1.4,-.7);
  }
  lamp(plant,-7,-8);lamp(plant,1,7,0xfdb05d);
  // Backlog racks with a small concentration of parcels.
  shelf(plant,4,6);shelf(plant,8.5,6);shelf(plant,4,-.5);shelf(plant,8.5,-.5);
  for(let i=0;i<8;i++)parcel(plant,1+(i%4)*1.15,.43,-8+Math.floor(i/4)*1.3,.85);
  worker(plant,3,2,.5);worker(plant,9,-5,-.4);
  // Dispatch reading desks and second truck.
  for(const [x,z] of [[16,-3],[22,-3],[18,5]]) {
    box(plant,x,.82,z,2,1.6,1.4,0x526b7e);
    box(plant,x,1.72,z-.1,1.05,.64,.07,0x6ce3ee,{emissive:0x26a4b3,emissiveIntensity:.7});
    worker(plant,x+2,z+.8,.7);
  }
  for(let i=0;i<8;i++)parcel(plant,17+(i%4)*1.7,.38,7+Math.floor(i/4)*1.4,.65);
  truck(plant,28,-5,Math.PI/2);lamp(plant,28,7,0x7bd7e4);
  // End destination, intentionally outside the warehouse.
  house(plant,37,-1);
  parcel(plant,38,.4,3,1.1);worker(plant,34,4,.7);
  line(plant,[[31,.11,2],[33,.11,2],[35,.11,2]],C.orange,.12);

  // Small floor halos make the selected station visible in the actual WebGL plant.
  const stationHalos={};
  for(const zone of ZONES)for(const point of zone.stations){
    const halo=new THREE.Mesh(new THREE.RingGeometry(.76,1.04,32),new THREE.MeshBasicMaterial({color:0x62e1d2,side:THREE.DoubleSide,transparent:true,opacity:.75,depthWrite:false}));
    halo.rotation.x=-Math.PI/2;halo.position.set(point.position[0],.19,point.position[2]);
    halo.visible=false;plant.add(halo);stationHalos[point.id]={mesh:halo,zoneId:zone.id};
  }

  const movers=[];
  for(let i=0;i<14;i++) {
    const g=parcel(plant,0,0,0,.68+(i%3)*.1,i%5===0?0xb9945c:0xc48a50);
    movers.push({mesh:g,curve:i%3===0?beltB:beltA,offset:i/14,speed:.012+(i%4)*.0015});
  }
  let selected=null,activeStation=null,disposed=false,frame=0;
  const raycaster=new THREE.Raycaster(),point=new THREE.Vector2();
  let down=null;
  renderer.domElement.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY};});
  renderer.domElement.addEventListener('pointerup',e=>{
    if(!down||Math.abs(e.clientX-down.x)+Math.abs(e.clientY-down.y)>7)return;
    const bounds=renderer.domElement.getBoundingClientRect();
    point.set((e.clientX-bounds.left)/bounds.width*2-1,-((e.clientY-bounds.top)/bounds.height*2-1));
    raycaster.setFromCamera(point,camera);
    for(const hit of raycaster.intersectObjects(plant.children,true)) {
      let item=hit.object;
      while(item&&!item.userData.zone)item=item.parent;
      if(item?.userData.zone){onSelect(item.userData.zone);break;}
    }
    down=null;
  });
  const resize=()=>{
    const w=container.clientWidth,h=container.clientHeight;
    if(w<1||h<1)return;
    const aspect=w/h,vertical=aspect<1?Math.max(43,79/aspect):43;
    camera.left=-vertical*aspect/2;camera.right=vertical*aspect/2;camera.top=vertical/2;camera.bottom=-vertical/2;
    camera.updateProjectionMatrix();renderer.setSize(w,h,false);
  };
  const observer=new ResizeObserver(resize);observer.observe(container);resize();
  function animate(time) {
    if(disposed)return;
    frame=requestAnimationFrame(animate);
    for(const item of movers) {
      const t=(item.offset+time*.000055*item.speed*70)%1;
      const p=item.curve.getPointAt(t);item.mesh.position.set(p.x,1.65,p.z);
      const tangent=item.curve.getTangentAt(t);item.mesh.rotation.y=-Math.atan2(tangent.z,tangent.x);
    }
    for(const [id,{mesh,zoneId}] of Object.entries(stationHalos)){
      mesh.visible=zoneId===selected;
      mesh.material.color.setHex(id===activeStation?0xffa257:0x62e1d2);
      mesh.material.opacity=(id===activeStation?.95:.56)+Math.sin(time*.004)*.07;
    }
    const base=selected?ZONES.find(z=>z.id===selected).position:[2,1,0];
    const target=new THREE.Vector3(base[0],selected?1:1,base[2]);
    const oldTarget=controls.target.clone();controls.target.lerp(target,.035);
    camera.position.add(controls.target.clone().sub(oldTarget));
    const intendedZoom=selected?1.35:1;
    if(Math.abs(camera.zoom-intendedZoom)>.003){camera.zoom=THREE.MathUtils.lerp(camera.zoom,intendedZoom,.03);camera.updateProjectionMatrix();}
    controls.update();renderer.render(scene,camera);
  }
  requestAnimationFrame(animate);
  return {
    setSelection(id){selected=id;if(!id)activeStation=null;for(const [key,pad] of Object.entries(zonePads))pad.material.emissiveIntensity=key===id?.5:.055;},
    setStation(id){activeStation=id;},
    update(summary){for(const [key,pad] of Object.entries(zonePads)) {const data=summary.byZone[key];if(!data)continue;const ratio=data.processed?data.confirmed/data.processed:0;pad.material.emissiveIntensity=key===selected?.55:Math.min(.25,.05+ratio*25);}},
    reset(){selected=null;activeStation=null;camera.zoom=1;camera.updateProjectionMatrix();for(const p of Object.values(zonePads))p.material.emissiveIntensity=.055;},
    project(position){const p=new THREE.Vector3(...position).project(camera);return {x:(p.x+1)/2*container.clientWidth,y:(1-p.y)/2*container.clientHeight,visible:p.z<1};},
    dispose(){disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();renderer.dispose();container.replaceChildren();},
  };
}
