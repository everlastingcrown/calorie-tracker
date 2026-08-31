# Calorie target calculator guardrails

See the [calorie target calculator audit](research/2026-08-26-calorie-target-calculator-audit.md)
for the equation review, public-calculator comparisons, edge cases, and recommendations behind
these guardrails.

The calculator is an adult-only estimate, not a recommendation or medical advice. Product-approved
limits are applied before a result can be displayed or applied:

- Age: 18 through 78, inclusive. Age 18 remains accepted as the product's adult boundary but is visibly
  flagged because the Mifflin–St Jeor derivation sample was ages 19–78. Adults over 78 receive no
  applicable target rather than a silent extrapolation and are directed to qualified guidance.
- Weight: 25 through 454 kg, inclusive; height: 91.44 through 274.32 cm, inclusive. These are the
  published input limits in the CDC adult BMI calculator and provide a finite product input envelope;
  they do not imply that Mifflin–St Jeor has been clinically validated at every extreme.
- Weight loss is unavailable below BMI 18.5, the CDC adult underweight threshold. The calculator
  does not turn an already-underweight input into a loss prescription.
- Weight loss: no more than 2 lb (0.91 kg) per week. This follows the upper end of the CDC's gradual
  1–2 lb/week guidance.
- Weight gain: no more than 1 lb (0.45 kg) per week, equivalent to a 500 kcal/day surplus. The NHS
  suggests gradual gain by adding about 300–500 kcal/day.
- Minimum calculated target: 1,000 kcal/day. This matches the NIDDK Body Weight Planner's minimum;
  results below it are rejected, not clamped or displayed.

The UI describes successful results as estimates and reminds users to consult a qualified healthcare
professional before significant diet or weight changes. Values outside these limits show no result
and cannot be applied.

Every direct numeric input, BMI calculation, equation intermediate, and rounded output must be
finite. Non-finite values, unknown runtime enum values, fractional ages, out-of-envelope
anthropometrics, and overflow return no applicable result.

Activity factors are rough product assumptions with concrete frequency/intensity examples in the
UI; physical activity is the largest source of TDEE uncertainty. Maintenance is presented as a
starting estimate to calibrate against observed intake and weight trends. For loss and gain, the
7,700 kcal/kg conversion is disclosed as a static short-term heuristic, not a dynamic or long-term
weight forecast.

Sources:

- [NIDDK Body Weight Planner](https://www.niddk.nih.gov/bwp)
- [NIDDK: About the Body Weight Planner](https://www.niddk.nih.gov/health-information/weight-management/body-weight-planner)
- [CDC: Steps for Losing Weight](https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html)
- [CDC: Adult BMI Calculator](https://www.cdc.gov/bmi/adult-calculator/index.html)
- [NHS: Healthy ways to gain weight](https://www.nhs.uk/live-well/healthy-weight/managing-your-weight/healthy-ways-to-gain-weight/)
