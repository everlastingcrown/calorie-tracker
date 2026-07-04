export type AddRadialAction = 'quick_add' | 'quick_add_meal' | 'exercise';

export const ADD_RADIAL_FAB_SIZE = 56;
export const ADD_RADIAL_OPTION_RADIUS = 42;
export const ADD_RADIAL_OPTIONS: Record<AddRadialAction, { right: number; bottom: number }> = {
  quick_add: { right: 24, bottom: 104 },
  quick_add_meal: { right: 92, bottom: 138 },
  exercise: { right: 122, bottom: 56 },
};

type AddRadialPoint = {
  pageX: number;
  pageY: number;
  width: number;
  height: number;
};

export function getAddRadialActionFromPoint({
  pageX,
  pageY,
  width,
  height,
}: AddRadialPoint): AddRadialAction | null {
  for (const [action, position] of Object.entries(ADD_RADIAL_OPTIONS) as [
    AddRadialAction,
    (typeof ADD_RADIAL_OPTIONS)[AddRadialAction],
  ][]) {
    const centerX = width - position.right - ADD_RADIAL_FAB_SIZE / 2;
    const centerY = height - position.bottom - ADD_RADIAL_FAB_SIZE / 2;
    const distance = Math.hypot(pageX - centerX, pageY - centerY);

    if (distance <= ADD_RADIAL_OPTION_RADIUS) {
      return action;
    }
  }

  return null;
}
