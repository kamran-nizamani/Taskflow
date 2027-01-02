import { useLayoutEffect, useRef } from 'react';

const focusable = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)';

// Remember the original workspace trigger before making the background inert.
// A detail -> edit transition is still the same task-dialog visit.
export function useTaskDialogFocus(kind, locked) {
  const dialog = useRef(null);
  const trigger = useRef(null);
  const fallback = useRef(null);
  const wasOpen = useRef(false);

  function capture() {
    if (!kind) trigger.current = document.activeElement;
  }

  useLayoutEffect(() => {
    if (kind) {
      const element = dialog.current;
      if (element && (!wasOpen.current ||
          !element.contains(document.activeElement) || document.activeElement.disabled)) {
        const initial = element.querySelector('[data-initial-task-focus]:not(:disabled)');
        (initial || element.querySelector(focusable))?.focus();
      }
    } else if (wasOpen.current) {
      // A completed/deleted task can disappear from the current view.
      const target = trigger.current;
      if (target?.isConnected && !target.disabled && target !== document.body) target.focus();
      else fallback.current?.focus();
      trigger.current = null;
    }
    wasOpen.current = Boolean(kind);
  }, [kind, locked]);

  function keepFocus(event) {
    if (event.key !== 'Tab' || event.defaultPrevented) return;
    const controls = [...event.currentTarget.querySelectorAll(focusable)];
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  return { dialog, fallback, capture, keepFocus };
}
