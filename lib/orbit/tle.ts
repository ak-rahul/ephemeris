/**
 * TLE checksum digit for the first 68 characters of a line: the sum of all
 * digits plus one per minus sign, modulo 10.
 */
export function tleChecksum(line: string): number {
  let sum = 0;
  for (let i = 0; i < 68 && i < line.length; i++) {
    const c = line[i];
    if (c >= '0' && c <= '9') sum += c.charCodeAt(0) - 48;
    else if (c === '-') sum += 1;
  }
  return sum % 10;
}

/** Whether a 69-character TLE line ends in the right checksum digit. */
export function tleChecksumValid(line: string): boolean {
  return line.length === 69 && tleChecksum(line) === Number(line[68]);
}
