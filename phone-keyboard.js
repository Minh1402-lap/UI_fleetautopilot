/* Bàn phím ảo HTML/CSS riêng cho ô chat Ticket trên điện thoại (<760px), tránh bật bàn phím iOS gây lệch khung. */
(() => {
  'use strict';

  const phone = matchMedia('(max-width: 759px)');
  const TARGET_SELECTOR = '#driver-phone #phone-ticket-reply input[name="message"], #management-phone [data-phone-ticket-workspace] #ticket-message';

  const kbd = document.createElement('section');
  kbd.id = 'phone-custom-kbd';
  kbd.className = 'pk-wrap';
  kbd.setAttribute('aria-label', 'Bàn phím ảo');
  kbd.hidden = true;
  document.body.append(kbd);

  let activeInput = null;
  let shift = false;
  let mode = 'alpha'; // 'alpha' | 'num'

  const ALPHA_ROWS = [
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
    ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
    ['SHIFT', 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'BACK'],
    ['NUM', 'CLOSE', 'SPACE', '.', 'SEND'],
  ];

  const NUM_ROWS = [
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    ['-', '/', ':', ';', '(', ')', 'đ', '&', '@', '"'],
    ['ALPHA', '.', ',', '?', '!', '+', '*', 'BACK'],
    ['ALPHA', 'CLOSE', 'SPACE', ',', 'SEND'],
  ];

  function syncTargetsReadonly() {
    const isMob = phone.matches;
    document.querySelectorAll(TARGET_SELECTOR).forEach((el) => {
      if (isMob) {
        el.setAttribute('readonly', '');
        el.setAttribute('inputmode', 'none');
      } else {
        el.removeAttribute('readonly');
        el.removeAttribute('inputmode');
      }
    });
  }

  function renderKbd() {
    const rows = mode === 'num' ? NUM_ROWS : ALPHA_ROWS;
    kbd.innerHTML = rows
      .map((row) => {
        const keys = row
          .map((k) => {
            if (k === 'SHIFT') {
              return `<button type="button" class="pk-key pk-fn ${shift ? 'is-on' : ''}" data-pk="shift" aria-label="Viết hoa">⇧</button>`;
            }
            if (k === 'BACK') {
              return `<button type="button" class="pk-key pk-fn" data-pk="back" aria-label="Xóa">⌫</button>`;
            }
            if (k === 'NUM') {
              return `<button type="button" class="pk-key pk-fn pk-wide" data-pk="mode" data-val="num">123</button>`;
            }
            if (k === 'ALPHA') {
              return `<button type="button" class="pk-key pk-fn pk-wide" data-pk="mode" data-val="alpha">ABC</button>`;
            }
            if (k === 'CLOSE') {
              return `<button type="button" class="pk-key pk-fn pk-wide" data-pk="close">Đóng</button>`;
            }
            if (k === 'SPACE') {
              return `<button type="button" class="pk-key pk-space" data-pk="char" data-val=" ">Dấu cách</button>`;
            }
            if (k === 'SEND') {
              return `<button type="button" class="pk-key pk-send" data-pk="send">Gửi</button>`;
            }
            const ch = mode === 'alpha' && shift ? k.toUpperCase() : k;
            return `<button type="button" class="pk-key" data-pk="char" data-val="${ch}">${ch}</button>`;
          })
          .join('');
        return `<div class="pk-row">${keys}</div>`;
      })
      .join('');
  }

  function openKbd(input) {
    if (!phone.matches || !input) return;
    activeInput = input;
    kbd.hidden = false;
    document.documentElement.classList.add('custom-kbd-open');
    renderKbd();
    const log = input.closest('.phone-chat-shell, .panel')?.querySelector('.phone-chat-scroll, .ticket-messages');
    if (log) requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
  }

  function closeKbd() {
    activeInput = null;
    kbd.hidden = true;
    document.documentElement.classList.remove('custom-kbd-open');
  }

  function resolveInput() {
    if (activeInput && activeInput.isConnected) return activeInput;
    const found = document.querySelector(TARGET_SELECTOR);
    if (found) activeInput = found;
    return found;
  }

  kbd.addEventListener('pointerdown', (e) => {
    // Ngăn mất focus khi bấm phím ảo
    e.preventDefault();
  });

  kbd.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pk]');
    if (!btn) return;
    const act = btn.dataset.pk;
    if (act === 'close') {
      closeKbd();
      return;
    }
    if (act === 'shift') {
      shift = !shift;
      renderKbd();
      return;
    }
    if (act === 'mode') {
      mode = btn.dataset.val === 'num' ? 'num' : 'alpha';
      renderKbd();
      return;
    }
    const input = resolveInput();
    if (!input) {
      closeKbd();
      return;
    }
    if (act === 'char') {
      input.value = `${input.value || ''}${btn.dataset.val || ''}`;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      if (shift && mode === 'alpha') {
        shift = false;
        renderKbd();
      }
      return;
    }
    if (act === 'back') {
      input.value = (input.value || '').slice(0, -1);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (act === 'send') {
      const form = input.form;
      if (form) {
        if (typeof form.requestSubmit === 'function') form.requestSubmit();
        else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      }
    }
  });

  document.addEventListener('click', (e) => {
    if (!phone.matches) return;
    const targetInput = e.target.closest(TARGET_SELECTOR);
    if (targetInput) {
      e.preventDefault();
      openKbd(targetInput);
      return;
    }
    if (!kbd.hidden && !kbd.contains(e.target) && !e.target.closest('#phone-ticket-reply, #ticket-message-form')) {
      closeKbd();
    }
  });

  new MutationObserver(() => {
    syncTargetsReadonly();
    if (!kbd.hidden && !resolveInput()) closeKbd();
  }).observe(document.body, { childList: true, subtree: true });

  phone.addEventListener('change', () => {
    syncTargetsReadonly();
    if (!phone.matches) closeKbd();
  });

  syncTargetsReadonly();
})();
