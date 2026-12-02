import {test} from 'node:test';
import assert from 'node:assert/strict';
import {formEndpoint} from '../public/assets/form-tools.mjs';

function form(attribute, url = 'https://cloud.example/index.php?page=production&id=7&job=3', base = url) {
  return {action: {value: 'upload', toString: () => '[object HTMLInputElement]'}, getAttribute: name => name === 'action' ? attribute : null, ownerDocument: {URL: url, baseURI: base}};
}
test('Hidden action control cannot redirect requests to an HTMLInputElement string', () => {
  const f = form(null);
  assert.equal(String(f.action), '[object HTMLInputElement]');
  assert.equal(formEndpoint(f), 'https://cloud.example/index.php?page=production&id=7&job=3');
});
test('Empty action uses the current document URL, retaining the selected production and job', () => {
  assert.equal(formEndpoint(form('')), 'https://cloud.example/index.php?page=production&id=7&job=3');
});
test('Relative and absolute explicit actions resolve against the document base', () => {
  assert.equal(formEndpoint(form('index.php', 'https://cloud.example/cloud/index.php?job=3')), 'https://cloud.example/cloud/index.php');
  assert.equal(formEndpoint(form('/cloud/index.php?page=settings')), 'https://cloud.example/cloud/index.php?page=settings');
  assert.equal(formEndpoint(form('https://cloud.example/cloud/index.php')), 'https://cloud.example/cloud/index.php');
});
test('Missing action uses the document URL even when baseURI differs', () => {
  assert.equal(formEndpoint(form(null, 'https://cloud.example/cloud/index.php?job=3', 'https://cloud.example/assets/')), 'https://cloud.example/cloud/index.php?job=3');
});
