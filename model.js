const NONE_VALUES = new Set(["", "none", "null", "n/a", "na", "-"]);

function zeroMatrix(size) {
  return Array.from({ length: size }, () => Array(size).fill(0));
}

function identityMatrix(size) {
  return Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, col) => (row === col ? 1 : 0)),
  );
}

function cloneMatrix(matrix) {
  return matrix.map((row) => row.slice());
}

function transpose(matrix) {
  return matrix[0].map((_, col) => matrix.map((row) => row[col]));
}

function addMatrices(left, right) {
  return left.map((row, i) => row.map((value, j) => value + right[i][j]));
}

function subtractMatrices(left, right) {
  return left.map((row, i) => row.map((value, j) => value - right[i][j]));
}

function scaleMatrix(matrix, factor) {
  return matrix.map((row) => row.map((value) => value * factor));
}

function multiplyMatrices(left, right) {
  const size = left.length;
  const result = zeroMatrix(size);

  for (let row = 0; row < size; row += 1) {
    for (let pivot = 0; pivot < size; pivot += 1) {
      if (left[row][pivot] === 0) {
        continue;
      }

      for (let col = 0; col < size; col += 1) {
        result[row][col] += left[row][pivot] * right[pivot][col];
      }
    }
  }

  return result;
}

function supportMatrix(matrix) {
  return matrix.map((row) => row.map((value) => (value > 0 ? 1 : 0)));
}

function matrixHasPositiveEntries(matrix) {
  return matrix.some((row) => row.some((value) => value > 0));
}

function matrixIsAllOnes(matrix) {
  return matrix.every((row) => row.every((value) => value === 1));
}

function mapMatrix(matrix, mapper) {
  return matrix.map((row, rowIndex) => row.map((value, colIndex) => mapper(value, rowIndex, colIndex)));
}

function normalizeThreshold(rawThreshold) {
  const threshold = rawThreshold.trim();
  return NONE_VALUES.has(threshold.toLowerCase()) ? "" : threshold;
}

function parseLine(line) {
  const [rawTeam, ...rest] = line.split("\t");
  return {
    team: rawTeam.trim(),
    threshold: normalizeThreshold(rest.join("\t")),
  };
}

function buildRelationMatrix(rows, indexByTeam) {
  const size = rows.length;
  const matrix = zeroMatrix(size);

  rows.forEach((row, rowIndex) => {
    if (!row.threshold) {
      return;
    }

    const start = indexByTeam.get(row.threshold);
    for (let col = start; col < size; col += 1) {
      matrix[rowIndex][col] = 1;
    }
  });

  for (let i = 0; i < size; i += 1) {
    matrix[i][i] = 0;
  }

  return matrix;
}

function buildIndifferenceMatrix(relationMatrix) {
  const size = relationMatrix.length;
  const transposeMatrix = transpose(relationMatrix);
  return relationMatrix.map((row, rowIndex) =>
    row.map((_, colIndex) => 1 - relationMatrix[rowIndex][colIndex] - transposeMatrix[rowIndex][colIndex]),
  );
}

function buildTValues(relationMatrix) {
  const transposeMatrix = transpose(relationMatrix);
  return relationMatrix.map((row, rowIndex) =>
    row.reduce((sum, value, colIndex) => sum + value - transposeMatrix[rowIndex][colIndex], 0),
  );
}

function buildEquivalenceMatrix(tValues) {
  return tValues.map((value) => tValues.map((other) => (value === other ? 1 : 0)));
}

function buildLongestPathMatrix(relationMatrix) {
  const size = relationMatrix.length;
  let power = cloneMatrix(relationMatrix);
  let longestSupport = zeroMatrix(size);

  for (let step = 1; step <= size; step += 1) {
    const reachable = supportMatrix(power);
    if (!matrixHasPositiveEntries(reachable)) {
      break;
    }

    longestSupport = addMatrices(longestSupport, reachable);
    power = multiplyMatrices(power, relationMatrix);
  }

  return subtractMatrices(longestSupport, transpose(longestSupport));
}

function buildShortestIndifferenceMatrix(indifferenceMatrix) {
  const size = indifferenceMatrix.length;
  const identity = identityMatrix(size);
  let power = cloneMatrix(indifferenceMatrix);
  let previousReachable = identity;
  let magnitude = zeroMatrix(size);

  for (let step = 1; step <= size; step += 1) {
    const reachable = supportMatrix(power);
    const delta = subtractMatrices(reachable, previousReachable);
    magnitude = addMatrices(magnitude, scaleMatrix(delta, step));
    previousReachable = reachable;

    if (matrixIsAllOnes(reachable)) {
      break;
    }

    power = multiplyMatrices(power, indifferenceMatrix);
  }

  return mapMatrix(magnitude, (value, rowIndex, colIndex) => {
    if (rowIndex === colIndex) {
      return 0;
    }

    return rowIndex < colIndex ? value : -value;
  });
}

function buildBounds({ tValues, equivalenceMatrix, longestPathMatrix, shortestIndifferenceMatrix }) {
  const size = tValues.length;
  const fPlus = zeroMatrix(size);
  const fMinus = zeroMatrix(size);

  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (row === col) {
        continue;
      }

      if (equivalenceMatrix[row][col] === 1) {
        fPlus[row][col] = 1;
        fMinus[row][col] = -1;
        continue;
      }

      if (tValues[row] > tValues[col]) {
        fPlus[row][col] = shortestIndifferenceMatrix[row][col];
        fMinus[row][col] = longestPathMatrix[row][col];
      } else {
        fPlus[row][col] = longestPathMatrix[row][col];
        fMinus[row][col] = shortestIndifferenceMatrix[row][col];
      }
    }
  }

  return { fPlus, fMinus };
}

function buildProbabilityEstimates(fPlus, fMinus, alpha) {
  const alphaFPlus = mapMatrix(fPlus, (value) => alpha ** value);
  const alphaFMinus = mapMatrix(fMinus, (value) => alpha ** value);
  const infimum = columnDenominators(alphaFPlus).map((sum) => 1 / sum);
  const supremum = columnDenominators(alphaFMinus).map((sum) => 1 / sum);
  const arithmeticMidpointRaw = infimum.map((value, index) => value + supremum[index]);
  const geometricMidpointRaw = infimum.map((value, index) => Math.sqrt(value * supremum[index]));

  return {
    alphaFPlus,
    alphaFMinus,
    infimum,
    supremum,
    normalizedArithmeticMidpoint: normalizeVector(arithmeticMidpointRaw),
    normalizedGeometricMidpoint: normalizeVector(geometricMidpointRaw),
    alphaFPlusColumnSums: columnDenominators(alphaFPlus),
    alphaFMinusColumnSums: columnDenominators(alphaFMinus),
  };
}

function columnDenominators(matrix) {
  return transpose(matrix).map((column) => column.reduce((sum, value) => sum + value, 0));
}

function normalizeVector(vector) {
  const total = vector.reduce((sum, value) => sum + value, 0);
  return vector.map((value) => value / total);
}

function validateRows(rows, alpha, strictDuplicateThresholds) {
  const errors = [];
  const seenTeams = new Map();
  const seenThresholds = new Map();

  if (!Number.isFinite(alpha) || alpha <= 1) {
    errors.push("Alpha must be a real number greater than 1.");
  }

  if (rows.length < 2) {
    errors.push("Enter at least two rows.");
  }

  rows.forEach((row, index) => {
    if (!row.team) {
      errors.push(`Row ${index + 1}: Column A must not be blank.`);
      return;
    }

    if (seenTeams.has(row.team)) {
      errors.push(`Row ${index + 1}: Column A duplicates "${row.team}".`);
    } else {
      seenTeams.set(row.team, index);
    }
  });

  rows.forEach((row, index) => {
    if (!row.threshold) {
      return;
    }

    if (!seenTeams.has(row.threshold)) {
      errors.push(`Row ${index + 1}: Column B value "${row.threshold}" is not listed in Column A.`);
      return;
    }

    const targetIndex = seenTeams.get(row.threshold);

    if (index === rows.length - 1) {
      errors.push(`Row ${index + 1}: the final row must leave Column B blank.`);
      return;
    }

    if (targetIndex <= index) {
      errors.push(`Row ${index + 1}: Column B must point to a lower-ranked team.`);
      return;
    }

    if (targetIndex === index + 1) {
      errors.push(`Row ${index + 1}: the immediately following row is disallowed in Column B.`);
    }

    if (strictDuplicateThresholds) {
      if (seenThresholds.has(row.threshold)) {
        errors.push(
          `Row ${index + 1}: Column B repeats "${row.threshold}" and duplicate Column B values are disabled.`,
        );
      } else {
        seenThresholds.set(row.threshold, index);
      }
    }
  });

  return {
    errors,
    indexByTeam: seenTeams,
  };
}

export function parseInput(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0)
    .map(parseLine);
}

export function analyzeInput(text, alpha, options = {}) {
  const strictDuplicateThresholds = Boolean(options.strictDuplicateThresholds);
  const rows = parseInput(text);
  const { errors, indexByTeam } = validateRows(rows, alpha, strictDuplicateThresholds);

  if (errors.length > 0) {
    return {
      ok: false,
      rows,
      errors,
      warnings: [],
    };
  }

  const relationMatrix = buildRelationMatrix(rows, indexByTeam);
  const transposeMatrix = transpose(relationMatrix);
  const indifferenceMatrix = buildIndifferenceMatrix(relationMatrix);
  const tValues = buildTValues(relationMatrix);
  const equivalenceMatrix = buildEquivalenceMatrix(tValues);
  const connected = relationMatrix.reduce(
    (sum, row, rowIndex) => sum + (rowIndex < rows.length - 1 ? row[rowIndex + 1] : 0),
    0,
  ) === 0;

  if (!connected) {
    return {
      ok: false,
      rows,
      errors: [
        "The current implementation follows the connected semiorder case from the slide deck. This input fails that connectivity test.",
      ],
      warnings: [],
    };
  }

  const longestPathMatrix = buildLongestPathMatrix(relationMatrix);
  const shortestIndifferenceMatrix = buildShortestIndifferenceMatrix(indifferenceMatrix);
  const { fPlus, fMinus } = buildBounds({
    tValues,
    equivalenceMatrix,
    longestPathMatrix,
    shortestIndifferenceMatrix,
  });
  const probabilities = buildProbabilityEstimates(fPlus, fMinus, alpha);

  return {
    ok: true,
    rows,
    errors: [],
    warnings: strictDuplicateThresholds
      ? []
      : ["Duplicate Column B values are allowed by default because the original slide-deck example uses them."],
    alpha,
    connected,
    relationMatrix,
    transposeMatrix,
    indifferenceMatrix,
    tValues,
    equivalenceMatrix,
    longestPathMatrix,
    shortestIndifferenceMatrix,
    fPlus,
    fMinus,
    probabilities,
  };
}
