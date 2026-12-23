import gsap from 'gsap';

export const DEFAULT_GALLERY_CONFIG = {
  visibleSlidesRight: 12,
  visibleSlidesLeft: 2,
  offsetStep: 12,
  rotationStep: -7,
  scaleStep: 0.05,
  blurStep: 0.25,
  brightnessStep: 0.1,
  minBrightness: 0.25,
  wheelSensitivity: 0.005,
  touchSensitivity: 0.0075,
  dragSensitivity: 0.0075,
  maxWheelDelta: 200,
  smoothing: 0.075,
  snapDelay: 250,
  swapThreshold: 0.5,
};

export default class EggGallery {
  constructor(sliderEl, images = [], userConfig = {}) {
    this.slider = sliderEl;
    this.slidesContainer = sliderEl.querySelector('.slides');
    this.config = { ...DEFAULT_GALLERY_CONFIG, ...userConfig };

    this.slideCount =
      this.config.visibleSlidesLeft + this.config.visibleSlidesRight + 2;

    this.images = images;
    this.currentPosition = 0;
    this.targetPosition = 0;
    this.scrollDirection = 1;
    this.snapTimeout = null;
    this.lastTouchY = 0;
    this.isPointerDown = false;
    this.lastPointerX = 0;

    this.wrapOffset = gsap.utils.wrap(
      -(this.config.visibleSlidesLeft + 1),
      this.slideCount - (this.config.visibleSlidesLeft + 1),
    );
    this.wrapImageIndex = gsap.utils.wrap(0, Math.max(1, this.images.length));

    this.createSlides();
    this.bindEvents();
    this.renderSlides();

    this.tick = this.tick.bind(this);
    gsap.ticker.add(this.tick);
  }

  createSlides() {
    this.slidesContainer.innerHTML = '';
    for (let i = 0; i < this.slideCount; i++) {
      const slide = document.createElement('div');
      slide.className = 'slide';
      slide.innerHTML = `
        <div class="slide-img">
          <img src="" alt="" draggable="false" />
        </div>
      `;
      this.slidesContainer.appendChild(slide);
    }
    this.slides = this.slidesContainer.querySelectorAll('.slide');
  }

  setImages(images) {
    this.images = images;
    this.wrapImageIndex = gsap.utils.wrap(0, Math.max(1, this.images.length));
    this.slides.forEach((slide) => {
      slide.dataset.image = '';
    });
    this.renderSlides();
  }

  goTo(index) {
    this.scrollDirection = index >= this.targetPosition ? 1 : -1;
    this.targetPosition = index;
  }

  updateSlideImage(slide, position) {
    if (this.images.length === 0) return;

    const imageIndex = this.wrapImageIndex(Math.round(position));
    const item = this.images[imageIndex];
    const src = typeof item === 'string' ? item : item.src;
    const alt = typeof item === 'string' ? '' : item.name || '';

    if (slide.dataset.image === `${imageIndex}:${src}`) return;

    slide.dataset.image = `${imageIndex}:${src}`;
    const img = slide.querySelector('img');
    img.src = src;
    img.alt = alt;
  }

  getSlideZIndex(offset) {
    const travelOffset = offset * this.scrollDirection;

    if (travelOffset >= 0) {
      return Math.round(1000 - travelOffset * 10);
    }

    if (travelOffset > -this.config.swapThreshold) {
      return 1001;
    }

    return Math.round(500 + travelOffset * 10);
  }

  getSlideOpacity(offset) {
    const opacity =
      offset < 0
        ? this.config.visibleSlidesLeft + 1 + offset
        : this.config.visibleSlidesRight + 1 - offset;

    return gsap.utils.clamp(0, 1, opacity);
  }

  renderSlides() {
    this.slides.forEach((slide, index) => {
      const offset = this.wrapOffset(index - this.currentPosition);
      const distance = Math.abs(offset);

      const blur = distance * this.config.blurStep;
      const brightness = Math.max(
        this.config.minBrightness,
        1 - distance * this.config.brightnessStep,
      );

      this.updateSlideImage(slide, this.currentPosition + offset);

      gsap.set(slide, {
        xPercent: offset * this.config.offsetStep,
        rotation: offset * this.config.rotationStep,
        scale: 1 - distance * this.config.scaleStep,
        filter: `blur(${blur}px) brightness(${brightness})`,
        opacity: this.getSlideOpacity(offset),
        zIndex: this.getSlideZIndex(offset),
      });
    });
  }

  snapToSlide() {
    const outgoingPosition =
      this.scrollDirection > 0
        ? Math.floor(this.targetPosition)
        : Math.ceil(this.targetPosition);

    const distanceMoved = Math.abs(this.targetPosition - outgoingPosition);

    this.targetPosition =
      distanceMoved > this.config.swapThreshold
        ? outgoingPosition
        : outgoingPosition + this.scrollDirection;
  }

  moveSlider(amount) {
    if (amount === 0) return;

    this.scrollDirection = Math.sign(amount);
    this.targetPosition += amount;

    clearTimeout(this.snapTimeout);
    this.snapTimeout = setTimeout(() => this.snapToSlide(), this.config.snapDelay);
  }

  bindEvents() {
    this.onWheel = (event) => {
      event.preventDefault();
      const delta = gsap.utils.clamp(
        -this.config.maxWheelDelta,
        this.config.maxWheelDelta,
        event.deltaY,
      );
      this.moveSlider(delta * this.config.wheelSensitivity);
    };

    this.onTouchStart = (event) => {
      this.lastTouchY = event.touches[0].clientY;
    };

    this.onTouchMove = (event) => {
      const touchY = event.touches[0].clientY;
      this.moveSlider((this.lastTouchY - touchY) * this.config.touchSensitivity);
      this.lastTouchY = touchY;
    };

    this.onPointerDown = (event) => {
      if (event.pointerType === 'touch') return;
      this.isPointerDown = true;
      this.lastPointerX = event.clientX;
      this.slider.classList.add('is-dragging');
    };

    this.onPointerMove = (event) => {
      if (!this.isPointerDown) return;
      const dx = this.lastPointerX - event.clientX;
      this.moveSlider(dx * this.config.dragSensitivity);
      this.lastPointerX = event.clientX;
    };

    this.onPointerUp = () => {
      if (!this.isPointerDown) return;
      this.isPointerDown = false;
      this.slider.classList.remove('is-dragging');
    };

    this.onKeyDown = (event) => {
      if (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA') {
        return;
      }
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        this.moveSlider(1);
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        this.moveSlider(-1);
      }
    };

    this.slider.addEventListener('wheel', this.onWheel, { passive: false });
    this.slider.addEventListener('touchstart', this.onTouchStart, { passive: true });
    this.slider.addEventListener('touchmove', this.onTouchMove, { passive: true });
    this.slider.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
  }

  tick() {
    if (this.currentPosition === this.targetPosition) return;

    this.currentPosition +=
      (this.targetPosition - this.currentPosition) * this.config.smoothing;

    if (Math.abs(this.targetPosition - this.currentPosition) < 0.001) {
      this.currentPosition = this.targetPosition;
    }

    this.renderSlides();
  }

  dispose() {
    clearTimeout(this.snapTimeout);
    gsap.ticker.remove(this.tick);
    this.slider.removeEventListener('wheel', this.onWheel);
    this.slider.removeEventListener('touchstart', this.onTouchStart);
    this.slider.removeEventListener('touchmove', this.onTouchMove);
    this.slider.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
