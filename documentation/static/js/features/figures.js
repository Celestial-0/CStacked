import { $, $$ } from './dom.js';

export function initFigures() {
  for (const group of $$('.plate-points')) {
    const figure = group.closest('figure');
    const pins = $$('.plate-pin', group);
    const notes = $$('.plate-note', figure);
    const rows = $$('[data-plate-row]', figure.parentElement);

    function show(index) {
      pins.forEach((pin, i) => {
        pin.setAttribute('aria-pressed', String(i === index));
        notes[i].setAttribute('aria-hidden', String(i !== index));
        rows[i]?.classList.toggle('is-highlighted', i === index);
      });
    }

    pins.forEach((pin, index) => {
      pin.addEventListener('click', () => show(index));
      pin.addEventListener('keydown', (event) => {
        let next;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % pins.length;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index + pins.length - 1) % pins.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = pins.length - 1;
        else return;
        event.preventDefault();
        show(next);
        pins[next].focus();
      });
    });

    show(0);
    group.hidden = false;
    $('.plate-notes', figure).hidden = false;
    $('.plate-caption', figure).hidden = true;
  }
}
