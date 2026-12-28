'use strict';

/*
  The update window's page. It draws the view object the main process sends (util/updateWindowView.js)
  and reports clicks; it decides nothing. Every text, release notes included, is set as textContent.
*/
(function () {
  const bridge = window.awUpdate;
  const byId = (id) => document.getElementById(id);
  let primary = null;

  function setText(id, text) {
    const node = byId(id);
    node.textContent = text || '';
    node.hidden = !text;
  }

  function renderProgress(progress) {
    const box = byId('progress');
    box.hidden = !progress;
    if (!progress) return;
    box.classList.toggle('indeterminate', Boolean(progress.indeterminate));
    box.querySelector('.fill').style.transform = progress.indeterminate ? '' : `scaleX(${Math.max(0, Math.min(100, progress.percent)) / 100})`;
    byId('progress-detail').textContent = progress.detail || '';
    byId('progress-percent').textContent = progress.indeterminate ? '' : progress.percentText || '';
  }

  function textNode(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  }

  // A note's subject is a title over the rest of it (util/noteLead.js).
  function itemNode(block) {
    if (!block.lead) return textNode('li', '', block.text);
    const node = document.createElement('li');
    const lead = textNode('span', 'lead', block.lead);
    if (block.issues) lead.append(' ', textNode('span', 'issues', block.issues));
    node.append(lead, textNode('span', 'detail', block.body));
    return node;
  }

  // Consecutive items share one list; a release's number and its summary share one header.
  function renderNotes(notes) {
    const section = byId('notes');
    section.hidden = !notes;
    if (!notes) return;
    section.setAttribute('aria-label', notes.title);
    const body = byId('notes-body');
    body.replaceChildren();
    let list = null;
    let hero = null;
    for (const block of notes.blocks) {
      if (block.kind === 'item') {
        if (!list) list = body.appendChild(document.createElement('ul'));
        list.appendChild(itemNode(block));
        hero = null;
        continue;
      }
      list = null;
      if (block.kind === 'version') {
        hero = body.appendChild(document.createElement('header'));
        hero.appendChild(textNode('h2', '', block.text));
      } else if (block.kind === 'heading') {
        hero = null;
        body.appendChild(textNode('h3', '', block.text));
      } else {
        (hero || body).appendChild(textNode('p', '', block.text));
      }
    }
    if (!notes.blocks.length) body.appendChild(textNode('p', '', notes.empty));
    byId('notes-link').textContent = notes.link;
  }

  const autoChecked = () => !byId('auto-option').hidden && byId('auto-check').checked;

  // The box starts as the setting is; a redraw then keeps what the user made of it.
  function renderAutoOption(option) {
    const appearing = Boolean(option) && byId('auto-option').hidden;
    byId('auto-option').hidden = !option;
    if (!option) return;
    byId('auto-label').textContent = option.label;
    if (appearing) byId('auto-check').checked = option.checked === true;
  }

  // Drawn again at every percent: buttons that did not change keep their focus and a press under way.
  let drawnActions = '';
  function renderActions(actions) {
    const wanted = JSON.stringify(actions);
    if (wanted === drawnActions) return;
    drawnActions = wanted;
    const footer = byId('actions');
    footer.replaceChildren();
    primary = null;
    for (const action of actions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `action ${action.kind}`;
      button.textContent = action.label;
      button.addEventListener('click', () => bridge.act(action.id === 'install' && autoChecked() ? 'install-auto' : action.id));
      footer.appendChild(button);
      if (action.kind === 'primary') primary = button;
    }
  }

  function render(view) {
    if (!view) return;
    document.documentElement.lang = view.locale;
    document.body.dataset.phase = view.phase;
    byId('title').textContent = view.title;
    byId('meta').textContent = view.meta || '';
    setText('message', view.message);
    renderProgress(view.progress);
    renderNotes(view.notes);
    renderAutoOption(view.autoOption);
    renderActions(view.actions);
    byId('close').title = view.close;
    byId('close').setAttribute('aria-label', view.close);
  }

  byId('close').addEventListener('click', () => bridge.act('dismiss'));
  byId('notes-link').addEventListener('click', () => bridge.act('notes'));
  // Enter answers with the main button unless another one has the keyboard focus; Escape closes.
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') bridge.act('dismiss');
    if (event.key === 'Enter' && primary && !document.activeElement?.matches('button')) primary.click();
  });
  bridge.onView(render);
  bridge.ready();
})();
