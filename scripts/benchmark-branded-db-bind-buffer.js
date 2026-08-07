#!/usr/bin/env node

const { performance } = require('node:perf_hooks');

const BATCH_SIZE = 40;
const COLUMN_COUNT = 21;
const FOOD_COUNT = 58_660;
const RUNS = 25;

const foods = Array.from({ length: FOOD_COUNT }, (_, index) => ({
  id: `food-${index}`,
  name: `Food ${index}`,
  calories: index % 500,
}));

function rowValues(food) {
  return [
    food.id,
    food.name,
    food.calories,
    1,
    2,
    3,
    null,
    100,
    100,
    'g',
    null,
    null,
    null,
    null,
    'branded_database',
    'AU',
    null,
    null,
    null,
    null,
    '2026-08-07T00:00:00.000Z',
  ];
}

function previousBindConstruction() {
  let checksum = 0;
  let transientArrays = 0;
  for (let offset = 0; offset < foods.length; offset += BATCH_SIZE) {
    const batch = foods.slice(offset, offset + BATCH_SIZE);
    transientArrays += 1;
    const params = batch.flatMap((food) => {
      transientArrays += 1;
      return rowValues(food);
    });
    transientArrays += 1;
    checksum += params.length;
  }
  return { checksum, transientArrays };
}

function reusedBindBufferConstruction() {
  const buffer = new Array(BATCH_SIZE * COLUMN_COUNT);
  let checksum = 0;
  for (let offset = 0; offset < foods.length; offset += BATCH_SIZE) {
    const batchLength = Math.min(BATCH_SIZE, foods.length - offset);
    for (let rowIndex = 0; rowIndex < batchLength; rowIndex += 1) {
      const food = foods[offset + rowIndex];
      const targetOffset = rowIndex * COLUMN_COUNT;
      buffer[targetOffset] = food.id;
      buffer[targetOffset + 1] = food.name;
      buffer[targetOffset + 2] = food.calories;
      for (let columnIndex = 3; columnIndex < COLUMN_COUNT; columnIndex += 1) {
        buffer[targetOffset + columnIndex] = columnIndex;
      }
    }
    const lastRowOffset = (batchLength - 1) * COLUMN_COUNT;
    for (let rowIndex = batchLength; rowIndex < BATCH_SIZE; rowIndex += 1) {
      const targetOffset = rowIndex * COLUMN_COUNT;
      for (let columnIndex = 0; columnIndex < COLUMN_COUNT; columnIndex += 1) {
        buffer[targetOffset + columnIndex] = buffer[lastRowOffset + columnIndex];
      }
    }
    checksum += buffer.length;
  }
  return { checksum, transientArrays: 1 };
}

function measure(work) {
  work();
  const samples = [];
  let result;
  for (let run = 0; run < RUNS; run += 1) {
    const startedAt = performance.now();
    result = work();
    samples.push(performance.now() - startedAt);
  }
  samples.sort((left, right) => left - right);
  return { ...result, medianMs: samples[Math.floor(samples.length / 2)] };
}

const previous = measure(previousBindConstruction);
const reused = measure(reusedBindBufferConstruction);
if (previous.checksum < FOOD_COUNT * COLUMN_COUNT || reused.checksum < previous.checksum) {
  throw new Error('Benchmark work was unexpectedly elided');
}

console.table({
  previous: {
    medianMs: previous.medianMs.toFixed(3),
    transientArraysPerRun: previous.transientArrays,
  },
  reused: {
    medianMs: reused.medianMs.toFixed(3),
    transientArraysPerRun: reused.transientArrays,
  },
});
console.log(
  `Median bind-construction reduction: ${(
    ((previous.medianMs - reused.medianMs) / previous.medianMs) *
    100
  ).toFixed(1)}%`
);
