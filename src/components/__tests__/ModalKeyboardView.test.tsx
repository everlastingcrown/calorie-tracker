import { getModalKeyboardBehavior } from '../ModalKeyboardView';

describe('getModalKeyboardBehavior', () => {
  it('shrinks Android modal content so the software keyboard does not cover inputs', () => {
    expect(getModalKeyboardBehavior('android')).toBe('height');
  });

  it('keeps padding behavior on iOS modals', () => {
    expect(getModalKeyboardBehavior('ios')).toBe('padding');
  });

  it('does not apply native keyboard avoidance on web modals', () => {
    expect(getModalKeyboardBehavior('web')).toBeUndefined();
  });
});
