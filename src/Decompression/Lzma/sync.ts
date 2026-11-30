/**
 * Synchronous LZMA compression/decompression API
 *
 * These functions block until the operation completes.
 * For large data, consider using the async API instead.
 */

import {
  decompress as decompressCore,
} from './lzma_main.js'

/**
 * Decompress LZMA-compressed data synchronously
 *
 * @param input - Compressed data (Uint8Array or ArrayBuffer)
 * @returns Decompressed data as string (if valid UTF-8) or Uint8Array (if binary)
 *
 * @example
 * ```ts
 * import { decompressSync } from 'lzma-web/sync'
 * const decompressed = decompressSync(compressedData)
 * ```
 */
export function decompressSync(
  input: Uint8Array | ArrayBuffer,
): string | Uint8Array {
  // Call without callbacks to get synchronous behavior
  const result = decompressCore(input)
  if (result === undefined || result === null) {
    throw new Error('Decompression failed: no result returned')
  }
  return result
}