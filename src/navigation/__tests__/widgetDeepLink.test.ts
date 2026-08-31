import {
  parseWidgetDeepLink,
  resolveInitialWidgetDeepLink,
  widgetActionRoute,
} from '../widgetDeepLink';

const SCHEME = 'com.github.everlastingcrown.calorietracker';

describe('widget deep links', () => {
  it.each([
    ['scan', 'scan'],
    ['add', 'add'],
    ['quick-add', 'quick-add'],
  ] as const)('routes the %s widget target to the diary action', (target, action) => {
    const result = parseWidgetDeepLink(`${SCHEME}:///?widgetAction=${target}`);

    expect(result).toEqual({ kind: 'action', action });
    if (result.kind === 'action') {
      expect(widgetActionRoute(result.action)).toEqual({
        pathname: '/(tabs)',
        params: { widgetAction: action },
      });
    }
  });

  it.each([null, `${SCHEME}:///`, 'https://example.com/?widgetAction=add', 'not a url'])(
    'uses the default route when no widget target is present in %s',
    (url) => {
      expect(parseWidgetDeepLink(url)).toEqual({ kind: 'none' });
    }
  );

  it('reports an unrecognized widget target without routing it', () => {
    expect(parseWidgetDeepLink(`${SCHEME}:///?widgetAction=unknown`)).toEqual({
      kind: 'unrecognized',
      target: 'unknown',
    });
  });

  it('falls back to the native activity URL when React Native drops the cold-start URL', () => {
    expect(resolveInitialWidgetDeepLink(null, `${SCHEME}:///?widgetAction=quick-add`)).toEqual({
      kind: 'action',
      action: 'quick-add',
    });
  });

  it('prefers the React Native URL when both initial URL sources contain an action', () => {
    expect(
      resolveInitialWidgetDeepLink(
        `${SCHEME}:///?widgetAction=scan`,
        `${SCHEME}:///?widgetAction=add`
      )
    ).toEqual({ kind: 'action', action: 'scan' });
  });
});
