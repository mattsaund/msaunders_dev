//shows a placeholder until the photo is there
(function () {
  document.querySelectorAll('.shot img').forEach(function (img) {
    function drop() {
      var empty = img.closest('.shot').querySelector('.shot__empty');
      if (empty) empty.removeAttribute('aria-hidden');
      img.remove();
    }
    if (img.complete && img.naturalWidth === 0) { drop(); return; }
    img.addEventListener('error', drop);
  });
})();
