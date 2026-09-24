import { useCallback, useEffect, useRef, useState } from 'react';
import { Dimensions, Platform, type GestureResponderEvent, type View } from 'react-native';

import {
  getAddRadialActionFromFabPagePoint,
  getAddRadialActionFromPoint,
  getAddRadialReleaseAction,
  type AddRadialAction,
} from '@/utils/addRadialMenu';

import { getGesturePagePoint, getWebAddRadialActionFromPoint } from './diaryScreenHelpers';

type UseAddFoodMenuOptions = {
  addFoodTooltipDismissed: boolean;
  addFoodTooltipHydrated: boolean;
  dismissAddFoodTooltip: () => void | Promise<void>;
  openBarcodeScanner: () => void | Promise<void>;
  openEatAgainModal: () => void;
  openExerciseModal: () => void;
  openFoodSearchModal: () => void;
  openQuickAddModal: () => void;
  openTemplatesModal: () => void;
};

/** Owns the FAB long-press gesture, radial selection, and first-use tooltip state. */
export function useAddFoodMenu({
  addFoodTooltipDismissed,
  addFoodTooltipHydrated,
  dismissAddFoodTooltip,
  openBarcodeScanner,
  openEatAgainModal,
  openExerciseModal,
  openFoodSearchModal,
  openQuickAddModal,
  openTemplatesModal,
}: UseAddFoodMenuOptions) {
  const addButtonRef = useRef<View>(null);
  const addButtonPageFrameRef = useRef<{
    pageX: number;
    pageY: number;
    width: number;
    height: number;
  } | null>(null);
  const addRadialMenuOpenRef = useRef(false);
  const addRadialActiveActionRef = useRef<AddRadialAction | null>(null);
  const suppressNextAddButtonPressRef = useRef(false);
  const webAddRadialLongPressTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showAddRadialMenu, setShowAddRadialMenu] = useState(false);
  const [addRadialActiveAction, setAddRadialActiveAction] = useState<AddRadialAction | null>(null);
  const [addFoodTooltipHidden, setAddFoodTooltipHidden] = useState(false);
  const [addButtonPressed, setAddButtonPressed] = useState(false);
  const showAddFoodTooltip =
    addFoodTooltipHydrated && !addFoodTooltipDismissed && !addFoodTooltipHidden;

  useEffect(
    () => () => {
      if (webAddRadialLongPressTimeoutRef.current) {
        clearTimeout(webAddRadialLongPressTimeoutRef.current);
      }
    },
    []
  );

  const measureAddButtonPageFrame = useCallback((onMeasured?: () => void) => {
    addButtonRef.current?.measure((_x, _y, width, height, pageX, pageY) => {
      addButtonPageFrameRef.current = { pageX, pageY, width, height };
      onMeasured?.();
    });
  }, []);

  const updateAddRadialHover = useCallback((event: GestureResponderEvent) => {
    const point = getGesturePagePoint(event);
    const frame = addButtonPageFrameRef.current;
    const nextAction =
      point && frame
        ? getAddRadialActionFromFabPagePoint({
            ...point,
            fabPageX: frame.pageX,
            fabPageY: frame.pageY,
            fabWidth: frame.width,
            fabHeight: frame.height,
          })
        : null;

    addRadialActiveActionRef.current = nextAction;
    setAddRadialActiveAction(nextAction);
    return nextAction;
  }, []);

  const updateAddRadialHoverAtPoint = useCallback((pageX: number, pageY: number) => {
    const windowSize = Dimensions.get('window');
    const nextAction = getAddRadialActionFromPoint({ pageX, pageY, ...windowSize });
    addRadialActiveActionRef.current = nextAction;
    setAddRadialActiveAction(nextAction);
    return nextAction;
  }, []);

  const closeAddRadialMenu = useCallback(() => {
    addRadialMenuOpenRef.current = false;
    addRadialActiveActionRef.current = null;
    setShowAddRadialMenu(false);
    setAddRadialActiveAction(null);
  }, []);

  const openAddRadialMenuAtPoint = useCallback(
    (pageX: number, pageY: number) => {
      setAddFoodTooltipHidden(true);
      if (addFoodTooltipHydrated && !addFoodTooltipDismissed) void dismissAddFoodTooltip();
      suppressNextAddButtonPressRef.current = true;
      addRadialMenuOpenRef.current = true;
      setShowAddRadialMenu(true);
      updateAddRadialHoverAtPoint(pageX, pageY);
    },
    [
      addFoodTooltipDismissed,
      addFoodTooltipHydrated,
      dismissAddFoodTooltip,
      updateAddRadialHoverAtPoint,
    ]
  );

  const performAddRadialAction = useCallback(
    (action: AddRadialAction | null) => {
      closeAddRadialMenu();
      setTimeout(() => {
        suppressNextAddButtonPressRef.current = false;
      }, 0);

      if (action === 'quick_add') openQuickAddModal();
      else if (action === 'quick_add_meal') openEatAgainModal();
      else if (action === 'templates') openTemplatesModal();
      else if (action === 'scan') void openBarcodeScanner();
      else if (action === 'exercise') openExerciseModal();
    },
    [
      closeAddRadialMenu,
      openBarcodeScanner,
      openEatAgainModal,
      openExerciseModal,
      openQuickAddModal,
      openTemplatesModal,
    ]
  );

  const handleAddButtonLongPress = useCallback(
    (event: GestureResponderEvent) => {
      setAddFoodTooltipHidden(true);
      if (addFoodTooltipHydrated && !addFoodTooltipDismissed) void dismissAddFoodTooltip();
      if (Platform.OS === 'web' && addRadialMenuOpenRef.current) return;

      if (Platform.OS !== 'web') {
        suppressNextAddButtonPressRef.current = true;
        addRadialMenuOpenRef.current = true;
        setShowAddRadialMenu(true);
        const point = getGesturePagePoint(event);
        if (point && addButtonPageFrameRef.current) updateAddRadialHover(event);
        else if (point) {
          measureAddButtonPageFrame(() => {
            const frame = addButtonPageFrameRef.current;
            if (!frame || !addRadialMenuOpenRef.current) return;
            const nextAction = getAddRadialActionFromFabPagePoint({
              ...point,
              fabPageX: frame.pageX,
              fabPageY: frame.pageY,
              fabWidth: frame.width,
              fabHeight: frame.height,
            });
            addRadialActiveActionRef.current = nextAction;
            setAddRadialActiveAction(nextAction);
          });
        }
        return;
      }

      const point = getGesturePagePoint(event);
      if (point) openAddRadialMenuAtPoint(point.pageX, point.pageY);
      else {
        suppressNextAddButtonPressRef.current = true;
        addRadialMenuOpenRef.current = true;
        setShowAddRadialMenu(true);
        updateAddRadialHover(event);
      }

      if (typeof document !== 'undefined') {
        const handleMouseMove = (mouseEvent: MouseEvent) => {
          const elementAction = getWebAddRadialActionFromPoint(
            mouseEvent.clientX,
            mouseEvent.clientY
          );
          if (elementAction) {
            addRadialActiveActionRef.current = elementAction;
            setAddRadialActiveAction(elementAction);
          } else updateAddRadialHoverAtPoint(mouseEvent.clientX, mouseEvent.clientY);
        };
        const handleMouseUp = (mouseEvent: MouseEvent) => {
          document.removeEventListener('mousemove', handleMouseMove);
          const releaseAction =
            getWebAddRadialActionFromPoint(mouseEvent.clientX, mouseEvent.clientY) ??
            updateAddRadialHoverAtPoint(mouseEvent.clientX, mouseEvent.clientY);
          performAddRadialAction(releaseAction);
        };
        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp, { once: true });
      }
    },
    [
      addFoodTooltipDismissed,
      addFoodTooltipHydrated,
      dismissAddFoodTooltip,
      measureAddButtonPageFrame,
      openAddRadialMenuAtPoint,
      performAddRadialAction,
      updateAddRadialHover,
      updateAddRadialHoverAtPoint,
    ]
  );

  const handleAddButtonWebMouseDown = useCallback(
    (event: { nativeEvent?: MouseEvent }) => {
      if (Platform.OS !== 'web' || typeof document === 'undefined') return;
      const mouseEvent = event.nativeEvent;
      if (!mouseEvent || mouseEvent.button !== 0) return;
      let didOpenMenu = false;
      const clearLongPressTimeout = () => {
        if (webAddRadialLongPressTimeoutRef.current) {
          clearTimeout(webAddRadialLongPressTimeoutRef.current);
          webAddRadialLongPressTimeoutRef.current = null;
        }
      };
      const cleanup = () => {
        clearLongPressTimeout();
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
      const updateHoverFromMouse = (nextMouseEvent: MouseEvent) => {
        const elementAction = getWebAddRadialActionFromPoint(
          nextMouseEvent.clientX,
          nextMouseEvent.clientY
        );
        if (elementAction) {
          addRadialActiveActionRef.current = elementAction;
          setAddRadialActiveAction(elementAction);
        } else updateAddRadialHoverAtPoint(nextMouseEvent.clientX, nextMouseEvent.clientY);
      };
      function handleMouseMove(nextMouseEvent: MouseEvent) {
        if (didOpenMenu) updateHoverFromMouse(nextMouseEvent);
      }
      function handleMouseUp(nextMouseEvent: MouseEvent) {
        cleanup();
        if (!didOpenMenu) return;
        const releaseAction =
          getWebAddRadialActionFromPoint(nextMouseEvent.clientX, nextMouseEvent.clientY) ??
          updateAddRadialHoverAtPoint(nextMouseEvent.clientX, nextMouseEvent.clientY);
        performAddRadialAction(releaseAction);
      }
      clearLongPressTimeout();
      webAddRadialLongPressTimeoutRef.current = setTimeout(() => {
        if (addRadialMenuOpenRef.current) return;
        didOpenMenu = true;
        openAddRadialMenuAtPoint(mouseEvent.clientX, mouseEvent.clientY);
      }, 350);
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    },
    [openAddRadialMenuAtPoint, performAddRadialAction, updateAddRadialHoverAtPoint]
  );

  const handleAddButtonPressMove = useCallback(
    (event: GestureResponderEvent) => {
      if (addRadialMenuOpenRef.current) updateAddRadialHover(event);
    },
    [updateAddRadialHover]
  );

  const handleAddButtonPressOut = useCallback(() => {
    setAddButtonPressed(false);
    if (Platform.OS === 'web' || !addRadialMenuOpenRef.current) return;
    performAddRadialAction(getAddRadialReleaseAction(addRadialActiveActionRef.current));
  }, [performAddRadialAction]);

  const handleAddRadialOptionPress = useCallback(
    (action: AddRadialAction) => performAddRadialAction(action),
    [performAddRadialAction]
  );

  const handleAddButtonPress = useCallback(() => {
    if (suppressNextAddButtonPressRef.current) {
      suppressNextAddButtonPressRef.current = false;
      return;
    }
    setAddFoodTooltipHidden(true);
    if (addFoodTooltipHydrated && !addFoodTooltipDismissed) void dismissAddFoodTooltip();
    openFoodSearchModal();
  }, [addFoodTooltipDismissed, addFoodTooltipHydrated, dismissAddFoodTooltip, openFoodSearchModal]);

  const handleAddButtonPressIn = useCallback(() => {
    measureAddButtonPageFrame();
    setAddButtonPressed(true);
  }, [measureAddButtonPageFrame]);

  const handleDismissAddFoodTooltip = useCallback(() => {
    setAddFoodTooltipHidden(true);
    void dismissAddFoodTooltip();
  }, [dismissAddFoodTooltip]);

  const setTutorialRadialAction = useCallback((action: AddRadialAction | null) => {
    addRadialMenuOpenRef.current = action !== null;
    addRadialActiveActionRef.current = action;
    setAddFoodTooltipHidden(true);
    setShowAddRadialMenu(action !== null);
    setAddRadialActiveAction(action);
  }, []);

  return {
    addButtonRef,
    addButtonPressed,
    addRadialActiveAction,
    handleAddButtonLongPress,
    handleAddButtonPress,
    handleAddButtonPressIn,
    handleAddButtonPressMove,
    handleAddButtonPressOut,
    handleAddButtonWebMouseDown,
    handleAddRadialOptionPress,
    handleDismissAddFoodTooltip,
    measureAddButtonPageFrame,
    showAddFoodTooltip,
    showAddRadialMenu,
    setTutorialRadialAction,
  };
}
