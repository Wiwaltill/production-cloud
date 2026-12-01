import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inferCategory, setDroppedFiles, submitDroppedDocuments, uploadInBackground, applyUploadedDocuments} from '../public/assets/upload-tools.mjs';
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


class FakeRequest {
  static last;
  upload = {};
  headers = {};
  constructor() { FakeRequest.last = this; }
  open(method, url) { this.method = method; this.url = url; }
  setRequestHeader(key, value) { this.headers[key] = value; }
  send(body) { this.body = body; }
  respond(status, response) { this.status = status; this.response = response; this.onload(); }
}
class FakeBody { constructor(form) { this.form = form; } }
const transport = {Request: FakeRequest, Body: FakeBody};
test('Background upload sends existing form via XHR with JSON negotiation and progress', async () => {
  const form = {action: '/index.php?page=production&id=1&job=2'}; const progress = [];
  const response = uploadInBackground(form, value => progress.push(value), transport);
  const request = FakeRequest.last;
  assert.equal(request.method, 'POST'); assert.equal(request.url, form.action);
  assert.equal(request.body.form, form); assert.equal(request.responseType, 'json');
  assert.equal(request.headers.Accept, 'application/json');
  assert.equal(request.headers['X-Requested-With'], 'XMLHttpRequest');
  request.upload.onprogress({lengthComputable: true, loaded: 25, total: 100});
  request.upload.onprogress({lengthComputable: true, loaded: 100, total: 100});
  const result = {ok: true, count: 1, documents: [{id: 5, html: '<article></article>'}]};
  request.respond(200, result);
  assert.equal(await response, result); assert.deepEqual(progress, [25, 100]);
});
test('Background upload exposes server validation errors without navigation', async () => {
  const response = uploadInBackground({action: '/index.php'}, () => {}, transport);
  FakeRequest.last.respond(422, {ok: false, message: 'Datei ist leer.'});
  await assert.rejects(response, /Datei ist leer/);
});
test('Background upload handles proxy body limit and non-JSON responses', async () => {
  const response = uploadInBackground({action: '/index.php'}, () => {}, transport);
  FakeRequest.last.respond(413, null); await assert.rejects(response, /Uploadlimit/);
});
test('Interrupted connection does not automatically retry possibly saved files', async () => {
  const response = uploadInBackground({action: '/index.php'}, () => {}, transport);
  FakeRequest.last.onerror(); await assert.rejects(response, /Status der Aktion unklar/);
});
function fakeDocumentList() {
  const cards = new Map(); let placeholderRemoved = false; let placeholderVisible = false;
  const createCard = html => {
    const id = Number(html); const card = {dataset: {documentId: String(id)}, matches: () => true};
    card.replaceWith = replacement => cards.set(id, replacement);
    card.remove = () => cards.delete(id);
    return card;
  };
  const existing = createCard('1'); existing.draft = 'Noch nicht gespeicherte Notiz'; cards.set(1, existing);
  const list = {
    querySelector: selector => selector === '.file-empty' ? (placeholderVisible ? {remove: () => { placeholderRemoved = true; placeholderVisible = false; }} : null) : selector === 'article.document' ? (cards.values().next().value ?? null) : cards.get(Number(selector.match(/"(\d+)"/)[1])),
    prepend: card => cards.set(Number(card.dataset.documentId), card),
    append: () => { placeholderVisible = true; }
  };
  const count = {textContent: '1'};
  const section = {querySelector: selector => selector === '[data-document-list]' ? list : count, ownerDocument: {createElement: () => ({})}};
  return {section, cards, count, existing, createCard, placeholderRemoved: () => placeholderRemoved, placeholderVisible: () => placeholderVisible};
}
test('Updating uploaded cards preserves unrelated document drafts', () => {
  const {section, cards, count, existing, createCard} = fakeDocumentList();
  applyUploadedDocuments(section, {count: 2, documents: [{id: 2, html: '2'}]}, createCard);
  assert.equal(cards.get(1), existing); assert.equal(existing.draft, 'Noch nicht gespeicherte Notiz');
  assert.equal(cards.get(2).dataset.documentId, '2'); assert.equal(count.textContent, '2');
});
test('Version upload replaces only its affected card', () => {
  const {section, cards, existing, createCard} = fakeDocumentList();
  applyUploadedDocuments(section, {count: 1, documents: [{id: 1, html: '1'}]}, createCard);
  assert.notEqual(cards.get(1), existing); assert.equal(cards.size, 1);
});
test('Malformed card response does not partially change existing list', () => {
  const fixture = fakeDocumentList();
  assert.throws(() => applyUploadedDocuments(fixture.section, {count: 3, documents: [{id: 2, html: '2'}, {id: 3, html: '4'}]}, fixture.createCard), /aktualisiert/);
  assert.equal(fixture.cards.size, 1); assert.equal(fixture.count.textContent, '1'); assert.equal(fixture.placeholderRemoved(), false);
});


test('Deleting a document removes only its card and preserves unrelated drafts', () => {
  const fixture = fakeDocumentList();
  applyUploadedDocuments(fixture.section, {count: 2, documents: [{id: 2, html: '2'}]}, fixture.createCard);
  applyUploadedDocuments(fixture.section, {count: 1, documents: [], removed: [2]}, fixture.createCard);
  assert.equal(fixture.cards.size, 1); assert.equal(fixture.cards.get(1), fixture.existing);
  assert.equal(fixture.existing.draft, 'Noch nicht gespeicherte Notiz'); assert.equal(fixture.count.textContent, '1');
});
test('Deleting last document restores empty list without reload', () => {
  const fixture = fakeDocumentList();
  applyUploadedDocuments(fixture.section, {count: 0, documents: [], removed: [1]}, fixture.createCard);
  assert.equal(fixture.cards.size, 0); assert.equal(fixture.count.textContent, '0'); assert.equal(fixture.placeholderVisible(), true);
});
test('Conflicting delete response cannot mutate existing cards', () => {
  const fixture = fakeDocumentList();
  assert.throws(() => applyUploadedDocuments(fixture.section, {count: 0, documents: [{id: 1, html: '1'}], removed: [1]}, fixture.createCard), /aktualisiert/);
  assert.equal(fixture.cards.get(1), fixture.existing);
});
