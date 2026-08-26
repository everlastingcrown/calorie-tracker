# Calorie target calculator audit

Date: 2026-08-26  
Issue: FIT-1256  
Implementation follow-up: FIT-1262

## Executive summary

The calculator receives a conditional pass. Its Mifflin–St Jeor resting-energy calculation is
implemented correctly and is a defensible default for a low-friction adult calculator. Its
maintenance estimates agree within 2–7 kcal/day with the comparable resting-estimate path in the
NIH Body Weight Planner for the audited inputs.

The result is still an estimate, not a safe intake prescription for every user. The main risks are
scope and communication rather than arithmetic:

- the app permits ages outside the original Mifflin–St Jeor study's 19–78-year sample;
- generic activity multipliers are a large and weakly defined source of uncertainty;
- pregnancy, lactation, competitive athletics, metabolic disease, and eating-disorder risk are not
  represented by the equation;
- the 7,700 kcal/kg weight-change adjustment is a static heuristic, not a long-term forecast; and
- positive, finite height and weight values need realistic bounds, with intermediate and final
  calculations checked for overflow.

The recommendation is to retain Mifflin–St Jeor and the existing 1,000 kcal/day hard floor while
hardening validation, scope messaging, activity descriptions, and result interpretation. The
original audit added an executable edge-case matrix in
[`calorieTargets.test.ts`](../../src/utils/__tests__/calorieTargets.test.ts). Product guardrails are
documented separately in [`calorie-target-calculator-guardrails.md`](../calorie-target-calculator-guardrails.md).

## Current calculation

### Resting energy

The app uses the Mifflin–St Jeor equations:

```text
Male:   REE = 10 × weightKg + 6.25 × heightCm - 5 × ageYears + 5
Female: REE = 10 × weightKg + 6.25 × heightCm - 5 × ageYears - 161
```

The UI calls this value BMR. The source paper predicts resting energy expenditure (REE), also
commonly described as resting metabolic rate (RMR), so REE or RMR would be more precise terminology.

### Maintenance energy

The unrounded resting estimate is multiplied by one of these product activity factors:

| App activity | Factor |
| ------------ | -----: |
| Sedentary    |    1.2 |
| Light        |  1.375 |
| Moderate     |   1.55 |
| Active       |  1.725 |
| Very active  |    1.9 |

These factors are product assumptions, not measured activity. Their scale should not be treated as
interchangeable with every source's physical activity level (PAL) categories. For example, the NIH
Body Weight Planner describes typical PAL values as 1.4 for sedentary through 2.5 for very active.

### Weight-goal adjustment

For loss or gain, the app calculates a daily adjustment as:

```text
daily adjustment = 7,700 kcal × requested kg/week ÷ 7 days
```

It subtracts this amount for loss and adds it for gain. This is a static energy-density heuristic. It
does not model changes in body composition, energy expenditure, appetite, or metabolic adaptation
over time.

### Existing guardrails at audit time

- Age is limited to 18–100, inclusive.
- Loss is limited to 2 lb (approximately 0.91 kg) per week.
- Gain is limited to a 500 kcal/day surplus (approximately 0.45 kg per week).
- A calculated target below 1,000 kcal/day is rejected rather than clamped or displayed.
- Missing, non-finite, zero, and negative direct inputs are rejected.

## Research assessment

### Mifflin–St Jeor

The original equation was derived from indirect-calorimetry measurements in 498 healthy people,
including normal-weight and obese participants. The sample was 19–78 years old. This supports its
use as a general adult estimate but not silent extrapolation to every age or clinical population.

A systematic review comparing common equations found Mifflin–St Jeor predicted measured RMR within
10% for more non-obese and obese adults than the alternatives and had the narrowest error range.
Current Academy of Nutrition and Dietetics guidance continues to identify it as a usable equation
for estimating adult energy needs.

Conclusion: retain Mifflin–St Jeor as the default.

### Harris–Benedict

The revised Harris–Benedict equation has reported individual uncertainty around ±14% and was
reported as unreliable in malnourished patients. Mayo Clinic's public calculator combines
Harris–Benedict with Institute of Medicine Dietary Reference Intakes and explicitly warns that its
result can overestimate or underestimate needs for pregnancy, breastfeeding, competitive athletics,
and metabolic disease.

Conclusion: do not switch equations. Adopt the relevant scope warnings.

### Katch–McArdle and body-composition equations

Katch–McArdle requires lean body mass, which this app does not collect. Consumer body-fat estimates
would add friction and another uncertain measurement. A 2023 systematic review in athletes found
that the best-performing equations varied by sex, BMI, and available body-composition data rather
than identifying a universal replacement.

Conclusion: do not add Katch–McArdle as the default. Direct competitive athletes to qualified,
sport-specific guidance.

### TDEE and activity uncertainty

The 2023 National Academies review defines total energy expenditure as resting expenditure, the
thermic effect of food, and physical activity energy expenditure. Physical activity is the most
variable component, and equation error varies with factors including age, sex, ethnicity, and BMI.

Conclusion: the activity choices need concrete frequency and intensity examples, and the result
must be described as a starting estimate that users can calibrate against observed trends.

### Static versus dynamic weight change

CDC guidance supports gradual loss around 1–2 lb/week, so the app's maximum requested rate is a
defensible ceiling. It is not evidence that a fixed calorie adjustment will produce that rate over
time. NIH research models weight change dynamically because energy expenditure and body composition
change during weight loss. Reviews of the static 3,500 kcal/lb rule show that it can materially
overpredict long-term loss.

Conclusion: keep the simple adjustment only as a short-term estimate and disclose its limitations.

## Public calculator comparison

The comparison was captured on 2026-08-26. Heights use the whole-inch values accepted by the NIH
calculator. Delta means `public estimate - app estimate`.

The NIH column uses the same numeric PAL as the app factor to isolate resting-equation arithmetic.
Values below NIH's stated typical PAL range are useful for arithmetic comparison but are not a claim
that the two products define “sedentary” identically.

The USDA/NASEM column is calculated directly from the published 2023 adult Estimated Energy
Requirement equations, which makes the comparison reproducible. The USDA DRI Calculator is the
official public calculator entry point for the Dietary Reference Intakes. Categories are mapped as
sedentary to inactive, light to low active, moderate to active, and very active to very active.

| Input                                             | App maintenance | NIH Body Weight Planner | NIH delta | USDA/NASEM 2023 EER | EER delta |
| ------------------------------------------------- | --------------: | ----------------------: | --------: | ------------------: | --------: |
| Male, 35, 5 ft 10 in, 80 kg, sedentary / PAL 1.2  |           2,090 |                   2,092 |        +2 |      2,658 inactive |      +568 |
| Male, 35, 5 ft 10 in, 80 kg, moderate / PAL 1.55  |           2,699 |                   2,702 |        +3 |        3,058 active |      +359 |
| Female, 35, 5 ft 4 in, 65 kg, light / PAL 1.375   |           1,829 |                   1,832 |        +3 |    2,192 low active |      +363 |
| Female, 78, 5 ft 2 in, 60 kg, sedentary / PAL 1.2 |           1,240 |                   1,247 |        +7 |      1,642 inactive |      +402 |
| Male, 25, 6 ft 2 in, 95 kg, very active / PAL 1.9 |           3,809 |                   3,811 |        +2 |   3,961 very active |      +152 |

The app and NIH paths agree to rounding when given the same numeric PAL. The larger NASEM deltas are
not an arithmetic defect: the 2023 EER equations directly predict total expenditure from
doubly-labeled-water datasets instead of multiplying Mifflin REE by the app's generic factor. The
spread demonstrates genuine model and activity-class uncertainty.

Mayo Clinic was also reviewed as a methodology and scope cross-check. Its output is rounded to the
nearest 50 kcal, it uses a different Harris–Benedict/IOM model, and it publishes stronger exclusion
warnings. It was not used as a precision benchmark because its activity categories and equation path
are not equivalent to the app's factors.

## Edge-case findings

| Area                                   | Finding                                                                                                        | Disposition                                                            |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Adolescents                            | Ages below 18 are rejected. Age 18 is accepted although the original study starts at 19.                       | Make the age-18 decision explicit and tested.                          |
| Older adults                           | Ages through 100 are accepted, silently extrapolating beyond the study's age 78 maximum.                       | Warn, reject, or validate an alternative; do not extrapolate silently. |
| Short/light adult                      | A 40 kg, 140 cm, age-18 female sedentary estimate remains above the hard floor.                                | Covered by regression test; apply age/scope decision.                  |
| Tall/heavy adult                       | A 250 kg, 220 cm adult produces a finite estimate.                                                             | Covered by regression test; add evidence-backed input bounds.          |
| Athletic adult                         | A 95 kg, 190 cm, age-25 very-active estimate is arithmetically stable.                                         | Warn that generic factors are not sport-specific.                      |
| Pregnancy/lactation                    | No input or exclusion exists.                                                                                  | Explicitly exclude and direct to qualified care.                       |
| Metabolic disease/eating-disorder risk | Not represented by the equation.                                                                               | Add scope copy; do not present a clinical prescription.                |
| Numeric overflow                       | Extremely large but finite inputs can overflow intermediate calculations and evade a simple lower-bound check. | Require finite intermediate and final outputs.                         |
| Missing/invalid data                   | Missing, NaN, infinite, zero, and negative direct inputs are rejected.                                         | Covered by regression tests.                                           |
| Units                                  | Exact metric-to-imperial conversions produce identical results.                                                | Covered by regression test.                                            |

## Recommendations

1. Keep Mifflin–St Jeor as the general adult baseline.
2. Validate that every input, intermediate result, and final result is finite and within documented,
   evidence-backed bounds.
3. Explicitly decide and document behavior for age 18 and ages above 78.
4. Exclude pregnancy and lactation, and flag competitive athletics, metabolic disease,
   eating-disorder risk, and other cases that require individualized guidance.
5. Add concrete activity examples and state that activity selection is the largest source of TDEE
   uncertainty.
6. Describe the goal adjustment as a static estimate, not a promised weight-change trajectory.
7. Tell users to treat maintenance as a starting point and calibrate it using observed intake and
   weight trends.
8. Retain the 1,000 kcal/day hard floor and the behavior of returning no applicable result below it.

## Sources

- Mifflin MD, et al. “A new predictive equation for resting energy expenditure in healthy
  individuals.” [PubMed](https://pubmed.ncbi.nlm.nih.gov/2305711/)
- Frankenfield D, et al. “Comparison of predictive equations for resting metabolic rate in healthy
  nonobese and obese adults: a systematic review.”
  [PubMed](https://pubmed.ncbi.nlm.nih.gov/15883556/)
- Roza AM, Shizgal HM. “The Harris Benedict equation reevaluated.”
  [PubMed](https://pubmed.ncbi.nlm.nih.gov/6741850/)
- Academy of Nutrition and Dietetics adult overweight and obesity guideline.
  [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC12646719/)
- National Academies, _Dietary Reference Intakes for Energy_ (2023), chapter 4.
  [National Academies](https://www.nationalacademies.org/read/26818/chapter/6)
- National Academies, 2023 adult EER equation table.
  [National Academies](https://www.nationalacademies.org/read/26818/chapter/2)
- USDA DRI Calculator for Healthcare Professionals.
  [USDA](https://www.nal.usda.gov/human-nutrition-and-food-safety/dri-calculator)
- NIDDK Body Weight Planner. [NIH](https://www.niddk.nih.gov/bwp)
- Research behind the NIDDK Body Weight Planner.
  [NIDDK](https://www.niddk.nih.gov/research-funding/at-niddk/labs-branches/laboratory-biological-modeling/integrative-physiology-section/research/body-weight-planner)
- Mayo Clinic Calorie Calculator.
  [Mayo Clinic](https://www.mayoclinic.org/healthy-lifestyle/weight-loss/in-depth/calorie-calculator/itt-20402304)
- CDC Steps for Losing Weight.
  [CDC](https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html)
- “Dynamic Energy Balance and Obesity Prevention.”
  [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC6513301/)
- “Accuracy of Resting Metabolic Rate Prediction Equations in Athletes: A Systematic Review with
  Meta-analysis.” [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC10687135/)

## Verification record

The audit change in PR #472 passed:

- focused calorie-target Jest suite: 30/30 tests;
- repository pre-push suite: 127/127 suites and 976/976 tests;
- TypeScript type check;
- Prettier; and
- `git diff --check`.
