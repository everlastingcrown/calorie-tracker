import { Gunzip, strFromU8 } from 'fflate';

const INPUT_CHUNK_BYTES = 64 * 1024;

export type FoodSeedCompression = 'gzip' | 'none';

function concatenate(chunks: Uint8Array[], byteLength: number): Uint8Array {
  const result = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

export function decodeBase64Bytes(value: string): Uint8Array {
  try {
    const binary = globalThis.atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    throw new Error('Compressed food seed is invalid.');
  }
}

export function decompressFoodSeed(
  compressed: Uint8Array,
  compression: FoodSeedCompression,
  maxOutputBytes: number
): Uint8Array {
  if (compression === 'none') {
    if (compressed.byteLength > maxOutputBytes) {
      throw new Error('Decompressed food seed exceeds the configured storage limit.');
    }
    return compressed;
  }

  const chunks: Uint8Array[] = [];
  let outputBytes = 0;
  let failure: Error | null = null;
  const gunzip = new Gunzip((chunk) => {
    if (failure) return;
    outputBytes += chunk.byteLength;
    if (outputBytes > maxOutputBytes) {
      failure = new Error('Decompressed food seed exceeds the configured storage limit.');
      return;
    }
    chunks.push(chunk);
  });

  try {
    if (compressed.byteLength === 0) gunzip.push(compressed, true);
    for (let offset = 0; offset < compressed.byteLength && !failure; offset += INPUT_CHUNK_BYTES) {
      const end = Math.min(offset + INPUT_CHUNK_BYTES, compressed.byteLength);
      gunzip.push(compressed.subarray(offset, end), end === compressed.byteLength);
    }
  } catch {
    throw new Error('Compressed food seed is invalid.');
  }

  if (failure) throw failure;
  return concatenate(chunks, outputBytes);
}

export function decompressFoodSeedText(
  compressed: Uint8Array,
  compression: FoodSeedCompression,
  maxOutputBytes: number
): string {
  try {
    return strFromU8(decompressFoodSeed(compressed, compression, maxOutputBytes));
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('Compressed food seed is invalid.');
  }
}
