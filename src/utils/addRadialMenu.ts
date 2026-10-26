export type AddRadialAction = 'quick_add' | 'quick_add_meal' | 'templates' | 'scan' | 'exercise';

export const ADD_RADIAL_QUICK_ADD_ICON_NAME = 'flash-outline' as const;
export const ADD_RADIAL_QUICK_ADD_MEAL_ICON_NAME = 'sync-outline' as const;

export const ADD_RADIAL_FAB_SIZE = 56;
export const ADD_RADIAL_FAB_EDGE_OFFSET = 24;
export const ADD_RADIAL_MENU_RADIUS = 144;
export const ADD_RADIAL_OPTION_RADIUS = 36;
export const ADD_RADIAL_PRESS_RETENTION_OFFSET = ADD_RADIAL_MENU_RADIUS + ADD_RADIAL_OPTION_RADIUS;

const ADD_RADIAL_OPTION_ANGLES: Record<AddRadialAction, number> = {
  quick_add: -90,
  quick_add_meal: -112.5,
  templates: -135,
  scan: -157.5,
  exercise: 180,
};

function getOptionPosition(angleDegrees: number) {
  const angleRadians = (angleDegrees * Math.PI) / 180;
  const offsetX = Math.cos(angleRadians) * ADD_RADIAL_MENU_RADIUS;
  const offsetY = Math.sin(angleRadians) * ADD_RADIAL_MENU_RADIUS;

  return {
    right: ADD_RADIAL_FAB_EDGE_OFFSET - offsetX,
    bottom: ADD_RADIAL_FAB_EDGE_OFFSET - offsetY,
  };
}

export const ADD_RADIAL_OPTIONS: Record<AddRadialAction, { right: number; bottom: number }> = {
  quick_add: getOptionPosition(ADD_RADIAL_OPTION_ANGLES.quick_add),
  quick_add_meal: getOptionPosition(ADD_RADIAL_OPTION_ANGLES.quick_add_meal),
  templates: getOptionPosition(ADD_RADIAL_OPTION_ANGLES.templates),
  scan: getOptionPosition(ADD_RADIAL_OPTION_ANGLES.scan),
  exercise: getOptionPosition(ADD_RADIAL_OPTION_ANGLES.exercise),
};

type AddRadialPoint = {
  pageX: number;
  pageY: number;
  width: number;
  height: number;
};

type AddRadialFabPagePoint = {
  pageX: number;
  pageY: number;
  fabPageX: number;
  fabPageY: number;
  fabWidth: number;
  fabHeight: number;
};

function getNearestAddRadialAction(pointX: number, pointY: number): AddRadialAction | null {
  let nearestAction: AddRadialAction | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (const [action, position] of Object.entries(ADD_RADIAL_OPTIONS) as [
    AddRadialAction,
    (typeof ADD_RADIAL_OPTIONS)[AddRadialAction],
  ][]) {
    const centerX = ADD_RADIAL_FAB_EDGE_OFFSET - position.right;
    const centerY = ADD_RADIAL_FAB_EDGE_OFFSET - position.bottom;
    const distance = Math.hypot(pointX - centerX, pointY - centerY);

    if (distance <= ADD_RADIAL_OPTION_RADIUS && distance < nearestDistance) {
      nearestAction = action;
      nearestDistance = distance;
    }
  }

  return nearestAction;
}

export function getAddRadialActionFromFabPagePoint({
  pageX,
  pageY,
  fabPageX,
  fabPageY,
  fabWidth,
  fabHeight,
}: AddRadialFabPagePoint): AddRadialAction | null {
  return getNearestAddRadialAction(
    pageX - fabPageX - fabWidth / 2,
    pageY - fabPageY - fabHeight / 2
  );
}

export function getAddRadialReleaseAction(
  activeAction: AddRadialAction | null
): AddRadialAction | null {
  // Android Pressable release events can report coordinates at the original press target.
  // onPressMove keeps this action current, so the visible highlight is the release contract.
  return activeAction;
}

export function getAddRadialActionFromPoint({
  pageX,
  pageY,
  width,
  height,
}: AddRadialPoint): AddRadialAction | null {
  const fabCenterX = width - ADD_RADIAL_FAB_EDGE_OFFSET - ADD_RADIAL_FAB_SIZE / 2;
  const fabCenterY = height - ADD_RADIAL_FAB_EDGE_OFFSET - ADD_RADIAL_FAB_SIZE / 2;

  return getNearestAddRadialAction(pageX - fabCenterX, pageY - fabCenterY);
}
