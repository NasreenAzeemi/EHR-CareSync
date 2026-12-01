// datepicker.js – Flatpickr Datepicker Initialization Helper
function initFlatpickr() {
  if (typeof flatpickr === 'undefined') {
    console.warn('Flatpickr library not yet available.');
    return;
  }
  flatpickr('.flatpickr', {
    dateFormat: 'Y-m-d',
    allowInput: true,
    altInput: true,
    altFormat: 'd M Y',   // matches the "DD MMM YYYY" placeholder
    onReady: function (selectedDates, dateStr, fp) {
      // flatpickr swaps the labelled input for an unlabelled copy: give that copy the label text
      if (!fp.altInput || !fp.input.id) return;
      var label = document.querySelector('label[for="' + fp.input.id + '"]');
      if (label) fp.altInput.setAttribute('aria-label', label.textContent.replace('*', '').trim());
    }
  });
}

if (document.readyState !== 'loading') {
  initFlatpickr();
} else {
  document.addEventListener('DOMContentLoaded', initFlatpickr);
}

window.initFlatpickr = initFlatpickr;
