import { parseWidgetDeepLink, widgetActionRoute } from '../widgetDeepLink';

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
});
