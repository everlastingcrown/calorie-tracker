# Serving Measurement Data Sources

## Summary

USDA FoodData Central is the most reliable current source for structured serving measurements in
this app. Search results can include `servingSize`, `servingSizeUnit`, and
`householdServingFullText`; branded detail responses may have the same fields but often have an
empty `foodPortions` array. When `householdServingFullText` maps to a supported app unit and
`servingSize` can be converted to grams, the app can calculate a source-provided gram weight for
that unit.

Open Food Facts commonly provides `serving_quantity` in grams and a free-text `serving_size`.
That is usable when the text contains a supported unit such as cup, tbsp, tsp, or fl oz. It is less
consistent than USDA because the serving text is community-entered.

Bundled AUSNUT/common seed data currently carries gram serving sizes only. It should expose grams
unless the seed pipeline is extended to add source-backed household units.

## Product Rules

- Persist source-provided unit weights as grams per unit.
- Use a stored source weight only for the matching unit.
- For non-user source foods, show grams plus source-backed units only.
- For user-created foods, keep manual unit options available because the user is defining the
  serving relationship themselves.
- If a source does not provide a reliable measurement for a unit, do not display that unit for that
  source food.
