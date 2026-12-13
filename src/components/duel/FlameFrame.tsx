"use client";

import { useEffect, useRef, type CSSProperties } from "react";

function rgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const VS = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
/* Пламя: отдельные изогнутые языки растут от верхнего силуэта рамки (текстура top); два слоя — тёмный задний и яркий передний */
const FS = `precision highp float;
uniform vec2 c;uniform float fs;uniform float t;uniform vec3 col;uniform sampler2D top;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
return mix(mix(h(i),h(i+vec2(1,0)),u.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+vec2(1.7,9.2);a*=.5;}return v;}
float coreV;
float tongues(vec2 q,float tt,float N,float seed,float hs,float ws){
  float best=0.;coreV=0.;
  for(int k=0;k<14;k++){
    float fk=float(k);if(fk>=N)break;
    float bx=((fk+.5)/N-.5)*.92+sin(seed*13.+fk*7.1)*.012;
    vec4 tx=texture2D(top,vec2(bx+.5,.5));
    float e=tx.g;if(e<.05)continue;
    float by=.5-tx.r-.03;
    float ph=seed*3.+fk*1.93;
    float hh=hs*(.55+.45*(.5+.5*sin(tt*1.7+ph))*(.6+.4*sin(ph*2.3)))*(.4+.6*e);
    hh*=1.+.35*exp(-(bx/.12)*(bx/.12));
    float v=(q.y-by)/hh;
    if(v<=-.35||v>=1.)continue;
    float sway=(sin(tt*2.3+ph)*.06+sin(tt*3.7+ph*1.3)*.03)*hh;
    float vv=clamp(v,0.,1.);
    float xc=bx+sway*v*v*1.6+bx*.55*hh*pow(vv,1.4);
    float w0=ws*(.7+.6*(.5+.5*sin(ph*1.7)));
    float w=v<0.?w0*sqrt(max(1.-(v/.35)*(v/.35),0.)):w0*pow(1.-vv,.8)*(1.+.7*vv*(1.-vv));
    float val=clamp(1.-abs(q.x-xc)/max(w,1e-4),0.,1.)*clamp(1.2-v,0.,1.);
    best=max(best,val);
    coreV=max(coreV,val*clamp(1.-v*1.3,0.,1.));
  }
  return best;
}
float ss(float a,float b,float x){return smoothstep(a,b,x);}
void main(){
  vec2 p=(gl_FragCoord.xy-c)/fs;
  if(abs(p.x)>.6||p.y<-.25){gl_FragColor=vec4(0.);return;}
  float n1=fbm(vec2(p.x*6.,p.y*5.-t*2.2)),n2=fbm(vec2(p.x*14.+4.,p.y*11.-t*3.8));
  vec2 w=vec2(p.x+(n1-.5)*.05+(n2-.5)*.025,p.y+(n2-.5)*.025);
  float bb=tongues(w,t,9.,7.,.44,.085);
  float fb=tongues(w,t*1.1+1.3,13.,1.,.32,.055);float fc=coreV;
  vec3 dark=col*.55,lite=mix(col,vec3(1.),.5),core=mix(col,vec3(1.),.82);
  float ab=ss(0.,.08,bb)*.95;
  vec3 rb=mix(dark,col*.85,ss(0.,.6,bb));
  float af=ss(0.,.07,fb);
  float i=clamp(fb*.55+fc*.6,0.,1.);
  vec3 rf=mix(col,lite,ss(.25,.6,i));rf=mix(rf,core,ss(.6,.95,i));
  gl_FragColor=vec4(rb*ab*(1.-af)+rf*af,ab+af*(1.-ab));
}`;

/** Верхний силуэт рамки по колонкам: R — расстояние от верха картинки (0..1), G — есть ли рамка в колонке */
function silhouette(img: HTMLImageElement): Uint8Array {
  const N = 256;
  const cv = document.createElement("canvas");
  cv.width = N;
  cv.height = N;
  const x = cv.getContext("2d", { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, N, N);
  const d = x.getImageData(0, 0, N, N).data;
  const tops: number[] = [];
  for (let i = 0; i < N; i++) {
    let y = -1;
    for (let j = 0; j < N; j++)
      if (d[(j * N + i) * 4 + 3] > 128) {
        y = j;
        break;
      }
    tops.push(y);
  }
  const out = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    let s = 0;
    let k = 0;
    for (let o = -5; o <= 5; o++) {
      const v = tops[Math.min(N - 1, Math.max(0, i + o))];
      if (v >= 0) {
        s += v;
        k++;
      }
    }
    out[i * 4] = k ? Math.round(s / k) : 255;
    let dist = 0;
    while (dist < 28 && tops[i - dist] !== undefined && tops[i - dist] >= 0 && tops[i + dist] !== undefined && tops[i + dist] >= 0) dist++;
    out[i * 4 + 1] = Math.round((dist / 28) * 255);
    out[i * 4 + 3] = 255;
  }
  return out;
}

/** Аватар в рамке лиги: рамка-картинка + живое пламя цвета лиги (WebGL-шейдер) */
export function FlameFrame({ id, color, letter = "A", fire = true }: { id: string; color: string; letter?: string; fire?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !fire) return;
    const gl = cv.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: true });
    if (!gl) return;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const la = gl.getAttribLocation(pr, "a");
    gl.enableVertexAttribArray(la);
    gl.vertexAttribPointer(la, 2, gl.FLOAT, false, 0, 0);
    const uC = gl.getUniformLocation(pr, "c");
    const uF = gl.getUniformLocation(pr, "fs");
    const uT = gl.getUniformLocation(pr, "t");
    gl.uniform3fv(gl.getUniformLocation(pr, "col"), rgb(color));
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 0, 0, 255]));
    let ready = false;
    const img = new Image();
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, silhouette(img));
      ready = true;
    };
    img.src = `/duel/frames/${id}.webp?v=2`;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const fit = () => {
      const r = cv.getBoundingClientRect();
      cv.width = Math.max(1, Math.round(r.width * dpr));
      cv.height = Math.max(1, Math.round(r.height * dpr));
      gl.viewport(0, 0, cv.width, cv.height);
      /* холст: 150% ширины и 170% высоты рамки; центр рамки на 64.7% сверху */
      gl.uniform2f(uC, cv.width / 2, cv.height * (1 - 0.647));
      gl.uniform1f(uF, cv.width / 1.5);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let raf = 0;
    const draw = (now: number) => {
      if (!document.hidden && ready) {
        gl.uniform1f(uT, ((now - t0) / 1000) % 600);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (!still || !ready) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [color, fire, id]);

  return (
    <div className={`flx${id === "shadow" || id === "cosmos" ? " old" : ""}`} style={{ "--lc": color } as CSSProperties}>
      {fire ? <i className="flx-halo" aria-hidden /> : null}
      {fire ? <canvas ref={ref} className="flx-fire" aria-hidden /> : null}
      <span className="flx-av">{letter}</span>
      { }
      <img className="flx-frame" src={`/duel/frames/${id}.webp?v=2`} alt="" />
    </div>
  );
}
