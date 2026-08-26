# Calorie target calculator guardrails

See the [calorie target calculator audit](research/2026-08-26-calorie-target-calculator-audit.md)
for the equation review, public-calculator comparisons, edge cases, and recommendations behind
these guardrails.

The calculator is an adult-only estimate, not a recommendation or medical advice. Product-approved
limits are applied before a result can be displayed or applied:

- Age: 18 through 100, inclusive. The NIDDK Body Weight Planner is intended for adults aged 18 and
  older; this app caps formula use at 100 because estimates beyond that range are not product
  validated.
- Weight loss: no more than 2 lb (0.91 kg) per week. This follows the upper end of the CDC's gradual
  1–2 lb/week guidance.
- Weight gain: no more than 1 lb (0.45 kg) per week, equivalent to a 500 kcal/day surplus. The NHS
  suggests gradual gain by adding about 300–500 kcal/day.
- Minimum calculated target: 1,000 kcal/day. This matches the NIDDK Body Weight Planner's minimum;
  results below it are rejected, not clamped or displayed.

The UI describes successful results as estimates and reminds users to consult a qualified healthcare
professional before significant diet or weight changes. Values outside these limits show no result
and cannot be applied.

Sources:

- [NIDDK Body Weight Planner](https://www.niddk.nih.gov/bwp)
- [NIDDK: About the Body Weight Planner](https://www.niddk.nih.gov/health-information/weight-management/body-weight-planner)
- [CDC: Steps for Losing Weight](https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html)
- [NHS: Healthy ways to gain weight](https://www.nhs.uk/live-well/healthy-weight/managing-your-weight/healthy-ways-to-gain-weight/)
