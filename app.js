/**
 * Simple offline music player
 * - Built to be clear and extensible
 * - Clean-code: small pure helpers + Player class
 */

const STATIC_TRACKS = [
  {
    id: 't1',
    title: 'Sine A4 (offline)',
    artist: 'Codizoo',
    src: './assets/music/track1.wav',
    cover: './assets/img/cover.svg',
  },
  {
    id: 't2',
    title: 'Sine C5 (offline)',
    artist: 'Codizoo',
    src: './assets/music/track2.wav',
    cover: './assets/img/cover.svg',
  },
];

/** DOM helpers */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

class Player {
  #index = 0;
  #tracks = [];
  constructor({ audioEl, coverEl, titleEl, artistEl, playlistEl, playBtn, prevBtn, nextBtn }) {
    this.audio = audioEl;
    this.cover = coverEl;
    this.title = titleEl;
    this.artist = artistEl;
    this.playlist = playlistEl;
    this.btnPlay = playBtn;
    this.btnPrev = prevBtn;
    this.btnNext = nextBtn;

    this.btnPlay.addEventListener('click', () => this.toggle());
    this.btnPrev.addEventListener('click', () => this.prev());
    this.btnNext.addEventListener('click', () => this.next());
    this.audio.addEventListener('ended', () => this.next());

    // Ensure proper label based on state
    this.audio.addEventListener('play', () => (this.btnPlay.textContent = '⏸'));
    this.audio.addEventListener('pause', () => (this.btnPlay.textContent = '▶'));
  }

  load(tracks) {
    this.#tracks = tracks.slice();
    this.#index = 0;
    this.renderPlaylist();
    this.#applyCurrent();
  }

  addUserFiles(files) {
    const newOnes = Array.from(files).map((f, i) => ({
      id: `u_${Date.now()}_${i}`,
      title: f.name,
      artist: 'You',
      // Use blob URL for simplicity (works offline after first load if SW caches fetches)
      src: URL.createObjectURL(f),
      cover: './assets/img/cover.svg',
    }));
    this.#tracks.push(...newOnes);
    this.renderPlaylist();
  }

  renderPlaylist() {
    this.playlist.innerHTML = '';
    this.#tracks.forEach((t, idx) => {
      const li = document.createElement('li');
      const left = document.createElement('span');
      left.textContent = `${t.title} — ${t.artist}`;
      const playBtn = document.createElement('button');
      playBtn.textContent = 'Play';
      playBtn.addEventListener('click', () => this.go(idx));
      li.append(left, playBtn);
      this.playlist.appendChild(li);
    });
  }

  go(index) {
    if (index < 0 || index >= this.#tracks.length) return;
    this.#index = index;
    this.#applyCurrent();
    this.play();
  }

  next() { this.go((this.#index + 1) % this.#tracks.length); }
  prev() { this.go((this.#index - 1 + this.#tracks.length) % this.#tracks.length); }

  toggle() { this.audio.paused ? this.play() : this.pause(); }
  play() { this.audio.play(); }
  pause() { this.audio.pause(); }

  #applyCurrent() {
    const t = this.#tracks[this.#index];
    this.audio.src = t.src;
    this.cover.src = t.cover;
    this.title.textContent = t.title;
    this.artist.textContent = t.artist;
    // Hint to SW to cache audio proactively (no-op if already cached)
    fetch(t.src).catch(() => {});
  }
}

/** Online/offline indicator */
function bindNetworkBadge(el) {
  const update = () => (el.textContent = navigator.onLine ? 'online' : 'offline');
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();
}

/** SW registration */
async function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('./sw.js', { scope: './' });
      // console.log('[SW] registered');
    } catch (err) {
      console.warn('[SW] registration failed', err);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  bindNetworkBadge(document.getElementById('net-status'));

  const player = new Player({
    audioEl: document.getElementById('audio'),
    coverEl: document.getElementById('cover'),
    titleEl: document.getElementById('title'),
    artistEl: document.getElementById('artist'),
    playlistEl: document.getElementById('playlist'),
    playBtn: document.getElementById('play'),
    prevBtn: document.getElementById('prev'),
    nextBtn: document.getElementById('next'),
  });

  player.load(STATIC_TRACKS);

  // Optional: allow user to add files (these will not persist across reloads without IndexedDB)
  const fileInput = document.getElementById('fileInput');
  fileInput.addEventListener('change', (e) => {
    const files = e.target.files;
    if (files && files.length) player.addUserFiles(files);
  });

  registerServiceWorker();
});
