import { useEffect, useRef } from 'react';

/** Defer modal presentation until the diary route has committed. */
export function useWidgetDiaryAction(
  action: string | undefined,
  openAction: (action: string) => void,
  clearAction: () => void
) {
  const handledAction = useRef<string | null>(null);

  useEffect(() => {
    if (!action) {
      handledAction.current = null;
      return;
    }
    if (handledAction.current === action) return;

    const timer = setTimeout(() => {
      // A render can cancel the timer before it runs. Only consume the action
      // after execution so a replacement effect can still open the requested flow.
      handledAction.current = action;
      openAction(action);
      clearAction();
    }, 0);

    return () => clearTimeout(timer);
  }, [action, clearAction, openAction]);
}
