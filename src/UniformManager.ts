export type UniformType = 'float' | 'int' | 'vec2' | 'vec3' | 'vec4' | 'mat4';

type UniformValueMap = {
  float: number;
  int: number;
  vec2: [number, number] | Float32Array;
  vec3: [number, number, number] | Float32Array;
  vec4: [number, number, number, number] | Float32Array;
  mat4: Float32Array | number[];
};

interface UniformEntry<T extends UniformType> {
  type: T;
  location: WebGLUniformLocation | null;
  value: UniformValueMap[T];
}

export class UniformManager {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private uniforms = new Map<string, UniformEntry<UniformType>>();

  constructor(gl: WebGL2RenderingContext, program: WebGLProgram) {
    this.gl = gl;
    this.program = program;
  }

  /**
   * Register a new uniform binding with an initial value.
   */
  public add<T extends UniformType>(name: string, type: T, initialValue: UniformValueMap[T]): this {
    const location = this.gl.getUniformLocation(this.program, name);
    if (location === null) {
      console.warn(`Uniform "${name}" not found or unused in shader.`);
    }
    this.uniforms.set(name, { type, location, value: initialValue });
    return this;
  }

  /**
   * Update the stored value of an existing uniform.
   */
  public set<T extends UniformType>(name: string, value: UniformValueMap[T]): void {
    const entry = this.uniforms.get(name);
    if (!entry) {
      console.warn(`Attempted to set unregistered uniform "${name}".`);
      return;
    }
    entry.value = value;
  }

  /**
   * Upload all registered uniform values to the GPU.
   */
  public upload(): void {
    const { gl } = this;
    for (const entry of this.uniforms.values()) {
      if (entry.location === null) continue;

      switch (entry.type) {
        case 'float':
          gl.uniform1f(entry.location, entry.value as number);
          break;
        case 'int':
          gl.uniform1i(entry.location, entry.value as number);
          break;
        case 'vec2':
          gl.uniform2fv(entry.location, entry.value as Float32Array);
          break;
        case 'vec3':
          gl.uniform3fv(entry.location, entry.value as Float32Array);
          break;
        case 'vec4':
          gl.uniform4fv(entry.location, entry.value as Float32Array);
          break;
        case 'mat4':
          gl.uniformMatrix4fv(entry.location, false, entry.value as Float32Array);
          break;
      }
    }
  }
}