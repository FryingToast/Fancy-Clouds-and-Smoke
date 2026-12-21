import vertexShaderSource from './shaders/quad.vert?raw';
import fragmentShaderSource from './shaders/raymarch.frag?raw';
import { UniformManager } from './UniformManager';

const RENDER_SCALE = 0.5; // 0.5 = half width & height (~4x fewer fragment shader invocations)

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader compilation failed:\n${info}`);
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext, vsSource: string, fsSource: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);

  const program = gl.createProgram()!;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`Program linking failed:\n${info}`);
  }
  return program;
}

function init() {
  const canvas = document.getElementById('gl-canvas') as HTMLCanvasElement;
  const gl = canvas.getContext('webgl2');
  if (!gl) throw new Error('WebGL2 is not supported in this browser.');

  const program = createProgram(gl, vertexShaderSource, fragmentShaderSource);
  gl.useProgram(program);

  // Two triangles covering clip space [-1, 1]
  const quadVertices = new Float32Array([
    -1.0, -1.0,
     1.0, -1.0,
    -1.0,  1.0,
    -1.0,  1.0,
     1.0, -1.0,
     1.0,  1.0,
  ]);

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, quadVertices, gl.STATIC_DRAW);

  const posLoc = gl.getAttribLocation(program, 'a_position');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  // --- Register Uniform Bindings ---
  const uniforms = new UniformManager(gl, program)
    .add('u_resolution', 'vec2', [canvas.width, canvas.height])
    .add('u_time', 'float', 0)
    .add('u_mouse', 'vec2', [0, 0]);

  // --- Input & Resize Listeners ---
  const mouse: [number, number] = [0, 0];
  window.addEventListener('pointermove', (e) => {
    const dpr = window.devicePixelRatio || 1;
    mouse[0] = e.clientX * dpr * RENDER_SCALE;
    mouse[1] = (window.innerHeight - e.clientY) * dpr * RENDER_SCALE;
  });

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = dpr * RENDER_SCALE;
    canvas.width = Math.max(1, Math.floor(window.innerWidth * scale));
    canvas.height = Math.max(1, Math.floor(window.innerHeight * scale));
    gl!.viewport(0, 0, canvas.width, canvas.height);
    uniforms.set('u_resolution', [canvas.width, canvas.height]);
  }
  window.addEventListener('resize', resize);
  resize();

  // --- Render Loop ---
  const startTime = performance.now();

  function render(now: number) {
    const elapsedSeconds = (now - startTime) * 0.001;

    uniforms.set('u_time', elapsedSeconds);
    uniforms.set('u_mouse', mouse);
    uniforms.upload();

    gl!.drawArrays(gl!.TRIANGLES, 0, 6);
    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
}

init();