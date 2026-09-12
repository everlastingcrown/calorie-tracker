import { Dimensions, StyleSheet } from 'react-native';

import {
  getAndroidModalKeyboardHeight,
  getModalKeyboardContainerStyle,
  getModalKeyboardBehavior,
  modalKeyboardBackdropStyle,
  modalKeyboardSheetStyle,
} from '../ModalKeyboardView';

describe('getModalKeyboardBehavior', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shrinks Android modal content so the software keyboard does not cover inputs', () => {
    expect(getModalKeyboardBehavior('android')).toBe('height');
  });

  it('keeps padding behavior on iOS modals', () => {
    expect(getModalKeyboardBehavior('ios')).toBe('padding');
  });

  it('does not apply native keyboard avoidance on web modals', () => {
    expect(getModalKeyboardBehavior('web')).toBeUndefined();
  });

  it('bottom-aligns modal sheets inside the height-adjusted container', () => {
    expect(
      StyleSheet.flatten(getModalKeyboardContainerStyle({ top: 0, bottom: 0, left: 0, right: 0 }))
    ).toMatchObject({
      height: '100%',
      justifyContent: 'flex-end',
      width: '100%',
    });
  });

  it('reserves the top safe area so modal sheets do not sit under the status bar', () => {
    expect(
      StyleSheet.flatten(getModalKeyboardContainerStyle({ top: 32, bottom: 0, left: 0, right: 0 }))
    ).toMatchObject({
      paddingTop: 32,
    });
  });

  it('reserves the bottom safe area so modal actions do not sit behind the home indicator', () => {
    expect(
      StyleSheet.flatten(getModalKeyboardContainerStyle({ top: 0, bottom: 34, left: 0, right: 0 }))
    ).toMatchObject({
      paddingBottom: 34,
    });
  });

  it('bounds scrollable modal sheets to the keyboard-adjusted container', () => {
    expect(StyleSheet.flatten(modalKeyboardSheetStyle)).toMatchObject({
      maxHeight: '100%',
    });
  });

  it('keeps the modal backdrop out of flex height calculations', () => {
    expect(StyleSheet.flatten(modalKeyboardBackdropStyle)).toMatchObject({
      backgroundColor: 'rgba(0,0,0,0.3)',
      bottom: 0,
      left: 0,
      position: 'absolute',
      right: 0,
      top: 0,
    });
  });

  it('uses the keyboard top as the Android modal height', () => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({ height: 800, width: 400 } as never);

    expect(
      getAndroidModalKeyboardHeight({
        endCoordinates: {
          height: 300,
          screenY: 500,
        },
      } as never)
    ).toBe(500);
  });

  it('falls back to screen height minus keyboard height for Android keyboard events', () => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({ height: 800, width: 400 } as never);

    expect(
      getAndroidModalKeyboardHeight({
        endCoordinates: {
          height: 300,
          screenY: 0,
        },
      } as never)
    ).toBe(500);
  });
});
