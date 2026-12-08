"use strict";
const ReplayStage = (() => {
  const cache=new Map(), pending=new Map();
  const types={f32:Float32Array,u16:Uint16Array,i16:Int16Array,u32:Uint32Array,u8:Uint8Array};
  window.galleryData=async(key,header,encoded)=>{
    const request=pending.get(key);
    if(!request)return;
    try{
      const compressed=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
      const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
      const raw=await new Response(stream).arrayBuffer();
      const item={header};
      for(const [name,a] of Object.entries(header.arrays))item[name]=new types[a.type](raw,a.offset,a.shape.reduce((v,k)=>v*k,1));
      cache.set(key,item);
      while(cache.size>8)cache.delete(cache.keys().next().value);
      request.resolve(item);
    }catch(e){request.reject(e)}finally{request.script.remove();pending.delete(key)}
  };
  function load(key){
    if(cache.has(key))return Promise.resolve(cache.get(key));
    if(pending.has(key))return pending.get(key).promise;
    const script=document.createElement("script"),req={script};
    req.promise=new Promise((resolve,reject)=>Object.assign(req,{resolve,reject}));
    pending.set(key,req);
    script.onerror=()=>{script.remove();pending.delete(key);req.reject(Error("Could not load "+key))};
    script.src="data/"+key+".js";document.head.append(script);
    return req.promise;
  }
  const skeleton=[[0,1],[1,2],[2,3],[3,12],[0,4],[4,5],[5,13],[0,6],[6,7],[7,14],[0,8],[8,9],[9,15],[0,10],[10,11],[11,16]];
  const built=new WeakMap();
  function geometries(model){
    if(built.has(model))return built.get(model);
    const items=model.header.geoms.map(g=>{
      const indices=model.faces.subarray(3*g.first,3*(g.first+g.count)),remap=new Map(),xyz=[],faces=[];
      for(const i of indices){
        if(!remap.has(i)){remap.set(i,xyz.length/3);xyz.push(...model.verts.subarray(3*i,3*i+3))}
        faces.push(remap.get(i));
      }
      const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(xyz,3));geo.setIndex(faces);geo.computeVertexNormals();
      return geo;
    });built.set(model,items);return items;
  }
  function panel(article){
    const canvas=article.querySelector(".scene"),overlay=article.querySelector(".overlay");
    const p={article,canvas,overlay,models:[],width:0,height:0};
    try{
      p.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:"low-power"});
      p.renderer.setClearColor(0,0);p.renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));p.renderer.outputColorSpace=THREE.SRGBColorSpace;
      p.scene=new THREE.Scene();
      p.scene.add(new THREE.HemisphereLight(0xfffcdf,0x384443,1.8));
      for(const [x,y,z,power] of [[2,-1,3,2.5],[-1,2,1,1.3],[0,-1,0,.5]]){
        const l=new THREE.DirectionalLight(0xfff9ed,power);l.position.set(x,y,z);p.scene.add(l);
      }
      p.camera=new THREE.OrthographicCamera(-1,1,1,-1,.001,12);
    }catch(e){p.renderer=null}
    return p;
  }
  function bind(p,model,task,chunk){
    p.chunk=chunk;
    if(p.model===model)return;
    p.model=model;p.width=0;
    if(!p.renderer)return;
    for(const mesh of p.models){p.scene.remove(mesh);mesh.material.dispose()}
    const c=model.header.camera,center=new THREE.Vector3(...c.center),right=new THREE.Vector3(...c.right),up=new THREE.Vector3(...c.up);
    p.camera.position.copy(center).addScaledVector(right.cross(up),2);p.camera.up.copy(up);p.camera.lookAt(center);p.camera.updateMatrixWorld();
    const objectColor={pick_spoon_bowl:0xe67c51,rearrange_blue_cup:0x3086bf,rearrange_pencil:0xffa64d}[task] ?? 0xff8d62;
    p.models=geometries(model).map((g,i)=>{
      const role=model.header.geoms[i].role;
      const color=role==="palm"?0x293632:role==="finger"?0xbcc7bf:objectColor;
      const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color,roughness:.42,metalness:role==="object"?.09:.26,side:THREE.DoubleSide}));
      p.scene.add(mesh);return mesh;
    });
  }
  function draw(p,update,frame,withSkeletons,refIndex,follow){
    const original=p.model.header.camera,chunk=p.chunk,w=p.canvas.clientWidth,h=p.canvas.clientHeight;
    const c=follow?{...original,center:p.model.focus.subarray(refIndex*3,refIndex*3+3),span:p.model.spans[refIndex]}:original;
    if(!w||!h)return;
    const dpr=Math.min(devicePixelRatio,1.6),N=p.model.header.geoms.length;
    if(w!==p.width||h!==p.height){
      p.width=w;p.height=h;p.overlay.width=Math.round(w*dpr);p.overlay.height=Math.round(h*dpr);
      if(p.renderer)p.renderer.setSize(w,h,false);
    }
    const n=chunk.header.steps.length,k=update*n+frame,sz=Math.min(w,h),left=(w-sz)/2,top=(h-sz)/2;
    const ctx=p.overlay.getContext("2d");ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    function project(arr,i,scale=1){
      const x=arr[i]*scale-c.center[0],y=arr[i+1]*scale-c.center[1],z=arr[i+2]*scale-c.center[2];
      const dot=v=>x*v[0]+y*v[1]+z*v[2];
      return [left+sz*(.5+dot(c.right)/c.span),top+sz*(.5-dot(c.up)/c.span)];
    }
    if(p.renderer){
      const center=new THREE.Vector3(...c.center),normal=new THREE.Vector3(...c.right).cross(new THREE.Vector3(...c.up));
      p.camera.position.copy(center).addScaledVector(normal,2);p.camera.lookAt(center);
      p.camera.left=-c.span/2*Math.max(1,w/h);p.camera.right=-p.camera.left;p.camera.top=c.span/2*Math.max(1,h/w);p.camera.bottom=-p.camera.top;p.camera.updateProjectionMatrix();
      p.models.forEach((mesh,j)=>{const off=(k*N+j)*7;mesh.position.fromArray(chunk.poses,off);mesh.quaternion.fromArray(chunk.poses,off+3)});
      p.renderer.render(p.scene,p.camera);
    }else{
      // Orthographic body locations keep playback usable if WebGL is unavailable.
      for(let j=0;j<N;j++){const obj=p.model.header.geoms[j].role==="object";const [x,y]=project(chunk.poses,(k*N+j)*7);ctx.fillStyle=obj?"#f3915d":"#d1dcd5";ctx.beginPath();ctx.arc(x,y,obj?5:2.5,0,2*Math.PI);ctx.fill()}
    }
    if(withSkeletons){
      const [, , candidates, landmarks] = chunk.header.arrays.ghosts.shape;
      const coords = (step, hand, joint) => project(chunk.ghosts,
        (((update*n+step)*candidates+hand)*landmarks+joint)*3, .001);
      const hue = p.article.classList.contains("iid") ? 206 :
        p.article.classList.contains("eigendexplore") ? 43 : 152;
      ctx.save();
      ctx.lineCap="round";
      ctx.lineJoin="round";
      const first=Math.max(0,frame-24);
      for(let hand=0;hand<candidates;hand++){
        ctx.strokeStyle=`hsl(${hue} 92% 80% / 40%)`;
        ctx.lineWidth=.9;
        ctx.beginPath();
        for(let tip=12;tip<17;tip++){
          ctx.moveTo(...coords(first,hand,tip));
          for(let step=first+4;step<frame;step+=4)ctx.lineTo(...coords(step,hand,tip));
          ctx.lineTo(...coords(frame,hand,tip));
        }
        ctx.stroke();
      }
      // The eight recorded candidate indices keep their shade throughout a plan.
      for(let hand=0;hand<candidates;hand++){
        const joints=Array.from({length:landmarks},(_,joint)=>coords(frame,hand,joint));
        const color=`hsl(${hue+((hand%3)-1)*6} 90% ${67+(hand%4)*6}%)`;
        ctx.beginPath();
        for(const [a,b] of skeleton){ctx.moveTo(...joints[a]);ctx.lineTo(...joints[b])}
        ctx.strokeStyle=color;
        ctx.globalAlpha=.73;
        ctx.lineWidth=1.5;
        ctx.stroke();
        ctx.fillStyle=color;
        ctx.globalAlpha=.93;
        ctx.beginPath();
        for(let joint=0;joint<landmarks;joint++){
          const [x,y]=joints[joint], radius=joint===0?2.1:1.15;
          ctx.moveTo(x+radius,y);ctx.arc(x,y,radius,0,Math.PI*2);
        }
        ctx.fill();
      }
      ctx.restore();
    }
    if(p.hideGoal) return;
    const [gx,gy]=project(chunk.goal,3*frame);ctx.save();ctx.translate(gx,gy);ctx.rotate(Math.PI/4);
    ctx.strokeStyle="#584924";ctx.lineWidth=2.8;ctx.strokeRect(-3,-3,6,6);ctx.strokeStyle="#ffe183";ctx.lineWidth=1.2;ctx.strokeRect(-3,-3,6,6);ctx.restore();
  }
  return {load,panel,bind,draw};
})();
