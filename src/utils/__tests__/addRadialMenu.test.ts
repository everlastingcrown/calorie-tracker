import { Ionicons } from '@expo/vector-icons';
import {
  ADD_RADIAL_FAB_EDGE_OFFSET,
  ADD_RADIAL_FAB_SIZE,
  ADD_RADIAL_MENU_RADIUS,
  ADD_RADIAL_OPTION_RADIUS,
  ADD_RADIAL_PRESS_RETENTION_OFFSET,
  ADD_RADIAL_OPTIONS,
  ADD_RADIAL_QUICK_ADD_ICON_NAME,
  ADD_RADIAL_QUICK_ADD_MEAL_ICON_NAME,
  getAddRadialActionFromFabPagePoint,
  getAddRadialActionFromPoint,
  getAddRadialReleaseAction,
  type AddRadialAction,
} from '@/utils/addRadialMenu';

const width = 390;
const height = 844;

function fabCenter() {
  return {
    pageX: width - ADD_RADIAL_FAB_EDGE_OFFSET - ADD_RADIAL_FAB_SIZE / 2,
    pageY: height - ADD_RADIAL_FAB_EDGE_OFFSET - ADD_RADIAL_FAB_SIZE / 2,
  };
}

function optionCenter(action: AddRadialAction) {
  const position = ADD_RADIAL_OPTIONS[action];

  return {
    width,
    height,
    pageX: width - position.right - ADD_RADIAL_FAB_SIZE / 2,
    pageY: height - position.bottom - ADD_RADIAL_FAB_SIZE / 2,
  };
}

function optionCenterFromFab(action: AddRadialAction) {
  const position = ADD_RADIAL_OPTIONS[action];

  return {
    locationX: ADD_RADIAL_FAB_SIZE / 2 + ADD_RADIAL_FAB_EDGE_OFFSET - position.right,
    locationY: ADD_RADIAL_FAB_SIZE / 2 + ADD_RADIAL_FAB_EDGE_OFFSET - position.bottom,
  };
}

function distanceBetween(
  first: { pageX: number; pageY: number },
  second: { pageX: number; pageY: number }
) {
  return Math.hypot(first.pageX - second.pageX, first.pageY - second.pageY);
}

describe('add radial menu hit testing', () => {
  it('uses a Quick Add icon included in the bundled Ionicons font', () => {
    expect(Ionicons.glyphMap[ADD_RADIAL_QUICK_ADD_ICON_NAME]).toEqual(expect.any(Number));
  });

  it('uses a Quick Add Meal icon included in the bundled Ionicons font', () => {
    expect(Ionicons.glyphMap[ADD_RADIAL_QUICK_ADD_MEAL_ICON_NAME]).toEqual(expect.any(Number));
  });

  it('places actions at equal distance from the add button', () => {
    const center = fabCenter();

    expect(distanceBetween(center, optionCenter('quick_add'))).toBeCloseTo(ADD_RADIAL_MENU_RADIUS);
    expect(distanceBetween(center, optionCenter('quick_add_meal'))).toBeCloseTo(
      ADD_RADIAL_MENU_RADIUS
    );
    expect(distanceBetween(center, optionCenter('templates'))).toBeCloseTo(ADD_RADIAL_MENU_RADIUS);
    expect(distanceBetween(center, optionCenter('scan'))).toBeCloseTo(ADD_RADIAL_MENU_RADIUS);
    expect(distanceBetween(center, optionCenter('exercise'))).toBeCloseTo(ADD_RADIAL_MENU_RADIUS);
  });

  it('spaces neighboring actions evenly around the radial arc', () => {
    expect(distanceBetween(optionCenter('quick_add'), optionCenter('quick_add_meal'))).toBeCloseTo(
      distanceBetween(optionCenter('quick_add_meal'), optionCenter('templates'))
    );
    expect(distanceBetween(optionCenter('quick_add_meal'), optionCenter('templates'))).toBeCloseTo(
      distanceBetween(optionCenter('templates'), optionCenter('scan'))
    );
    expect(distanceBetween(optionCenter('templates'), optionCenter('scan'))).toBeCloseTo(
      distanceBetween(optionCenter('scan'), optionCenter('exercise')),
      0
    );
  });

  it('selects quick add at the quick-add option center', () => {
    expect(getAddRadialActionFromPoint(optionCenter('quick_add'))).toBe('quick_add');
  });

  it('selects exercise at the exercise option center', () => {
    expect(getAddRadialActionFromPoint(optionCenter('exercise'))).toBe('exercise');
  });

  it('selects quick add meal at the quick-add meal option center', () => {
    expect(getAddRadialActionFromPoint(optionCenter('quick_add_meal'))).toBe('quick_add_meal');
  });

  it('selects scan at the scan option center', () => {
    expect(getAddRadialActionFromPoint(optionCenter('scan'))).toBe('scan');
  });

  it('selects templates at the templates option center', () => {
    expect(getAddRadialActionFromPoint(optionCenter('templates'))).toBe('templates');
  });

  it.each<AddRadialAction>(['quick_add', 'quick_add_meal', 'templates', 'scan', 'exercise'])(
    'selects %s from page coordinates measured against the add button',
    (action) => {
      const localCenter = optionCenterFromFab(action);

      expect(
        getAddRadialActionFromFabPagePoint({
          pageX: 306 + localCenter.locationX,
          pageY: 702 + localCenter.locationY,
          fabPageX: 306,
          fabPageY: 702,
          fabWidth: ADD_RADIAL_FAB_SIZE,
          fabHeight: ADD_RADIAL_FAB_SIZE,
        })
      ).toBe(action);
    }
  );

  it('clears the Android hover when the touch moves off an option', () => {
    expect(
      getAddRadialActionFromFabPagePoint({
        pageX: 306 + ADD_RADIAL_FAB_SIZE / 2,
        pageY: 702 + ADD_RADIAL_FAB_SIZE / 2,
        fabPageX: 306,
        fabPageY: 702,
        fabWidth: ADD_RADIAL_FAB_SIZE,
        fabHeight: ADD_RADIAL_FAB_SIZE,
      })
    ).toBeNull();
  });

  it('releases the currently highlighted Android action', () => {
    expect(getAddRadialReleaseAction('scan')).toBe('scan');
    expect(getAddRadialReleaseAction(null)).toBeNull();
  });

  it('selects an option at the edge of its release radius', () => {
    const point = optionCenter('quick_add');

    expect(
      getAddRadialActionFromPoint({
        ...point,
        pageX: point.pageX + ADD_RADIAL_OPTION_RADIUS,
      })
    ).toBe('quick_add');
  });

  it('selects the nearest action in the expanded release target', () => {
    const quickAddCenter = optionCenter('quick_add');
    const mealCenter = optionCenter('quick_add_meal');

    expect(
      getAddRadialActionFromPoint({
        width,
        height,
        pageX: quickAddCenter.pageX * 0.25 + mealCenter.pageX * 0.75,
        pageY: quickAddCenter.pageY * 0.25 + mealCenter.pageY * 0.75,
      })
    ).toBe('quick_add_meal');
  });

  it('keeps the native press retained across the radial arc', () => {
    expect(ADD_RADIAL_PRESS_RETENTION_OFFSET).toBeGreaterThan(
      ADD_RADIAL_MENU_RADIUS + ADD_RADIAL_OPTION_RADIUS - 1
    );
  });

  it('returns no action when released outside radial options', () => {
    expect(
      getAddRadialActionFromPoint({
        width,
        height,
        pageX: 40,
        pageY: 40,
      })
    ).toBeNull();
  });
});
