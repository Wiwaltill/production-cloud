const bound = new WeakSet();
const key = value => String(value).normalize('NFKC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('de');
export function historyMatches(rows, field, customer, query = '') {
  const customerKey = key(customer), queryKey = key(query), seen = new Set();
  if (field === 'contact' && !customerKey) return [];
  return rows.filter(row => {
    const valueKey = key(row.value);
    if (!valueKey || (field === 'contact' && key(row.customer) !== customerKey) || !valueKey.includes(queryKey) || seen.has(valueKey)) return false;
    seen.add(valueKey); return true;
  }).slice(0, 50).map(row => row.value);
}
export function bindProductionHistory(root = document) {
  root.querySelectorAll('[data-history-field]').forEach(host => {
    if (bound.has(host)) return; bound.add(host);
    const input = host.querySelector('input'), menu = host.querySelector('[data-history-menu]'), field = host.dataset.historyField;
    menu.id = input.id + '-suggestions'; menu.setAttribute('role', 'listbox'); menu.setAttribute('aria-label', field === 'customer' ? 'Gespeicherte Kunden' : 'Ansprechpartner dieses Kunden');
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-controls', menu.id); input.setAttribute('aria-expanded', 'false');
    let matches = [], selected = -1, choosing = false;
    const close = () => { menu.hidden = true; menu.replaceChildren(); selected = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
    const choose = index => {
      if (matches[index] === undefined) return;
      input.value = matches[index]; close(); choosing = true;
      input.dispatchEvent(new Event('input', {bubbles:true})); input.dispatchEvent(new Event('change', {bubbles:true})); choosing = false;
      input.focus({preventScroll:true});
    };
    const show = (query = input.value) => {
      close();
      const source = input.form.querySelector(field === 'customer' ? '#production-customers' : '#production-contacts');
      matches = historyMatches([...source?.options || []].map(option => ({value:option.value, customer:option.dataset.customer})), field, input.form.elements.customer.value, query);
      if (!matches.length) return;
      matches.forEach((value, index) => {
        const option = document.createElement('div'); option.className = 'dropdown-item'; option.id = menu.id + '-' + index;
        option.setAttribute('role','option'); option.setAttribute('aria-selected','false'); option.textContent = value;
        option.addEventListener('pointerdown', event => event.preventDefault()); option.addEventListener('click', () => choose(index)); menu.append(option);
      });
      menu.hidden = false; menu.classList.remove('above'); menu.scrollTop = 0;
      const bounds = input.getBoundingClientRect(), viewport = globalThis.visualViewport;
      const below = (viewport?.height ?? innerHeight) + (viewport?.offsetTop ?? 0) - bounds.bottom;
      const above = bounds.top - (viewport?.offsetTop ?? 0) - 64;
      menu.classList.toggle('above', below < menu.offsetHeight + 4 && above > below);
      input.setAttribute('aria-expanded','true');
    };
    input.addEventListener('focusin', () => show(''));
    input.addEventListener('click', () => { if(menu.hidden) show(''); });
    input.addEventListener('input', event => { if(!choosing && !event.isComposing) show(); });
    input.addEventListener('keydown', event => {
      if(event.isComposing) return;
      if(event.key === 'Escape' || event.key === 'Tab'){ if(event.key === 'Escape') event.preventDefault(); close(); }
      else if(event.key === 'ArrowDown' || event.key === 'ArrowUp'){
        if(menu.hidden) show(); if(menu.hidden) return; event.preventDefault();
        selected = selected < 0 ? (event.key === 'ArrowDown' ? 0 : matches.length-1) : (selected + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
        [...menu.children].forEach((option,index) => { option.classList.toggle('active', index === selected); option.setAttribute('aria-selected', String(index === selected)); });
        input.setAttribute('aria-activedescendant', menu.children[selected].id); menu.children[selected].scrollIntoView({block:'nearest'});
      } else if(event.key === 'Enter' && !menu.hidden && selected >= 0){event.preventDefault(); choose(selected);}
    });
    host.addEventListener('focusout', event => { if(!host.contains(event.relatedTarget)) close(); });
    host.ownerDocument.addEventListener('pointerdown', event => { if(!host.contains(event.target)) close(); });
    input.form.addEventListener('reset', close);
  });
}
