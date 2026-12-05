'use client';

import { useTexture } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { clock } from '@/lib/clock';
import { earthGeometry } from '@/lib/earth-geometry';
import { EARTH_POLAR_RATIO } from '@/lib/orbit/constants';
import { eciDirToScene } from '@/lib/orbit/frames';
import { gmstAt } from '@/lib/orbit/propagate';
import { sunDirectionEci } from '@/lib/orbit/sun';
import { isLowPowerDevice } from '@/lib/device';
import { EARTH_PLACEHOLDER } from '@/lib/palette';

/*
 * Textures (all NASA, public domain):
 *  - earth/MM.webp: Blue Marble Next Generation with topography and
 *    bathymetry, one per month, so snow cover and vegetation match the season.
 *  - night.webp: Black Marble 2016 city lights, thresholded to drop the
 *    moonlit-land background.
 *  - surface.jpg: R = GEBCO land elevation, G = open-water mask (sea level in
 *    the elevation model and blue in the imagery), for relief and sun glint.
 *    Kept as JPEG with full-resolution colour: WebP halves the resolution of
 *    two of its three channels, which blurs the data along every coast.
 * The day and night images are WebP, about 40% smaller than the JPEGs they
 * were made from, at quality 82 and 86.
 */
/** 4096 x 2048 by default; 2048 x 1024 copies in textures/2k use a quarter of the GPU memory (about 35 MB in all, not 135). */
const LOW_POWER = isLowPowerDevice();
const TEXTURE_DIR = LOW_POWER ? '/textures/2k' : '/textures';
const TEXTURE_WIDTH = LOW_POWER ? 2048 : 4096;
const monthUrl = (month: number) => `${TEXTURE_DIR}/earth/${String(month + 1).padStart(2, '0')}.webp`;

/** Exaggeration of the terrain relief: real mountains are invisible from orbit at true scale. */
const RELIEF = 28;
/** Height of a full-scale (255) elevation sample, in Earth radii (~6.4 km of land elevation range). */
const ELEVATION_SCALE = 6400 / 6_378_137;

const earthVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vEastW;
  varying vec3 vNorthW;
  varying vec3 vViewDirW;
  varying float vCosLat;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    // Local east and north from the geodetic normal, in Earth-fixed axes (scene x, y = north pole, z).
    vec3 east = vec3(normal.z, 0.0, -normal.x);
    float el = length(east);
    east = el > 1e-5 ? east / el : vec3(0.0, 0.0, -1.0);
    vec3 north = cross(normal, east);
    mat3 m = mat3(modelMatrix);
    vNormalW = normalize(m * normal);
    vEastW = normalize(m * east);
    vNorthW = normalize(m * north);
    vCosLat = max(el, 0.05);
    vViewDirW = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

// Texture values are used as-is (sRGB in, sRGB out) so the day side keeps the
// look of the source imagery. Values above 1.0 (the brightest city lights) are
// deliberately HDR: the bloom pass picks up only those.
const earthFragment = /* glsl */ `
  uniform sampler2D uDay;
  uniform sampler2D uNight;
  uniform sampler2D uSurface;
  uniform vec3 uSunDir;
  uniform vec2 uTexel;
  uniform float uRelief;
  uniform float uHaze;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vEastW;
  varying vec3 vNorthW;
  varying vec3 vViewDirW;
  varying float vCosLat;

  void main() {
    vec3 n = normalize(vNormalW);
    vec3 v = normalize(vViewDirW);
    vec3 day = texture2D(uDay, vUv).rgb;
    vec4 surface = texture2D(uSurface, vUv);
    float water = smoothstep(0.35, 0.75, surface.g);

    // Terrain relief: tilt the normal by the elevation gradient (central differences).
    float hE = texture2D(uSurface, vUv + vec2(uTexel.x, 0.0)).r - texture2D(uSurface, vUv - vec2(uTexel.x, 0.0)).r;
    float hN = texture2D(uSurface, vUv + vec2(0.0, uTexel.y)).r - texture2D(uSurface, vUv - vec2(0.0, uTexel.y)).r;
    float dE = 2.0 * uTexel.x * 6.2831853 * vCosLat;
    float dN = 2.0 * uTexel.y * 3.1415927;
    vec3 nr = normalize(n - uRelief * ((hE / dE) * vEastW + (hN / dN) * vNorthW));

    float ndl = dot(n, uSunDir);
    float ndlRelief = dot(nr, uSunDir);
    float dayMix = smoothstep(-0.1, 0.15, ndl);

    vec3 lit = day * (0.36 + 0.74 * clamp(ndlRelief, 0.0, 1.0));
    vec3 night = day * vec3(0.04, 0.055, 0.1);
    vec3 color = min(mix(night, lit, dayMix), vec3(0.97));

    // Twilight: a warm band along the terminator.
    float twilight = smoothstep(-0.2, 0.0, ndl) * (1.0 - smoothstep(0.0, 0.2, ndl));
    color += vec3(0.34, 0.13, 0.03) * twilight * 0.32;

    // City lights fade in through civil twilight; the brightest cities exceed 1.0 and bloom.
    float lights = texture2D(uNight, vUv).r;
    color += vec3(1.0, 0.72, 0.4) * lights * lights * 1.6 * (1.0 - smoothstep(-0.22, 0.04, ndl));

    // Sun glint: sunlight off a wind-roughened sea, as seen from orbit a broad
    // silvery sheen rather than a point. The facets are spread as in the
    // Beckmann model (rms slope 0.2) and reflect by Fresnel's law (2% head-on).
    // It stays below the bloom threshold: a mirror-sharp HDR core bloomed into
    // a white bulb that slid over the ocean as the globe turned. Faded at the
    // limb, where Fresnel would otherwise draw it out into a bright streak.
    vec3 h = normalize(uSunDir + v);
    float nh = max(dot(n, h), 1e-3);
    float slope = exp(-(1.0 - nh * nh) / (nh * nh * 0.04));
    float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(h, v), 0.0), 5.0);
    float glint = slope * min(fresnel * 14.0, 0.6) * smoothstep(0.05, 0.4, dot(n, v)) * smoothstep(0.0, 0.25, ndl);
    color = max(color, min(color + vec3(0.84, 0.87, 0.9) * glint * water, vec3(0.9)));

    // Atmospheric haze toward the limb: sunlight scattered blue by day, nothing at night.
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    vec3 haze = mix(vec3(0.5, 0.3, 0.16), vec3(0.32, 0.56, 1.0), smoothstep(0.0, 0.3, ndl));
    color += haze * rim * smoothstep(-0.12, 0.3, ndl) * 0.42 * uHaze;

    gl_FragColor = vec4(color, 1.0);
  }
`;

const atmosphereVertex = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vPosW;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vPosW = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

// A back-faced shell drawn around the planet. Its glow peaks just outside the
// limb and falls off outward, coloured like Rayleigh-scattered sunlight: blue
// over the day side, reddening along the terminator, absent on the night side.
const atmosphereFragment = /* glsl */ `
  uniform vec3 uSunDir;
  uniform float uFade;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  void main() {
    vec3 n = normalize(vNormalW);
    vec3 v = normalize(cameraPosition - vPosW);
    float facing = dot(n, v);
    // On a back-faced shell, facing runs from -1 (centre of the disc) to 0 (the outer edge).
    float glow = pow(smoothstep(-0.55, -0.02, facing), 2.0) * smoothstep(0.0, -0.08, facing);
    float sunSide = dot(n, uSunDir);
    float lit = smoothstep(-0.3, 0.25, sunSide);
    float sunset = exp(-pow((sunSide + 0.02) / 0.16, 2.0));
    vec3 color = mix(vec3(0.25, 0.5, 1.0), vec3(1.0, 0.42, 0.16), sunset * 0.85);
    // Forward scattering: brighter when looking toward the Sun through the limb.
    float forward = pow(max(dot(-v, uSunDir), 0.0), 6.0);
    gl_FragColor = vec4(color * glow * (lit * 0.85 + forward * 0.9 + 0.02) * uFade, 1.0);
  }
`;

/** The Blue Marble image for the simulated month, swapped in without a flash when the month changes. */
function useMonthTexture(initial: THREE.Texture, maxAnisotropy: number): THREE.Texture {
  const [month, setMonth] = useState(() => new Date(clock.now()).getUTCMonth());
  const [texture, setTexture] = useState(initial);
  // The month whose image is (being) shown: the first one comes from useTexture already.
  const shown = useRef(month);

  useFrame(() => {
    const m = new Date(clock.now()).getUTCMonth();
    if (m !== month) setMonth(m);
  });

  useEffect(() => {
    if (month === shown.current) return;
    shown.current = month;
    let cancelled = false;
    new THREE.TextureLoader().load(monthUrl(month), (t) => {
      if (cancelled) return t.dispose();
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = maxAnisotropy;
      setTexture((old) => {
        if (old !== initial) old.dispose();
        return t;
      });
    });
    return () => {
      cancelled = true;
      shown.current = -1;
    };
  }, [month, initial, maxAnisotropy]);

  return texture;
}

/**
 * The Earth: the WGS-84 ellipsoid spun about its axis by Greenwich sidereal
 * time so that the imagery sits where the planet really is relative to the
 * inertial frame the satellites move in. Children are placed in Earth-fixed
 * coordinates.
 */
export function Earth({ children }: { children?: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  const maxAnisotropy = useThree((s) => Math.min(8, s.gl.capabilities.getMaxAnisotropy()));
  const [firstDay, night, surface] = useTexture(
    [monthUrl(new Date(clock.now()).getUTCMonth()), `${TEXTURE_DIR}/night.webp`, `${TEXTURE_DIR}/surface.jpg`],
    (textures) => {
      for (const t of textures) {
        t.colorSpace = THREE.NoColorSpace;
        t.anisotropy = maxAnisotropy;
      }
    },
  );
  const day = useMonthTexture(firstDay, maxAnisotropy);

  const geometry = useMemo(() => (LOW_POWER ? earthGeometry(192, 96) : earthGeometry(256, 128)), []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const sunDir = useMemo(() => ({ value: new THREE.Vector3(1, 0, 0) }), []);
  const earthUniforms = useMemo(
    () => ({
      uDay: { value: firstDay },
      uNight: { value: night },
      uSurface: { value: surface },
      uSunDir: sunDir,
      uTexel: { value: new THREE.Vector2(1 / TEXTURE_WIDTH, 2 / TEXTURE_WIDTH) },
      uRelief: { value: RELIEF * ELEVATION_SCALE },
      uHaze: { value: 1 },
    }),
    [firstDay, night, surface, sunDir],
  );
  const atmosphereUniforms = useMemo(() => ({ uSunDir: sunDir, uFade: { value: 1 } }), [sunDir]);

  useFrame(({ camera }) => {
    const t = clock.now();
    if (group.current) group.current.rotation.y = gmstAt(t);
    sunDir.value.set(...eciDirToScene(sunDirectionEci(t)));
    // From low orbit the limb glow and haze would wash over the whole view; ease them in with distance.
    const d = camera.position.length();
    setFrameUniforms(earthUniforms, atmosphereUniforms, day, smoothstep(1.12, 1.8, d));
  });

  return (
    <>
      <group ref={group}>
        <mesh geometry={geometry}>
          <shaderMaterial uniforms={earthUniforms} vertexShader={earthVertex} fragmentShader={earthFragment} />
        </mesh>
        {children}
      </group>
      <mesh scale={[1.035, 1.035 * EARTH_POLAR_RATIO, 1.035]}>
        <sphereGeometry args={[1, 128, 64]} />
        <shaderMaterial
          uniforms={atmosphereUniforms}
          vertexShader={atmosphereVertex}
          fragmentShader={atmosphereFragment}
          side={THREE.BackSide}
          blending={THREE.AdditiveBlending}
          transparent
          depthWrite={false}
        />
      </mesh>
    </>
  );
}

function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function setFrameUniforms(
  earth: { uDay: { value: THREE.Texture }; uHaze: { value: number } },
  atmosphere: { uFade: { value: number } },
  day: THREE.Texture,
  distanceFade: number,
) {
  earth.uDay.value = day;
  earth.uHaze.value = 0.35 + 0.65 * distanceFade;
  atmosphere.uFade.value = 0.25 + 0.75 * distanceFade;
}

/**
 * Plain ellipsoid shown while the textures stream in, or for good if they
 * cannot load. It turns with the Earth, so Earth-fixed children (your
 * location, the ground track) stay where they belong.
 */
export function EarthPlaceholder({ children }: { children?: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    if (group.current) group.current.rotation.y = gmstAt(clock.now());
  });
  return (
    <group ref={group}>
      <mesh scale={[1, EARTH_POLAR_RATIO, 1]}>
        <sphereGeometry args={[1, 64, 32]} />
        <meshBasicMaterial color={EARTH_PLACEHOLDER} />
      </mesh>
      {children}
    </group>
  );
}
