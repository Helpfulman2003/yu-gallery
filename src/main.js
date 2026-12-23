import './style.css';
import * as THREE from 'three';
import Egg from './Egg.js';
import EggGallery from './EggGallery.js';
import { supabase, isSupabaseConfigured } from './supabaseClient.js';
import {
  detectStorage,
  fetchAllImages,
  uploadImageFiles,
  saveImageUrl,
  removeStoredImage,
  clearAllStoredImages,
} from './imageStore.js';

const CAMERA_SIZE_X = 640;
const CAMERA_SIZE_Y = 480;
const BACKGROUND_COLOR = 0xfefeee;

const createSampleCard = (label, bgStart, bgEnd, accent) => {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bgStart}"/>
          <stop offset="100%" stop-color="${bgEnd}"/>
        </linearGradient>
      </defs>
      <rect width="600" height="400" fill="url(#g)"/>
      <circle cx="300" cy="185" r="88" fill="${accent}" opacity="0.88"/>
      <circle cx="272" cy="158" r="22" fill="#ffffff" opacity="0.55"/>
      <text x="300" y="330" text-anchor="middle" font-family="system-ui, sans-serif" font-size="22" font-weight="600" fill="#4a3812" opacity="0.75">${label}</text>
    </svg>
  `;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

const SAMPLE_IMAGES = [
  {
    id: 'sample-1',
    name: 'Sample 01',
    src: createSampleCard('EGG GALLERY · 01', '#fff7d6', '#ffe082', '#ffb703'),
    isSample: true,
  },
  {
    id: 'sample-2',
    name: 'Sample 02',
    src: createSampleCard('EGG GALLERY · 02', '#fef3c7', '#fcd34d', '#fb8500'),
    isSample: true,
  },
  {
    id: 'sample-3',
    name: 'Sample 03',
    src: createSampleCard('EGG GALLERY · 03', '#fffbeb', '#fde68a', '#f59e0b'),
    isSample: true,
  },
  {
    id: 'sample-4',
    name: 'Sample 04',
    src: createSampleCard('EGG GALLERY · 04', '#fef9c3', '#fde047', '#eab308'),
    isSample: true,
  },
  {
    id: 'sample-5',
    name: 'Sample 05',
    src: createSampleCard('ADD YOUR PHOTOS', '#fff3b0', '#ffd166', '#f77f00'),
    isSample: true,
  },
];

const debounce = (fn, wait = 100) => {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
};

export function initEggScene(canvas, eggOptions = {}) {
  const resolution = { x: 0, y: 0 };

  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    canvas,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(BACKGROUND_COLOR, 1.0);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 10000);
  camera.position.set(0, 0, 100);
  camera.lookAt(new THREE.Vector3());

  const clock = new THREE.Clock();
  const egg = new Egg(eggOptions);
  scene.add(egg.obj);

  const resizeCamera = () => {
    const aspect = resolution.x / resolution.y;
    const baseAspect = CAMERA_SIZE_X / CAMERA_SIZE_Y;
    const x = Math.min(aspect / baseAspect, 1.0) * CAMERA_SIZE_X;
    const y = Math.min((1 / aspect) / (1 / baseAspect), 1.0) * CAMERA_SIZE_Y;
    camera.left = x * -0.5;
    camera.right = x * 0.5;
    camera.top = y * 0.5;
    camera.bottom = y * -0.5;
    camera.updateProjectionMatrix();
  };

  const resizeWindow = () => {
    resolution.x = window.innerWidth;
    resolution.y = window.innerHeight;
    resizeCamera();
    renderer.setSize(resolution.x, resolution.y, false);
  };

  const onResize = debounce(resizeWindow, 100);
  const onContextMenu = (event) => event.preventDefault();
  const onSelectStart = (event) => event.preventDefault();

  window.addEventListener('resize', onResize);
  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('selectstart', onSelectStart);

  resizeWindow();

  let rafId = null;
  const renderLoop = () => {
    const delta = clock.getDelta();
    egg.render(delta);
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(renderLoop);
  };
  renderLoop();

  return {
    scene,
    camera,
    renderer,
    egg,
    dispose() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('selectstart', onSelectStart);
      egg.dispose();
      renderer.dispose();
    },
  };
}

async function setupGalleryApp() {
  const sliderEl = document.querySelector('.slider');
  const btnToggleGallery = document.getElementById('btn-toggle-gallery');
  const btnToggleLabel = document.getElementById('btn-toggle-label');
  const fileInput = document.getElementById('file-input');
  const btnAuth = document.getElementById('btn-auth');
  const btnAddPhoto = document.getElementById('btn-add-photo');
  const btnToggleDrawer = document.getElementById('btn-toggle-drawer');
  const btnCloseDrawer = document.getElementById('btn-close-drawer');
  const btnClearAll = document.getElementById('btn-clear-all');
  const btnLogout = document.getElementById('btn-logout');
  const drawer = document.getElementById('gallery-drawer');
  const thumbList = document.getElementById('thumb-list');
  const photoCount = document.getElementById('photo-count');
  const storageBadge = document.getElementById('storage-badge');
  const urlForm = document.getElementById('url-form');
  const urlInput = document.getElementById('url-input');
  const dropOverlay = document.getElementById('drop-overlay');
  const authModal = document.getElementById('auth-modal');
  const authForm = document.getElementById('auth-form');
  const authEmail = document.getElementById('auth-email');
  const authPassword = document.getElementById('auth-password');
  const authError = document.getElementById('auth-error');
  const btnCloseAuth = document.getElementById('btn-close-auth');
  const btnAuthSubmit = document.getElementById('btn-auth-submit');

  let isGalleryOpen = false;
  const setGalleryOpen = (open) => {
    isGalleryOpen = Boolean(open);
    document.body.classList.toggle('is-gallery-open', isGalleryOpen);
    sliderEl.setAttribute('aria-hidden', String(!isGalleryOpen));
    btnToggleGallery.setAttribute('aria-expanded', String(isGalleryOpen));
    btnToggleLabel.textContent = isGalleryOpen ? 'Close Gallery' : 'Open Gallery';
  };

  btnToggleGallery.addEventListener('click', () => {
    setGalleryOpen(!isGalleryOpen);
  });

  let storageMode = 'local';
  let userImages = [];
  try {
    const initial = await detectStorage();
    storageMode = initial.mode;
    userImages = initial.images;
  } catch (err) {
    console.warn('Storage init fallback:', err);
  }

  const badgeLabels = {
    supabase: '● Connected to Supabase Database',
    server: '● Connected to shared server',
    local: '○ Local browser storage (Supabase not configured)',
  };
  storageBadge.textContent = badgeLabels[storageMode] || badgeLabels.local;
  storageBadge.classList.toggle(
    'is-server',
    storageMode === 'supabase' || storageMode === 'server',
  );

  const gallery = new EggGallery(
    sliderEl,
    userImages.length > 0 ? userImages : SAMPLE_IMAGES,
  );

  let isAdmin = false;
  const syncAuthUI = () => {
    // Nếu chạy Supabase: chỉ người đã đăng nhập mới thấy nút thêm / xoá ảnh
    // Nếu không cấu hình Supabase (chạy local/server riêng): giữ mở để test
    const canEdit = storageMode === 'supabase' ? isAdmin : true;
    btnAddPhoto.hidden = !canEdit;
    btnToggleDrawer.hidden = !canEdit;
    btnLogout.hidden = !(storageMode === 'supabase' && isAdmin);
    btnAuth.hidden = storageMode !== 'supabase' || isAdmin;
    if (!canEdit) {
      drawer.hidden = true;
    }
  };

  if (storageMode === 'supabase' && isSupabaseConfigured && supabase) {
    const { data } = await supabase.auth.getSession();
    isAdmin = Boolean(data?.session);
    supabase.auth.onAuthStateChange((_event, session) => {
      isAdmin = Boolean(session);
      syncAuthUI();
    });
  }
  syncAuthUI();

  const syncUI = () => {
    const activeImages = userImages.length > 0 ? userImages : SAMPLE_IMAGES;
    gallery.setImages(activeImages);
    photoCount.textContent = String(userImages.length);

    thumbList.innerHTML = '';
    if (userImages.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'thumb-empty';
      empty.textContent = 'No custom photos yet. Showing sample cards.';
      thumbList.appendChild(empty);
      return;
    }

    userImages.forEach((item, index) => {
      const thumb = document.createElement('div');
      thumb.className = 'thumb-item';
      thumb.title = item.name || `Photo ${index + 1}`;
      thumb.innerHTML = `
        <img src="${item.src}" alt="${item.name || ''}" />
        <button type="button" class="thumb-remove" aria-label="Remove photo">✕</button>
      `;
      thumb.addEventListener('click', (e) => {
        if (e.target.closest('.thumb-remove')) return;
        setGalleryOpen(true);
        gallery.goTo(index);
      });
      thumb.querySelector('.thumb-remove').addEventListener('click', async () => {
        await removeImage(item.id);
      });
      thumbList.appendChild(thumb);
    });
  };

  const addFiles = async (fileList) => {
    if (storageMode === 'supabase' && !isAdmin) return;
    const files = Array.from(fileList || []).filter((f) =>
      f.type.startsWith('image/'),
    );
    if (files.length === 0) return;

    btnAddPhoto.disabled = true;
    btnAddPhoto.textContent = 'Uploading...';
    try {
      const newItems = await uploadImageFiles(files, storageMode);
      userImages = [...userImages, ...newItems];
      syncUI();
      setGalleryOpen(true);
      gallery.goTo(userImages.length - 1);
    } catch (err) {
      console.error('Upload failed:', err);
      alert(err?.message || 'Failed to upload image.');
    } finally {
      btnAddPhoto.disabled = false;
      btnAddPhoto.textContent = '+ Add Photo';
    }
  };

  const addUrl = async (url, name = '') => {
    if (storageMode === 'supabase' && !isAdmin) return;
    const cleanUrl = (url || '').trim();
    if (!cleanUrl) return;
    const item = await saveImageUrl(cleanUrl, name, storageMode);
    userImages = [...userImages, item];
    syncUI();
    setGalleryOpen(true);
    gallery.goTo(userImages.length - 1);
  };

  const removeImage = async (id) => {
    if (storageMode === 'supabase' && !isAdmin) return;
    const target = userImages.find((item) => item.id === id);
    await removeStoredImage(target || id, storageMode);
    userImages = userImages.filter((item) => item.id !== id);
    syncUI();
  };

  const clearImages = async () => {
    if (storageMode === 'supabase' && !isAdmin) return;
    await clearAllStoredImages(userImages, storageMode);
    userImages = [];
    syncUI();
  };

  // Tự đồng bộ lại danh sách ảnh từ database/server khi người dùng quay lại tab
  if (storageMode === 'supabase' || storageMode === 'server') {
    window.addEventListener('focus', async () => {
      try {
        userImages = await fetchAllImages(storageMode);
        syncUI();
      } catch {
        // Bỏ qua nếu tạm mất kết nối
      }
    });
  }

  btnAddPhoto.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async (e) => {
    await addFiles(e.target.files);
    fileInput.value = '';
  });

  btnToggleDrawer.addEventListener('click', () => {
    drawer.hidden = !drawer.hidden;
  });
  btnCloseDrawer.addEventListener('click', () => {
    drawer.hidden = true;
  });

  urlForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    await addUrl(urlInput.value);
    urlInput.value = '';
  });

  btnClearAll.addEventListener('click', clearImages);

  btnAuth.addEventListener('click', () => {
    authError.hidden = true;
    authModal.hidden = false;
    authEmail.focus();
  });

  btnCloseAuth.addEventListener('click', () => {
    authModal.hidden = true;
  });

  authModal.addEventListener('click', (e) => {
    if (e.target === authModal) {
      authModal.hidden = true;
    }
  });

  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!supabase) return;
    authError.hidden = true;
    btnAuthSubmit.disabled = true;
    btnAuthSubmit.textContent = 'Signing in...';

    const { error } = await supabase.auth.signInWithPassword({
      email: authEmail.value.trim(),
      password: authPassword.value,
    });

    btnAuthSubmit.disabled = false;
    btnAuthSubmit.textContent = 'Sign In';

    if (error) {
      authError.textContent = 'Invalid email or password.';
      authError.hidden = false;
      return;
    }

    authPassword.value = '';
    authModal.hidden = true;
  });

  btnLogout.addEventListener('click', async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    drawer.hidden = true;
  });

  const canDropOrPaste = () => storageMode !== 'supabase' || isAdmin;

  // Kéo thả ảnh vào bất kỳ đâu trên trang (chỉ khi có quyền)
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    if (!canDropOrPaste()) return;
    if (e.dataTransfer?.types?.includes('Files')) {
      dragDepth += 1;
      dropOverlay.hidden = false;
    }
  });
  window.addEventListener('dragleave', () => {
    if (!canDropOrPaste()) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      dropOverlay.hidden = true;
    }
  });
  window.addEventListener('dragover', (e) => {
    if (!canDropOrPaste()) return;
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
    }
  });
  window.addEventListener('drop', async (e) => {
    e.preventDefault();
    dragDepth = 0;
    dropOverlay.hidden = true;
    if (!canDropOrPaste()) return;
    if (e.dataTransfer?.files?.length) {
      await addFiles(e.dataTransfer.files);
    }
  });

  // Dán ảnh trực tiếp bằng Ctrl+V (chỉ khi có quyền)
  window.addEventListener('paste', async (e) => {
    if (!canDropOrPaste()) return;
    const items = Array.from(e.clipboardData?.items || []);
    const imageFiles = items
      .filter((item) => item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (imageFiles.length > 0) {
      await addFiles(imageFiles);
    }
  });

  syncUI();

  // API tiện dụng để gọi từ ngoài nếu sau này nhúng vào dự án khác
  window.eggGallery = {
    open: () => setGalleryOpen(true),
    close: () => setGalleryOpen(false),
    toggle: () => setGalleryOpen(!isGalleryOpen),
    addFiles,
    addUrl,
    removeImage,
    clearImages,
    goTo: (index) => {
      setGalleryOpen(true);
      gallery.goTo(index);
    },
    getImages: () => [...userImages],
  };
}

const canvas = document.getElementById('canvas-webgl');
if (canvas) {
  initEggScene(canvas);
  setupGalleryApp();
  setupBackgroundMusic();
}

function setupBackgroundMusic() {
  const audio = document.getElementById('bg-music');
  const btnAudio = document.getElementById('btn-toggle-audio');
  const iconSound = document.getElementById('icon-sound');
  if (!audio || !btnAudio || !iconSound) return;

  const SOUND_ON_PATHS = `
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
  `;
  const SOUND_OFF_PATHS = `
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    <line x1="23" y1="9" x2="17" y2="15" />
    <line x1="17" y1="9" x2="23" y2="15" />
  `;

  audio.volume = 0.6;
  let userMuted = false;

  const syncAudioUI = () => {
    const isPlaying = !audio.paused && !audio.muted;
    iconSound.innerHTML = isPlaying ? SOUND_ON_PATHS : SOUND_OFF_PATHS;
    btnAudio.classList.toggle('is-playing', isPlaying);
    btnAudio.setAttribute('aria-pressed', String(isPlaying));
    btnAudio.title = isPlaying ? 'Mute music' : 'Play music';
  };

  const tryPlay = async () => {
    if (userMuted) return;
    try {
      audio.muted = false;
      await audio.play();
      syncAudioUI();
    } catch {
      // Browser blocked autoplay until first user interaction
      syncAudioUI();
    }
  };

  btnAudio.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!audio.paused && !audio.muted) {
      userMuted = true;
      audio.pause();
      syncAudioUI();
    } else {
      userMuted = false;
      await tryPlay();
    }
  });

  // Auto-start on first interaction if browser blocked initial autoplay
  const onFirstInteract = () => {
    if (!userMuted && audio.paused) {
      tryPlay();
    }
    window.removeEventListener('pointerdown', onFirstInteract);
    window.removeEventListener('keydown', onFirstInteract);
  };

  window.addEventListener('pointerdown', onFirstInteract, { passive: true });
  window.addEventListener('keydown', onFirstInteract, { passive: true });

  tryPlay();
}
