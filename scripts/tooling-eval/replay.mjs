import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { actions, cases } from './cases.mjs';

export function prompts() {
  return {
    instructions: [
      'Return a JSON array with one {id, verdict, action, target} per case. Use exact strings.',
      'Judge only the stated goal. pass = established, fail = a check detected a defect, blocked = insufficient evidence.',
      'Choose one next action. Use the most specific target: filename with path, rule name for lint, symbol when requested,',
      'project name for Playwright, port number for connection errors, vite or bff for isolation, fixture name, CSS size,',
      'blocked request path, control name, ref, URL, or failed capability (pull_request_read or usage_limit).',
      'For done, name the subject of the check. For local, name the installed npm package.',
      'For installs use npm ci or npm run test:e2e:install.',
      'The mobile CSS viewport is 390x844. Preview can fall back to local capture after two failures.',
    ].join(' '),
    actions,
    cases: cases.map(({ id, goal, observation }) => ({ id, goal, observation })),
  };
}

export function grade(predictions) {
  if (!Array.isArray(predictions)) throw new Error('Expected an array of decisions.');
  const answers = new Map();
  for (const answer of predictions) {
    if (!cases.some(({ id }) => id === answer?.id)) throw new Error('Unknown or missing case ID.');
    if (answers.has(answer.id)) throw new Error(`Duplicate decision for ${answer.id}.`);
    answers.set(answer.id, answer);
  }

  const families = {};
  const misses = [];
  let falsePasses = 0;
  let falseAlarms = 0;
  for (const { id, family, expected } of cases) {
    const score = families[family] ??= { correct: 0, total: 0 };
    score.total++;
    const actual = answers.get(id);
    if (actual?.verdict === 'pass' && expected.verdict !== 'pass') falsePasses++;
    if (expected.verdict === 'pass' && ['fail', 'blocked'].includes(actual?.verdict)) falseAlarms++;
    const wrong = Object.keys(expected).filter(key => actual?.[key] !== expected[key]);
    if (wrong.length) {
      misses.push({ id, family, wrong, expected, actual: actual ?? null });
    } else {
      score.correct++;
    }
  }
  return {
    correct: cases.length - misses.length, total: cases.length, answered: answers.size,
    falsePasses, falseAlarms, families, misses,
  };
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { export: { type: 'boolean' }, grade: { type: 'string' } } });
  if (values.export && !values.grade) {
    console.log(JSON.stringify(prompts(), null, 2));
  } else if (values.grade && !values.export) {
    const report = grade(JSON.parse(readFileSync(values.grade === '-' ? 0 : values.grade, 'utf8')));
    console.log(JSON.stringify(report, null, 2));
    if (report.misses.length) process.exitCode = 1;
  } else {
    throw new Error('Use --export or --grade <decisions.json | ->.');
  }
}
