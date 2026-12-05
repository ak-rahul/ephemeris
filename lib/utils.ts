import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * tailwind-merge only knows Tailwind's own scale. Without this, the type
 * scale in app/tokens.css (text-display, text-section...) reads as a text
 * colour: it would knock out a real colour and lose to a stock size like text-sm.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['md', 'display', 'display-s', 'figure', 'section', 'title', 'lead'] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
