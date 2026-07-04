// CUSTOM CURSOR
const cursorDot = document.getElementById('cursor-dot');
const cursorRing = document.getElementById('cursor-ring');

window.addEventListener('mousemove', (e) => {
    const posX = e.clientX;
    const posY = e.clientY;
    if (cursorDot) { cursorDot.style.left = posX + 'px'; cursorDot.style.top = posY + 'px'; }
    if (cursorRing) {
        cursorRing.animate({ left: posX + 'px', top: posY + 'px' }, { duration: 150, fill: 'forwards' });
    }
});

// IMAGE SEQUENCE ANIMATION (SCROLL-TRIGGERED)
const canvas = document.getElementById("robot-canvas");
const context = canvas.getContext("2d");

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;
context.imageSmoothingEnabled = true;
context.imageSmoothingQuality = 'high';

const frameCount = 240;
const currentFrame = index => (
  `assets/sequences/hero-sequence/ezgif-frame-${(index + 1).toString().padStart(3, '0')}.jpg`
);

const images = [];
const preloadImages = () => {
  for (let i = 0; i < frameCount; i++) {
    images[i] = new Image();
    images[i].src = currentFrame(i);
  }
};

preloadImages();

let targetFrame = 0;
let currentFrameIndex = 0;

window.addEventListener('scroll', () => {
  const scrollTop = document.documentElement.scrollTop;
  const maxScrollTop = (window.innerHeight * 4) - window.innerHeight;
  const scrollFraction = Math.min(1, Math.max(0, scrollTop / maxScrollTop));
  
  targetFrame = Math.min(
    frameCount - 1,
    Math.floor(scrollFraction * frameCount)
  );

  // Fade out text after 30% scroll
  const heroText = document.querySelector('.hero-text');
  if (scrollFraction > 0.3) {
      heroText.style.opacity = '0';
  } else {
      heroText.style.opacity = '1';
  }
});

const updateImage = (index) => {
  if(images[index] && images[index].complete && images[index].naturalWidth !== 0) {
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(images[index], 0, 0, canvas.width, canvas.height);
  }
};

const render = () => {
  currentFrameIndex += (targetFrame - currentFrameIndex) * 0.1;
  updateImage(Math.floor(currentFrameIndex));
  requestAnimationFrame(render);
};

images[0].onload = render;

window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    updateImage(Math.floor(currentFrameIndex));
});
