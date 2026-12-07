const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const pkg = require('../package.json');

test('package scripts run JavaScript source', () => {
  assert.equal(pkg.type, 'commonjs');
  assert.equal(pkg.scripts.test, 'node --test --test-concurrency=1 "tests/**/*.test.js" "src/**/*.test.js"');
  assert.match(pkg.scripts.start, /src\/server\.js/);
  assert.match(pkg.scripts.dev, /src\/server\.js/);
  assert.match(pkg.scripts.dev, /^nodemon\s/);
  for (const command of Object.values(pkg.scripts)) assert.doesNotMatch(command, /ts-node|\btsc\b|dist\/.*\.js/);
});

test('Docker runs Node directly so it receives shutdown signals', () => {
  const dockerfile = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
  assert.match(dockerfile, /CMD\s*\[\s*"node",\s*"src\/server\.js"\s*\]/);
  assert.doesNotMatch(dockerfile, /\btsc\b/);
});
