# Food log entry points

The Diary Add Food library detail is the canonical editor for an existing food.
`FoodLogFields` owns its serving controls, per-option quantity memory, nutrition
preview and meal controls. Add, edit and the Foods tab dialog use this component.
`resolveFoodLogServing` is used by both previews and submit handlers, rejecting
non-finite, non-positive and malformed quantities before a store mutation.

| Entry point                                                       | Shared path / intentional specialization                                                                                     |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Diary Add Food and meal-section Add                               | Canonical library search and `FoodLogFields`                                                                                 |
| Barcode camera, photo and manual lookup                           | Selects the lookup result in the canonical library detail                                                                    |
| Android widget add / scan                                         | Opens the same canonical search / barcode routes                                                                             |
| Diary edit                                                        | `FoodLogFields`; preserves entry ID, date, creation time, replacement-food search and original serving restoration           |
| Foods tab add, including newly created or imported search results | `FoodLogFields`; preserves food resolution before opening the dialog                                                         |
| Manual food creation within Add Food                              | Creates food metadata and the first entry; uses `FoodLogMealFields`, with specialized name, energy and per-100g macro inputs |
| Calorie-only Quick Add and widget quick-add                       | Uses `FoodLogMealFields`; optional macros and label remain specialized because there is no selected library food             |
| Calorie-only entry edit                                           | Uses `FoodLogMealFields`; changes entry energy without changing its stored quantity                                          |
| One-tap recent/frequent and library quick-add                     | Deliberately bypasses the editor, uses last/default serving and the same diary store mutation; no confirmation step added    |
| Suggestions                                                       | Logs a precomputed gram quantity through the diary store                                                                     |
| Eat Again and Saved Meals                                         | Existing shared `AdjustableMealItemList` and batch builders; preserve independent quantities and batch semantics             |
| Undo delete                                                       | Restores the original entry through the diary store                                                                          |
| Backup/cloud restore                                              | Repository restore, rather than interactive food editing; portable data contract unchanged                                   |

The three selected-food editors now use canonical unit-switch behavior: convert
weight when moving to a weight unit, start a newly selected measured serving at
one, and restore the quantity when returning to a previously selected option.
Options are keyed by their source-specific key, including when several source
servings use the same unit. Conversion out of a source serving uses its actual
weight. Changing the selected option again does not reset the quantity.

Store mutation handlers, error handling, usage refreshes, suggestion refreshes
and Android widget updates remain at their existing entry points. There are no
analytics event calls in these editor routes or the diary store to migrate.
Search remains bounded; the refactor adds no full-library reads or schema changes.

Regression coverage includes shared-field Jest tests, diary edit and serving-unit
Playwright flows (including dark theme), and the Android Maestro
`food-log-shared-fields.yaml` flow. Android execution requires a device/emulator.
The follow-on Add Food UI cleanup should change the shared fields and recheck all
three editors.
