import { setConsoleFunction } from 'three';

/**
 * three.js warnings that say nothing about this app. @react-three/fiber 9
 * (the latest) still creates a THREE.Clock for its render loop, which three
 * r183 deprecated in favour of THREE.Timer; the warning goes away with
 * fiber 10, which uses Timer.
 */
const UPSTREAM_NOISE = ['THREE.Clock: This module has been deprecated'];

type Level = 'log' | 'warn' | 'error';

/** Route three's console output, dropping only the known upstream notices above. */
export function filterThreeConsole() {
  setConsoleFunction((level: Level, message: string, ...params: unknown[]) => {
    if (level === 'warn' && UPSTREAM_NOISE.some((n) => message.startsWith(n))) return;
    // three passes a stack trace object first when it has one; it renders it as an Error.
    const first = params[0] as { isStackTrace?: boolean; getError?: (m: string) => Error } | undefined;
    if (first?.isStackTrace && first.getError) console[level](first.getError(message));
    else console[level](message, ...params);
  });
}

filterThreeConsole();
