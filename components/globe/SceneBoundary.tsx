'use client';

import { MonitorX, RotateCw } from 'lucide-react';
import { Component, type ReactNode } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

/** Whether this browser can create a WebGL context at all (disabled GPU, old browser, strict privacy mode). */
export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function SceneUnavailable({ reason }: { reason: string }) {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-space p-6">
      <Alert className="max-w-md">
        <MonitorX />
        <AlertTitle>The 3D globe can&apos;t be shown</AlertTitle>
        <AlertDescription>
          <p>{reason}</p>
          <p>Search, pass predictions and satellite details still work.</p>
          <Button size="sm" variant="secondary" className="mt-2" onClick={() => window.location.reload()}>
            <RotateCw /> Reload
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  );
}

/** Keeps a rendering failure in the 3D scene from taking the panels down with it. */
export class SceneBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('3D scene crashed', error);
  }

  render() {
    if (this.state.error) {
      return <SceneUnavailable reason={`The graphics renderer stopped with an error: ${this.state.error.message}`} />;
    }
    return this.props.children;
  }
}

/**
 * Shows `fallback` in place of a part of the scene that failed (a texture or
 * model that would not load), logging why, so one missing file costs only
 * its own detail and not the whole globe.
 */
export class FallbackBoundary extends Component<{ fallback: ReactNode; what: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn(`${this.props.what} could not be loaded; showing a simpler version.`, error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
