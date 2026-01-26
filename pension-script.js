const MAX_CURRENCY = 999999999;
const MAX_GROWTH = 30;
const MIN_GROWTH = -30;
const MAX_INFLATION = 15;
const MAX_AGE = 100;
const MIN_AGE = 16;
const MONTHS_PER_YEAR = 12;
const RETIREMENT_YEARS = 20;
const PENSION_POPUP_ID = 3516;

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
  areaChartTitle: 'Retirement Fund Projection',
  datasetLabels: {
    pensionValue: 'Retirement Fund Value',
    totalRealGrowth: 'Growth Rate After Inflation',
    initialBalance: 'Existing Fund',
    totalContributions: 'Total Contributions',
  },
  pieLabels: ['Existing Fund', 'Total Contributions', 'Growth Rate After Inflation'],
  tableHeaders: ['Year', 'Retirement Fund Value', 'Total Contributions', 'Growth Rate After Inflation'],
  validationError: 'Please check the highlighted inputs.',
};

function collectInputs() {
    const elements = {
      currentAge: byId('current_age'),
      retirementAge: byId('retirement_age'),
      existingFund: byId('existing_fund'),
      monthlyContribution: byId('monthly_contribution'),
      growthRate: byId('growth_rate'),
      inflationRate: byId('inflation_rate'),
    };

    const values = {
      currentAge: parseInt(elements.currentAge?.value, 10),
      retirementAge: parseInt(elements.retirementAge?.value, 10),
      existingFund: parseFloat(elements.existingFund?.value),
      monthlyContribution: parseFloat(elements.monthlyContribution?.value),
      growthRate: parseFloat(elements.growthRate?.value),
      inflationRate: parseFloat(elements.inflationRate?.value),
    };

    const validity = [
      validateInput(elements.currentAge, values.currentAge, MIN_AGE, MAX_AGE - 1),
      validateInput(elements.retirementAge, values.retirementAge, MIN_AGE + 1, MAX_AGE),
      validateInput(elements.existingFund, values.existingFund, 0, MAX_CURRENCY),
      validateInput(elements.monthlyContribution, values.monthlyContribution, 0, MAX_CURRENCY),
      validateInput(elements.growthRate, values.growthRate, MIN_GROWTH, MAX_GROWTH),
      validateInput(elements.inflationRate, values.inflationRate, 0, MAX_INFLATION),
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
    const totalContributions = existingFund + monthlyContribution * periods;

    let pensionValue;
    if (!Number.isFinite(ratePerPeriod) || ratePerPeriod === 0) {
      pensionValue = totalContributions;
    } else {
      const growthFactor = Math.pow(1 + ratePerPeriod, periods);
      pensionValue = existingFund * growthFactor +
        monthlyContribution * ((growthFactor - 1) / ratePerPeriod);
    }

    const totalRealGrowth = pensionValue - totalContributions;

    return { pensionValue, totalContributions, totalRealGrowth };
  }

function buildProjection(existingFund, monthlyContribution, startAge, endAge, realRate) {
  const years = endAge - startAge;
  return Array.from({ length: years + 1 }, (_, index) => {
    const yearCount = index;
    const currentAge = startAge + index;
    const result = calculateProjection(existingFund, monthlyContribution, yearCount, realRate);
    return {
      year: currentAge,
      pensionValue: result.pensionValue,
      totalContributions: result.totalContributions,
      totalRealGrowth: result.totalRealGrowth,
      balance: existingFund,
    };
  });
}

function renderSummary({ pensionValue }) {
    byId('retirement_fund').textContent = formatCurrency(pensionValue);
    const monthlyIncome = pensionValue / (RETIREMENT_YEARS * MONTHS_PER_YEAR);
    byId('monthly_income').textContent = formatCurrency(monthlyIncome);
  }

function renderProjectionTable(projection) {
    const target = byId('pension-details-table');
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
        <td>${row.year}</td>
        <td>${formatCurrency(row.pensionValue)}</td>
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
    const ctx = byId('pension-area-chart')?.getContext('2d');
    if (!ctx) return null;

    areaChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: [],
        datasets: [
          {
            label: TEXT.datasetLabels.pensionValue,
            data: [],
            backgroundColor: 'rgba(33, 150, 243, 0.2)',
            borderColor: 'rgba(33, 150, 243, 1)',
            borderWidth: 1,
            tension: 0.2,
            pointRadius: 3,
          },
          {
            label: TEXT.datasetLabels.totalRealGrowth,
            data: [],
            backgroundColor: 'rgba(153, 102, 255, 0.2)',
            borderColor: 'rgba(153, 102, 255, 1)',
            borderWidth: 1,
            tension: 0.2,
            pointRadius: 3,
          },
          {
            label: TEXT.datasetLabels.initialBalance,
            data: [],
            backgroundColor: '#FF6384',
            borderColor: '#FF6384',
            borderWidth: 1,
            tension: 0.2,
            pointRadius: 3,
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

function updateAreaChartData(projection, monthlyContribution, existingFund) {
    const chart = ensureAreaChart();
    if (!chart) return;
    chart.data.labels = projection.map((point) => point.year);
    chart.data.datasets[0].data = projection.map((point) => point.pensionValue);
    chart.data.datasets[1].data = projection.map((point) => point.totalRealGrowth);
    chart.data.datasets[2].data = projection.map(() => existingFund);
    chart.data.datasets[3].data = projection.map((point) => point.totalContributions);
    chart.update();
  }

function updatePieChart(existingFund, totalContributions, totalRealGrowth) {
    const ctx = byId('pension-pie-chart')?.getContext('2d');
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
            data: [existingFund, Math.max(totalContributions - existingFund, 0), totalRealGrowth],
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
    const errorBox = byId('pension-error');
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
      elementorProFrontend.modules.popup.showPopup({ id: PENSION_POPUP_ID });
    }
  }

function updatePensionProjection() {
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
      },
    } = inputData;

    const realRate = calculateRealRate(growthRate, inflationRate);

    const projection = buildProjection(existingFund, monthlyContribution, currentAge, retirementAge, realRate);
    const finalYear = projection[projection.length - 1];

    renderSummary({ pensionValue: finalYear.pensionValue });
    renderProjectionTable(projection);
    updateAreaChartData(projection, monthlyContribution, existingFund);
    updatePieChart(existingFund, finalYear.totalContributions, finalYear.totalRealGrowth);

    toggleBlurOverlay();
    handlePopupTrigger();
  }

document.addEventListener('DOMContentLoaded', () => {
    clickCount = 0;
    attachPopupObservers();
    updatePensionProjection();
  });
