import { Mesh, Program, Renderer, Texture, Triangle } from 'ogl';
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

  uniform sampler2D uTexture;
  uniform vec2 uImageOffset; // (cursorX - rect.left, cursorY - rect.top)
  uniform vec2 uImageSize;   // (rect.width, rect.height)
  uniform float uLoupeSize;  // diameter in CSS px
  uniform float uMode;       // 0 = optic (invert inside lens), 1 = forensic (true color restore inside lens)
  uniform float uHasTexture;

  varying vec2 vUv;

  void main() {
    vec2 centered = vUv - 0.5;
    float dist = length(centered);

    if (dist > 0.495) {
      discard;
    }

    // Fragment offset from cursor in CSS pixels (y flipped to DOM top-down)
    vec2 fragOffsetPx = vec2(centered.x * uLoupeSize, -centered.y * uLoupeSize);
    vec2 posInImage = uImageOffset + fragOffsetPx;
    vec2 imgUv = vec2(
      posInImage.x / max(1.0, uImageSize.x),
      1.0 - (posInImage.y / max(1.0, uImageSize.y))
    );

    vec3 sampled = vec3(0.05);
    if (
      uHasTexture > 0.5 &&
      imgUv.x >= 0.0 && imgUv.x <= 1.0 &&
      imgUv.y >= 0.0 && imgUv.y <= 1.0
    ) {
      // Subtle radial optical chromatic aberration near loupe perimeter
      vec2 ca = centered * 0.008;
      float r = texture2D(uTexture, clamp(imgUv + ca, 0.0, 1.0)).r;
      float g = texture2D(uTexture, imgUv).g;
      float b = texture2D(uTexture, clamp(imgUv - ca, 0.0, 1.0)).b;
      sampled = vec3(r, g, b);
    }

    // In OPTIC mode: X-ray negative inversion. In FORENSIC mode: true chromatic spectrum inspection.
    vec3 inverted = 1.0 - sampled;
    float luma = dot(inverted, vec3(0.299, 0.587, 0.114));
    vec3 xray = mix(vec3(luma), inverted, 0.35);
    vec3 lensColor = mix(xray, sampled * 1.12, uMode);

    // Crisp 1px lens rim + reticle crosshair
    float rim = smoothstep(0.472, 0.486, dist) * (1.0 - smoothstep(0.488, 0.495, dist));
    float crossX = step(abs(centered.x), 0.004) * step(abs(centered.y), 0.09);
    float crossY = step(abs(centered.y), 0.004) * step(abs(centered.x), 0.09);
    float reticle = max(crossX, crossY);

    vec3 rimColor = mix(vec3(0.02, 0.851, 0.91), vec3(1.0, 0.165, 0.427), 0.35);
    vec3 outColor = mix(lensColor, rimColor, clamp(rim + reticle * 0.65, 0.0, 1.0));

    gl_FragColor = vec4(outColor, 0.96);
  }
`;

export interface InversionLoupeController {
  supported: boolean;
  preloadImage: (img: HTMLImageElement, onReady?: () => void) => void;
  renderAt: (
    img: HTMLImageElement,
    cursorX: number,
    cursorY: number,
    loupeSize: number,
    mode: VisualMode
  ) => boolean;
  destroy: () => void;
}

export function createInversionLoupe(canvas: HTMLCanvasElement): InversionLoupeController {
  if (typeof window === 'undefined' || !canvas) {
    return {
      supported: false,
      preloadImage: () => {},
      renderAt: () => false,
      destroy: () => {},
    };
  }

  let renderer: Renderer | null = null;
  try {
    renderer = new Renderer({
      canvas,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
    });
  } catch {
    renderer = null;
  }

  const gl = renderer?.gl;
  if (!renderer || !gl) {
    return {
      supported: false,
      preloadImage: () => {},
      renderAt: () => false,
      destroy: () => {},
    };
  }

  const geometry = new Triangle(gl);
  const fallbackTexture = new Texture(gl, { generateMipmaps: false });
  const program = new Program(gl, {
    vertex: VERTEX_SHADER,
    fragment: FRAGMENT_SHADER,
    transparent: true,
    uniforms: {
      uTexture: { value: fallbackTexture },
      uImageOffset: { value: [0, 0] },
      uImageSize: { value: [1, 1] },
      uLoupeSize: { value: 176 },
      uMode: { value: 0 },
      uHasTexture: { value: 0 },
    },
  });

  const mesh = new Mesh(gl, { geometry, program });
  const textureCache = new WeakMap<HTMLImageElement, Texture>();
  const pendingDecode = new WeakSet<HTMLImageElement>();
  const createdTextures = new Set<Texture>([fallbackTexture]);
  let currentSize = 0;
  let destroyed = false;

  const loadTextureAsync = (img: HTMLImageElement, onReady?: () => void) => {
    if (destroyed || textureCache.has(img) || pendingDecode.has(img)) return;
    if (!img.complete || img.naturalWidth === 0) {
      pendingDecode.add(img);
      img.addEventListener(
        'load',
        () => {
          pendingDecode.delete(img);
          loadTextureAsync(img, onReady);
        },
        { once: true }
      );
      return;
    }

    pendingDecode.add(img);

    const createFromSource = (source: ImageBitmap | HTMLImageElement) => {
      try {
        if (destroyed) return;
        const tex = new Texture(gl, {
          image: source as unknown as HTMLImageElement,
          generateMipmaps: false,
          minFilter: gl.LINEAR,
          magFilter: gl.LINEAR,
          flipY: true,
        });
        tex.needsUpdate = true;
        // Upload to GPU before closing ImageBitmap so WebGL never reads a detached source
        tex.update(0);
        createdTextures.add(tex);
        textureCache.set(img, tex);
        onReady?.();
      } catch {
        // Ignore transient decode failure
      } finally {
        pendingDecode.delete(img);
        if ('close' in source && typeof source.close === 'function') {
          source.close();
        }
      }
    };

    if (typeof createImageBitmap === 'function') {
      const targetWidth = Math.min(1024, img.naturalWidth || 1024);
      createImageBitmap(img, { resizeWidth: targetWidth })
        .then(createFromSource)
        .catch(() => createFromSource(img));
    } else {
      createFromSource(img);
    }
  };

  return {
    supported: true,
    preloadImage: loadTextureAsync,
    renderAt(img, cursorX, cursorY, loupeSize, mode) {
      if (destroyed) return false;
      if (currentSize !== loupeSize) {
        renderer?.setSize(loupeSize, loupeSize);
        currentSize = loupeSize;
      }

      loadTextureAsync(img);
      const tex = textureCache.get(img);
      if (!tex) {
        return false;
      }

      const rect = img.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;

      program.uniforms.uTexture.value = tex;
      program.uniforms.uHasTexture.value = 1.0;
      program.uniforms.uImageOffset.value = [cursorX - rect.left, cursorY - rect.top];
      program.uniforms.uImageSize.value = [rect.width, rect.height];
      program.uniforms.uLoupeSize.value = loupeSize;
      program.uniforms.uMode.value = mode === 'forensic' ? 1.0 : 0.0;

      renderer?.render({ scene: mesh });
      return true;
    },
    destroy() {
      destroyed = true;
      for (const tex of createdTextures) {
        gl.deleteTexture(tex.texture);
      }
      createdTextures.clear();
      if (program.program) {
        gl.deleteProgram(program.program);
      }
    },
  };
}
