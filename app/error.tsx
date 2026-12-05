'use client';

import { RotateCw, TriangleAlert } from 'lucide-react';
import { useEffect } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex h-dvh items-center justify-center p-6">
      <Alert variant="destructive" className="max-w-md">
        <TriangleAlert />
        <AlertTitle>Something went wrong</AlertTitle>
        <AlertDescription>
          <p>Ephemeris hit an unexpected error{error.digest ? ` (${error.digest})` : ''}.</p>
          <Button size="sm" variant="secondary" className="mt-2" onClick={reset}>
            <RotateCw /> Try again
          </Button>
        </AlertDescription>
      </Alert>
    </main>
  );
}
