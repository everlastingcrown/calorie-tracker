import { Dimensions, StyleSheet } from 'react-native';

import {
  ModalKeyboardView,
  getAndroidModalKeyboardHeight,
  getModalKeyboardBehavior,
  modalKeyboardBackdropStyle,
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
    const modal = ModalKeyboardView({ children: null });

    expect(StyleSheet.flatten(modal.props.style)).toMatchObject({
      height: '100%',
      justifyContent: 'flex-end',
      width: '100%',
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
