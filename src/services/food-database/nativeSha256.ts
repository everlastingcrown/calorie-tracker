import { CryptoDigestAlgorithm, digest } from 'expo-crypto';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function matchesSha256(bytes: Uint8Array, expectedSha256: string): Promise<boolean> {
  const input = new Uint8Array(bytes.buffer as ArrayBuffer, bytes.byteOffset, bytes.byteLength);
  const actual = new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, input));
  return bytesToHex(actual) === expectedSha256.toLowerCase();
}
