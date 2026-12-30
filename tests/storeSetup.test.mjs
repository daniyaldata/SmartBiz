import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scrubMessage, scrubReport } from '../src/data/crashScrubber.js';
import { getPrivacyPage } from '../store/privacyPage.mjs';

test('a crash report never carries records, names or anything unexpected', () => {
  const secrets = ['Ahmed', 'علی', '0300', '45000', 'secret-token', 'ali@example.com', 'Lahore'];
  const report = scrubReport({
    event_id: 'e1', timestamp: 5, level: 'error', release: '1.0.0', platform: 'javascript',
    message: 'Ahmed',
    exception: { values: [{
      type: 'SyntaxError',
      value: 'Unexpected token in "{"name":"Ahmed", at 45000 علی',
      mechanism: { type: 'generic', handled: false, data: { party: 'Ahmed' } },
      stacktrace: { frames: [{ filename: 'app:///main.jsbundle', function: 'save', lineno: 1, colno: 22, vars: { phone: '0300' }, context_line: 'Ahmed' }] },
    }] },
    contexts: {
      device: { model: 'iPhone15,2', name: 'Ahmed\'s iPhone', family: 'iOS' },
      os: { name: 'iOS', version: '26.1' }, app: { app_version: '1.0.0' }, extra: { city: 'Lahore' },
    },
    user: { email: 'ali@example.com', ip_address: '1.2.3.4' },
    breadcrumbs: [{ message: 'Ahmed' }], extra: { biz: 'Ahmed' },
    tags: { where: 'Could not save', token: 'secret-token' }, request: { url: 'Lahore' }, server_name: 'Ahmed',
  });
  const sent = JSON.stringify(report);
  secrets.forEach(secret => assert.ok(!sent.includes(secret), secret));
  // Still says what failed, where, and on what kind of phone
  assert.equal(report.exception.values[0].type, 'SyntaxError');
  assert.deepEqual(report.exception.values[0].stacktrace.frames[0],
    { filename: 'app:///main.jsbundle', function: 'save', lineno: 1, colno: 22 });
  assert.deepEqual(report.contexts.device, { model: 'iPhone15,2', family: 'iOS' });
  assert.equal(report.tags.where, 'Could not save');
});

test('useful error messages survive, and odd ones do not break the report', () => {
  assert.equal(scrubMessage('database or disk is full'), 'database or disk is full');
  assert.equal(scrubMessage(undefined), '');
  assert.equal(scrubMessage('x'.repeat(5000)).length, 200);
  assert.deepEqual(scrubReport({}).exception, { values: [] });
});

test('the privacy page for the stores matches the policy in the app', () => {
  const saved = readFileSync(new URL('../store/privacy-policy.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(saved, getPrivacyPage(), 'run: npm run privacy-page');
});
