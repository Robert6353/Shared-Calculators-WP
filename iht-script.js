const MONEY_LIMIT = 999999999;
const MAX_CHARITY_PERCENT = 100;
const POPUP_ID = 3311;
const {
  byId,
  hasSubmittedContactForm,
  markContactFormSubmitted,
  toggleBlurOverlay,
  isElementorPopupAvailable,
  formatCurrency,
  validateInput,
  attachPopupObservers,
} = CalcShared;
const NIL_RATE_BAND_SINGLE = 325000;
const RESIDENCE_NIL_RATE_BAND_SINGLE = 175000;
const RNRB_TAPER_THRESHOLD = 2000000;
const MAX_APR_BPR_ALLOWANCE = 1000000; // Combined 100% APR/BPR relief capped until 2030-31 freeze ends
const TAPER_RELIEF = {
  '3_4': 0.2,
  '4_5': 0.4,
  '5_6': 0.6,
  '6_7': 0.8,
};

const TEXT = {
  chartTitle: 'Estate Value Breakdown',
  datasetLabel: 'Estate Breakdown',
  chartLabels: ['Total Estate', 'Deductions', 'Net Estate', 'Taxable Amount', 'Tax Due'],
  errorMessage: 'Please check your input values.',
};

const FIELD_CONFIG = [
  { key: 'maritalStatus', id: 'marital_status', type: 'enum' },
  { key: 'mainResidence', id: 'main_residence', min: 0, max: MONEY_LIMIT },
  { key: 'toDescendants', id: 'to_descendants', type: 'enum' },
  { key: 'otherProperty', id: 'other_property', min: 0, max: MONEY_LIMIT },
  { key: 'mortgage', id: 'mortgage', min: 0, max: MONEY_LIMIT },
  { key: 'savings', id: 'savings', min: 0, max: MONEY_LIMIT },
  { key: 'investments', id: 'investments', min: 0, max: MONEY_LIMIT },
  { key: 'valuables', id: 'valuables', min: 0, max: MONEY_LIMIT },
  { key: 'vehicles', id: 'vehicles', min: 0, max: MONEY_LIMIT },
  { key: 'lifeInsurance', id: 'life_insurance', min: 0, max: MONEY_LIMIT },
  { key: 'pensionLump', id: 'pension_lump', min: 0, max: MONEY_LIMIT },
  { key: 'otherAssets', id: 'other_assets', min: 0, max: MONEY_LIMIT },
  { key: 'debts', id: 'debts', min: 0, max: MONEY_LIMIT },
  { key: 'funeralCosts', id: 'funeral_costs', min: 0, max: MONEY_LIMIT },
  { key: 'charityPercent', id: 'charity_percent', min: 0, max: MAX_CHARITY_PERCENT },
  { key: 'businessRelief', id: 'business_relief', min: 0, max: MONEY_LIMIT },
  { key: 'agriculturalRelief', id: 'agricultural_relief', min: 0, max: MONEY_LIMIT },
  { key: 'gifts_0_3', id: 'gifts_0_3', min: 0, max: MONEY_LIMIT },
  { key: 'gifts_3_4', id: 'gifts_3_4', min: 0, max: MONEY_LIMIT },
  { key: 'gifts_4_5', id: 'gifts_4_5', min: 0, max: MONEY_LIMIT },
  { key: 'gifts_5_6', id: 'gifts_5_6', min: 0, max: MONEY_LIMIT },
  { key: 'gifts_6_7', id: 'gifts_6_7', min: 0, max: MONEY_LIMIT },
];

const RESULT_FIELDS = [
  { key: 'totalEstateValue', id: 'total_estate' },
  { key: 'totalDeductions', id: 'total_deductions' },
  { key: 'netEstateValue', id: 'net_estate' },
  { key: 'availableNilRateBand', id: 'nil_rate_band' },
  { key: 'taxableAmount', id: 'taxable_amount' },
  { key: 'taxDue', id: 'tax_due' },
];

let estateChart = null;
let clickCount = 0;

function collectElements() {
  return FIELD_CONFIG.reduce((map, field) => {
    map[field.key] = byId(field.id);
    return map;
  }, {});
}

function parseValues(elements) {
  return FIELD_CONFIG.reduce((values, field) => {
    const element = elements[field.key];
    if (!element) return values;
    if (field.type === 'enum') {
      values[field.key] = element.value;
    } else {
      const parsed = parseFloat(element.value);
      values[field.key] = Number.isFinite(parsed) ? parsed : NaN;
    }
    return values;
  }, {});
}

function validateFields(elements, values) {
  let allValid = true;
  FIELD_CONFIG.forEach((field) => {
    if (field.type === 'enum') return;
    const valid = validateInput(
      elements[field.key],
      values[field.key],
      field.min,
      field.max
    );
    allValid = allValid && valid;
  });
  return allValid;
}

function calculateIHT(values) {
  const STANDARD_RATE = 0.4;
  const REDUCED_RATE = 0.36;

  const totalPropertyValue = values.mainResidence + values.otherProperty;
  const totalAssets =
    values.savings +
    values.investments +
    values.valuables +
    values.vehicles +
    values.lifeInsurance +
    values.pensionLump +
    values.otherAssets;

  const totalDeductions = values.mortgage + values.debts + values.funeralCosts;

  let giftsWithTaperRelief = values.gifts_0_3;
  giftsWithTaperRelief += values.gifts_3_4 * (1 - TAPER_RELIEF['3_4']);
  giftsWithTaperRelief += values.gifts_4_5 * (1 - TAPER_RELIEF['4_5']);
  giftsWithTaperRelief += values.gifts_5_6 * (1 - TAPER_RELIEF['5_6']);
  giftsWithTaperRelief += values.gifts_6_7 * (1 - TAPER_RELIEF['6_7']);

  const totalEstateValue = totalPropertyValue + totalAssets + giftsWithTaperRelief;
  const netEstateValue = totalEstateValue - totalDeductions;

  const nilRateBandBase =
    values.maritalStatus === 'married' ? NIL_RATE_BAND_SINGLE * 2 : NIL_RATE_BAND_SINGLE;
  let availableNilRateBand = nilRateBandBase;

  const canUseRNRB = values.mainResidence > 0 && values.toDescendants === 'yes';
  if (canUseRNRB) {
    const rnrbBase =
      values.maritalStatus === 'married'
        ? RESIDENCE_NIL_RATE_BAND_SINGLE * 2
        : RESIDENCE_NIL_RATE_BAND_SINGLE;
    let rnrbAmount = rnrbBase;

    if (netEstateValue > RNRB_TAPER_THRESHOLD) {
      const excess = netEstateValue - RNRB_TAPER_THRESHOLD;
      const reduction = Math.min(rnrbAmount, Math.floor(excess / 2));
      rnrbAmount = Math.max(0, rnrbAmount - reduction);
    }

    availableNilRateBand += rnrbAmount;
  }

  const aprBprRelief = Math.min(
    Math.max(0, values.businessRelief + values.agriculturalRelief),
    MAX_APR_BPR_ALLOWANCE
  );
  const cappedRelief = Math.min(aprBprRelief, Math.max(0, netEstateValue));
  const valueAfterReliefs = netEstateValue - cappedRelief;
  const taxableAmount = Math.max(0, valueAfterReliefs - availableNilRateBand);
  const taxRate = values.charityPercent >= 10 ? REDUCED_RATE : STANDARD_RATE;
  const taxDue = taxableAmount * taxRate;
  const effectiveRate = netEstateValue > 0 ? (taxDue / netEstateValue) * 100 : 0;

  return {
    totalEstateValue,
    totalDeductions,
    netEstateValue,
    availableNilRateBand,
    taxableAmount,
    taxDue,
    effectiveRate,
    cappedAprBprRelief: cappedRelief,
  };
}

function renderResults(result) {
  RESULT_FIELDS.forEach(({ key, id }) => {
    const element = byId(id);
    if (!element) return;
    element.textContent = formatCurrency(result[key]);
  });

  const effectiveRateElement = byId('effective_rate');
  if (effectiveRateElement) {
    effectiveRateElement.textContent = `${result.effectiveRate.toFixed(1)}%`;
  }

  const aprBprElement = byId('apr_bpr_relief_applied');
  if (aprBprElement) {
    aprBprElement.textContent = formatCurrency(result.cappedAprBprRelief || 0);
  }
}

function ensureEstateChart() {
  if (estateChart) return estateChart;

  const ctx = byId('estateChart').getContext('2d');
  estateChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: TEXT.chartLabels,
      datasets: [
        {
          label: TEXT.datasetLabel,
          data: [],
          backgroundColor: [
            'rgba(54, 162, 235, 0.6)',
            'rgba(255, 99, 132, 0.6)',
            'rgba(75, 192, 192, 0.6)',
            'rgba(153, 102, 255, 0.6)',
            'rgba(255, 159, 64, 0.6)',
          ],
          borderColor: [
            'rgba(54, 162, 235, 1)',
            'rgba(255, 99, 132, 1)',
            'rgba(75, 192, 192, 1)',
            'rgba(153, 102, 255, 1)',
            'rgba(255, 159, 64, 1)',
          ],
          borderWidth: 1,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        title: {
          display: true,
          text: TEXT.chartTitle,
        },
        tooltip: {
          callbacks: {
            label: (context) => formatCurrency(context.parsed.y),
          },
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            callback: (value) => formatCurrency(value),
          },
        },
      },
    },
  });

  return estateChart;
}

function updateEstateChartData(result) {
  const chart = ensureEstateChart();
  chart.data.datasets[0].data = [
    result.totalEstateValue,
    result.totalDeductions,
    result.netEstateValue,
    result.taxableAmount,
    result.taxDue,
  ];
  chart.update();
}

function setError(message) {
  const errorBox = byId('error-message');
  if (!errorBox) return;
  errorBox.textContent = message || '';
  errorBox.style.display = message ? 'block' : 'none';
}

function handlePopupTrigger() {
  if (hasSubmittedContactForm()) return;

  clickCount += 1;
  if (clickCount !== 4) return;

  clickCount = 0;
  if (isElementorPopupAvailable()) {
    elementorProFrontend.modules.popup.showPopup({ id: POPUP_ID });
  }
}

function updateIHTCalculation() {
  const elements = collectElements();
  const values = parseValues(elements);

  if (!validateFields(elements, values)) {
    setError(TEXT.errorMessage);
    return;
  }

  setError('');
  const result = calculateIHT(values);
  renderResults(result);
  updateEstateChartData(result);
  toggleBlurOverlay();
  handlePopupTrigger();
}

document.addEventListener('DOMContentLoaded', () => {
  clickCount = 0;
  attachPopupObservers();
  updateIHTCalculation();
  toggleBlurOverlay();
});