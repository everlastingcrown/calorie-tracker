import {
  ADD_RADIAL_FAB_SIZE,
  ADD_RADIAL_OPTION_RADIUS,
  ADD_RADIAL_OPTIONS,
  getAddRadialActionFromPoint,
  type AddRadialAction,
} from '@/utils/addRadialMenu';

function optionCenter(action: AddRadialAction) {
  const width = 390;
  const height = 844;
  const position = ADD_RADIAL_OPTIONS[action];

  return {
    width,
    height,
    pageX: width - position.right - ADD_RADIAL_FAB_SIZE / 2,
    pageY: height - position.bottom - ADD_RADIAL_FAB_SIZE / 2,
  };
}

describe('add radial menu hit testing', () => {
  it('selects quick add at the quick-add option center', () => {
    expect(getAddRadialActionFromPoint(optionCenter('quick_add'))).toBe('quick_add');
  });

  it('selects exercise at the exercise option center', () => {
    expect(getAddRadialActionFromPoint(optionCenter('exercise'))).toBe('exercise');
  });

  it('selects quick add meal at the quick-add meal option center', () => {
    expect(getAddRadialActionFromPoint(optionCenter('quick_add_meal'))).toBe('quick_add_meal');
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

  it('returns no action when released outside radial options', () => {
    expect(
      getAddRadialActionFromPoint({
        width: 390,
        height: 844,
        pageX: 40,
        pageY: 40,
      })
    ).toBeNull();
  });
});
