# Shared Calculators Workspace

This project contains the web calculators embedded in the WordPress site. Each calculator shares common formatting, validation, and popup behaviour while providing its own projection logic and UI bindings.

## Repository Layout

- [calc-shared.js](calc-shared.js) — shared DOM helpers, formatting, validation, and popup observers.
- [calc-shared.css](calc-shared.css) — shared calculator styling tokens.
- [script.js](script.js) — investment growth calculator.
- [pension-script.js](pension-script.js) — retirement fund projection calculator.
- [cashflow-script.js](cashflow-script.js) — cashflow sufficiency calculator.
- [iht-script.js](iht-script.js) — inheritance tax liability calculator.
- [assets/calc-tokens.css](assets/calc-tokens.css) — design token definitions used across experiences.
- HTML entry points such as [index.html](index.html), [pension-index.html](pension-index.html), [cashflow-index.html](cashflow-index.html), and [iht-index.html](iht-index.html) load the calculators in Elementor. Use [iht-index-desktop.html](iht-index-desktop.html) for the bespoke desktop layout.

## Shared Behaviour

### CalcShared utilities

`CalcShared` exposes the helpers used by every calculator:

- `byId(id)` selects DOM nodes.
- `formatCurrency(value, fractionDigits)` renders rounded currency strings (defaults to whole pounds).
- `validateInput(element, value, min, max)` applies guard rails with inline error styling.
- `toggleBlurOverlay()` unlocks the blurred overlay once the contact form is submitted.
- `hasSubmittedContactForm()` and `markContactFormSubmitted()` store HubSpot submission state in `localStorage`.
- `attachPopupObservers()` watches Elementor and HubSpot events to mark the form as completed.

### Contact form gating

Every calculator tracks Calculate button clicks. After four valid submissions the script opens the Elementor popup hosting the HubSpot form unless `hasSubmittedContactForm()` already reports success. Once the form triggers `markContactFormSubmitted()` the blur overlay stays cleared, preventing repeat prompts.

### Formatting and visual design

- Currency values render in whole pounds via `formatCurrency`.
- Charts use Chart.js line and pie visualisations with a consistent palette (blue for current value, teal for contributions, pink for initial balance, violet for growth/interest).
- Tooltips are standardised to show currency-formatted dataset values.

## Calculators

### Investment Growth ([script.js](script.js))

- **Inputs**: initial investment, monthly contribution, term in years, growth rate, compounding frequency.
- **Computation**: projects balance using monthly or annual compounding, building a year-by-year dataset of total value, contributions, and interest. Handles zero-growth scenarios gracefully.
- **Visuals**: line chart of value, interest, contributions, and initial balance plus a projection table and pie chart split.
- **Popup**: uses `POPUP_ID = 3311`. After each successful Calculate click `handlePopupTrigger()` increments the click counter and shows the Elementor popup when the user reaches the threshold.

### Pension Projection ([pension-script.js](pension-script.js))

- **Inputs**: current age, retirement age, existing fund, monthly contribution, growth rate, inflation rate.
- **Computation**: derives a real rate (`growth − inflation`), compounds monthly to retirement, and tracks cumulative contributions including the existing fund. Outputs retirement fund value, growth after inflation, and a projected monthly income (spread over 20 years).
- **Visuals**: line chart, detailed table, and pie chart using the shared colour scheme.
- **Popup**: uses `PENSION_POPUP_ID = 3516`. Mirrors the click-count gating behaviour and blur overlay handling from the investment calculator.

### Cashflow Projection ([cashflow-script.js](cashflow-script.js))

- **Inputs**: extends the pension inputs with annual income required at retirement.
- **Computation**: projects fund growth, calculates the required retirement fund, compares actual versus required balances, and determines additional monthly contributions needed to close the gap.
- **Visuals**: line chart including the required fund line, summary metrics for fund shortfall, annual shortfall, and suggested additional contribution, plus a detailed table and pie chart.
- **Popup**: uses `CASHFLOW_POPUP_ID` (update with the Elementor popup ID once assigned). Follows the same four-click trigger sequence and overlay logic.

### Inheritance Tax ([iht-script.js](iht-script.js))

- **Inputs**: estate composition (property, liquid assets, valuables), liabilities, relief-eligible assets, lifetime gifts, marital status, and charity percentage.
- **Computation**: aggregates the estate, applies taper-relieved gifts, calculates available nil-rate bands (including residence and transferable allowances), caps APR/BPR relief at the frozen allowance, and derives taxable value, tax due, and effective rate based on charity rate reductions.
- **Visuals**: stacked bar chart of estate breakdown plus output tiles for net estate, nil-rate band availability, taxable amount, tax due, effective rate, and APR/BPR relief applied.
- **Popup**: uses `POPUP_ID = 3513` and reuses the shared four-click trigger with blur overlay management.

## Configuration Reference

| Calculator | Popup constant | Location |
|------------|----------------|----------|
| Investment growth | `POPUP_ID` | [script.js](script.js#L6-L8) |
| Pension projection | `PENSION_POPUP_ID` | [pension-script.js](pension-script.js#L1-L12) |
| Cashflow projection | `CASHFLOW_POPUP_ID` | [cashflow-script.js](cashflow-script.js#L1-L20) |
| Inheritance tax | `POPUP_ID` | [iht-script.js](iht-script.js#L1-L24) |

Adjust these IDs to match the Elementor popup for the respective page. The click threshold is currently four interactions; update the comparison within each `handlePopupTrigger()` if a different cadence is required.

### Calculator constants

| Constant | Default | Description | Used in |
|----------|---------|-------------|---------|
| `MAX_CURRENCY` | 999,999,999 | Upper bound for monetary inputs to guard against unrealistic values. | [script.js](script.js#L1-L33), [pension-script.js](pension-script.js#L1-L43), [cashflow-script.js](cashflow-script.js#L1-L45) |
| `MAX_YEARS` | 50 | Longest projection horizon for the investment calculator. | [script.js](script.js#L1-L46) |
| `MONTHS_PER_YEAR` | 12 | Shared conversion between years and monthly periods. | All calculators |
| `RETIREMENT_YEARS` | 20 | Assumed retirement span used to estimate monthly income. | [pension-script.js](pension-script.js#L1-L101), [cashflow-script.js](cashflow-script.js#L1-L137) |
| `MIN_GROWTH` / `MAX_GROWTH` | -30 / 30 | Annual growth rate bounds to validate user input. | All calculators |
| `MAX_INFLATION` | 15 | Inflation rate ceiling for pension and cashflow calculators. | [pension-script.js](pension-script.js#L1-L44), [cashflow-script.js](cashflow-script.js#L1-L49) |
| `MIN_AGE` / `MAX_AGE` | 16 / 100 | Valid age range for pension and cashflow inputs. | [pension-script.js](pension-script.js#L1-L46), [cashflow-script.js](cashflow-script.js#L1-L51) |
| `MONEY_LIMIT` | 999,999,999 | Upper bound for inheritance tax monetary inputs. | [iht-script.js](iht-script.js#L1-L32) |
| `MAX_CHARITY_PERCENT` | 100 | Validates charitable donation percentage for reduced rate eligibility. | [iht-script.js](iht-script.js#L1-L33) |

Update these values when business rules change; the calculators read directly from the constants near the top of each script.

## Maintenance Notes

- Keep shared logic in `CalcShared` so enhancements benefit every calculator.
- When updating projection maths, ensure corresponding summary tiles, tables, and charts read the new fields.
- After modifying popup logic, verify the HubSpot submission still clears the blur overlay and suppresses repeat prompts across calculators.
- Test currency formatting when changing locale or rounding rules to avoid inconsistent tooltip/table values.

### HubSpot + Elementor integration

1. Create or locate the Elementor popup containing the HubSpot form. Note its numeric ID and assign it to the relevant `POPUP_ID` constant.
2. Ensure the popup layout includes the `.blur-container` wrapper so `toggleBlurOverlay()` can unlock the calculator after submission.
3. Publish the popup and confirm `elementorProFrontend.modules.popup` is available on the target page.
4. Load the calculator page and click Calculate four times to verify the popup appears.
5. Submit the HubSpot form. The listener in `CalcShared.attachPopupObservers()` should call `markContactFormSubmitted()`, store the completion flag in `localStorage`, and dismiss the blur overlay.
6. Reload the page to confirm the overlay stays cleared and the popup no longer opens after the threshold.

## Development Workflow

1. Edit the relevant HTML page locally and load it in a browser; no build step is required.
2. Use the browser devtools console for quick validation of calculated datasets.
3. Run through each calculator manually after changes, submitting the HubSpot form once to confirm the popup gating logic resets.
4. Commit documentation updates alongside behavioural changes so README stays a reliable reference.
