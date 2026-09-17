import {
  CAMERA_PERMISSION_REQUIRED_MESSAGE,
  CAMERA_UNAVAILABLE_MESSAGE,
  getBarcodeCameraPermissionError,
} from '../barcodeScannerPermission';

describe('getBarcodeCameraPermissionError', () => {
  it('does not request permission again when camera access is already granted', async () => {
    const requestPermission = jest.fn();

    await expect(
      getBarcodeCameraPermissionError({ granted: true }, requestPermission)
    ).resolves.toBeNull();
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it('returns a manual-entry fallback message when camera access is denied', async () => {
    const requestPermission = jest.fn().mockResolvedValue({ granted: false });

    await expect(getBarcodeCameraPermissionError(null, requestPermission)).resolves.toBe(
      CAMERA_PERMISSION_REQUIRED_MESSAGE
    );
  });

  it('returns a manual-entry fallback message when the permission request fails', async () => {
    const requestPermission = jest.fn().mockRejectedValue(new Error('camera unavailable'));

    await expect(getBarcodeCameraPermissionError(null, requestPermission)).resolves.toBe(
      CAMERA_UNAVAILABLE_MESSAGE
    );
  });
});
