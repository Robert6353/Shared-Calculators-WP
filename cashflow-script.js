const MAX_CURRENCY = 999999999;
const MAX_GROWTH = 30;
const MIN_GROWTH = -30;
const MAX_INFLATION = 15;
const MAX_AGE = 100;
const MIN_AGE = 16;
const MONTHS_PER_YEAR = 12;
const RETIREMENT_YEARS = 20;
const CASHFLOW_POPUP_ID = 0; // TODO: replace with this calculator's popup ID

let areaChart;
let pieChart;
let clickCount = 0;

const {
  byId,
  formatCurrency,
  validateInput,
  hasSubmittedContactForm,
  toggleBlurOverlay,
  attachPopupObservers,
} = CalcShared;

const TEXT = {
  areaChartTitle: 'Cash Flow Projection',
  datasetLabels: {
    fundValue: 'Retirement Fund Value',
    requiredFund: 'Target Fund',
    totalContributions: 'Total Contributions',
    realGrowth: 'Growth Rate After Inflation',
  },
  pieLabels: ['Existing Fund', 'Total Contributions', 'Growth Rate After Inflation'],
  tableHeaders: ['Age', 'Fund Value', 'Total Contributions', 'Growth Rate After Inflation'],
  validationError: 'Please check the highlighted inputs.',
};

function collectInputs() {
  const elements = {
    currentAge: byId('cashflow_current_age'),
    retirementAge: byId('cashflow_retirement_age'),
    existingFund: byId('cashflow_existing_fund'),
    monthlyContribution: byId('cashflow_monthly_contribution'),
    growthRate: byId('cashflow_growth_rate'),
    inflationRate: byId('cashflow_inflation_rate'),
    annualIncomeRequired: byId('cashflow_gross_income_required'),
  };

  const values = {
    currentAge: parseInt(elements.currentAge?.value, 10),
    retirementAge: parseInt(elements.retirementAge?.value, 10),
    existingFund: parseFloat(elements.existingFund?.value),
    monthlyContribution: parseFloat(elements.monthlyContribution?.value),
    growthRate: parseFloat(elements.growthRate?.value),
    inflationRate: parseFloat(elements.inflationRate?.value),
    annualIncomeRequired: parseFloat(elements.annualIncomeRequired?.value),
  };

  const validity = [
    validateInput(elements.currentAge, values.currentAge, MIN_AGE, MAX_AGE - 1),
    validateInput(elements.retirementAge, values.retirementAge, MIN_AGE + 1, MAX_AGE),
    validateInput(elements.existingFund, values.existingFund, 0, MAX_CURRENCY),
    validateInput(elements.monthlyContribution, values.monthlyContribution, 0, MAX_CURRENCY),
    validateInput(elements.growthRate, values.growthRate, MIN_GROWTH, MAX_GROWTH),
    validateInput(elements.inflationRate, values.inflationRate, 0, MAX_INFLATION),
    validateInput(elements.annualIncomeRequired, values.annualIncomeRequired, 0, MAX_CURRENCY),
  ];

  if (!validity.every(Boolean)) {
    return null;
  }

  if (values.retirementAge <= values.currentAge) {
    validateInput(elements.retirementAge, Number.NaN, MIN_AGE + 1, MAX_AGE);
    validateInput(elements.currentAge, Number.NaN, MIN_AGE, MAX_AGE - 1);
    return null;
  }

  return { elements, values };
}

function calculateRealRate(growthRate, inflationRate) {
  const nominal = 1 + (growthRate ?? 0) / 100;
  const inflation = 1 + (inflationRate ?? 0) / 100;
  return nominal / inflation - 1;
}

function calculateProjection(existingFund, monthlyContribution, years, realRate) {
  const periods = years * MONTHS_PER_YEAR;
  const ratePerPeriod = realRate / MONTHS_PER_YEAR;

  let fundValue;
  if (!Number.isFinite(ratePerPeriod) || ratePerPeriod === 0) {
    fundValue = existingFund + monthlyContribution * periods;
  } else {
    const growthFactor = Math.pow(1 + ratePerPeriod, periods);
    fundValue =
      existingFund * growthFactor +
      monthlyContribution * ((growthFactor - 1) / ratePerPeriod);
  }

  const totalContributions = monthlyContribution * periods;
  const totalRealGrowth = fundValue - existingFund - totalContributions;

  return { fundValue, totalContributions, totalRealGrowth };
}

function buildProjection(existingFund, monthlyContribution, startAge, endAge, realRate) {
  const years = endAge - startAge;
  return Array.from({ length: years + 1 }, (_, index) => {
    const currentAge = startAge + index;
    const result = calculateProjection(existingFund, monthlyContribution, index, realRate);
    return {
      age: currentAge,
      fundValue: result.fundValue,
      totalContributions: result.totalContributions,
      totalRealGrowth: result.totalRealGrowth,
    };
  });
}

function calculateRequiredFund(annualIncome) {
  return (annualIncome ?? 0) * RETIREMENT_YEARS;
}

function calculateRequiredMonthlyContribution(targetFund, existingFund, years, realRate) {
  const periods = years * MONTHS_PER_YEAR;
  if (periods <= 0) return 0;

  const ratePerPeriod = realRate / MONTHS_PER_YEAR;

  if (!Number.isFinite(ratePerPeriod) || ratePerPeriod === 0) {
    const remaining = targetFund - existingFund;
    return remaining <= 0 ? 0 : remaining / periods;
  }

  const growthFactor = Math.pow(1 + ratePerPeriod, periods);
  const numerator = targetFund - existingFund * growthFactor;
  const denominator = (growthFactor - 1) / ratePerPeriod;

  if (numerator <= 0 || denominator <= 0) {
    return 0;
  }

  return numerator / denominator;
}

function renderSummary({
  finalFund,
  monthlyPension,
  fundShortfall,
  annualShortfall,
  additionalMonthly,
}) {
  byId('cashflow_retirement_fund').textContent = formatCurrency(finalFund);
  byId('cashflow_monthly_pension').textContent = formatCurrency(monthlyPension);
  byId('cashflow_fund_shortfall').textContent = formatCurrency(Math.max(0, fundShortfall));
  byId('cashflow_annual_shortfall').textContent = formatCurrency(Math.max(0, annualShortfall));
  byId('cashflow_additional_monthly').textContent = formatCurrency(Math.max(0, additionalMonthly));
}

function renderProjectionTable(projection) {
  const target = byId('cashflow-details-table');
  if (!target) return;
  target.innerHTML = '';

  const table = document.createElement('table');
  const head = document.createElement('thead');
  const body = document.createElement('tbody');

  head.innerHTML = `
    <tr>
      <th>${TEXT.tableHeaders[0]}</th>
      <th>${TEXT.tableHeaders[1]}</th>
      <th>${TEXT.tableHeaders[2]}</th>
      <th>${TEXT.tableHeaders[3]}</th>
    </tr>
  `;

  projection.forEach((row) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${row.age}</td>
      <td>${formatCurrency(row.fundValue)}</td>
      <td>${formatCurrency(row.totalContributions)}</td>
      <td>${formatCurrency(row.totalRealGrowth)}</td>
    `;
    body.appendChild(tr);
  });

  table.appendChild(head);
  table.appendChild(body);
  target.appendChild(table);
}

function ensureAreaChart() {
  if (areaChart) return areaChart;
  const ctx = byId('cashflow-area-chart')?.getContext('2d');
  if (!ctx) return null;

  areaChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        {
          label: TEXT.datasetLabels.fundValue,
          data: [],
          backgroundColor: 'rgba(33, 150, 243, 0.2)',
          borderColor: 'rgba(33, 150, 243, 1)',
          borderWidth: 1,
          tension: 0.2,
          pointRadius: 3,
        },
        {
          label: TEXT.datasetLabels.requiredFund,
          data: [],
          backgroundColor: 'rgba(255, 99, 132, 0.1)',
          borderColor: 'rgba(255, 99, 132, 1)',
          borderWidth: 1,
          borderDash: [8, 4],
          tension: 0.2,
          pointRadius: 0,
        },
        {
          label: TEXT.datasetLabels.totalContributions,
          data: [],
          backgroundColor: '#4BC0C0',
          borderColor: '#4BC0C0',
          borderWidth: 1,
          tension: 0.2,
          pointRadius: 3,
        },
        {
          label: TEXT.datasetLabels.realGrowth,
          data: [],
          backgroundColor: 'rgba(153, 102, 255, 0.2)',
          borderColor: 'rgba(153, 102, 255, 1)',
          borderWidth: 1,
          tension: 0.2,
          pointRadius: 3,
        },
      ],
    },
    options: {
      plugins: {
        title: {
          display: true,
          text: TEXT.areaChartTitle,
          font: { size: 18, weight: 'bold' },
          padding: 10,
        },
        tooltip: {
          callbacks: {
            label: (context) => `${context.dataset.label}: ${formatCurrency(context.parsed.y)}`,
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

  return areaChart;
}

function updateAreaChartData(projection, requiredFund) {
  const chart = ensureAreaChart();
  if (!chart) return;

  chart.data.labels = projection.map((point) => point.age);
  chart.data.datasets[0].data = projection.map((point) => point.fundValue);
  chart.data.datasets[1].data = projection.map(() => requiredFund);
  chart.data.datasets[2].data = projection.map((point) => point.totalContributions);
  chart.data.datasets[3].data = projection.map((point) => point.totalRealGrowth);
  chart.update();
}

function updatePieChart(existingFund, totalContributions, totalRealGrowth) {
  const ctx = byId('cashflow-pie-chart')?.getContext('2d');
  if (!ctx) return;

  if (pieChart) {
    pieChart.destroy();
  }

  pieChart = new Chart(ctx, {
    type: 'pie',
    data: {
      labels: TEXT.pieLabels,
      datasets: [
        {
          data: [existingFund, totalContributions, totalRealGrowth],
          backgroundColor: ['#FF6384', '#36A2EB', 'rgba(153, 102, 255, 0.2)'],
          hoverBackgroundColor: ['#FF6384', '#36A2EB', 'rgba(153, 102, 255, 1)'],
        },
      ],
    },
  });
}

function setError(message) {
  const errorBox = byId('cashflow-error');
  if (!errorBox) return;
  errorBox.textContent = message || '';
  errorBox.style.display = message ? 'block' : 'none';
}

function handlePopupTrigger() {
  if (hasSubmittedContactForm()) {
    return;
  }

  clickCount += 1;
  if (clickCount !== 4) return;

  clickCount = 0;
  if (typeof elementorProFrontend !== 'undefined' && elementorProFrontend.modules?.popup) {
    elementorProFrontend.modules.popup.showPopup({ id: CASHFLOW_POPUP_ID });
  }
}

function updateCashflowProjection() {
  const inputData = collectInputs();
  if (!inputData) {
    setError(TEXT.validationError);
    return;
  }

  setError('');
  const {
    values: {
      currentAge,
      retirementAge,
      existingFund,
      monthlyContribution,
      growthRate,
      inflationRate,
      annualIncomeRequired,
    },
  } = inputData;

  const yearsToRetirement = retirementAge - currentAge;
  const realRate = calculateRealRate(growthRate, inflationRate);
  const projection = buildProjection(
    existingFund,
    monthlyContribution,
    currentAge,
    retirementAge,
    realRate
  );
  const finalYear = projection[projection.length - 1];

  const requiredFund = calculateRequiredFund(annualIncomeRequired);
  const monthlyPension = finalYear.fundValue / (RETIREMENT_YEARS * MONTHS_PER_YEAR);
  const annualIncome = monthlyPension * MONTHS_PER_YEAR;
  const fundShortfall = requiredFund - finalYear.fundValue;
  const annualShortfall = annualIncomeRequired - annualIncome;
  const requiredMonthlyContribution = calculateRequiredMonthlyContribution(
    requiredFund,
    existingFund,
    yearsToRetirement,
    realRate
  );
  const additionalMonthly = Math.max(0, requiredMonthlyContribution - monthlyContribution);

  renderSummary({
    finalFund: finalYear.fundValue,
    monthlyPension,
    fundShortfall,
    annualShortfall,
    additionalMonthly,
  });
  renderProjectionTable(projection);
  updateAreaChartData(projection, requiredFund);
  updatePieChart(existingFund, finalYear.totalContributions, finalYear.totalRealGrowth);

  toggleBlurOverlay();
  handlePopupTrigger();
}

document.addEventListener('DOMContentLoaded', () => {
  clickCount = 0;
  attachPopupObservers();
  updateCashflowProjection();
});
