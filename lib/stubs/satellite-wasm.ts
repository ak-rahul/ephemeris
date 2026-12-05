/**
 * Stand-in for satellite.js's optional WebAssembly runtimes, which this app
 * does not use. Their Emscripten glue spawns workers from its own URL, which
 * sends the bundler round in circles; aliasing them here keeps them out.
 */
export default function unavailable(): never {
  throw new Error('satellite.js WebAssembly runtimes are not bundled in Ephemeris');
}
