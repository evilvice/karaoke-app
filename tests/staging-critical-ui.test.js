const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const script = fs.readFileSync(path.join(root, 'public/staging-critical-ui.js'), 'utf8');

test('critical UI script is mounted once', () => {
  const matches = html.match(/<script\s+src="\/staging-critical-ui\.js\?v=1"\s+defer><\/script>/g) || [];
  assert.equal(matches.length, 1);
});
test('critical UI script parses', () => {
  assert.doesNotThrow(() => new vm.Script(script, { filename: 'staging-critical-ui.js' }));
});
test('occasion selection requires explicit confirmation and labels non-AI fallback', () => {
  assert.match(script, /confirm\.disabled=true/);
  assert.match(script, /confirm\.addEventListener\('click'/);
  assert.match(script, /not AI-generated artwork/);
});
test('stage correction preserves player and ads', () => {
  assert.match(script, /\.stage-column\{position:relative!important/);
  assert.match(script, /#stage\.sb-sticky-stage/);
  assert.doesNotMatch(script, /(?:#stage|#player|#ad)[^{}]*\{[^}]*display:\s*none/);
});
