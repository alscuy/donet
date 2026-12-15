import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

type AmbientBackgroundProps = {
  /** Overall smoke opacity (0.4 – 1.4). */
  intensity?: number
  /** Strength of the highlight ribbons. */
  light?: number
  className?: string
  /** Pin to the viewport instead of the nearest positioned parent. */
  fixed?: boolean
  /** Blend the bottom edge into the page background. */
  fadeBottom?: boolean
}

const VERTEX_SHADER = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

const FRAGMENT_SHADER = `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec2 uRes;
uniform vec2 uMouse;
uniform float uIntensity;
uniform float uLight;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = vUv;
  vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  vec2 p = (uv - 0.5) * aspect;
  vec2 mouse = (uMouse - 0.5) * aspect;
  p += mouse * 0.14;

  float t = uTime * 0.045;

  // Domain warping creates slowly rolling watercolor / ink clouds.
  vec2 q = vec2(
    fbm(p * 1.35 + vec2(0.0, t)),
    fbm(p * 1.35 + vec2(5.2, -t * 0.9))
  );
  vec2 r = vec2(
    fbm(p * 1.9 + 3.6 * q + vec2(1.7, 9.2) + t * 0.7),
    fbm(p * 1.9 + 3.6 * q + vec2(8.3, 2.8) - t * 0.5)
  );
  float f = fbm(p * 2.15 + 3.1 * r);

  float smoke = smoothstep(0.30, 0.86, f + 0.24 * q.x);
  float wisp = smoothstep(0.50, 0.96, fbm(p * 3.1 + 2.2 * q - vec2(t * 0.9, t * 0.2)));
  float ridge = smoothstep(0.55, 0.80, f + 0.22 * r.y) * smoothstep(0.90, 0.58, f);

  // Sparse, soft drifting particles (monochrome dust).
  float specks = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 gp = p * (1.55 + fi * 0.85) + vec2(
      sin(t * (0.9 + fi * 0.35) + fi) * 0.85,
      cos(t * (0.7 + fi * 0.3) + fi * 2.0) * 0.55
    );
    vec2 id = floor(gp);
    vec2 gv = fract(gp) - 0.5;
    float h = hash(id + fi * 17.0);
    vec2 offset = (vec2(hash(id + 1.3), hash(id + 2.7)) - 0.5) * 0.55;
    float d = length(gv - offset);
    float glow = smoothstep(0.075, 0.0, d);
    specks += glow * step(0.87, h) * (0.30 / (1.0 + fi * 1.2)) * (0.65 + 0.35 * sin(uTime * 0.45 + h * 30.0));
  }

  float vignette = smoothstep(1.35, 0.25, length((uv - 0.5) * vec2(1.1, 1.35)));

  vec3 base = mix(vec3(0.028), vec3(0.078), clamp(uv.y * 0.55 + 0.18, 0.0, 1.0));
  float lum = 0.0;
  lum += smoke * 0.23 * uIntensity;
  lum += wisp * 0.11 * uIntensity;
  lum += max(q.x - 0.35, 0.0) * 0.10;
  lum += ridge * 0.24 * uLight;
  lum += specks * 0.55;

  vec3 col = base + vec3(lum) * vec3(1.0, 0.995, 0.98) * (0.5 + 0.5 * vignette);

  // Fine film grain to keep dark gradients banding-free.
  float grain = (hash(uv * uRes + fract(uTime) * 80.0) - 0.5) * 0.016;
  col += grain;

  gl_FragColor = vec4(col, 1.0);
}
`

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

export function AmbientBackground({
  intensity = 1,
  light = 1,
  className,
  fixed = false,
  fadeBottom = true,
}: AmbientBackgroundProps) {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const propsRef = useRef({ intensity, light })
  propsRef.current = { intensity, light }

  useEffect(() => {
    const canvas = canvasRef.current
    const wrapper = wrapperRef.current
    if (!canvas || !wrapper) return
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
      preserveDrawingBuffer: false,
    })
    if (!gl) {
      wrapper.dataset.fallback = 'true'
      return
    }

    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER)
    if (!vertex || !fragment) {
      wrapper.dataset.fallback = 'true'
      return
    }
    const program = gl.createProgram()
    if (!program) return
    gl.attachShader(program, vertex)
    gl.attachShader(program, fragment)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      wrapper.dataset.fallback = 'true'
      return
    }
    gl.useProgram(program)

    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(program, 'aPos')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

    const uniforms = {
      time: gl.getUniformLocation(program, 'uTime'),
      res: gl.getUniformLocation(program, 'uRes'),
      mouse: gl.getUniformLocation(program, 'uMouse'),
      intensity: gl.getUniformLocation(program, 'uIntensity'),
      light: gl.getUniformLocation(program, 'uLight'),
    }

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const state = {
      width: 1,
      height: 1,
      mouseX: 0.5,
      mouseY: 0.5,
      targetX: 0.5,
      targetY: 0.5,
      visible: true,
      raf: 0,
      start: performance.now(),
    }

    const resize = () => {
      const rect = wrapper.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      const scale = reduceMotion ? 0.7 : 0.75
      const w = Math.max(1, Math.floor(rect.width * dpr * scale))
      const h = Math.max(1, Math.floor(rect.height * dpr * scale))
      if (w === state.width && h === state.height) return
      state.width = w
      state.height = h
      canvas.width = w
      canvas.height = h
      gl.viewport(0, 0, w, h)
    }

    const draw = (elapsed: number) => {
      const t = reduceMotion ? 12.0 : elapsed / 1000
      state.mouseX += (state.targetX - state.mouseX) * 0.045
      state.mouseY += (state.targetY - state.mouseY) * 0.045
      gl.uniform1f(uniforms.time, t)
      gl.uniform2f(uniforms.res, state.width, state.height)
      gl.uniform2f(uniforms.mouse, state.mouseX, state.mouseY)
      gl.uniform1f(uniforms.intensity, propsRef.current.intensity)
      gl.uniform1f(uniforms.light, propsRef.current.light)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    const loop = (now: number) => {
      if (!state.visible || document.hidden) {
        state.raf = 0
        return
      }
      draw(now - state.start)
      state.raf = requestAnimationFrame(loop)
    }

    const start = () => {
      if (state.raf) return
      if (reduceMotion) {
        draw(0)
        return
      }
      state.raf = requestAnimationFrame(loop)
    }
    const stop = () => {
      if (state.raf) cancelAnimationFrame(state.raf)
      state.raf = 0
    }

    const onPointer = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      state.targetX = event.clientX / Math.max(window.innerWidth, 1)
      state.targetY = 1 - event.clientY / Math.max(window.innerHeight, 1)
    }
    const onVisibility = () => {
      if (document.hidden) stop()
      else start()
    }

    resize()
    draw(0)

    const resizeObserver = new ResizeObserver(() => {
      resize()
      if (reduceMotion) draw(0)
    })
    resizeObserver.observe(wrapper)

    let intersection: IntersectionObserver | null = null
    if ('IntersectionObserver' in window) {
      intersection = new IntersectionObserver(
        (entries) => {
          state.visible = entries.some((entry) => entry.isIntersecting)
          if (state.visible) start()
          else stop()
        },
        { rootMargin: '120px' },
      )
      intersection.observe(wrapper)
    } else {
      start()
    }
    start()

    window.addEventListener('pointermove', onPointer, { passive: true })
    document.addEventListener('visibilitychange', onVisibility)

    const onContextLost = (event: Event) => {
      event.preventDefault()
      stop()
    }
    canvas.addEventListener('webglcontextlost', onContextLost)

    return () => {
      stop()
      resizeObserver.disconnect()
      intersection?.disconnect()
      window.removeEventListener('pointermove', onPointer)
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      gl.deleteShader(vertex)
      gl.deleteShader(fragment)
    }
  }, [])

  return (
    <div
      ref={wrapperRef}
      aria-hidden="true"
      className={cn(
        'pointer-events-none overflow-hidden bg-[#080808]',
        fixed ? 'fixed inset-0 -z-10' : 'absolute inset-0 -z-10',
        className,
      )}
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full opacity-95" />
      {/* CSS fallback shown when WebGL is unavailable */}
      <div className="ambient-fallback absolute inset-0 hidden">
        <div className="absolute -left-[10%] top-[-15%] h-[65%] w-[65%] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,.12),transparent_62%)] blur-2xl animate-drift-slow" />
        <div className="absolute bottom-[-20%] right-[-10%] h-[70%] w-[70%] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,.08),transparent_60%)] blur-2xl animate-drift-slow [animation-delay:-8s]" />
      </div>
      <div className="noise-layer absolute inset-0 opacity-[0.05] mix-blend-overlay" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,transparent_35%,rgba(0,0,0,.34)_100%)]" />
      {fadeBottom ? <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[#0B0B0B]" /> : null}
    </div>
  )
}

/** Decorative section backdrop that sits inside a positioned parent. */
export function AmbientSection({ className, ...props }: AmbientBackgroundProps) {
  return <AmbientBackground {...props} className={cn('rounded-[28px]', className)} fixed={false} />
}
