type CameraPermission = {
  granted: boolean;
};

export const CAMERA_PERMISSION_REQUIRED_MESSAGE =
  'Camera permission is needed to scan barcodes. Enter the barcode number instead.';

export const CAMERA_UNAVAILABLE_MESSAGE =
  'Camera is unavailable on this device. Enter the barcode number instead.';

export async function getBarcodeCameraPermissionError(
  currentPermission: CameraPermission | null,
  requestPermission: () => Promise<CameraPermission>
): Promise<string | null> {
  if (currentPermission?.granted) return null;

  try {
    const permission = await requestPermission();
    return permission.granted ? null : CAMERA_PERMISSION_REQUIRED_MESSAGE;
  } catch {
    return CAMERA_UNAVAILABLE_MESSAGE;
  }
}
