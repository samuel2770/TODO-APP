// Toggle the optional description textarea in the add-task form
function toggleDescription(button) {
  const textarea = document.getElementById('taskDescription');

  if (textarea.classList.contains('hidden')) {
    textarea.classList.remove('hidden');
    textarea.focus();
    button.textContent = '- Hide description';
  } else {
    textarea.classList.add('hidden');
    textarea.value = '';
    button.textContent = '+ Add description';
  }
}

// Show a flash error from the URL query string, then remove it from the URL
(function handleQueryError() {
  const params = new URLSearchParams(window.location.search);
  const error = params.get('error');

  if (!error) return;

  // Create an alert element
  const alert = document.createElement('div');
  alert.className = 'alert alert-error';
  alert.style.marginBottom = '20px';
  alert.innerHTML = `<span class="alert-icon">!</span>${error}`;

  // Insert before the add-task card
  const addCard = document.querySelector('.add-task-card');
  if (addCard) {
    addCard.parentNode.insertBefore(alert, addCard);
  }

  // Remove the ?error= from the URL without a page reload
  params.delete('error');
  const newUrl = window.location.pathname + (params.toString() ? '?' + params.toString() : '');
  window.history.replaceState({}, '', newUrl);

  // Auto-dismiss after 5 seconds
  setTimeout(() => alert.remove(), 5000);
})();
