import { getModalKeyboardBehavior } from '../ModalKeyboardView';

describe('getModalKeyboardBehavior', () => {
  it('lets Android resize the window instead of applying a second modal adjustment', () => {
    expect(getModalKeyboardBehavior('android')).toBeUndefined();
  });

  it('keeps padding behavior on iOS modals', () => {
    expect(getModalKeyboardBehavior('ios')).toBe('padding');
  });

  it('does not apply native keyboard avoidance on web modals', () => {
    expect(getModalKeyboardBehavior('web')).toBeUndefined();
  });
});
