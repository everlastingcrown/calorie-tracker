# Phone screenshot plan

See the [proposed screenshot plan refresh](screenshot-plan-proposal.md) for a reviewed eight-shot
sequence emphasizing saved meals and simulator-safe manual barcode lookup. The proposal is not yet
implemented; the ordered shots below remain the active capture contract.

## Capture setup

- Capture on the same modern Android phone profile in portrait orientation and light theme.
- Use a consistent fictional diary date and realistic sample data; do not show real names, email addresses, health records, device identifiers, or notification content.
- Hide developer UI, pointer indicators, debug banners, and navigation gestures in progress. Keep the Android status bar clean and consistent.
- Capture the app UI without caption text baked in. Add the approved caption as a simple high-contrast header during final Play creative assembly, preserving the app screen at a readable scale.
- Review the final set at thumbnail size and on a phone. The first three images must communicate the product without requiring the description.

The local implementation is invoked with `npm run screenshots:play-store`; options and generated
output are documented in `README.md` in this directory.

## Ordered shot list

| Order | Screen and state                                                                                                                | Approved caption                      | What the shot proves                                                                      |
| ----- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------- |
| 1     | Diary home with breakfast, lunch, and exercise logged; calorie target summary visible                                           | **Your calories, clear at a glance**  | Intake, burn, and remaining target share one focused daily view.                          |
| 2     | Diary add menu open with the quick-add and food actions visible                                                                 | **Log food in seconds**               | Low-friction logging and the app's primary action.                                        |
| 3     | Food search results showing several local database matches and serving details                                                  | **Search foods offline**              | Installed food databases provide useful search without sending queries to a server.       |
| 4     | Add-food sheet with serving quantity, calories, and macros filled in from a selected result                                     | **Amounts that match your meal**      | Serving-aware entries and nutrition detail before saving.                                 |
| 5     | History screen with a weekly calorie trend and nutrition summary visible                                                        | **See the pattern, not just the day** | History and macro insights support progress over time.                                    |
| 6     | Settings health connection screen showing Health Connect as available, with the read-only disclosure visible if it fits cleanly | **Bring in calories burned**          | Optional Health Connect integration; Garmin users sync through Health Connect on Android. |
| 7     | Data sources screen showing the included database plus an optional country database available for install                       | **Food data you control**             | Offline data sources are transparent and user-managed.                                    |
| 8     | Settings data/privacy area showing JSON export and Google Drive backup controls, with no account identity visible               | **Back up only when you choose**      | Local-first storage, portable export, and optional private Drive backup.                  |

## Capture data recipe

- Daily target: 2,100 kcal.
- Food total: about 1,425 kcal across breakfast and lunch, with dinner and snacks still to come.
- Burn entry: about 320 kcal from Health Connect.
- Use recognizable generic foods with plausible servings and macros. The search and serving shots
  use fictional Australian brands from the screenshot fixture so branded-database grouping is
  visible without showing a real third-party trademark.
- Seed at least seven days of varied history so the trend is visually meaningful without implying guaranteed weight loss or health outcomes.

## Final review checklist

- All captions match this document exactly and remain readable at Play Store thumbnail size.
- No screenshot implies medical advice, guaranteed outcomes, rankings, awards, discounts, or unsupported features.
- Health and backup screens make optional actions look optional.
- Screenshots reflect the release build and match its current labels, navigation, theme, and available integrations.
- The sequence covers every value proposition used in the listing copy: fast logging, offline food search, intake/burn tracking, history, Health Connect/Garmin, local-first data, and optional Google Drive backup.
