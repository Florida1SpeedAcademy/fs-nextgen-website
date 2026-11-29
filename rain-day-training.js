document.querySelectorAll('.rain-stretch').forEach(stretch => {
  stretch.addEventListener('toggle', () => {
    if (!stretch.open) return;
    const demo = stretch.querySelector('template');
    if (demo) demo.replaceWith(demo.content);
  });
});

function openLinkedStretch() {
  if (window.location.hash === '#shoulder-stretch') {
    document.getElementById('shoulder-stretch').open = true;
  }
}
window.addEventListener('hashchange', openLinkedStretch);
openLinkedStretch();

(() => {
  if (!navigator.clipboard?.writeText) return;

  const status = document.querySelector('.rain-copy-status');
  let statusTimeout;
  document.querySelectorAll('.rain-copy').forEach(button => {
    button.hidden = false;
    button.addEventListener('click', async () => {
      const card = button.closest('.rain-card');
      const link = new URL(window.location.href);
      link.search = '';
      link.hash = card.id;

      try {
        await navigator.clipboard.writeText(link.href);
        status.textContent = 'Workout link copied.';
      } catch {
        window.history.replaceState(null, '', link.href);
        status.textContent = 'Copy the workout link from your address bar.';
      }

      window.clearTimeout(statusTimeout);
      statusTimeout = window.setTimeout(() => { status.textContent = ''; }, 5000);
    });
  });
})();
