import { useCallback, useRef } from 'react';

type BarcodeScannerModalTransitionOptions = {
  platform: string;
  dismissLibrary: () => void;
  dismissScanner: () => void;
  presentLibrary: () => void;
  presentScanner: () => void;
};

export type BarcodeScannerModalTransitionAction =
  | 'close_scanner'
  | 'leave_scanner'
  | 'library_dismissed'
  | 'open_from_diary'
  | 'open_from_library'
  | 'scanner_dismissed'
  | 'show_result';

export type BarcodeScannerModalTransitionEffect =
  | 'dismiss_library'
  | 'dismiss_scanner'
  | 'present_library'
  | 'present_scanner';

export type BarcodeScannerModalTransitionState = {
  libraryAfterScannerDismiss: boolean;
  returnToLibrary: boolean;
  scannerAfterLibraryDismiss: boolean;
};

export const initialBarcodeScannerModalTransitionState: BarcodeScannerModalTransitionState = {
  libraryAfterScannerDismiss: false,
  returnToLibrary: false,
  scannerAfterLibraryDismiss: false,
};

export function reduceBarcodeScannerModalTransition(
  state: BarcodeScannerModalTransitionState,
  action: BarcodeScannerModalTransitionAction,
  platform: string
): {
  effects: BarcodeScannerModalTransitionEffect[];
  state: BarcodeScannerModalTransitionState;
} {
  const isIos = platform === 'ios';

  switch (action) {
    case 'open_from_diary':
      return {
        effects: ['present_scanner'],
        state: { ...state, returnToLibrary: false },
      };
    case 'open_from_library':
      return {
        effects: isIos ? ['dismiss_library'] : ['dismiss_library', 'present_scanner'],
        state: {
          ...state,
          returnToLibrary: true,
          scannerAfterLibraryDismiss: isIos,
        },
      };
    case 'library_dismissed':
      if (!state.scannerAfterLibraryDismiss) return { effects: [], state };
      return {
        effects: ['present_scanner'],
        state: { ...state, scannerAfterLibraryDismiss: false },
      };
    case 'close_scanner': {
      const shouldReturnToLibrary = state.returnToLibrary;
      return {
        effects:
          shouldReturnToLibrary && !isIos
            ? ['dismiss_scanner', 'present_library']
            : ['dismiss_scanner'],
        state: {
          ...state,
          libraryAfterScannerDismiss: shouldReturnToLibrary && isIos,
          returnToLibrary: false,
        },
      };
    }
    case 'leave_scanner':
      return {
        effects: ['dismiss_scanner'],
        state: initialBarcodeScannerModalTransitionState,
      };
    case 'show_result':
      return {
        effects: isIos ? ['dismiss_scanner'] : ['dismiss_scanner', 'present_library'],
        state: {
          ...state,
          libraryAfterScannerDismiss: isIos,
          returnToLibrary: false,
        },
      };
    case 'scanner_dismissed':
      if (!state.libraryAfterScannerDismiss) return { effects: [], state };
      return {
        effects: ['present_library'],
        state: { ...state, libraryAfterScannerDismiss: false },
      };
  }
}

/**
 * Serializes native modal transitions on iOS. Presenting one React Native Modal while
 * another is still dismissing can leave the underlying screen covered by a stale
 * RCTFabricModalHostViewController.
 */
export function useBarcodeScannerModalTransition({
  platform,
  dismissLibrary,
  dismissScanner,
  presentLibrary,
  presentScanner,
}: BarcodeScannerModalTransitionOptions) {
  const state = useRef(initialBarcodeScannerModalTransitionState);

  const dispatch = useCallback(
    (action: BarcodeScannerModalTransitionAction) => {
      const transition = reduceBarcodeScannerModalTransition(state.current, action, platform);
      state.current = transition.state;

      for (const effect of transition.effects) {
        if (effect === 'dismiss_library') dismissLibrary();
        if (effect === 'dismiss_scanner') dismissScanner();
        if (effect === 'present_library') presentLibrary();
        if (effect === 'present_scanner') presentScanner();
      }
    },
    [dismissLibrary, dismissScanner, platform, presentLibrary, presentScanner]
  );

  return {
    closeScanner: () => dispatch('close_scanner'),
    handleLibraryDismissed: () => dispatch('library_dismissed'),
    leaveScanner: () => dispatch('leave_scanner'),
    handleScannerDismissed: () => dispatch('scanner_dismissed'),
    openScannerFromDiary: () => dispatch('open_from_diary'),
    openScannerFromLibrary: () => dispatch('open_from_library'),
    showScannerResultInLibrary: () => dispatch('show_result'),
  };
}
