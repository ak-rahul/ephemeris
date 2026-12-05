import { describe, expect, it } from 'vitest';
import { cn } from './utils';

describe('cn', () => {
  it('treats the custom type scale as font sizes, not colours', () => {
    expect(cn('text-sm text-foreground/60', 'text-display-s')).toBe('text-foreground/60 text-display-s');
    expect(cn('text-ink-3 text-section', 'text-ink')).toBe('text-section text-ink');
  });
});
