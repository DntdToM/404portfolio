import { Mesh, Program, Renderer, Triangle } from 'ogl';
import type { VisualMode } from '@/i18n/types';

const VERTEX_SHADER = /* glsl */ `
  attribute vec2 uv;
  attribute vec2 position;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uMouse;
  uniform float uVelocity;
  uniform float uMode;
  uniform float uReducedMotion;

  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float causticRibbon(vec2 p, float freq, float phase, float width) {
    float wave = sin(p.x * freq + phase + sin(p.y * 2.1 - phase * 0.5));
    float d = abs(p.y - wave * 0.24);
    return exp(-d * width);
  }

  void main() {
    // DPR-independent aspect-normalized coordinates centered at (0, 0)
    vec2 aspect = vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
    vec2 p = (vUv - 0.5) * aspect;
    vec2 m = (uMouse - 0.5) * aspect;

    // Seamless optical dimming behind central VOID typography (zero CSS box seams)
    float centerDist = length(p * vec2(0.72, 1.25));
    float centerDim = smoothstep(0.14, 0.62, centerDist);

    float t = uReducedMotion > 0.5 ? 2.4 : uTime * 0.26;
    float vel = clamp(uVelocity, 0.0, 1.5);
    float distToCursor = length(p - m);

    float mouseShift = (uMouse.x - 0.5) * 0.55 + (uMouse.y - 0.5) * 0.35;
    float curve = sin(p.x * 2.3 + t + mouseShift) * 0.22
                + cos(p.x * 1.4 - t * 0.7) * 0.11
                + sin(p.x * 4.1 + t * 1.2) * 0.03;

    float d = p.y - curve;

    // Caustic pinching: optical beam tightens to razor hairlines and swells into silk ribbons
    float pinch = 0.5 + 0.5 * sin(p.x * 2.8 - t * 0.85 + 1.1);
    float width = mix(0.012, 0.058, pinch) * mix(0.65, 1.15, centerDim);
    float disp = width * (0.45 + vel * 0.9);

    // 4-band Gaussian spectral dispersion (banding-free)
    float sR = exp(-pow((d - disp * 1.15) / width, 2.0) * 2.8);
    float sG = exp(-pow((d - disp * 0.15) / (width * 0.8), 2.0) * 3.2);
    float sB = exp(-pow((d + disp * 0.95) / width, 2.0) * 2.8);
    float sV = exp(-pow((d + disp * 1.55) / (width * 1.15), 2.0) * 2.5);

    // Fine optical interference fringes inside the dispersed ribbon
    float fringe = 0.9 + 0.1 * cos(d / max(width * 0.24, 0.004) * 6.2831);

    vec3 spectrum = vec3(0.0);
    spectrum += vec3(1.00, 0.14, 0.42) * sR;         // Crimson / Magenta
    spectrum += vec3(0.95, 0.85, 0.35) * sG * 0.42;  // Prism gold trace
    spectrum += vec3(0.04, 0.88, 1.00) * sB;         // Electric Cyan
    spectrum += vec3(0.44, 0.05, 1.00) * sV * 0.65;  // Deep Prism Violet edge
    spectrum *= fringe;

    // Convergent optical core at caustic pinch points (kept controlled for text legibility)
    float core = exp(-pow(d / (width * 0.3), 2.0) * 3.6) * (1.0 - pinch * 0.45);
    spectrum += vec3(1.0, 0.98, 1.0) * core * 0.56;

    // Subtle secondary refracted ray (~15% intensity) crossing the primary caustic
    float curve2 = -sin(p.x * 1.45 - t * 0.55 - mouseShift * 0.45) * 0.16
                 + cos(p.x * 2.1 + t * 0.35) * 0.05;
    float d2 = p.y - curve2;
    float width2 = mix(0.010, 0.036, 1.0 - pinch) * mix(0.7, 1.1, centerDim);
    float disp2 = width2 * (0.55 + vel * 0.7);
    float ghostR = exp(-pow((d2 - disp2) / width2, 2.0) * 3.0);
    float ghostB = exp(-pow((d2 + disp2) / width2, 2.0) * 3.0);
    float ghostCore = exp(-pow(d2 / (width2 * 0.34), 2.0) * 3.8);
    spectrum += (
      vec3(1.00, 0.16, 0.44) * ghostR
      + vec3(0.04, 0.88, 1.00) * ghostB
      + vec3(1.00, 0.98, 1.00) * ghostCore * 0.48
    ) * 0.15;

    // Smooth intensity attenuate behind VOID headline & keep peripheral beam calm under prose
    spectrum *= mix(0.28, 0.78, centerDim);

    // Subtle pointer specular glint
    float cursorSpark = exp(-distToCursor * 9.0) * (0.03 + vel * 0.08);
    spectrum += vec3(0.85, 0.95, 1.0) * cursorSpark;

    vec3 opticColor = vec3(0.008, 0.008, 0.012) + spectrum;

    // Forensic mode: etched contour lines echoing the pinched caustic on #ECECE6 bone paper
    float rCont = causticRibbon(p + vec2(disp, 0.04), 2.5, t * 0.85, 13.5);
    float bCont = causticRibbon(p - vec2(disp, -0.03), 2.5, t * 0.85, 13.5);
    float contour = abs(fract((rCont + bCont + sG * 0.35) * 3.5) - 0.5);
    float etched = 1.0 - smoothstep(0.02, 0.06, contour);
    vec3 forensicPaper = vec3(0.925, 0.925, 0.902); // #ECECE6
    vec3 forensicColor = mix(forensicPaper, vec3(0.18, 0.22, 0.28), etched * 0.11);
    forensicColor -= vec3(0.06, 0.01, 0.03) * exp(-distToCursor * 6.0) * (0.08 + vel * 0.12);

    float grain = (hash21(gl_FragCoord.xy + fract(t) * 100.0) - 0.5) * 0.02;
    vec3 finalColor = mix(opticColor, forensicColor, uMode) + grain;

    gl_FragColor = vec4(clamp(finalColor, 0.0, 1.0), 1.0);
  }
`;

export interface VoidPrismController {
  supported: boolean;
  setMode: (mode: VisualMode) => void;
  setReducedMotion: (reduced: boolean) => void;
  destroy: () => void;
}

export function createVoidPrism(
  canvas: HTMLCanvasElement,
  initialMode: VisualMode,
  initialReducedMotion: boolean
): VoidPrismController {
  if (typeof window === 'undefined' || !canvas) {
    return {
      supported: false,
      setMode: () => {},
      setReducedMotion: () => {},
      destroy: () => {},
    };
  }

  let renderer: Renderer | null = null;
  try {
    renderer = new Renderer({
      canvas,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    });
  } catch {
    renderer = null;
  }

  const gl = renderer?.gl;
  if (!renderer || !gl) {
    return {
      supported: false,
      setMode: () => {},
      setReducedMotion: () => {},
      destroy: () => {},
    };
  }

  const geometry = new Triangle(gl);
  const program = new Program(gl, {
    vertex: VERTEX_SHADER,
    fragment: FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uResolution: { value: [window.innerWidth || 1, window.innerHeight || 1] },
      uMouse: { value: [0.5, 0.5] },
      uVelocity: { value: 0 },
      uMode: { value: initialMode === 'forensic' ? 1.0 : 0.0 },
      uReducedMotion: { value: initialReducedMotion ? 1.0 : 0.0 },
    },
  });

  const mesh = new Mesh(gl, { geometry, program });

  let targetMode = initialMode === 'forensic' ? 1.0 : 0.0;
  let currentMode = targetMode;
  let reducedMotion = initialReducedMotion;

  let targetMouseX = 0.5;
  let targetMouseY = 0.5;
  let currentMouseX = 0.5;
  let currentMouseY = 0.5;
  let targetVelocity = 0;
  let currentVelocity = 0;

  let isVisible = true;
  let isDocumentVisible = typeof document !== 'undefined' ? !document.hidden : true;
  let rafId = 0;
  let lastTime = performance.now();

  const resize = () => {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    renderer?.setSize(w, h);
    program.uniforms.uResolution.value = [w, h];
  };

  const renderFrame = (now: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    currentMode += (targetMode - currentMode) * Math.min(1, dt * 8.0);
    currentMouseX += (targetMouseX - currentMouseX) * Math.min(1, dt * 9.0);
    currentMouseY += (targetMouseY - currentMouseY) * Math.min(1, dt * 9.0);
    currentVelocity += (targetVelocity - currentVelocity) * Math.min(1, dt * 6.0);
    targetVelocity *= 0.88;

    program.uniforms.uTime.value += dt;
    program.uniforms.uMode.value = currentMode;
    program.uniforms.uMouse.value = [currentMouseX, currentMouseY];
    program.uniforms.uVelocity.value = currentVelocity;
    program.uniforms.uReducedMotion.value = reducedMotion ? 1.0 : 0.0;

    renderer?.render({ scene: mesh });
  };

  const loop = (now: number) => {
    if (!isVisible || !isDocumentVisible || reducedMotion) {
      rafId = 0;
      return;
    }
    renderFrame(now);
    rafId = window.requestAnimationFrame(loop);
  };

  const startLoop = () => {
    if (reducedMotion) {
      currentMode = targetMode;
      renderFrame(performance.now());
      return;
    }
    if (!rafId && isVisible && isDocumentVisible) {
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(loop);
    }
  };

  const stopLoop = () => {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  let prevClientX = 0;
  let prevClientY = 0;
  let hasPointer = false;

  const onPointerMove = (ev: PointerEvent) => {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    targetMouseX = ev.clientX / w;
    targetMouseY = 1.0 - ev.clientY / h;

    if (hasPointer) {
      const dx = (ev.clientX - prevClientX) / w;
      const dy = (ev.clientY - prevClientY) / h;
      const speed = Math.sqrt(dx * dx + dy * dy) * 28.0;
      targetVelocity = Math.min(1.5, Math.max(targetVelocity, speed));
    }
    prevClientX = ev.clientX;
    prevClientY = ev.clientY;
    hasPointer = true;
  };

  const onVisibilityChange = () => {
    isDocumentVisible = !document.hidden;
    if (isDocumentVisible) {
      startLoop();
    } else {
      stopLoop();
    }
  };

  let observer: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isVisible = entry.isIntersecting;
        if (isVisible) {
          startLoop();
        } else {
          stopLoop();
        }
      },
      { threshold: 0.01 }
    );
    observer.observe(canvas);
  }

  resize();
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);

  startLoop();

  return {
    supported: true,
    setMode(mode: VisualMode) {
      targetMode = mode === 'forensic' ? 1.0 : 0.0;
      if (reducedMotion) {
        currentMode = targetMode;
        renderFrame(performance.now());
      }
    },
    setReducedMotion(reduced: boolean) {
      reducedMotion = reduced;
      if (reducedMotion) {
        stopLoop();
        renderFrame(performance.now());
      } else {
        startLoop();
      }
    },
    destroy() {
      stopLoop();
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    },
  };
}
