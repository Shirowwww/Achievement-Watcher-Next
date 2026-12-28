'use strict';

const { ipcRenderer } = require('electron');

const template = `
    
    <link rel="stylesheet" href="../resources/css/normalize.css" type="text/css"/>
    <link rel="stylesheet" href="../resources/css/fontawesome.css" type="text/css"/>
    <link rel="stylesheet" href="../resources/css/common.css" type="text/css" />
    <link rel="stylesheet" href="../resources/css/titlebar.css" type="text/css" />

    <div class="sf-indicator">
    <ul id="watchdog-status" class="sf-indicator"><span class="status-chip"><span class="status-dot status-orange status-pulse"></span></span><span class="status-text"></span> <span id="start-watchdog"></span><span id="update-status" hidden><i class="fas fa-arrow-alt-circle-down" aria-hidden="true"></i><span class="update-text"></span><span class="update-track"><span class="update-fill"></span></span><span id="update-cancel" role="button" tabindex="0"><i class="fas fa-times" aria-hidden="true"></i></span></span></ul>
    </div>
    <ul id="window-controls">
      <li id="btn-close" role="button" tabindex="0" data-lang-attr="title:windowControls.close aria-label:windowControls.close"><i class="fas fa-times"></i></li>
      <li id="btn-maximize" role="button" tabindex="0" data-lang-attr="title:windowControls.maximize aria-label:windowControls.maximize"><i class="far fa-window-maximize"></i></li>
      <li id="btn-minimize" role="button" tabindex="0" data-lang-attr="title:windowControls.minimize aria-label:windowControls.minimize"><i class="far fa-window-minimize"></i></li>
      <li id="btn-settings" role="button" tabindex="0" data-lang-attr="title:settings.title aria-label:settings.title"><i class="fas fa-cog"></i></li>
      <li id="btn-refresh" role="button" tabindex="0" data-lang-attr="title:refreshLibrary aria-label:refreshLibrary"><i class="fas fa-sync-alt"></i></li>
    </ul>
`;

export default class titleBar extends HTMLElement {
  constructor() {
    super();

    this.attachShadow({ mode: 'open' }).innerHTML = template;

    this.closeBtn = this.shadowRoot.querySelector('#btn-close');
    this.maximizeBtn = this.shadowRoot.querySelector('#btn-maximize');
    this.settingsBtn = this.shadowRoot.querySelector('#btn-settings');
    this.refreshBtn = this.shadowRoot.querySelector('#btn-refresh');
    this.minimizeBtn = this.shadowRoot.querySelector('#btn-minimize');
    this.watchdogBtn = this.shadowRoot.querySelector('#start-watchdog');
    this.updateCancelBtn = this.shadowRoot.querySelector('#update-cancel');
    this.watchdogBtn.setAttribute('role', 'button');
    this.watchdogBtn.tabIndex = 0;
    this.onClose = () => this.close();
    this.onMaximize = () => this.maximize();
    // pointer-events: none keeps the mouse out while Settings is open; the keyboard needs the guard.
    this.onSettings = () => {
      if (!this.inSettings) this.settings();
    };
    // Enter and Space press a focused control, the way a native button would.
    this.onPressKey = (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      event.currentTarget.click();
    };
    // The library rescan lives in ui/refresh.js (F5); the button only asks for it.
    this.onRefresh = (event) => {
      if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (!this.inSettings) this.dispatchEvent(new CustomEvent('refresh-library'));
    };
    this.onMinimize = () => this.minimize();
    this.onStartWatchdog = () => {
      if (!this.inSettings) this.start_watchdog();
    };
    this.onCancelUpdate = (event) => {
      // Keyboard reachable: the chip is the only place a download in flight can be stopped from.
      if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      event.stopPropagation();
      this.cancel_update();
    };
    // The rest of the chip brings back the update window (release notes, progress, "install now").
    this.updateChip = this.shadowRoot.querySelector('#update-status');
    this.updateChip.setAttribute('role', 'button');
    this.updateChip.tabIndex = 0;
    this.onOpenUpdate = (event) => {
      if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      ipcRenderer.invoke('open-update-window').catch(() => {});
    };
    // Compact profile: the status words leave the bar for this tooltip, shown on hover and focus.
    this.statusChip = this.shadowRoot.querySelector('.status-chip');
    this.onStatusShow = () => this.showStatusTip();
    this.onStatusHide = (event) => {
      if (event.type !== 'keydown' || event.key === 'Escape') this.hideStatusTip();
    };
  }

  // Drawn in the page, not the shadow root: #watchdog-status clips to the 30px bar.
  showStatusTip() {
    if (!this.hasAttribute('compact') || !this.statusChip.dataset.label) return;
    clearTimeout(this.statusTipTimer);
    let tip = this.statusTip;
    if (!tip || !tip.isConnected) {
      tip = this.statusTip = document.createElement('div');
      tip.className = 'status-tip';
      tip.setAttribute('role', 'tooltip');
      tip.append(document.createElement('strong'), document.createElement('span'));
      document.body.append(tip);
    }
    tip.classList.remove('is-closing');
    tip.firstChild.textContent = this.statusChip.dataset.label;
    tip.lastChild.textContent = this.statusChip.dataset.detail || '';
    const rect = this.statusChip.getBoundingClientRect();
    tip.style.top = `${Math.round(rect.bottom + 6)}px`;
    tip.style.left = `${Math.round(rect.left + 4)}px`;
    void tip.offsetWidth;
    tip.classList.add('is-open');
  }

  hideStatusTip() {
    const tip = this.statusTip;
    if (!tip || !tip.classList.contains('is-open')) return;
    tip.classList.remove('is-open');
    tip.classList.add('is-closing');
    // A timer rather than transitionend, which a hidden window may never send.
    this.statusTipTimer = setTimeout(() => tip.remove(), 100);
  }

  /* Life Cycle */
  connectedCallback() {
    this.closeBtn.addEventListener('click', this.onClose);
    this.maximizeBtn.addEventListener('click', this.onMaximize);
    this.settingsBtn.addEventListener('click', this.onSettings);
    this.refreshBtn.addEventListener('click', this.onRefresh);
    this.refreshBtn.addEventListener('keydown', this.onRefresh);
    this.minimizeBtn.addEventListener('click', this.onMinimize);
    this.watchdogBtn.addEventListener('click', this.onStartWatchdog);
    for (const button of this.pressables()) button.addEventListener('keydown', this.onPressKey);
    this.updateCancelBtn.addEventListener('click', this.onCancelUpdate);
    this.updateCancelBtn.addEventListener('keydown', this.onCancelUpdate);
    this.updateChip.addEventListener('click', this.onOpenUpdate);
    this.updateChip.addEventListener('keydown', this.onOpenUpdate);
    for (const type of ['mouseenter', 'focus']) this.statusChip.addEventListener(type, this.onStatusShow);
    for (const type of ['mouseleave', 'blur', 'keydown']) this.statusChip.addEventListener(type, this.onStatusHide);

    const defaults = [ipcRenderer.invoke('win-isMinimizable'), ipcRenderer.invoke('win-isMaximizable')];
    Promise.allSettled(defaults).then(([isMinimizable, isMaximizable]) => {
      if (isMinimizable.value === true) this.setAttribute('minimizable', '');
      if (isMaximizable.value === true) this.setAttribute('maximizable', '');
      this.update();
    });
  }

  disconnectedCallback() {
    this.closeBtn.removeEventListener('click', this.onClose);
    this.maximizeBtn.removeEventListener('click', this.onMaximize);
    this.settingsBtn.removeEventListener('click', this.onSettings);
    this.refreshBtn.removeEventListener('click', this.onRefresh);
    this.refreshBtn.removeEventListener('keydown', this.onRefresh);
    this.minimizeBtn.removeEventListener('click', this.onMinimize);
    this.watchdogBtn.removeEventListener('click', this.onStartWatchdog);
    for (const button of this.pressables()) button.removeEventListener('keydown', this.onPressKey);
    this.updateCancelBtn.removeEventListener('click', this.onCancelUpdate);
    this.updateCancelBtn.removeEventListener('keydown', this.onCancelUpdate);
    this.updateChip.removeEventListener('click', this.onOpenUpdate);
    this.updateChip.removeEventListener('keydown', this.onOpenUpdate);
    for (const type of ['mouseenter', 'focus']) this.statusChip.removeEventListener(type, this.onStatusShow);
    for (const type of ['mouseleave', 'blur', 'keydown']) this.statusChip.removeEventListener(type, this.onStatusHide);
    this.hideStatusTip();
  }

  /* Update */

  static get observedAttributes() {
    return ['maximizable', 'minimizable', 'insettings', 'compact'];
  }

  attributeChangedCallback() {
    this.update();
  }

  // Controls that take Enter and Space; refresh has its own handler.
  pressables() {
    return [this.closeBtn, this.maximizeBtn, this.minimizeBtn, this.settingsBtn, this.watchdogBtn];
  }

  update() {
    this.maximizeBtn.style.display = this.hasAttribute('maximizable') ? 'inline-flex' : 'none';
    this.minimizeBtn.style.display = this.hasAttribute('minimizable') ? 'inline-flex' : 'none';
    const disabled = this.hasAttribute('insettings');
    this.settingsBtn.style.pointerEvents = disabled ? 'none' : 'initial';
    this.refreshBtn.style.pointerEvents = disabled ? 'none' : 'initial';
    this.watchdogBtn.style.pointerEvents = disabled ? 'none' : 'initial';
    // Out of the tab order while Settings covers the window, so Tab does not land behind it.
    for (const button of [this.settingsBtn, this.refreshBtn]) button.tabIndex = disabled ? -1 : 0;
    // A focusable, named dot only while it stands alone; with its words beside it, it is decoration.
    const compact = this.hasAttribute('compact');
    if (compact) {
      this.statusChip.tabIndex = 0;
      this.statusChip.setAttribute('role', 'img');
    } else {
      this.statusChip.removeAttribute('tabindex');
      this.statusChip.removeAttribute('role');
      this.hideStatusTip();
    }
  }

  /* Getter/Setter */
  get maximizable() {
    return this.hasAttribute('maximizable');
  }

  set maximizable(isMaximizable) {
    if (isMaximizable) {
      this.setAttribute('maximizable', '');
    } else {
      this.removeAttribute('maximizable');
    }
  }

  get minimizable() {
    return this.hasAttribute('minimizable');
  }

  set minimizable(isMinimizable) {
    if (isMinimizable) {
      this.setAttribute('minimizable', '');
    } else {
      this.removeAttribute('minimizable');
    }
  }

  get inSettings() {
    return this.hasAttribute('inSettings');
  }

  set inSettings(isInSettings) {
    if (isInSettings) {
      this.setAttribute('inSettings', '');
    } else {
      this.removeAttribute('inSettings');
    }
  }

  /* Custom method */
  close() {
    ipcRenderer.invoke('win-close');
  }

  maximize() {
    ipcRenderer.invoke('win-maximize');
  }

  settings() {
    this.dispatchEvent(new CustomEvent('open-settings'));
  }

  minimize() {
    ipcRenderer.invoke('win-minimize');
  }

  start_watchdog() {
    ipcRenderer.invoke('start-watchdog');
  }

  // The main process answers by broadcasting the new state, so the chip is never updated from a
  // guess here - if the download had already finished, the chip simply moves on to "ready".
  cancel_update() {
    ipcRenderer.invoke('cancel-update-download').catch(() => {});
  }
}
