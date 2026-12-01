import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inferCategory, setDroppedFiles} from '../public/assets/upload-tools.mjs';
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
