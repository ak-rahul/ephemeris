import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// public/sw.js is a plain script for the browser; run it against a stand-in
// `self` and take out the function under test.
const source = readFileSync(join(process.cwd(), 'public/sw.js'), 'utf8');
const { forWorker } = new Function('self', `${source}\nreturn { forWorker };`)({
  addEventListener() {},
  location: { origin: 'http://localhost' },
}) as {
  forWorker: (request: { destination: string }, response: Response) => Promise<Response>;
};

/** A response as fetch or the cache gives it: carrying the address it came from. */
function addressed(body: string, url: string): Response {
  const response = new Response(body, { status: 200, headers: { 'content-type': 'text/javascript' } });
  Object.defineProperty(response, 'url', { value: url });
  return response;
}

describe('service worker: forWorker', () => {
  it('answers a worker script with a copy that has no address', async () => {
    // Turbopack starts every worker from one bootstrap and reads its code from the hash of its own address.
    // A response carrying the first worker's address would start the second as the first.
    const kept = addressed('bootstrap()', 'http://localhost/_next/static/chunks/turbopack-worker.js#params=a');
    const answer = await forWorker({ destination: 'worker' }, kept);
    expect(answer).not.toBe(kept);
    expect(answer.url).toBe('');
    expect(answer.status).toBe(200);
    expect(answer.headers.get('content-type')).toBe('text/javascript');
    expect(await answer.text()).toBe('bootstrap()');
  });

  it('does the same for shared workers', async () => {
    const answer = await forWorker({ destination: 'sharedworker' }, addressed('x', 'http://localhost/w.js'));
    expect(answer.url).toBe('');
  });

  it('passes every other response through untouched', async () => {
    for (const destination of ['script', 'style', 'image', '']) {
      const response = addressed('x', 'http://localhost/a.js');
      expect(await forWorker({ destination }, response)).toBe(response);
    }
  });
});
