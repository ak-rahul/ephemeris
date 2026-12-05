'use client';

// First: three's console must be routed before the canvas creates its clock.
import '@/lib/three-console';
import { Canvas } from '@react-three/fiber';
import { lazy, Suspense, useState } from 'react';
import { toast } from 'sonner';
import type { Swarm } from '@/lib/swarm';
import { CameraRig } from './CameraRig';
import { Capture } from './Capture';
import { Earth, EarthPlaceholder } from './Earth';
import { HoverMarker } from './HoverMarker';
import { ObserverMarker } from './ObserverMarker';
import { Picker } from './Picker';
import { FallbackBoundary, hasWebGL, SceneBoundary, SceneUnavailable } from './SceneBoundary';
import { SatelliteSwarm } from './SatelliteSwarm';
import { SelectedInSpace, SelectedOnGround } from './SelectedSatellite';
import { StarField } from './StarField';
import { FrameDriver } from './FrameDriver';
import { Moon } from './Moon';
import { Sun } from './Sun';
import { maxPixelRatio } from '@/lib/device';
import { SPACE } from '@/lib/palette';
import { useApp } from '@/lib/store';

// Post-processing is downloaded only when cinematic effects are switched on.
const Effects = lazy(() => import('./Effects').then((m) => ({ default: m.Effects })));

export default function Scene({ swarm }: { swarm: Swarm | null }) {
  const [supported] = useState(hasWebGL);
  if (!supported) {
    return (
      <SceneUnavailable reason="This browser has WebGL turned off or unavailable, which the globe needs. Enabling hardware acceleration usually fixes it." />
    );
  }
  return (
    <SceneBoundary>
      <Globe swarm={swarm} />
    </SceneBoundary>
  );
}

function Globe({ swarm }: { swarm: Swarm | null }) {
  const cinematic = useApp((s) => s.cinematic);
  // Start at the display's ratio (capped), drop to 1 if frames start taking too long, climb back when they recover.
  const [ceiling] = useState(maxPixelRatio);
  const [dpr, setDpr] = useState(ceiling);
  const earthFixed = (
    <>
      <ObserverMarker />
      <SelectedOnGround />
    </>
  );
  return (
    <Canvas
      // Colours and textures are used as authored (sRGB in, sRGB out), with no tone mapping:
      // custom shaders write display values directly, and HDR values above 1.0 feed the bloom.
      linear
      flat
      // The plate: the screen less the page of tables (globals.css sets both sizes).
      style={{ position: 'fixed', inset: '0 var(--page-w) var(--page-h) 0', width: 'auto', height: 'auto' }}
      camera={{ position: [2.2, 1.4, 3.2], fov: 42, near: 0.005, far: 1000 }}
      dpr={dpr}
      frameloop="demand"
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      // A picture to assistive technology: what it shows is told in words by the page beside it.
      role="img"
      aria-label="3D globe showing satellites in orbit"
      onCreated={({ gl }) => {
        // Let the browser restore the context after a GPU reset (three.js rebuilds its resources).
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          toast.warning('Graphics were interrupted', { id: 'webgl-lost', description: 'Restoring the 3D view…' });
        });
        gl.domElement.addEventListener('webglcontextrestored', () => {
          toast.success('Graphics restored', { id: 'webgl-lost' });
        });
      }}
    >
      <color attach="background" args={[SPACE]} />
      <FrameDriver onSlow={() => setDpr(1)} onFast={() => setDpr(ceiling)} />
      <StarField />
      <Sun />
      <Moon />
      <FallbackBoundary what="Earth imagery" fallback={<EarthPlaceholder>{earthFixed}</EarthPlaceholder>}>
        <Suspense fallback={<EarthPlaceholder>{earthFixed}</EarthPlaceholder>}>
          <Earth>{earthFixed}</Earth>
        </Suspense>
      </FallbackBoundary>
      {swarm && (
        <>
          <SatelliteSwarm swarm={swarm} />
          <Picker swarm={swarm} />
          <HoverMarker swarm={swarm} />
        </>
      )}
      <SelectedInSpace />
      <CameraRig />
      <Capture />
      {cinematic && (
        <FallbackBoundary what="Cinematic effects" fallback={null}>
          <Suspense fallback={null}>
            <Effects />
          </Suspense>
        </FallbackBoundary>
      )}
    </Canvas>
  );
}
