// A quick check whether a file is FIT, without loading the (large) FIT decoder.

/** True when the bytes look like a FIT file (".FIT" at bytes 8–11 of the header). */
export function looksLikeFit(bytes: Uint8Array): boolean {
  return bytes.length >= 12 && bytes[8] === 0x2e && bytes[9] === 0x46 && bytes[10] === 0x49 && bytes[11] === 0x54;
}
