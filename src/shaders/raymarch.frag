#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_resolution;
uniform float u_time;
uniform vec2 u_mouse;

const float PI = 3.14159265359;

mat2 rot(float a) {
  float s = sin(a), c = cos(a);
  return mat2(c, -s, s, c);
}

// --- 3D Hash Helpers ---
vec3 hash33(vec3 p) {
  p = vec3(
    dot(p, vec3(127.1, 311.7, 74.7)),
    dot(p, vec3(269.5, 183.3, 246.1)),
    dot(p, vec3(113.5, 271.9, 124.6))
  );
  return fract(sin(p) * 43758.5453123);
}

vec3 hash33Grad(vec3 p) {
  vec3 h = hash33(p) * 2.0 - 1.0;
  return length(h) > 0.0001 ? normalize(h) : vec3(1.0, 0.0, 0.0);
}

// --- 3D Perlin Noise ([-1, 1]) ---
float perlin3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);

  // Quintic smoothstep interpolation
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

  float n000 = dot(hash33Grad(i + vec3(0.0, 0.0, 0.0)), f - vec3(0.0, 0.0, 0.0));
  float n100 = dot(hash33Grad(i + vec3(1.0, 0.0, 0.0)), f - vec3(1.0, 0.0, 0.0));
  float n010 = dot(hash33Grad(i + vec3(0.0, 1.0, 0.0)), f - vec3(0.0, 1.0, 0.0));
  float n110 = dot(hash33Grad(i + vec3(1.0, 1.0, 0.0)), f - vec3(1.0, 1.0, 1.0));
  float n001 = dot(hash33Grad(i + vec3(0.0, 0.0, 1.0)), f - vec3(0.0, 0.0, 1.0));
  float n101 = dot(hash33Grad(i + vec3(1.0, 0.0, 1.0)), f - vec3(1.0, 0.0, 1.0));
  float n011 = dot(hash33Grad(i + vec3(0.0, 1.0, 1.0)), f - vec3(0.0, 1.0, 1.0));
  float n111 = dot(hash33Grad(i + vec3(1.0, 1.0, 1.0)), f - vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);

  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);

  return mix(nxy0, nxy1, u.z) * 1.15;
}

// --- 3D Worley / Cellular Noise ([0, 1], cell-boundary / filament shape) ---
float worley3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);

  float f1 = 8.0;
  float f2 = 8.0;

  for (int z = -1; z <= 1; z++) {
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec3 neighbor = vec3(float(x), float(y), float(z));
        vec3 pt = hash33(i + neighbor);
        vec3 diff = neighbor + pt - f;
        float d = length(diff);
        if (d < f1) {
          f2 = f1;
          f1 = d;
        } else if (d < f2) {
          f2 = d;
        }
      }
    }
  }

  return clamp(f2 - f1, 0.0, 1.0);
}

// --- Unbounded / Smoothly Fading Volume Density Field ---
float sampleDensity(vec3 p) {
  vec3 q = p;
  q.xz *= rot(u_time * 0.35);
  q.xy *= rot(u_time * 0.2);

  float basePerlin = perlin3D(q * 2.1 + vec3(0.0, -u_time * 0.35, 0.0)) * 0.5 + 0.5;
  float detailPerlin = perlin3D(q * 4.8 - vec3(u_time * 0.2, 0.0, 0.0)) * 0.5 + 0.5;
  float cells = worley3D(q * 3.2 + vec3(0.0, u_time * 0.25, 0.0));

  float radialFalloff = 1.0 - smoothstep(0.6, 2.2, length(p));
  float combined = basePerlin * 0.62 + detailPerlin * 0.25 + cells * 0.45;
  float density = smoothstep(0.56, 0.9, combined) * radialFalloff;

  return density * 3.4;
}

// --- Henyey-Greenstein Phase Function ---
float phaseHG(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 0.0001);
  return (1.0 - g2) / (4.0 * PI * pow(denom, 1.5));
}

// --- March from Interior Point to Light Source for Shadow / Beer Optical Depth ---
float lightTransmittance(vec3 startPos, vec3 lightDir, vec3 sigma) {
  const int LIGHT_STEPS = 20;
  const float LIGHT_STEP_SIZE = 0.11;

  float opticalDepth = 0.0;
  float lt = LIGHT_STEP_SIZE * 0.5;

  for (int j = 0; j < LIGHT_STEPS; j++) {
    vec3 lp = startPos + lightDir * lt;
    if (length(lp) > 2.3) break;

    float d = sampleDensity(lp);
    opticalDepth += d * LIGHT_STEP_SIZE;
    lt += LIGHT_STEP_SIZE;
  }

  float avgSigma = (sigma.r + sigma.g + sigma.b) / 3.0;
  return exp(-avgSigma * opticalDepth);
}

// --- Main Ray Marcher (Solid Blue Background) ---
void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - u_resolution.xy) / min(u_resolution.x, u_resolution.y);

  vec3 ro = vec3(0.0, 0.0, 3.8);
  vec3 rd = normalize(vec3(uv, -1.5));

  vec2 m = (u_mouse / u_resolution) * 2.0 - 1.0;
  ro.yz *= rot(-m.y * 1.5);
  rd.yz *= rot(-m.y * 1.5);
  ro.xz *= rot(-m.x * 3.14);
  rd.xz *= rot(-m.x * 3.14);

  vec3 lightDir = normalize(vec3(2.0, 4.0, 3.0));
  vec3 lightColor = vec3(1.2, 1.05, 0.85) * 3.6;

  vec3 bgCol = vec3(0.05, 0.25, 0.85);

  const int MAX_STEPS = 96;
  const float T_MIN = 1.2;
  const float T_MAX = 6.5;
  const float dt = (T_MAX - T_MIN) / float(MAX_STEPS);

  vec3 sigma = vec3(1.4, 0.65, 0.35);
  float anisotropyG = 0.65;
  float cosTheta = dot(-rd, lightDir);
  float phase = phaseHG(cosTheta, anisotropyG);

  vec3 viewTransmittance = vec3(1.0);
  vec3 inScattered = vec3(0.0);

  for (int i = 0; i < MAX_STEPS; i++) {
    float sampleT = T_MIN + (float(i) + 0.5) * dt;
    vec3 pos = ro + rd * sampleT;

    if (length(pos) < 2.3) {
      float density = sampleDensity(pos);
      if (density > 0.0001) {
        vec3 stepAtten = exp(-sigma * density * dt);
        float lTrans = lightTransmittance(pos, lightDir, sigma);
        vec3 scatteredAtSample = lightColor * lTrans * phase * density;

        inScattered += viewTransmittance * scatteredAtSample * dt;
        viewTransmittance *= stepAtten;

        if (max(viewTransmittance.r, max(viewTransmittance.g, viewTransmittance.b)) < 0.01) {
          break;
        }
      }
    }
  }

  vec3 col = bgCol * viewTransmittance + inScattered;
  col = pow(col, vec3(0.4545));
  fragColor = vec4(col, 1.0);
}