import { CryptoDigestAlgorithm, digest } from 'expo-crypto';
import { matchesSha256 } from '../nativeSha256';

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digest: jest.fn(),
}));

const mockedDigest = jest.mocked(digest);

describe('matchesSha256', () => {
  beforeEach(() => {
    mockedDigest.mockReset();
  });

  it('uses the native SHA-256 byte digest without copying the input view', async () => {
    const backing = Uint8Array.from([99, 1, 2, 3, 88]);
    const input = backing.subarray(1, 4);
    const nativeDigest = Uint8Array.from({ length: 32 }, (_, index) => index);
    mockedDigest.mockResolvedValue(nativeDigest.buffer);

    await expect(
      matchesSha256(input, '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f')
    ).resolves.toBe(true);

    expect(mockedDigest).toHaveBeenCalledTimes(1);
    const [algorithm, bytes] = mockedDigest.mock.calls[0];
    expect(algorithm).toBe(CryptoDigestAlgorithm.SHA256);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect((bytes as Uint8Array).buffer).toBe(input.buffer);
    expect((bytes as Uint8Array).byteOffset).toBe(input.byteOffset);
    expect((bytes as Uint8Array).byteLength).toBe(input.byteLength);
  });

  it('returns false for a mismatched digest and compares manifest hex case-insensitively', async () => {
    mockedDigest.mockResolvedValue(Uint8Array.from({ length: 32 }, () => 0xab).buffer);

    await expect(matchesSha256(Uint8Array.of(1), 'AB'.repeat(32))).resolves.toBe(true);
    await expect(matchesSha256(Uint8Array.of(1), '00'.repeat(32))).resolves.toBe(false);
  });
});
