//screenshot carousel
//there's a copy of the last slide at the start and the first one at the end so it can loop
(function () {
  var root = document.getElementById('heroCarousel');
  if (!root) return;

  var track = root.querySelector('.carousel__track');
  var slides = Array.prototype.slice.call(root.querySelectorAll('.carousel__slide'));
  var dotsWrap = root.querySelector('.carousel__dots');
  var prev = root.querySelector('.carousel__arrow.prev');
  var next = root.querySelector('.carousel__arrow.next');
  if (!track || !slides.length) return;

  var count = slides.length;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  //hides the copies from screen readers
  function copy(slide) {
    var c = slide.cloneNode(true);
    c.setAttribute('aria-hidden', 'true');
    var img = c.querySelector('img');
    if (img) img.alt = '';
    return c;
  }
  track.insertBefore(copy(slides[count - 1]), slides[0]);
  track.appendChild(copy(slides[0]));

  //0 is the copy of the last slide, count + 1 is the copy of the first
  var pos = 1;

  //dots
  var dots = slides.map(function (_, i) {
    var b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', 'Show screenshot ' + (i + 1));
    b.addEventListener('click', function () { settle(); moveTo(i + 1); });
    dotsWrap.appendChild(b);
    return b;
  });

  function render(animate) {
    if (!animate) track.style.transition = 'none';
    track.style.transform = 'translateX(' + (-pos * 100) + '%)';
    if (!animate) {
      void track.offsetWidth; //makes the jump happen before the animation is back on
      track.style.transition = '';
    }
    var real = (pos - 1 + count) % count;
    dots.forEach(function (d, i) {
      d.classList.toggle('active', i === real);
      if (i === real) d.setAttribute('aria-current', 'true');
      else d.removeAttribute('aria-current');
    });
  }

  //if it's on a copy, jump to the real one
  function settle() {
    if (pos === 0) { pos = count; render(false); }
    else if (pos === count + 1) { pos = 1; render(false); }
  }

  function moveTo(p) {
    if (reduceMotion) {
      //no animation, go right to it
      pos = ((p - 1 + count) % count) + 1;
      render(false);
    } else {
      pos = p;
      render(true);
    }
    restart();
  }
  //settle first or clicking fast runs off the end
  function step(d) { settle(); moveTo(pos + d); }
  function nextSlide() { step(1); }
  function prevSlide() { step(-1); }

  track.addEventListener('transitionend', function (e) {
    if (e.target === track) settle();
  });

  next.addEventListener('click', nextSlide);
  prev.addEventListener('click', prevSlide);

  //arrow keys
  root.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); nextSlide(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); prevSlide(); }
  });

  //swiping
  var startX = null;
  root.addEventListener('touchstart', function (e) { startX = e.touches[0].clientX; }, { passive: true });
  root.addEventListener('touchend', function (e) {
    if (startX === null) return;
    var dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 40) { dx < 0 ? nextSlide() : prevSlide(); }
    startX = null;
  });

  //moves on its own, stops when you hover, touch or tab to it
  var timer = null;
  function start() { if (reduceMotion) return; stop(); timer = setInterval(nextSlide, 9000); }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }
  function restart() { if (timer) { stop(); start(); } }
  root.addEventListener('mouseenter', stop);
  root.addEventListener('mouseleave', start);
  root.addEventListener('focusin', stop);
  root.addEventListener('focusout', function (e) {
    if (!root.contains(e.relatedTarget)) start();
  });
  root.addEventListener('touchstart', stop, { passive: true });

  render(false);
  start();
})();
