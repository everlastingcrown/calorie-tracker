import {
  initialBarcodeScannerModalTransitionState,
  reduceBarcodeScannerModalTransition,
  type BarcodeScannerModalTransitionAction,
  type BarcodeScannerModalTransitionEffect,
} from '../useBarcodeScannerModalTransition';

function runTransitions(platform: string, actions: BarcodeScannerModalTransitionAction[]) {
  let state = initialBarcodeScannerModalTransitionState;
  const effects: BarcodeScannerModalTransitionEffect[][] = [];

  for (const action of actions) {
    const transition = reduceBarcodeScannerModalTransition(state, action, platform);
    state = transition.state;
    effects.push(transition.effects);
  }

  return effects;
}

describe('useBarcodeScannerModalTransition', () => {
  it('waits for the iOS food library modal to dismiss before presenting the scanner', () => {
    expect(runTransitions('ios', ['open_from_library', 'library_dismissed'])).toEqual([
      ['dismiss_library'],
      ['present_scanner'],
    ]);
  });

  it('waits for the iOS scanner to dismiss before returning to the food library', () => {
    expect(
      runTransitions('ios', [
        'open_from_library',
        'library_dismissed',
        'close_scanner',
        'scanner_dismissed',
      ])
    ).toEqual([['dismiss_library'], ['present_scanner'], ['dismiss_scanner'], ['present_library']]);
  });

  it('waits for scanner dismissal before presenting an iOS lookup result', () => {
    expect(runTransitions('ios', ['open_from_diary', 'show_result', 'scanner_dismissed'])).toEqual([
      ['present_scanner'],
      ['dismiss_scanner'],
      ['present_library'],
    ]);
  });

  it('keeps non-iOS modal transitions immediate', () => {
    expect(runTransitions('android', ['open_from_library', 'close_scanner'])).toEqual([
      ['dismiss_library', 'present_scanner'],
      ['dismiss_scanner', 'present_library'],
    ]);
  });

  it('leaves the scanner without reopening the food library', () => {
    expect(
      runTransitions('ios', [
        'open_from_library',
        'library_dismissed',
        'leave_scanner',
        'scanner_dismissed',
      ])
    ).toEqual([['dismiss_library'], ['present_scanner'], ['dismiss_scanner'], []]);
  });
});
