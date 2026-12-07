export function bindLab(form, signal, check, onSuccess) {
  const feedback = form.querySelector('.feedback');
  let solved = false;

  form.addEventListener('click', event => {
    if (event.target.closest('button[type="button"]')) feedback.textContent = '';
  }, { signal });
  form.addEventListener('change', () => { feedback.textContent = ''; }, { signal });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (solved) return;
    const hint = check(new FormData(form));
    feedback.textContent = hint ?? '';
    if (hint) return;
    solved = true;
    form.classList.add('evidence-verified');
    form.querySelectorAll('input, button, select').forEach(control => { control.disabled = true; });
    onSuccess();
  }, { signal });
}
