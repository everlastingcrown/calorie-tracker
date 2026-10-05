# Food nutrition validation

New-food, quick-add, and Custom Food Manager use `parseMacroInput` to parse complete decimal numbers (including exponent notation). Trim surrounding whitespace; reject negative values, NaN, infinity, overflow, numeric prefixes with trailing text, hexadecimal, and malformed values. Zero and finite nonnegative decimals are valid. There is no arbitrary macro upper limit.

Macros are optional: blank new-food and Custom Food Manager macros become zero; blank quick-add macros remain null (unknown). Required energy and serving quantity must not be blank. New-food energy and quantity must be finite and positive; Custom Food Manager permits zero energy and requires positive serving weight. Conversion to per-100g nutrition must also remain finite.

SQLite FoodRepository create/update and web food add/update enforce finite nonnegative calories and macros before any write. Null macros are accepted only for quick-add foods, matching restore-time food validation in ImportService (M-01). Regular foods must have numeric macros. UI validation shows an actionable error and retains entered values for correction.

This changes no schema or backup fields and performs no repair of already-stored invalid records. Export/import regression coverage verifies new foods with explicit and blank optional macros preserve their nutrition through backup restore.
