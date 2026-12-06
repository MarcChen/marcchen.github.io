(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,19797,e=>{"use strict";var t=e.i(43476),r=e.i(71645);let i=`#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`,a=`#version 300 es
precision highp float;
uniform vec2 uView;
uniform vec2 uScale;
uniform float uZoom;
uniform float uTime;
uniform float uTwist;
uniform float uWave;
uniform float uSharpness;
uniform vec2 uOrbit;
uniform float uDither;
out vec4 outColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 c = (gl_FragCoord.xy * uScale - 0.5 * uView) / uZoom;
  vec3 rd = normalize(vec3(c, uView.y));
  vec3 ro = vec3(0.0, 0.0, -4.0);
  float cy = cos(uOrbit.x);
  float sy = sin(uOrbit.x);
  float cx = cos(uOrbit.y);
  float sx = sin(uOrbit.y);
  mat3 orbit = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy) * mat3(1.0, 0.0, 0.0, 0.0, cx, sx, 0.0, -sx, cx);
  ro = orbit * ro;
  rd = orbit * rd;
  float z = 0.0;
  float density = 0.0;
  float band = 0.0;
  for (int i = 0; i < 30; i++) {
    vec3 p = ro + rd * z;
    vec3 s = p;
    float d = p.y - uTime;
    p.x += uWave * (1.0 + p.y) * sin(d + p.x * 0.1) * cos(0.34 * d + p.x * 0.05);
    vec2 q = p.xz *= mat2(cos(p.y * uTwist + vec4(0.0, 11.0, 33.0, 0.0) - uTime));
    float shell = abs(sqrt(length(q * q)) - 0.25 * (5.0 + s.y)) / 3.0;
    float stepLength = shell * 1.45 + 0.0012;
    z += stepLength;
    float phase = s.y + p.z * 0.5 + s.z - length(s - p);
    float weight = (1.0 + sin(phase + 8.0)) * exp(-shell * uSharpness) * stepLength;
    density += weight;
    band += weight * (0.5 + 0.5 * sin(phase * 0.5 + 1.0));
  }
  vec2 encoded = sqrt(vec2(density, band) / (1.0 + vec2(density, band)));
  encoded += (vec2(hash(gl_FragCoord.xy), hash(gl_FragCoord.yx + 17.0)) - 0.5) * uDither;
  outColor = vec4(encoded, 0.0, 1.0);
}`,o=`#version 300 es
precision highp float;
uniform sampler2D uVolume;
uniform vec2 uResolution;
uniform vec3 uColor;
uniform vec3 uHighlight;
uniform vec3 uInk;
uniform float uGain;
uniform float uShine;
uniform float uPresence;
uniform float uGrain;
uniform float uFade;
uniform float uOpacity;
uniform float uTime;
uniform float uLightMode;
uniform vec3 uHeat;
out vec4 outColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float smootherstep(float edge, float x) {
  float t = clamp(x / max(edge, 0.0001), 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec2 encoded = clamp(texture(uVolume, uv).rg, 0.0, 0.9995);
  encoded *= encoded;
  vec2 volume = encoded / (1.0 - encoded);
  vec2 offset = (gl_FragCoord.xy - uHeat.xy) / uResolution.y;
  float heat = uHeat.z * exp(-dot(offset, offset) / 0.05);
  float density = volume.r * uGain * uPresence * (1.0 + heat * 0.35);
  float band = clamp(volume.g / max(volume.r, 0.00001), 0.0, 1.0);
  vec3 tint = mix(uColor, uHighlight, band * 0.35);
  vec3 hdr = tint * density + uHighlight * density * density * uShine;
  float peak = max(hdr.r, max(hdr.g, hdr.b));
  float level = 1.0 - exp(-peak);
  float hot = smoothstep(1.0, 3.0, peak);
  float edge = uFade * 0.5;
  float mask = smootherstep(edge, uv.x) * smootherstep(edge, 1.0 - uv.x) * smootherstep(edge, uv.y) * smootherstep(edge, 1.0 - uv.y);
  mask *= uOpacity;
  float grain = (hash(gl_FragCoord.xy + fract(uTime * 7.31) * 113.0) - 0.5) * uGrain;
  if (uLightMode > 0.5) {
    vec3 color = mix(uInk, vec3(1.0), hot * 0.75);
    float alpha = clamp(pow(level, 0.8) * 0.9 * (1.0 + grain), 0.0, 1.0) * mask;
    outColor = vec4(color * alpha, alpha);
  } else {
    vec3 hue = hdr / max(peak, 0.0001);
    vec3 color = mix(hue * level, vec3(level), hot * 0.6);
    color = pow(color, vec3(1.0 / 2.2));
    color = clamp(color + grain * level, 0.0, 1.0) * mask;
    outColor = vec4(color, max(color.r, max(color.g, color.b)));
  }
}`,n=(e,t,r)=>Math.min(r,Math.max(t,e)),l=(e,t,r)=>{let i=e.createShader(t);return i?(e.shaderSource(i,r),e.compileShader(i),e.getShaderParameter(i,e.COMPILE_STATUS))?i:(e.deleteShader(i),null):null},u=(e,t)=>{let r=l(e,e.VERTEX_SHADER,i),a=l(e,e.FRAGMENT_SHADER,t),o=e.createProgram();if(!r||!a||!o)return null;if(e.attachShader(o,r),e.attachShader(o,a),e.bindAttribLocation(o,0,"aPosition"),e.linkProgram(o),e.deleteShader(r),e.deleteShader(a),!e.getProgramParameter(o,e.LINK_STATUS))return e.deleteProgram(o),null;let n={},u=e.getProgramParameter(o,e.ACTIVE_UNIFORMS);for(let t=0;t<u;t++){let r=e.getActiveUniform(o,t);r&&(n[r.name]=e.getUniformLocation(o,r.name))}return{program:o,uniforms:n}},c=({color:e="#a6a3b8",speed:i=1,direction:l="forward",scale:c=1,twist:h=1,wave:m=1,softness:s=.5,shine:f=1,brightness:d=1,grain:p=.04,quality:v=.75,mouseInteractive:g=!0,intro:x=!0,fade:y=0,opacity:E=1,lightMode:T=!1,paused:w=!1,dpr:R,maxFps:b=24,className:A="",...M})=>{let F=(0,r.useRef)(null),_=(0,r.useRef)(null),P=(0,r.useRef)(null),S={color:String(e),speed:i,direction:l,scale:Math.max(.1,c),twist:h,wave:Math.max(0,m),softness:n(s,0,1),shine:Math.max(0,f),brightness:Math.max(0,d),grain:Math.max(0,p),quality:n(v,.25,1),mouseInteractive:g,intro:x,fade:n(y,0,1),opacity:n(E,0,1),lightMode:T,paused:w,dpr:R,maxFps:Math.max(1,b)},L=(0,r.useRef)(S);return L.current=S,(0,r.useEffect)(()=>{let e=F.current,t=_.current,r=t?.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,stencil:!1,powerPreference:"low-power"});if(!e||!t||!r)return;let i=!!r.getExtension("EXT_color_buffer_float"),n=u(r,a),l=u(r,o);if(!n||!l)return;let c=r.createBuffer(),h=r.createVertexArray();r.bindVertexArray(h),r.bindBuffer(r.ARRAY_BUFFER,c),r.bufferData(r.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),r.STATIC_DRAW),r.enableVertexAttribArray(0),r.vertexAttribPointer(0,2,r.FLOAT,!1,0,0);let m=r.createTexture(),s=r.createFramebuffer(),f={width:0,height:0},d=document.createElement("canvas").getContext("2d",{willReadFrequently:!0}),p=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches??!1,v=new Map,g={width:1,height:1,volumeWidth:1,volumeHeight:1},x={x:0,y:0,inside:!1},y={clock:0,intro:L.current.intro&&!p?0:1,yaw:0,pitch:0,yawVelocity:0,pitchVelocity:0,heat:0,heatX:0,heatY:0},E=0,T=0,w=!0,R=()=>{var e,a;let o=L.current,u=y.intro*y.intro*(3-2*y.intro);r.bindVertexArray(h),e=g.volumeWidth,a=g.volumeHeight,(f.width!==e||f.height!==a)&&(f.width=e,f.height=a,r.bindTexture(r.TEXTURE_2D,m),i?r.texImage2D(r.TEXTURE_2D,0,r.RGBA16F,e,a,0,r.RGBA,r.HALF_FLOAT,null):r.texImage2D(r.TEXTURE_2D,0,r.RGBA,e,a,0,r.RGBA,r.UNSIGNED_BYTE,null),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_MIN_FILTER,r.LINEAR),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_MAG_FILTER,r.LINEAR),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_WRAP_S,r.CLAMP_TO_EDGE),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_WRAP_T,r.CLAMP_TO_EDGE),r.bindFramebuffer(r.FRAMEBUFFER,s),r.framebufferTexture2D(r.FRAMEBUFFER,r.COLOR_ATTACHMENT0,r.TEXTURE_2D,m,0));let c=n.uniforms;r.bindFramebuffer(r.FRAMEBUFFER,s),r.viewport(0,0,f.width,f.height),r.useProgram(n.program),r.uniform2f(c.uView,g.width,g.height),r.uniform2f(c.uScale,g.width/f.width,g.height/f.height),r.uniform1f(c.uZoom,o.scale),r.uniform1f(c.uTime,(e=>{let t=.4*y.clock;if("reverse"===e.direction)return-t;if("pingpong"!==e.direction)return t;let r=y.clock%10/10,i=r*r*(3-2*r);return(Math.floor(y.clock/10)%2==0?i:1-i)*4})(o)+(1-u)*1.4),r.uniform1f(c.uTwist,o.twist),r.uniform1f(c.uWave,.4*o.wave),r.uniform1f(c.uSharpness,100-90*o.softness),r.uniform2f(c.uOrbit,y.yaw,y.pitch),r.uniform1f(c.uDither,i?0:1/255),r.drawArrays(r.TRIANGLES,0,3);let p=l.uniforms,{base:x,highlight:E,ink:T}=(e=>{let t=v.get(e);if(t)return t;let r=[1,1,1];if(d){d.clearRect(0,0,1,1),d.fillStyle="#ffffff",d.fillStyle=e,d.fillRect(0,0,1,1);let[t,i,a]=d.getImageData(0,0,1,1).data;r=[t,i,a].map(e=>Math.pow(e/255,2.2))}let i=r.map(e=>e+(1-e)*.85),a=Math.min(1,.16/Math.max(.2126*r[0]+.7152*r[1]+.0722*r[2],.001)),o=r.map(e=>Math.pow(Math.min(1,e*a),1/2.2)),n={base:r,highlight:i,ink:o};return v.set(e,n),n})(o.color);r.bindFramebuffer(r.FRAMEBUFFER,null),r.viewport(0,0,t.width,t.height),r.useProgram(l.program),r.uniform2f(p.uResolution,t.width,t.height),r.uniform3fv(p.uColor,x),r.uniform3fv(p.uHighlight,E),r.uniform3fv(p.uInk,T),r.uniform1f(p.uGain,4.8*o.brightness),r.uniform1f(p.uShine,.025*o.shine),r.uniform1f(p.uPresence,u),r.uniform1f(p.uGrain,o.grain),r.uniform1f(p.uFade,o.fade),r.uniform1f(p.uOpacity,o.opacity),r.uniform1f(p.uTime,y.clock%1e3),r.uniform1f(p.uLightMode,+!!o.lightMode),r.uniform3f(p.uHeat,y.heatX*t.width/g.width,(g.height-y.heatY)*t.height/g.height,y.heat),r.activeTexture(r.TEXTURE0),r.bindTexture(r.TEXTURE_2D,m),r.uniform1i(p.uVolume,0),r.drawArrays(r.TRIANGLES,0,3)},b=!1,A=null,M=0,S=0,C=!1,U=0,D=e=>{if(E=0,!w||document.hidden||b)return;let t=L.current,r=!t.paused&&!p&&!C,i=1e3/t.maxFps;if(M&&e-M<i){r&&(E=requestAnimationFrame(D));return}let a=M?e-M:0;if(U>=2&&a>Math.max(120,2.5*i)){if((S+=1)>=3){C=!0,T=0;return}}else S=0;let o=T?Math.min(.1,(e-T)/1e3):1/t.maxFps;T=e,M=e,r&&(y.clock+=o*t.speed),!t.intro||p?y.intro=1:y.intro<1&&(y.intro=Math.min(1,y.intro+o/1.6));let n=t.mouseInteractive&&x.inside&&!p,l=n?(x.x/g.width-.5)*.9:0,u=n?(x.y/g.height-.5)*.18:0;y.yawVelocity+=(40*(l-y.yaw)-11*y.yawVelocity)*o,y.pitchVelocity+=(40*(u-y.pitch)-11*y.pitchVelocity)*o,y.yaw+=y.yawVelocity*o,y.pitch+=y.pitchVelocity*o,y.heat+=(!!n-y.heat)*(1-Math.exp(-o*(n?4:2))),y.heatX+=(x.x-y.heatX)*(1-Math.exp(-(8*o))),y.heatY+=(x.y-y.heatY)*(1-Math.exp(-(8*o))),R(),U+=1;let c=!C&&(y.intro<1||Math.abs(l-y.yaw)>5e-4||Math.abs(y.yawVelocity)>5e-4||Math.abs(u-y.pitch)>5e-4||Math.abs(y.pitchVelocity)>5e-4||Math.abs(!!n-y.heat)>.002);r||c?E=requestAnimationFrame(D):T=0},I=()=>{!E&&w&&!document.hidden&&!b&&(L.current.paused||p||C||(E=requestAnimationFrame(D)))},V=()=>{let r=L.current,i=Math.max(1,e.clientWidth),a=Math.max(1,e.clientHeight),o=Math.min(r.dpr||window.devicePixelRatio||1,2);g.width=i,g.height=a,t.width=Math.max(1,Math.round(i*o)),t.height=Math.max(1,Math.round(a*o));let n=r.quality;i*a*n*n>16e5&&(n=Math.sqrt(16e5/(i*a))),g.volumeWidth=Math.max(1,Math.round(i*n)),g.volumeHeight=Math.max(1,Math.round(a*n)),R(),I()},O=t=>{let r=e.getBoundingClientRect();x.x=t.clientX-r.left,x.y=t.clientY-r.top,x.inside=x.x>=0&&x.y>=0&&x.x<=r.width&&x.y<=r.height,I()},X=()=>{x.inside=!1,I()},k=()=>{T=0,M=0,I()},B=()=>{b=!0,E&&(cancelAnimationFrame(E),E=0),A&&clearTimeout(A),A=setTimeout(()=>{b=!1,T=0,M=0,I()},150)},G=!1,H=e=>{e&&!G?(window.addEventListener("pointermove",O,{passive:!0}),document.documentElement.addEventListener("pointerleave",X),G=!0):!e&&G&&(window.removeEventListener("pointermove",O),document.documentElement.removeEventListener("pointerleave",X),x.inside=!1,G=!1)},q=new ResizeObserver(V);q.observe(e);let N=new IntersectionObserver(e=>{(w=e.some(e=>e.isIntersecting))&&(T=0,M=0,I())});N.observe(e),H(L.current.mouseInteractive),window.addEventListener("scroll",B,{passive:!0}),document.addEventListener("visibilitychange",k),V();let W=L.current.quality,z=L.current.dpr;return P.current=()=>{let e=L.current;if(H(e.mouseInteractive),e.quality!==W||e.dpr!==z){W=e.quality,z=e.dpr,V();return}R(),e.paused&&E?(cancelAnimationFrame(E),E=0,T=0):(T=0,M=0,I())},()=>{cancelAnimationFrame(E),A&&clearTimeout(A),P.current=null,q.disconnect(),N.disconnect(),H(!1),window.removeEventListener("scroll",B),document.removeEventListener("visibilitychange",k),r.deleteTexture(m),r.deleteFramebuffer(s),r.deleteProgram(n.program),r.deleteProgram(l.program),r.deleteBuffer(c),r.deleteVertexArray(h),t.isConnected||r.getExtension("WEBGL_lose_context")?.loseContext()}},[]),(0,r.useEffect)(()=>{P.current?.()},[e,i,l,c,h,m,s,f,d,p,v,g,x,y,E,T,w,R,b]),(0,t.jsx)("div",{ref:F,className:`plasma-container${A?` ${A}`:""}`,...M,children:(0,t.jsx)("canvas",{ref:_,className:"plasma-canvas","aria-hidden":"true"})})};e.s(["Plasma",0,c,"default",0,c])},68306,e=>{e.n(e.i(19797))}]);