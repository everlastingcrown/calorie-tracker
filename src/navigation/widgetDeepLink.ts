export const WIDGET_DEEP_LINK_SCHEME = 'com.github.everlastingcrown.calorietracker:';

export const WIDGET_ACTIONS = ['scan', 'add', 'quick-add'] as const;

export type WidgetAction = (typeof WIDGET_ACTIONS)[number];

export type WidgetDeepLinkResult =
  | { kind: 'none' }
  | { kind: 'action'; action: WidgetAction }
  | { kind: 'unrecognized'; target: string };

export function parseWidgetDeepLink(url: string | null): WidgetDeepLinkResult {
  if (!url) return { kind: 'none' };

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { kind: 'none' };
  }

  if (parsed.protocol.toLowerCase() !== WIDGET_DEEP_LINK_SCHEME) {
    return { kind: 'none' };
  }

  const target = parsed.searchParams.get('widgetAction');
  if (target === null) return { kind: 'none' };
  if ((WIDGET_ACTIONS as readonly string[]).includes(target)) {
    return { kind: 'action', action: target as WidgetAction };
  }

  return { kind: 'unrecognized', target };
}

export function resolveInitialWidgetDeepLink(
  linkingUrl: string | null,
  nativeActivityUrl: string | null
): WidgetDeepLinkResult {
  const linkingResult = parseWidgetDeepLink(linkingUrl);
  return linkingResult.kind === 'none' ? parseWidgetDeepLink(nativeActivityUrl) : linkingResult;
}

export function widgetActionRoute(action: WidgetAction) {
  return {
    pathname: '/(tabs)' as const,
    params: { widgetAction: action },
  };
}
