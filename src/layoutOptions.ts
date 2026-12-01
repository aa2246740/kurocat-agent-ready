import { t } from './i18n';
import { getRegisteredCustomLayouts } from './keyboardLayout';
import { customLayoutsAvailable } from './layoutStore';

const renderedSignatures = new WeakMap<HTMLSelectElement, string>();

/**
 * Fills a layout dropdown with the built-in presets and every registered custom
 * layout, then selects `currentId`. Options are rebuilt only when their labels
 * change, so unrelated settings syncs never reset an open dropdown.
 */
export function renderLayoutSelect(select: HTMLSelectElement, currentId: string): void {
  document.querySelectorAll<HTMLElement>('.kb-edit-btn').forEach((button) => {
    button.hidden = !customLayoutsAvailable;
    button.closest('.setting-row')?.classList.toggle('hidden', !customLayoutsAvailable);
  });
  const presets = [
    { value: '65', label: t('menu.kb_65') },
    { value: '98', label: t('menu.kb_98') },
    { value: '108', label: t('menu.kb_108') },
    { value: 'macbook', label: t('menu.kb_macbook') },
  ];
  const customGroupLabel = t('menu.kb_custom_label');
  const customs = getRegisteredCustomLayouts().map((def) => ({
    value: def.baseId,
    label: def.name,
  }));
  const signature = JSON.stringify([presets, customGroupLabel, customs]);

  if (renderedSignatures.get(select) !== signature) {
    renderedSignatures.set(select, signature);
    const fragment = document.createDocumentFragment();
    for (const preset of presets) {
      fragment.appendChild(new Option(preset.label, preset.value));
    }
    if (customs.length > 0) {
      const group = document.createElement('optgroup');
      group.label = customGroupLabel;
      for (const custom of customs) {
        group.appendChild(new Option(custom.label, custom.value));
      }
      fragment.appendChild(group);
    }
    select.innerHTML = '';
    select.appendChild(fragment);
  }

  const raw = typeof currentId === 'string' ? currentId.trim() : '';
  const wanted = raw || '65';
  const known = Array.from(select.options).some(
    (option) => option.value === wanted && !option.hasAttribute('data-unavailable'),
  );
  const stale = select.querySelector<HTMLOptionElement>('option[data-unavailable]');

  if (known) {
    stale?.remove();
    select.value = wanted;
    return;
  }

  // The stored layout is no longer registered: show that explicitly instead of
  // pretending 65% is selected, so picking 65% actually persists the fallback.
  if (!stale) {
    const option = new Option(t('menu.kb_unavailable'), wanted, true, true);
    option.dataset.unavailable = '';
    option.disabled = true;
    select.insertBefore(option, select.firstChild);
  } else {
    stale.value = wanted;
    stale.text = t('menu.kb_unavailable');
  }
  select.value = wanted;
}
