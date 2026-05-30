import { getModalKeyboardBehavior } from '../ModalKeyboardView';

describe('getModalKeyboardBehavior', () => {
  it('uses height behavior on Android modals to lift fields without padding jitter', () => {
    expect(getModalKeyboardBehavior('android')).toBe('height');
  });

  it('keeps padding behavior on iOS modals', () => {
    expect(getModalKeyboardBehavior('ios')).toBe('padding');
  });

  it('preserves height behavior on web modals', () => {
    expect(getModalKeyboardBehavior('web')).toBe('height');
  });
});
