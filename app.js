import { analyzeInput } from "./model.js";

const SAMPLE_INPUT = [
  "Hillary Clinton\tScott Walker",
  "Jeb Bush\tJoe Biden",
  "Scott Walker\tJoe Biden",
  "Chris Christie\tOther Democrat",
  "Joe Biden\tOther Democrat",
  "Rand Paul\tOther Democrat",
  "Linsey Graham\tOther Republican",
  "Other Democrat\tElizabeth Warren",
  "Other Republican\tStephen Colbert",
  "Elizabeth Warren",
  "Stephen Colbert",
  "Ted Cruz",
].join("\n");

const sourceInput = document.querySelector("#source-input");
const alphaInput = document.querySelector("#alpha-input");
const strictDuplicatesInput = document.querySelector("#strict-duplicates");
const recalculateButton = document.querySelector("#recalculate-button");
const loadExampleButton = document.querySelector("#load-example-button");
const messages = document.querySelector("#messages");
const summary = document.querySelector("#summary");
const parsedInput = document.querySelector("#parsed-input");
const probabilityTable = document.querySelector("#probability-table");
const matrixSections = document.querySelector("#matrix-sections");

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatNumber(value, digits = 5) {
  if (!Number.isFinite(value)) {
    return value > 0 ? "&infin;" : "-&infin;";
  }

  if (Math.abs(value - Math.round(value)) < 1e-9) {
    return String(Math.round(value));
  }

  return value.toFixed(digits).replace(/\.?0+$/, "");
}

function formatProbability(value) {
  return value.toFixed(5);
}

function renderMessages(result) {
  const entries = [];

  if (result.errors.length === 0) {
    entries.push('<div class="message success">Validation passed.</div>');
  } else {
    result.errors.forEach((error) => {
      entries.push(`<div class="message error">${escapeHtml(error)}</div>`);
    });
  }

  result.warnings.forEach((warning) => {
    entries.push(`<div class="message">${escapeHtml(warning)}</div>`);
  });

  messages.innerHTML = `<div class="status-list">${entries.join("")}</div>`;
}

function renderSummary(result) {
  if (!result.ok) {
    summary.innerHTML = "";
    return;
  }

  const equivalentPairs = [];
  for (let row = 0; row < result.rows.length; row += 1) {
    for (let col = row + 1; col < result.rows.length; col += 1) {
      if (result.equivalenceMatrix[row][col] === 1) {
        equivalentPairs.push(`${row + 1}-${col + 1}`);
      }
    }
  }

  summary.innerHTML = `
    <h3>Summary</h3>
    <div class="summary-grid">
      <div class="metric">
        <span class="metric-label">Teams</span>
        <span class="metric-value">${result.rows.length}</span>
      </div>
      <div class="metric">
        <span class="metric-label">Alpha</span>
        <span class="metric-value">${formatNumber(result.alpha, 2)}</span>
      </div>
      <div class="metric">
        <span class="metric-label">Connected</span>
        <span class="metric-value">${result.connected ? "Yes" : "No"}</span>
      </div>
      <div class="metric">
        <span class="metric-label">Equivalent Pairs</span>
        <span class="metric-value">${equivalentPairs.length > 0 ? equivalentPairs.join(", ") : "None"}</span>
      </div>
    </div>
  `;
}

function renderParsedInput(result) {
  if (result.rows.length === 0) {
    parsedInput.innerHTML = "";
    return;
  }

  const rowsHtml = result.rows
    .map(
      (row, index) => `
        <tr>
          <td>${index + 1}</td>
          <td>${escapeHtml(row.team)}</td>
          <td>${row.threshold ? escapeHtml(row.threshold) : "<em>None</em>"}</td>
          ${
            result.ok
              ? `<td>${formatNumber(result.tValues[index], 0)}</td>`
              : "<td>&mdash;</td>"
          }
        </tr>
      `,
    )
    .join("");

  parsedInput.innerHTML = `
    <h3>Parsed Input</h3>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Column A</th>
            <th>Column B</th>
            <th>t-value</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function renderProbabilityTable(result) {
  if (!result.ok) {
    probabilityTable.innerHTML = "";
    return;
  }

  const rowsHtml = result.rows
    .map(
      (row, index) => `
        <tr>
          <td>${index + 1}</td>
          <td>${escapeHtml(row.team)}</td>
          <td>${formatProbability(result.probabilities.infimum[index])}</td>
          <td>${formatProbability(result.probabilities.supremum[index])}</td>
          <td>${formatProbability(result.probabilities.normalizedArithmeticMidpoint[index])}</td>
          <td>${formatProbability(result.probabilities.normalizedGeometricMidpoint[index])}</td>
        </tr>
      `,
    )
    .join("");

  probabilityTable.innerHTML = `
    <h3>Probability Estimates</h3>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Team</th>
            <th>Inf p</th>
            <th>Sup p</th>
            <th>NAM</th>
            <th>NGM</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function renderMatrixTable(title, description, matrix, formatter = formatNumber) {
  const size = matrix.length;
  const headerCells = Array.from({ length: size }, (_, index) => `<th>${index + 1}</th>`).join("");
  const rowHtml = matrix
    .map((row, rowIndex) => {
      const cells = row.map((value) => `<td>${formatter(value)}</td>`).join("");
      return `<tr><th>${rowIndex + 1}</th>${cells}</tr>`;
    })
    .join("");

  return `
    <details>
      <summary>${escapeHtml(title)}</summary>
      <p>${escapeHtml(description)}</p>
      <div class="matrix-wrap">
        <table class="matrix-table">
          <thead>
            <tr>
              <th></th>
              ${headerCells}
            </tr>
          </thead>
          <tbody>${rowHtml}</tbody>
        </table>
      </div>
    </details>
  `;
}

function renderVectorTable(title, description, values, formatter = formatNumber) {
  const rowHtml = values
    .map((value, index) => `<tr><td>${index + 1}</td><td>${formatter(value)}</td></tr>`)
    .join("");

  return `
    <details>
      <summary>${escapeHtml(title)}</summary>
      <p>${escapeHtml(description)}</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Value</th>
            </tr>
          </thead>
          <tbody>${rowHtml}</tbody>
        </table>
      </div>
    </details>
  `;
}

function renderLegend(rows) {
  const items = rows
    .map((row, index) => `<li><strong>${index + 1}</strong> ${escapeHtml(row.team)}</li>`)
    .join("");

  return `
    <details open>
      <summary>Index Legend</summary>
      <p>Matrices use row and column numbers to keep the tables compact.</p>
      <ol class="legend-list">${items}</ol>
    </details>
  `;
}

function renderMatrices(result) {
  if (!result.ok) {
    matrixSections.innerHTML = "";
    return;
  }

  matrixSections.innerHTML = `
    <div class="matrix-grid">
      ${renderLegend(result.rows)}
      ${renderMatrixTable("R", "R[i][j] = 1 when team i is judged at least alpha times more likely than team j.", result.relationMatrix, (value) => String(value))}
      ${renderMatrixTable("R^T", "Transpose of R.", result.transposeMatrix, (value) => String(value))}
      ${renderMatrixTable("I", "Reflexive indifference matrix: 1 - R - R^T.", result.indifferenceMatrix, (value) => String(value))}
      ${renderVectorTable("t-values", "Row sums of R minus column sums of R.", result.tValues, (value) => formatNumber(value, 0))}
      ${renderMatrixTable("E", "Equivalence matrix derived from equal t-values.", result.equivalenceMatrix, (value) => String(value))}
      ${renderMatrixTable("M", "Signed longest R-path matrix.", result.longestPathMatrix, (value) => formatNumber(value, 0))}
      ${renderMatrixTable("m*", "Signed shortest I-path matrix.", result.shortestIndifferenceMatrix, (value) => formatNumber(value, 0))}
      ${renderMatrixTable("f+", "Upper bounds on f(a) - f(b).", result.fPlus, (value) => formatNumber(value, 0))}
      ${renderMatrixTable("f-", "Lower bounds on f(a) - f(b).", result.fMinus, (value) => formatNumber(value, 0))}
      ${renderMatrixTable("alpha^f+", "Exponentiated upper-bound matrix used for infimum probabilities.", result.probabilities.alphaFPlus, (value) => formatNumber(value, 4))}
      ${renderMatrixTable("alpha^f-", "Exponentiated lower-bound matrix used for supremum probabilities.", result.probabilities.alphaFMinus, (value) => formatNumber(value, 4))}
      ${renderVectorTable("sum(alpha^f+)", "Column sums for alpha^f+.", result.probabilities.alphaFPlusColumnSums, (value) => formatNumber(value, 4))}
      ${renderVectorTable("sum(alpha^f-)", "Column sums for alpha^f-.", result.probabilities.alphaFMinusColumnSums, (value) => formatNumber(value, 4))}
    </div>
  `;
}

function recalculate() {
  const alpha = Number.parseFloat(alphaInput.value);
  const result = analyzeInput(sourceInput.value, alpha, {
    strictDuplicateThresholds: strictDuplicatesInput.checked,
  });

  renderMessages(result);
  renderSummary(result);
  renderParsedInput(result);
  renderProbabilityTable(result);
  renderMatrices(result);
}

loadExampleButton.addEventListener("click", () => {
  sourceInput.value = SAMPLE_INPUT;
  recalculate();
});

recalculateButton.addEventListener("click", recalculate);
strictDuplicatesInput.addEventListener("change", recalculate);
alphaInput.addEventListener("change", recalculate);

sourceInput.value = SAMPLE_INPUT;
recalculate();
