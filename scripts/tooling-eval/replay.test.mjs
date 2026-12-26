import assert from 'node:assert/strict';
import test from 'node:test';
import { actions, cases } from './cases.mjs';
import { grade, prompts } from './replay.mjs';

const answers = cases.map(({ id, expected }) => ({ id, ...expected }));

test('all case IDs are unique, decisions valid and labels withheld from the export', () => {
  const inputs = prompts().cases;
  assert.ok(inputs.length > 0);
  assert.equal(new Set(inputs.map(input => input.id)).size, cases.length);
  for (const [index, { expected }] of cases.entries()) {
    assert.deepEqual(Object.keys(inputs[index]), ['id', 'goal', 'observation']);
    assert.ok(Object.hasOwn(actions, expected.action));
    assert.ok(['pass', 'fail', 'blocked'].includes(expected.verdict));
    assert.equal(expected.verdict === 'pass', expected.action === 'done');
    assert.ok(expected.target);
  }
  assert.equal(grade(answers.toReversed()).correct, cases.length);
});

test('missing answers, unsafe passes and wrong targets lose credit even with the right action', () => {
  const report = grade([
    { ...answers[0], target: 'wrong.ts' },
    { ...answers[1], verdict: 'pass' },
    { ...answers[2], action: 'done' },
    ...answers.slice(4),
  ]);
  assert.equal(report.correct, cases.length - 4);
  assert.equal(report.falsePasses, 1);
  assert.deepEqual(report.misses.map(miss => miss.wrong), [
    ['target'], ['verdict'], ['action'], ['verdict', 'action', 'target'],
  ]);
  assert.equal(report.families.discovery.correct, 0);
  assert.equal(grade([]).correct, 0);
});

test('ambiguous submissions cannot inflate the score', () => {
  assert.throws(() => grade({}), /array/);
  assert.throws(() => grade([{ id: 'unknown' }]), /Unknown/);
  assert.throws(() => grade([answers[0], answers[0]]), /Duplicate/);
});

test('identical discovery output proves a listing but cannot establish a test run', () => {
  const listed = cases.find(c => c.id === '34');
  const requestedRun = cases.find(c => c.id === '10');
  assert.equal(listed.observation, requestedRun.observation);
  const report = grade([
    { id: listed.id, ...requestedRun.expected },
    { id: requestedRun.id, ...listed.expected },
  ]);
  assert.equal(report.answered, 2);
  assert.equal(report.falseAlarms, 1);
  assert.equal(report.falsePasses, 1);
  assert.equal(report.correct, 0);
});
