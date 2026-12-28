// Minimal DOM stand-in for testing thin documentation UI adapters in Bun.

type Listener = (event: FakeEvent) => void;

export interface FakeEvent {
  type: string;
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  target: unknown;
  defaultPrevented: boolean;
  propagationStopped: boolean;
  preventDefault(): void;
  stopPropagation(): void;
}

export function createEvent(type: string, init: Partial<FakeEvent> = {}): FakeEvent {
  const ev: FakeEvent = {
    type,
    target: init.target ?? null,
    key: init.key,
    ctrlKey: init.ctrlKey,
    metaKey: init.metaKey,
    shiftKey: init.shiftKey,
    defaultPrevented: false,
    propagationStopped: false,
    preventDefault() {
      ev.defaultPrevented = true;
    },
    stopPropagation() {
      ev.propagationStopped = true;
    },
  };
  return ev;
}

function matchesSimpleSelector(el: FakeElement, sel: string): boolean {
  const trimmed = sel.trim();
  if (!trimmed) return false;

  // Attribute selector support: [attr], [attr="val"]
  let rest = trimmed;
  const attrs: Array<[string, string | null]> = [];
  rest = rest.replace(/\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/g, (_m, name, val) => {
    attrs.push([name, val ?? null]);
    return '';
  });

  // ID
  let id: string | null = null;
  rest = rest.replace(/#([a-zA-Z0-9_-]+)/g, (_m, v) => {
    id = v;
    return '';
  });

  // Classes
  const classes: string[] = [];
  rest = rest.replace(/\.([a-zA-Z0-9_-]+)/g, (_m, v) => {
    classes.push(v);
    return '';
  });

  // Tag
  const tag = rest.trim().toLowerCase();
  if (tag && el.tagName.toLowerCase() !== tag) return false;
  if (id && el.id !== id) return false;
  for (const cls of classes) {
    if (!el.classList.contains(cls)) return false;
  }
  for (const [name, expected] of attrs) {
    const actual = el.getAttribute(name);
    if (actual === null) return false;
    if (expected !== null && actual !== expected) return false;
  }
  return true;
}

function matchesSelectorList(el: FakeElement, selectorList: string): boolean {
  return selectorList.split(',').some((s) => matchesSimpleSelector(el, s));
}

function dataKeyToAttr(key: string): string {
  return 'data-' + key.replace(/([A-Z])/g, '-$1').toLowerCase();
}

export class FakeElement {
  tagName: string;
  id = '';
  children: FakeElement[] = [];
  parentNode: FakeElement | null = null;
  attributes = new Map<string, string>();
  listeners = new Map<string, Listener[]>();
  style: Record<string, string> = {};
  disabled = false;
  checked = false;
  value = '';
  scrollTop = 0;
  private _text = '';
  private _innerHTML = '';
  private _ownerDoc: FakeDocument;
  private _classSet = new Set<string>();
  options: Array<{ value: string }> = [];
  dataset: Record<string, string>;
  classList: {
    add(...names: string[]): void;
    remove(...names: string[]): void;
    contains(name: string): boolean;
    toggle(name: string, force?: boolean): boolean;
  };

  constructor(tagName: string, ownerDoc: FakeDocument) {
    this.tagName = tagName.toUpperCase();
    this._ownerDoc = ownerDoc;

    const self = this;
    this.dataset = new Proxy(
      {},
      {
        get(_t, prop: string) {
          return self.attributes.get(dataKeyToAttr(prop));
        },
        set(_t, prop: string, value: string) {
          self.attributes.set(dataKeyToAttr(prop), String(value));
          return true;
        },
        deleteProperty(_t, prop: string) {
          self.attributes.delete(dataKeyToAttr(prop));
          return true;
        },
      }
    );

    this.classList = {
      add(...names: string[]) {
        names.forEach((n) => self._classSet.add(n));
      },
      remove(...names: string[]) {
        names.forEach((n) => self._classSet.delete(n));
      },
      contains(name: string) {
        return self._classSet.has(name);
      },
      toggle(name: string, force?: boolean) {
        const next = force !== undefined ? force : !self._classSet.has(name);
        if (next) self._classSet.add(name);
        else self._classSet.delete(name);
        return next;
      },
    };
  }

  get className(): string {
    return Array.from(this._classSet).join(' ');
  }

  get isConnected(): boolean {
    return this === this._ownerDoc.body || Boolean(this.parentNode?.isConnected);
  }

  get hidden(): boolean {
    return this.attributes.has('hidden');
  }
  set hidden(value: boolean) {
    if (value) this.setAttribute('hidden', '');
    else this.removeAttribute('hidden');
  }
  set className(val: string) {
    this._classSet = new Set(String(val || '').split(/\s+/).filter(Boolean));
  }

  get textContent(): string {
    if (this.children.length > 0 && !this._text) {
      return this.children.map((c) => c.textContent).join('');
    }
    return this._text;
  }
  set textContent(val: string) {
    this._text = String(val ?? '');
    this._innerHTML = '';
    this.children = [];
  }

  get innerHTML(): string {
    return this._innerHTML;
  }
  set innerHTML(html: string) {
    this._innerHTML = String(html ?? '');
    this._text = '';
    this.children = [];
    // Parse simple nested elements useful for palette rows, copy buttons, and icon <use> tags.
    const useMatch = this._innerHTML.match(/<use\s+href="([^"]*)"/);
    if (useMatch) {
      const use = new FakeElement('use', this._ownerDoc);
      use.setAttribute('href', useMatch[1]);
      this.append(use);
    }
    const spanMatch = this._innerHTML.match(/<span(?:\s+class="[^"]*")?>([^<]*)<\/span>/);
    if (spanMatch && !this._innerHTML.includes('palette-item-title')) {
      const span = new FakeElement('span', this._ownerDoc);
      span.textContent = spanMatch[1];
      this.append(span);
    }
    const titleMatch = this._innerHTML.match(/<div class="palette-item-title">([^<]*)<\/div>/);
    if (titleMatch) {
      const title = new FakeElement('div', this._ownerDoc);
      title.className = 'palette-item-title';
      title.textContent = titleMatch[1];
      this.append(title);
    }
  }

  get href(): string {
    return this.getAttribute('href') || '';
  }
  set href(val: string) {
    this.setAttribute('href', String(val));
  }

  get offsetParent(): FakeElement | null {
    return this.hidden ? null : this._ownerDoc.body;
  }

  setAttribute(name: string, value: string): void {
    const str = String(value);
    this.attributes.set(name, str);
    if (name === 'id') this.id = str;
    if (name === 'class') this.className = str;
  }

  getAttribute(name: string): string | null {
    if (name === 'id' && this.id) return this.id;
    if (name === 'class' && this._classSet.size) return this.className;
    return this.attributes.has(name) ? this.attributes.get(name)! : null;
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name);
    if (name === 'id') this.id = '';
  }

  append(...nodes: Array<FakeElement | FakeFragment>): void {
    for (const node of nodes) {
      if (node instanceof FakeFragment) {
        this.append(...node.children);
        node.children = [];
      } else {
        node.parentNode = this;
        this.children.push(node);
      }
    }
  }

  replaceChildren(...nodes: Array<FakeElement | FakeFragment>): void {
    this.children.forEach((c) => { c.parentNode = null; });
    this.children = [];
    this._text = '';
    this._innerHTML = '';
    this.append(...nodes);
  }

  remove(): void {
    if (!this.parentNode) return;
    this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
    this.parentNode = null;
  }

  contains(other: unknown): boolean {
    if (other === this) return true;
    for (const child of this.children) {
      if (child.contains(other)) return true;
    }
    return false;
  }

  closest(sel: string): FakeElement | null {
    let cur: FakeElement | null = this;
    while (cur) {
      if (matchesSelectorList(cur, sel)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }

  querySelectorAll(sel: string): FakeElement[] {
    const out: FakeElement[] = [];
    const walk = (node: FakeElement) => {
      for (const child of node.children) {
        if (matchesSelectorList(child, sel)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }

  querySelector(sel: string): FakeElement | null {
    return this.querySelectorAll(sel)[0] ?? null;
  }

  addEventListener(type: string, fn: Listener): void {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }

  dispatchEvent(ev: FakeEvent): void {
    if (!ev.target) ev.target = this;
    const list = this.listeners.get(ev.type) ?? [];
    for (const fn of list) fn(ev);
    if (!ev.propagationStopped && this.parentNode) {
      this.parentNode.dispatchEvent(ev);
    } else if (!ev.propagationStopped && this.parentNode === null) {
      this._ownerDoc.dispatchEvent(ev);
    }
  }

  click(): void {
    if (this.disabled) return;
    this.dispatchEvent(createEvent('click', { target: this }));
  }

  focus(): void {
    this._ownerDoc.activeElement = this;
  }

  select(): void {}
  scrollIntoView(): void {}
}

export class FakeFragment {
  children: FakeElement[] = [];
  append(...nodes: FakeElement[]): void {
    this.children.push(...nodes);
  }
}

export class FakeDocument {
  body: FakeElement;
  activeElement: FakeElement | null = null;
  listeners = new Map<string, Listener[]>();

  constructor() {
    this.body = new FakeElement('body', this);
  }

  createElement(tag: string): FakeElement {
    return new FakeElement(tag, this);
  }

  createDocumentFragment(): FakeFragment {
    return new FakeFragment();
  }

  getElementById(id: string): FakeElement | null {
    return this.querySelector(`#${id}`);
  }

  querySelector(sel: string): FakeElement | null {
    return this.body.querySelector(sel);
  }

  querySelectorAll(sel: string): FakeElement[] {
    return this.body.querySelectorAll(sel);
  }

  addEventListener(type: string, fn: Listener): void {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }

  dispatchEvent(ev: FakeEvent): void {
    const list = this.listeners.get(ev.type) ?? [];
    for (const fn of list) fn(ev);
  }

  execCommand(_cmd: string): boolean {
    return false;
  }
}

export function installFakeDom(options: {
  url?: string;
  isMobile?: boolean;
  clipboardWriteText?: (text: string) => Promise<void>;
} = {}) {
  const g = globalThis as Record<string, unknown>;
  const previous = ['document', 'window', 'navigator', 'requestAnimationFrame'].map(
    (name) => [name, Object.getOwnPropertyDescriptor(g, name)] as const
  );

  const doc = new FakeDocument();
  const initialUrl = new URL(options.url ?? 'https://example.test/');
  const historyCalls: Array<string> = [];
  const navigations: Array<string> = [];

  const location = {
    get origin() { return initialUrl.origin; },
    get pathname() { return initialUrl.pathname; },
    get search() { return initialUrl.search; },
    get hash() { return initialUrl.hash; },
    get href() { return initialUrl.href; },
    set href(val: string) {
      navigations.push(val);
    },
  };

  const win = {
    location,
    history: {
      replaceState(_state: unknown, _title: string, nextUrl: string) {
        historyCalls.push(nextUrl);
        const parsed = new URL(nextUrl, initialUrl.origin);
        initialUrl.pathname = parsed.pathname;
        initialUrl.search = parsed.search;
        initialUrl.hash = parsed.hash;
      },
    },
    matchMedia(_query: string) {
      return { matches: Boolean(options.isMobile) };
    },
  };

  const nav = {
    platform: 'Win32',
    userAgent: 'fake',
    clipboard: options.clipboardWriteText
      ? { writeText: options.clipboardWriteText }
      : undefined,
  };

  g.document = doc;
  g.window = win;
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true });
  g.requestAnimationFrame = (cb: (time: number) => void) => {
    cb(0);
    return 0;
  };

  const restore = () => {
    for (const [name, descriptor] of previous) {
      if (descriptor) Object.defineProperty(g, name, descriptor);
      else delete g[name];
    }
  };

  return { doc, win, nav, historyCalls, navigations, location, restore };
}

export function addEl(
  doc: FakeDocument,
  parent: FakeElement,
  tag: string,
  attrs: Record<string, string | boolean> = {}
): FakeElement {
  const el = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'id') el.id = String(v);
    else if (k === 'class') el.className = String(v);
    else if (k === 'hidden') el.hidden = Boolean(v);
    else if (k === 'disabled') el.disabled = Boolean(v);
    else if (k === 'value') el.value = String(v);
    else if (k === 'textContent') el.textContent = String(v);
    else el.setAttribute(k, String(v));
  }
  parent.append(el);
  return el;
}
