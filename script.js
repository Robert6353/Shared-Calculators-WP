const MAX_CURRENCY = 999999999;
const MAX_YEARS = 50;
const MIN_GROWTH = -30;
const MAX_GROWTH = 30;
const MONTHS_PER_YEAR = 12;
const POPUP_ID = 3311;

let areaChart;
let pieChart;
let clickCount = 0;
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

const TEXT = {
  areaChartTitle: 'Investment Growth Calculator',
  datasetLabels: {
    investmentValue: 'Investment Value',
    totalInterest: 'Total Interest',
    initialBalance: 'Initial Balance',
    totalContributions: 'Total Contributions',
  },
  pieLabels: ['Initial Balance', 'Total Contributions', 'Total Interest'],
  tableHeaders: ['Year', 'Future Value', 'Total Contributions', 'Total Interest'],
  validationError: 'Please correct the highlighted inputs.',
};

const formatDecimal = (value, digits = 2) =>
  Number(value).toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });

function collectInvestmentInputs() {
  const elements = {
    initialInvestment: byId('initial_investment'),
    monthlyContribution: byId('monthly_contribution'),
    years: byId('years'),
    growthRate: byId('growth_rate'),
    compoundingFrequency: byId('compounding_frequency'),
  };

  const values = {
    initialInvestment: parseFloat(elements.initialInvestment.value),
    monthlyContribution: parseFloat(elements.monthlyContribution.value),
    years: parseInt(elements.years.value, 10),
    growthRate: parseFloat(elements.growthRate.value),
    compoundingFrequency: elements.compoundingFrequency.value,
  };

  const validity = [
    validateInput(elements.initialInvestment, values.initialInvestment, 0, MAX_CURRENCY),
    validateInput(elements.monthlyContribution, values.monthlyContribution, 0, MAX_CURRENCY),
    validateInput(elements.years, values.years, 0, MAX_YEARS),
    validateInput(elements.growthRate, values.growthRate, MIN_GROWTH, MAX_GROWTH),
  ];

  if (validity.every(Boolean)) {
    return values;
  }

  return null;
}

function calculateInvestmentValue(initialInvestment, monthlyContribution, years, growthRate, frequency) {
  if (!years) {
    return {
      investmentValue: initialInvestment,
      totalInterest: 0,
      totalContributions: 0,
    };
  }

  const periods = frequency === 'monthly' ? years * MONTHS_PER_YEAR : years;
  const contribution = frequency === 'monthly' ? monthlyContribution : monthlyContribution * MONTHS_PER_YEAR;

  const ratePerPeriod =
    growthRate === 0
      ? 0
      : frequency === 'monthly'
      ? growthRate / (MONTHS_PER_YEAR * 100)
      : growthRate / 100;

  let investmentValue;
  if (ratePerPeriod === 0) {
    investmentValue = initialInvestment + contribution * periods;
  } else {
    const growthFactor = Math.pow(1 + ratePerPeriod, periods);
    investmentValue = initialInvestment * growthFactor + contribution * ((growthFactor - 1) / ratePerPeriod);
  }

  const totalContributions = contribution * periods;
  const totalInterest = investmentValue - initialInvestment - totalContributions;

  return { investmentValue, totalInterest, totalContributions };
}

function buildProjection(initialInvestment, monthlyContribution, years, growthRate, frequency) {
  return Array.from({ length: years + 1 }, (_, year) => {
    const result = calculateInvestmentValue(initialInvestment, monthlyContribution, year, growthRate, frequency);
    return {
      year,
      investmentValue: result.investmentValue,
      totalInterest: result.totalInterest,
      totalContributions: result.totalContributions,
      balance: initialInvestment,
    };
  });
}

function renderSummary({ investmentValue, totalInterest }) {
  byId('real_value').textContent = formatCurrency(investmentValue);
  byId('total_interest').textContent = formatCurrency(totalInterest);
}

function renderProjectionTable(projection) {
  const target = byId('details_table');
  target.innerHTML = '';

  const table = document.createElement('table');
  const head = document.createElement('thead');
  const body = document.createElement('tbody');

  head.innerHTML = `
    <tr>
      <th>Year</th>
      <th>Future Value</th>
      <th>Total Contributions</th>
      <th>Total Interest</th>
    </tr>
  `;

  projection.forEach((row) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${row.year}</td>
      <td>${formatCurrency(row.investmentValue)}</td>
      <td>${formatCurrency(row.totalContributions)}</td>
      <td>${formatCurrency(row.totalInterest)}</td>
    `;
    body.appendChild(tr);
  });

  table.appendChild(head);
  table.appendChild(body);
  target.appendChild(table);
}

function ensureAreaChart() {
  if (areaChart) return areaChart;
  const ctx = byId('area-chart').getContext('2d');
  areaChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        {
          label: 'Investment Value',
          data: [],
          backgroundColor: 'rgba(75, 192, 192, 0.2)',
          borderColor: 'rgba(75, 192, 192, 1)',
          borderWidth: 1,
          tension: 0.2,
          pointStyle: 'circle',
          pointRadius: 3,
        },
        {
          label: 'Total Interest',
          data: [],
          backgroundColor: 'rgba(153, 102, 255, 0.2)',
          borderColor: 'rgba(153, 102, 255, 1)',
          borderWidth: 1,
          tension: 0.2,
          pointStyle: 'circle',
          pointRadius: 3,
        },
        {
          label: 'Initial Balance',
          data: [],
          backgroundColor: '#FF6384',
          borderColor: '#FF6384',
          borderWidth: 1,
          tension: 0.2,
          pointStyle: 'circle',
          pointRadius: 3,
        },
        {
          label: 'Total Contributions',
          data: [],
          backgroundColor: '#4BC0C0',
          borderColor: '#4BC0C0',
          borderWidth: 1,
          tension: 0.2,
          pointStyle: 'circle',
          pointRadius: 3,
        },
      ],
    },
    options: {
      plugins: {
        title: {
          display: true,
          text: 'Investment Growth Calculator',
          font: { size: 18, weight: 'bold' },
          padding: 10,
        },
        tooltip: {
          enabled: true,
          backgroundColor: 'rgba(0,0,0,0.7)',
          titleFont: { size: 14, weight: 'bold' },
          bodyFont: { size: 12 },
          displayColors: false,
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

function updateAreaChartData(projection, monthlyContribution) {
  const chart = ensureAreaChart();
  chart.data.labels = projection.map((point) => point.year);
  chart.data.datasets[0].data = projection.map((point) => point.investmentValue);
  chart.data.datasets[1].data = projection.map((point) => point.totalInterest);
  chart.data.datasets[2].data = projection.map(() => projection[0].balance);
  chart.data.datasets[3].data = projection.map((point) => monthlyContribution * point.year * MONTHS_PER_YEAR);
  chart.update();
}

function updatePieChart(initialInvestment, totalContributions, totalInterest) {
  const ctx = byId('pieChart').getContext('2d');
  if (pieChart) {
    pieChart.destroy();
  }
  pieChart = new Chart(ctx, {
    type: 'pie',
    data: {
      labels: ['Initial Balance', 'Total Contributions', 'Total Interest'],
      datasets: [
        {
          data: [initialInvestment, totalContributions, totalInterest],
          backgroundColor: ['#FF6384', '#36A2EB', 'rgba(153, 102, 255, 0.2)'],
          hoverBackgroundColor: ['#FF6384', '#36A2EB', 'rgba(153, 102, 255, 1)'],
        },
      ],
    },
    options: {
      responsive: true,
    },
  });
}

function setError(message) {
  const errorBox = byId('error-message');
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
    elementorProFrontend.modules.popup.showPopup({ id: POPUP_ID });
  }
}

function updateRealValueAndAreaChart() {
  const inputs = collectInvestmentInputs();
  if (!inputs) {
    setError(TEXT.validationError);
    return;
  }

  setError('');
  const projection = buildProjection(
    inputs.initialInvestment,
    inputs.monthlyContribution,
    inputs.years,
    inputs.growthRate,
    inputs.compoundingFrequency
  );

  const finalYear = projection[projection.length - 1];
  renderSummary({
    investmentValue: finalYear.investmentValue,
    totalInterest: finalYear.totalInterest,
  });
  renderProjectionTable(projection);
  updateAreaChartData(projection, inputs.monthlyContribution);
  updatePieChart(inputs.initialInvestment, finalYear.totalContributions, finalYear.totalInterest);

  toggleBlurOverlay();
  handlePopupTrigger();
}

document.addEventListener('DOMContentLoaded', () => {
  clickCount = 0;
  attachPopupObservers();
  updateRealValueAndAreaChart();
});