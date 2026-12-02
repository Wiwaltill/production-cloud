// Named controls (notably <input name="action">) shadow HTMLFormElement.action.
// Read the actual attribute and document URL rather than the named property.
export function formEndpoint(form) {
  const action = form.getAttribute('action');
  const doc = form.ownerDocument;
  return new URL(action || doc.URL, doc.baseURI || doc.URL).href;
}
