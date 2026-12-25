function bindToggle(media, button) {
  const label = button.getAttribute('aria-label').slice(5);
  function update() {
    button.classList.toggle('playing', !media.paused);
    button.setAttribute('aria-label', (media.paused ? 'Play ' : 'Pause ') + label);
  }
  media.addEventListener('play', update);
  media.addEventListener('pause', update);
  button.addEventListener('click', () => {
    if (media.paused) media.play().catch(update);
    else media.pause();
  });
}

const motion = matchMedia('(prefers-reduced-motion: reduce)');
for (const button of document.querySelectorAll('[data-film]')) {
  const video = button.previousElementSibling;
  bindToggle(video, button);
  video.controls = false;
  video.muted = true;
  button.hidden = false;

  let inView = false;
  let manualPause = false;
  function sync() {
    if (inView && !motion.matches && !manualPause) video.play().catch(() => {});
    else video.pause();
  }
  button.addEventListener('click', () => { manualPause = video.paused; });
  motion.addEventListener('change', sync);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    }).observe(video);
  }
  function showPoster() {
    const img = new Image(video.width,video.height);
    img.src = video.poster;
    img.alt = video.getAttribute('aria-label');
    video.replaceWith(img);
    button.hidden = true;
  }
  video.addEventListener('error', showPoster, {once:true});
  if (video.error) showPoster();
}

function formatTime(seconds) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2,'0');
}

let activeNote;
for (const note of document.querySelectorAll('.note')) {
  const audio = note.querySelector('audio');
  const player = note.querySelector('.player');
  const button = note.querySelector('button');
  const wave = note.querySelector('.wave');
  const bars = wave.querySelectorAll('rect');
  const seek = wave.querySelector('input');
  const [elapsed, total] = note.querySelectorAll('.time span');
  const duration = () => Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : Number(seek.max);

  function paint(position) {
    const progress = Math.min(position / duration(), 1);
    elapsed.textContent = formatTime(position);
    total.textContent = formatTime(duration());
    seek.value = position;
    seek.setAttribute('aria-valuetext', elapsed.textContent + ' of ' + total.textContent);
    wave.style.setProperty('--at', (100 * progress) + '%');
    bars.forEach((bar, i) => bar.classList.toggle('heard', i < progress * bars.length));
  }
  bindToggle(audio,button);
  audio.addEventListener('play', () => {
    if (activeNote && activeNote !== audio) activeNote.pause();
    activeNote = audio;
  });
  audio.addEventListener('error', () => { player.hidden = true; });
  audio.addEventListener('loadedmetadata', () => {
    seek.max = duration();
    paint(audio.currentTime);
  });
  audio.addEventListener('timeupdate', () => paint(audio.currentTime));
  audio.addEventListener('ended', () => paint(duration()));
  function jump(value) {
    audio.currentTime = Math.min(duration(), Math.max(0, value));
    paint(audio.currentTime);
  }
  seek.addEventListener('input', () => jump(seek.valueAsNumber));
  seek.addEventListener('keydown', event => {
    if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) {
      event.preventDefault();
      jump(audio.currentTime + (['ArrowLeft','ArrowDown'].includes(event.key) ? -1 : 1));
    }
  });
  player.hidden = false;
}
