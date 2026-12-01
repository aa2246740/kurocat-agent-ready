interface DeskOptions {
  trackpadEnabled?: boolean;
}

export function syncDeskOptions(settings: DeskOptions, mac: boolean, unavailable: boolean): void {
  const trackpad = settings.trackpadEnabled === true;
  document.querySelectorAll('[data-pad-options]').forEach((el) => {
    el.classList.toggle('hidden', !mac);
  });
  document.querySelectorAll('[data-pad-error]').forEach((el) => {
    el.classList.toggle('hidden', !mac || !trackpad || !unavailable);
  });
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-pointer]')) {
    const active = button.dataset.pointer === (trackpad ? 'trackpad' : 'mouse');
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
}
