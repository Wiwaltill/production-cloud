import {test} from 'node:test';
import {setImmediate} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inferCategory, setDroppedFiles, submitDroppedDocuments, uploadInBackground, uploadSelectionInBackground, applyUploadedDocuments} from '../public/assets/upload-tools.mjs';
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
test('Large dropped selections are accepted without a 20-file cap', () => {
 const input = {multiple: true};const files=Array.from({length:75},(_,i)=>({name:String(i)}));setDroppedFiles(input,files,Transfer);assert.equal(input.files.length,75);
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
test('Empty dropped selection does not trigger a request', () => {
 const {zone,state}=documentZone();assert.throws(()=>submitDroppedDocuments(zone,[],Transfer),/Datei auswählen/);assert.equal(state.submissions,0);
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
function fakeForm(path, values = []) {
  const url = new URL(path, 'https://cloud.example').href;
  return {action: {value: 'upload'}, getAttribute: () => null, ownerDocument: {URL: url, baseURI: url}, values};
}
const transport = {Request: FakeRequest, Body: FakeBody};
test('Background upload sends existing form via XHR with JSON negotiation and progress', async () => {
  const form = fakeForm('/index.php?page=production&id=1&job=2'); const progress = [];
  const response = uploadInBackground(form, value => progress.push(value), transport);
  const request = FakeRequest.last;
  assert.equal(request.method, 'POST'); assert.equal(request.url, form.ownerDocument.URL);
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
  const response = uploadInBackground(fakeForm('/index.php'), () => {}, transport);
  FakeRequest.last.respond(422, {ok: false, message: 'Datei ist leer.'});
  await assert.rejects(response, /Datei ist leer/);
});
test('Background upload handles proxy body limit and non-JSON responses', async () => {
  const response = uploadInBackground(fakeForm('/index.php'), () => {}, transport);
  FakeRequest.last.respond(413, null); await assert.rejects(response, /Uploadlimit/);
});
test('Interrupted connection does not automatically retry possibly saved files', async () => {
  const response = uploadInBackground(fakeForm('/index.php'), () => {}, transport);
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

class SelectionBody {
  constructor(form) { this.values = form ? [...form.values] : []; }
  append(key, value) { this.values.push([key, value]); }
  get(key) { return this.values.find(([name]) => name === key)?.[1] ?? null; }
  getAll(key) { return this.values.filter(([name]) => name === key).map(([, value]) => value); }
  entries() { return this.values.values(); }
}
function sixPhotoForm() {
  const files = Array.from({length: 6}, (_, i) => ({name: `Photo_${i + 1}.jpg`, size: 12 * 1024 * 1024}));
  return {files, form: fakeForm('/index.php?job=1', [['action', 'upload'], ['csrf', 'token'], ['production_id', '1'], ['job_id', '1'], ['category', 'auto'], ['title', 'Ignored for a multi selection'], ...files.map(file => ['file[]', file])])};
}
test('Six dropped photos send six sequential requests with immediate acknowledgements and stable metadata', async () => {
  const {form, files} = sixPhotoForm(); const requests = [], saved = [], progress = [];
  class Request extends FakeRequest { constructor() { super(); requests.push(this); } }
  const pending = uploadSelectionInBackground(form, (percent, detail) => progress.push({percent, detail}), {Request, Body: SelectionBody, onSaved: result => saved.push(result.documents[0].id)});
  for (let i = 0; i < 6; i++) {
    assert.equal(requests.length, i + 1);
    assert.deepEqual(requests[i].body.getAll('file[]'), [files[i]]);
    assert.equal(requests[i].body.get('csrf'), 'token'); assert.equal(requests[i].body.get('job_id'), '1');
    assert.equal(requests[i].body.get('category'), 'auto'); assert.equal(requests[i].body.get('title'), null);
    requests[i].upload.onprogress({lengthComputable: true, loaded: 100, total: 100});
    requests[i].respond(200, {ok: true, count: i + 1, documents: [{id: i + 1, html: 'card'}]});
    await setImmediate();
    assert.equal(saved.length, i + 1);
  }
  assert.equal((await pending).message, '6 Dateien gespeichert.');
  assert.deepEqual(saved, [1, 2, 3, 4, 5, 6]); assert.equal(progress.at(-1).percent, 100);
  assert.equal(progress.at(-1).detail.name, 'Photo_6.jpg');
});
test('A failed photo stops the queue, reports HTTP status and excludes acknowledged files from retry selection', async () => {
  const {form, files} = sixPhotoForm(); const requests = [], saved = [];
  class Request extends FakeRequest { constructor() { super(); requests.push(this); } }
  const pending = uploadSelectionInBackground(form, () => {}, {Request, Body: SelectionBody, onSaved: result => saved.push(result.documents[0].id)});
  const rejected = assert.rejects(pending, error => {
    assert.match(error.message, /1 von 6/); assert.match(error.message, /Photo_2/); assert.match(error.message, /HTTP 500/);
    assert.deepEqual(error.remainingFiles, files.slice(1)); return true;
  });
  requests[0].respond(200, {ok: true, count: 1, documents: [{id: 1, html: 'card'}]});
  await setImmediate(); requests[1].respond(500, null);
  await rejected; assert.equal(requests.length, 2); assert.deepEqual(saved, [1]);
});
test('A display error after acknowledgement never reselects an already saved file', async () => {
  const {form, files} = sixPhotoForm();
  const pending = uploadSelectionInBackground(form, () => {}, {Request: FakeRequest, Body: SelectionBody, onSaved() { throw new Error('DOM failure'); }});
  const rejected = assert.rejects(pending, error => { assert.match(error.message, /Datei gespeichert/); assert.deepEqual(error.remainingFiles, files.slice(1)); return true; });
  FakeRequest.last.respond(200, {ok: true, count: 1, documents: []}); await rejected;
});
test('Single-file uploads retain their custom title and version uploads are not split', async () => {
  const {form} = sixPhotoForm(); form.values = form.values.filter(([name]) => name !== 'file[]');
  form.values.push(['file', {name: 'new-version.jpg'}], ['document_id', '7']);
  const pending = uploadSelectionInBackground(form, () => {}, {Request: FakeRequest, Body: SelectionBody});
  assert.equal(FakeRequest.last.body.get('title'), 'Ignored for a multi selection');
  assert.equal(FakeRequest.last.body.get('document_id'), '7');
  FakeRequest.last.respond(200, {ok: true, count: 1, documents: [], message: 'Datei gespeichert.'});
  assert.equal((await pending).message, 'Datei gespeichert.');
});

test('Cancellation aborts the active request, preserves acknowledgements and stops the queue', async () => {
  const {form, files}=sixPhotoForm(),requests=[],saved=[],controller=new AbortController();
  class Request extends FakeRequest {constructor(){super();requests.push(this);}abort(){this.aborted=true;this.onabort();}}
  const pending=uploadSelectionInBackground(form,()=>{},{Request,Body:SelectionBody,signal:controller.signal,onSaved:result=>saved.push(result.count)});
  const rejected=assert.rejects(pending,error=>{assert.equal(error.cancelled,true);assert.match(error.message,/1 von 6 Dateien bestätigt/);assert.match(error.message,/bereits gespeichert/);assert.deepEqual(error.remainingFiles,files.slice(1));return true;});
  requests[0].respond(200,{ok:true,count:1,documents:[]});await setImmediate();
  controller.abort();await rejected;
  assert.equal(requests.length,2);assert.equal(requests[1].aborted,true);assert.equal(requests[0].aborted,undefined);assert.deepEqual(saved,[1]);
});
test('Cancellation before starting a request never sends it, including between files', async () => {
  for(const before of [true,false]){
    const {form}=sixPhotoForm(),controller=new AbortController(),requests=[];
    class Request extends FakeRequest {constructor(){super();requests.push(this);}abort(){this.onabort();}}
    if(before)controller.abort();
    const pending=uploadSelectionInBackground(form,()=>{},{Request,Body:SelectionBody,signal:controller.signal,onSaved:()=>controller.abort()});
    const rejected=assert.rejects(pending,error=>error.cancelled===true);
    if(!before)requests[0].respond(200,{ok:true,count:1,documents:[]});
    await rejected;assert.equal(requests.length,before?0:1);
  }
});
test('A single file upload can be cancelled without issuing a retry', async () => {
  const {form}=sixPhotoForm();form.values=form.values.filter(([name,value])=>name!=='file[]'||value.name==='Photo_1.jpg');
  const controller=new AbortController();
  class Request extends FakeRequest {abort(){this.onabort();}}
  const pending=uploadSelectionInBackground(form,()=>{},{Request,Body:SelectionBody,signal:controller.signal});
  const rejected=assert.rejects(pending,error=>error.cancelled===true&&/0 von 1/.test(error.message));controller.abort();await rejected;
});
