import { fragment, VERTEX, type FogStyle } from './shader'

export type { FogStyle }

/** One flat colour for each style, where its drawing does not reach. */
export const FOG_COLORS: Readonly<Record<FogStyle, string>> = {
  mist: '#1d232e',
  clouds: '#202a40',
  dark: '#050409',
  parchment: '#2a1a0e',
  aether: '#070a1c',
}

/** How large a dot of the pixel finish is on the players' screen: that of every other effect. */
const DOT = 6
/** How many times its pattern fits across a map. */
const WAVES = 9

type Size = { width: number; height: number }
/** What is clear: around the party, and where the light is white. null = nowhere. */
export type FogField = { party: { x: number; y: number } | null; light: HTMLCanvasElement | null }
export type FogPicture = {
  style: FogStyle
  pixel: boolean
  /** Around the party, in cells. */
  clear: number
  fade: number
  /** From 0 to 1. */
  opacity: number
  /** The map, with the size of its cells in its own pixels. */
  picture: Size
  cell: number
  /** The box of the map, in parts of the frame it is seen in. */
  box: Size & { left: number; top: number }
  /** The frame on the players' screen. */
  frame: Size
  /** The pixels worth drawing across the frame. */
  across: number
  from: FogField
  to: FogField
  /** From one to the other. */
  mix: number
  seconds: number
}

const percent = (part: number, all: number) => `${(part / all) * 100}%`

/** A canvas that draws the fog and lies over its frame; null without a graphics card to do it. */
export function startFog(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { antialias: false, preserveDrawingBuffer: true })
  if (!gl) return null
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)

  const compile = (style: FogStyle, pixel: boolean) => {
    const program = gl.createProgram()
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, fragment(style, pixel)],
    ] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.bindAttribLocation(program, 0, 'p')
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
    return program
  }
  const programs = new Map<string, WebGLProgram | null>()
  const select = (style: FogStyle, pixel: boolean) => {
    const key = `${style}${pixel}`
    if (!programs.has(key)) programs.set(key, compile(style, pixel))
    const program = programs.get(key)!
    if (program) {
      gl.useProgram(program)
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    }
    return program
  }

  const lights = [0, 1].map((unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
      gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE)
    }
    for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) {
      gl.texParameteri(gl.TEXTURE_2D, name, gl.LINEAR)
    }
    return { unit, loaded: undefined as HTMLCanvasElement | null | undefined }
  })
  const load = (i: number, light: HTMLCanvasElement | null) => {
    const texture = lights[i]!
    if (texture.loaded === light) return
    texture.loaded = light
    gl.activeTexture(gl.TEXTURE0 + texture.unit)
    const { RGBA, TEXTURE_2D, UNSIGNED_BYTE } = gl
    if (light) gl.texImage2D(TEXTURE_2D, 0, RGBA, RGBA, UNSIGNED_BYTE, light)
    else gl.texImage2D(TEXTURE_2D, 0, RGBA, 1, 1, 0, RGBA, UNSIGNED_BYTE, new Uint8Array(4))
  }

  return {
    /** Whether it could. */
    draw(fog: FogPicture): boolean {
      const { picture, box, frame, pixel } = fog
      const program = select(fog.style, pixel)
      if (!program || gl.isContextLost()) return false
      const scale = picture.width / (box.width * frame.width)
      const left = (-box.left / box.width) * picture.width
      const top = (-box.top / box.height) * picture.height
      // The dots keep one size on the map through a stretch of zoom: always the same on the
      // screen, they would run over the map while it grows.
      const steady = 2 ** (Math.round(Math.log2(box.width) * 2) / 2)
      const dot = pixel
        ? (DOT * picture.width) / (steady * frame.width)
        : (frame.width / fog.across) * scale
      // Whole dots, so the canvas may start a little before the frame.
      const x = pixel ? Math.floor(left / dot) * dot : left
      const y = pixel ? Math.floor(top / dot) * dot : top
      const width = Math.ceil((frame.width * scale) / dot) + (pixel ? 1 : 0)
      const height = Math.ceil((frame.height * scale) / dot) + (pixel ? 1 : 0)
      if (canvas.width !== width) canvas.width = width
      if (canvas.height !== height) canvas.height = height
      Object.assign(canvas.style, {
        left: percent((x - left) / scale, frame.width),
        top: percent((y - top) / scale, frame.height),
        width: percent((width * dot) / scale, frame.width),
        height: percent((height * dot) / scale, frame.height),
        imageRendering: pixel ? 'pixelated' : 'auto',
      })

      const at = (name: string) => gl.getUniformLocation(program, name)
      ;[fog.from, fog.to].forEach(({ party, light }, i) => {
        load(i, light)
        const side = i ? 'B' : 'A'
        gl.uniform1i(at(`uLight${side}`), i)
        gl.uniform3f(at(`uParty${side}`), party?.x ?? 0, party?.y ?? 0, party ? 1 : 0)
      })
      gl.viewport(0, 0, width, height)
      gl.uniform2f(at('uRes'), width, height)
      gl.uniform2f(at('uOrigin'), x, y)
      gl.uniform2f(at('uStep'), dot, dot)
      gl.uniform2f(at('uPicture'), picture.width, picture.height)
      gl.uniform1f(at('uTime'), fog.seconds)
      gl.uniform1f(at('uSize'), fog.cell)
      gl.uniform1f(at('uClear'), fog.clear)
      gl.uniform1f(at('uFade'), fog.fade)
      gl.uniform1f(at('uMax'), fog.opacity)
      gl.uniform1f(at('uMix'), fog.mix)
      // Of the map, never of the zoom: it would slide over the land as the GM comes near.
      gl.uniform1f(at('uWave'), picture.width / WAVES)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      return true
    },
    /** A browser keeps few of them at once. */
    end: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}
export type FogDrawing = NonNullable<ReturnType<typeof startFog>>
