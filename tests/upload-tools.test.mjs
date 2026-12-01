import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inferCategory, setDroppedFiles, submitDroppedDocuments} from '../public/assets/upload-tools.mjs';
const rules = JSON.parse(readFileSync(new URL('../public/assets/category-rules.json', import.meta.url)));
const cases = JSON.parse(readFileSync(new URL('./category-cases.json', import.meta.url)));
for (const [name, mime, category] of cases) test(`Category suggestion: ${name}`, () => assert.equal(inferCategory(name, mime, rules), category));
class Transfer {
  files = [];
  items = {add: file => this.files.push(file)};
}
test('Dropped files populate the same input used by normal multipart upload', () => {
  const files = [{name: 'Band_Rider.pdf'}, {name: 'Dach.vwx'}];
  const input = {multiple: true, files: []};
  setDroppedFiles(input, files, Transfer);
  assert.deepEqual(input.files, files);
});
test('Version upload rejects dropping multiple files and preserves old selection', () => {
  const input = {multiple: false, files: [{name: 'existing.pdf'}]};
  assert.throws(() => setDroppedFiles(input, [{name: 'a'}, {name: 'b'}], Transfer), /genau eine/);
  assert.equal(input.files[0].name, 'existing.pdf');
});
test('Batch limit prevents silently dropping excess files', () => {
  const input = {multiple: true, files: []};
  assert.throws(() => setDroppedFiles(input, Array.from({length: 21}, (_, i) => ({name: String(i)})), Transfer), /20 Dateien/);
  assert.deepEqual(input.files, []);
});
test('Browser without DataTransfer gets native picker fallback', () => {
  assert.throws(() => setDroppedFiles({multiple: true}, [{name: 'test.pdf'}], null), /auswählen/);
});


function documentZone({valid = true, failSubmit = false} = {}) {
  const state = {submissions: 0, changes: 0};
  const category = {value: 'rider'};
  const input = {multiple: true, files: [], setCustomValidity: () => {}, dispatchEvent: () => state.changes++};
  const button = {};
  const form = {
    querySelector: selector => selector === 'input[type="file"]' ? input : selector === 'select[name="category"]' ? category : button,
    reportValidity: () => valid,
    requestSubmit: submitter => { if (failSubmit) throw new Error('unsupported'); assert.equal(submitter, button); state.submissions++; }
  };
  const status = {textContent: ''};
  const attributes = new Map();
  const zone = {
    open: false, dataset: {},
    querySelector: selector => selector === 'form[data-document-upload]' ? form : status,
    setAttribute: (key, value) => attributes.set(key, value),
    removeAttribute: key => attributes.delete(key)
  };
  return {zone, input, category, state, status, attributes};
}
test('Drop on collapsed document area submits immediately with automatic category', () => {
  const {zone, input, category, state, status} = documentZone();
  const files = [{name: 'Band_Rider.pdf'}];
  assert.equal(submitDroppedDocuments(zone, files, Transfer), true);
  assert.equal(zone.open, false);
  assert.deepEqual(input.files, files);
  assert.equal(category.value, 'auto');
  assert.equal(state.changes, 1);
  assert.equal(state.submissions, 1);
  assert.match(status.textContent, /hochgeladen/);
});
test('Repeated drop while upload is starting does not create duplicates', () => {
  const {zone, state, input} = documentZone();
  submitDroppedDocuments(zone, [{name: 'first.pdf'}], Transfer);
  assert.equal(submitDroppedDocuments(zone, [{name: 'second.pdf'}], Transfer), false);
  assert.equal(state.submissions, 1);
  assert.equal(input.files[0].name, 'first.pdf');
});
test('Invalid dropped batch does not trigger a request', () => {
  const {zone, state} = documentZone();
  assert.throws(() => submitDroppedDocuments(zone, Array.from({length: 21}, (_, i) => ({name: String(i)})), Transfer), /20 Dateien/);
  assert.equal(state.submissions, 0);
  assert.equal(zone.dataset.uploading, undefined);
});
test('Invalid form opens manual controls instead of submitting', () => {
  const {zone, state} = documentZone({valid: false});
  assert.equal(submitDroppedDocuments(zone, [{name: 'file.pdf'}], Transfer), false);
  assert.equal(zone.open, true);
  assert.equal(state.submissions, 0);
});
test('Failed request startup restores manual retry controls', () => {
  const {zone, state, attributes} = documentZone({failSubmit: true});
  assert.throws(() => submitDroppedDocuments(zone, [{name: 'file.pdf'}], Transfer), /Dateien speichern/);
  assert.equal(zone.open, true);
  assert.equal(zone.dataset.uploading, undefined);
  assert.equal(attributes.has('aria-busy'), false);
  assert.equal(state.submissions, 0);
});
