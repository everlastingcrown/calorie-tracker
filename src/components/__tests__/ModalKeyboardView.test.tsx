import { getModalKeyboardBehavior } from '../ModalKeyboardView';

describe('getModalKeyboardBehavior', () => {
  it('does not use height behavior on Android modals', () => {
    expect(getModalKeyboardBehavior('android')).toBeUndefined();
  });

  it('keeps padding behavior on iOS modals', () => {
    expect(getModalKeyboardBehavior('ios')).toBe('padding');
  });

  it('preserves height behavior on web modals', () => {
    expect(getModalKeyboardBehavior('web')).toBe('height');
  });
});
