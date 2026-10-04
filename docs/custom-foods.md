# Managing custom foods

Open the diary's Food Library and choose **Custom**, alongside Scan and New.
The manager lists user-created foods only, loading 40 rows at a time. Database
and barcode-imported foods do not appear here.

The editor shows energy and macros **per serving**, with an explicit serving
weight in grams. Values are converted to the existing per-100g storage format
when saved; there is no schema or portable backup contract change. Named serving
metadata is retained when its weight is unchanged. Changing the weight defines
a new serving in grams and clears the old serving conversion options.

Edits keep the food ID and update the name and nutrition of existing diary
entries, including historical totals. Logged quantities stay unchanged. The
editor explains this before saving. A name-only edit preserves stored nutrition
exactly, avoiding rounding changes during per-serving or kJ conversion.

Deletion requires confirmation. Foods referenced by diary entries or saved meal
items cannot be deleted until those references are removed. This preserves the
native SQLite `ON DELETE RESTRICT` contract; web enforces the same restriction.
The manager explains this in the confirmation and reports a failed deletion
without removing the food.

Android and iOS share the same manager inside the library modal and use native
confirmation alerts. The Android flow is in
`.maestro/flows/custom-food-manager.yaml`; browser coverage includes dark theme.
