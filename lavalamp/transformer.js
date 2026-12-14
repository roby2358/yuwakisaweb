function shaderProgram(gl,vertex,body,prefix=''){
  const p=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,body]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,prefix+src);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(p,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  const locations={};
  for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
    const name=gl.getActiveUniform(p,i).name.replace(/\[0\]$/,'');
    locations[name]=gl.getUniformLocation(p,name);
  }
  return {p,...locations};
}

function transformer(gl,fragment){
  const prefix='#version 300 es\nprecision highp float;\nprecision highp sampler2D;\n';
  const program=(vertex,body)=>shaderProgram(gl,vertex,body,prefix);
  const common=`
    uniform sampler2D state, motion, constants;
    uniform vec2 size;
    uniform float clockTime;
    vec4 token(int i){return texelFetch(state,ivec2(i,0),0);}
    vec4 params(int i){return texelFetch(constants,ivec2(i,0),0);}
    vec2 bound(vec2 p,float r){return max(vec2(r),min(p,size-r));}
  `;
  // Each fragment writes one token to RGBA32F state and RG32F motion. Between
  // prediction and attention, the velocity slots hold the previous position.
  const triangle=`
    void main(){
      vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      gl_Position=vec4(2.*p-1.,0.,1.);
    }`;
  const outputs=common+`
    uniform float dt;
    layout(location=0) out vec4 nextState;
    layout(location=1) out vec2 nextMotion;
  `;
  const predict=program(triangle,outputs+`
    uniform float lift,cooling,meanArea;
    uniform int held;
    uniform vec2 pointer;
    void main(){
      int i=int(gl_FragCoord.x);
      vec4 a=token(i), k=params(i);
      float phase=k.y+clockTime*k.z*.55;
      float h=size.y, y=a.y/h;
      float source=1.+5.*max(0.,h-a.y-a.z)/h;
      float wave=.42*sin(phase);
      // The two hidden neurons have opposite weights. Project once.
      float flux=dot(vec3(1.,-1.,-.12),vec3((.54+wave)/(source*source),
        clamp((.5-y)*4.,0.,1.)*(.54-wave),a.w));
      vec2 hidden=max(vec2(flux,-flux),0.);
      float heat=clamp(a.w+dt*k.z*dot(vec2(1.,-cooling),hidden),-1.,1.);
      float radius=sqrt(k.x*(1.+.25*heat)/3.14159265);
      vec2 v=texelFetch(motion,ivec2(i,0),0).xy;
      v+=dt*h*vec2(.12*cos(phase+5.*y),-lift*.52*k.x*heat/meanArea);
      vec2 delta=v*dt;
      if(i==held){
        vec2 d=pointer-a.xy;
        delta=d*min(.22,dt*min(h,8.*radius)/max(1.,length(d)));
      }
      nextState=vec4(bound(a.xy+delta,radius),radius,heat);
      nextMotion=a.xy;
    }`);
  const attend=program(triangle,outputs+`
    uniform float correction;
    void main(){
      int i=int(gl_FragCoord.x);
      vec4 a=token(i);
      vec2 shift=vec2(0.);
      for(int j=0;j<textureSize(state,0).x;j++){
        if(i==j) continue;
        vec4 b=token(j);
        vec2 d=a.xy-b.xy;
        float sumR=a.z+b.z, d2=dot(d,d);
        if(d2>=sumR*sumR) continue;
        // Coincident centers have no direction. Give the pair opposite
        // nudges along the longer axis, even when both hit the same wall.
        if(d2==0.) d=(i<j?-.001:.001)*(size.x>=size.y?vec2(1,0):vec2(0,1));
        float dist=max(.001,sqrt(d2));
        // Both heads share a direction. Fuse their weights before scaling it.
        float overlap=sumR-dist;
        float weight=max(correction*overlap,overlap-.32*sumR);
        shift+=weight*(.5*d/dist);
      }
      vec2 pos=bound(a.xy+shift,a.z);
      vec2 old=texelFetch(motion,ivec2(i,0),0).xy;
      nextState=vec4(pos,a.zw);
      nextMotion=dt==0.?vec2(0.):(pos-old)*(exp(-3.*dt)/dt);
    }`);

  // Both triangles end at vertex 2, which supplies all flat varyings.
  // Only that corner needs to scan neighbors for contact planes.
  const indices=gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array([0,1,2, 1,3,2]),gl.STATIC_DRAW);
  const varyings=`
    flat out vec4 contacts[10];
    flat out float phase,heat,radius,bulge;
    flat out vec3 tint;
    uniform vec3 spectrum[8];
  `;
  const render=program(common+varyings+`
    out vec2 p;
    int used=0;
    void contact(vec2 n,float depth){
      if(depth<=-.17 || used>=10) return;
      bulge=min(.11,bulge+.30*pow(max(0.,depth),1.5));
      contacts[used++]=vec4(n,clamp(.31+depth*1.8,0.,1.1),1.-depth);
    }
    void main(){
      int i=gl_InstanceID;
      vec4 a=token(i);
      radius=a.z;
      p=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*1.16;
      gl_Position=vec4(((a.xy+p*radius)/size*2.-1.)*vec2(1,-1),0,1);
      if(gl_VertexID!=2) return;
      vec4 k=params(i);
      heat=a.w;
      phase=k.y+clockTime*.22*k.z;
      tint=spectrum[i%8];
      bulge=0.;
      for(int j=0;j<10;j++) contacts[j]=vec4(0.);
      contact(vec2(-1,0),1.-a.x/radius);
      contact(vec2(1,0),1.-(size.x-a.x)/radius);
      contact(vec2(0,-1),1.-a.y/radius);
      contact(vec2(0,1),1.-(size.y-a.y)/radius);
      for(int j=0;j<textureSize(state,0).x && used<10;j++){
        if(j==i) continue;
        vec4 b=token(j);
        vec2 d=b.xy-a.xy;
        float sumR=radius+b.z, reach=1.17*sumR, d2=dot(d,d);
        if(d2>=reach*reach) continue;
        float dist=max(.001,sqrt(d2));
        contact(d/dist,1.-dist/sumR);
      }
    }`,varyings.replaceAll('flat out','flat in')+`
    in vec2 p;
    out vec4 pixel;
    `+fragment.split('// Shared shading')[1].replace('gl_FragColor','pixel'));

  // Permanent texture units: current state/motion, predicted state/motion,
  // then disc constants. Only the framebuffer changes between passes.
  const textures=Array.from({length:5},(_,i)=>{
    const t=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+i);
    gl.bindTexture(gl.TEXTURE_2D,t);
    for(const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D,filter,gl.NEAREST);
    return t;
  });
  function bank(first){
    const fbo=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
    const slots=[gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1];
    slots.forEach((slot,i)=>gl.framebufferTexture2D(gl.FRAMEBUFFER,slot,gl.TEXTURE_2D,textures[first+i],0));
    gl.drawBuffers(slots);
    return fbo;
  }
  const current=bank(0), scratch=bank(2);
  let count;
  function reset(settle=true){
    count=discs.length;
    const pack=f=>new Float32Array(discs.flatMap(f));
    const data=[pack(d=>[d.x,d.y,d.r,d.heat]),pack(d=>[d.vx,d.vy]),
      null,null,pack(d=>[d.restArea,d.phase,d.rate,0])];
    data.forEach((values,i)=>{
      gl.activeTexture(gl.TEXTURE0+i);
      const motion=i===1 || i===3;
      gl.texImage2D(gl.TEXTURE_2D,0,motion?gl.RG32F:gl.RGBA32F,count,1,0,
        motion?gl.RG:gl.RGBA,gl.FLOAT,values);
    });
    for(const fbo of [current,scratch]){
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
        throw Error('Floating point framebuffer unavailable');
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    for(const u of [predict,attend,render]){
      gl.useProgram(u.p);
      gl.uniform2f(u.size,width,height);
      gl.uniform1i(u.state,u===attend?2:0);
      if(u.motion) gl.uniform1i(u.motion,u===attend?3:1);
      if(u.constants) gl.uniform1i(u.constants,4);
    }
    // Zero-time attention settles the layout without heating or momentum.
    // Each pair of passes ends in the current bank with normal bindings.
    if(settle){
      gl.disable(gl.BLEND);
      gl.viewport(0,0,count,1);
      gl.useProgram(attend.p);
      gl.uniform1f(attend.dt,0);
      gl.uniform1f(attend.correction,.65);
      for(let pair=0;pair<80;pair++){
        for(const first of [0,2]){
          gl.bindFramebuffer(gl.FRAMEBUFFER,first===0?scratch:current);
          gl.uniform1i(attend.state,first);
          gl.uniform1i(attend.motion,first+1);
          gl.drawArrays(gl.TRIANGLES,0,3);
        }
      }
    }
  }
  function advance(dt){
    time+=dt;
    gl.disable(gl.BLEND);
    gl.viewport(0,0,count,1);
    gl.bindFramebuffer(gl.FRAMEBUFFER,scratch);
    gl.useProgram(predict.p);
    gl.uniform1f(predict.clockTime,time);
    gl.uniform1f(predict.dt,dt);
    gl.uniform1f(predict.meanArea,meanArea);
    gl.uniform1f(predict.lift,$('lift').value/100);
    gl.uniform1f(predict.cooling,$('cooling').value/100);
    gl.uniform1i(predict.held,drag?discs.indexOf(drag.disc):-1);
    gl.uniform2f(predict.pointer,drag?.x??0,drag?.y??0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindFramebuffer(gl.FRAMEBUFFER,current);
    gl.useProgram(attend.p);
    gl.uniform1f(attend.dt,dt);
    gl.uniform1f(attend.correction,.04*Math.exp(-.035*$('soft').value));
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  let uploadedPalette;
  function draw(){
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(.009,.012,.032,1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(render.p);
    gl.uniform1f(render.clockTime,time);
    if(colors!==uploadedPalette){
      gl.uniform3fv(render.spectrum,colors.flatMap(hex=>hex.match(/../g).map(v=>parseInt(v,16)/255)));
      uploadedPalette=colors;
    }
    gl.uniform1i(render.perDisc,perDisc);
    gl.drawElementsInstanced(gl.TRIANGLES,6,gl.UNSIGNED_SHORT,0,count);
  }
  // Only for pointer picking and tests. No readback in the frame loop.
  function read(attachment=0){
    const data=new Float32Array(count*4);
    gl.bindFramebuffer(gl.FRAMEBUFFER,current);
    gl.readBuffer(gl.COLOR_ATTACHMENT0+attachment);
    gl.readPixels(0,0,count,1,gl.RGBA,gl.FLOAT,data);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    return data;
  }
  return {reset,advance,draw,read};
}
