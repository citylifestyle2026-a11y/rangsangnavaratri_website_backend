import { useCallback, useEffect, useRef, useState } from 'react';
import { galleryImages } from './galleryData';

const AUTOPLAY_MS = 3800;

function circularDistance(index, active, length) {
  let distance = index - active;
  if (distance > length / 2) distance -= length;
  if (distance < -length / 2) distance += length;
  return distance;
}

export default function NavratriGallery() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStart = useRef(null);
  const count = galleryImages.length;

  const move = useCallback((step) => {
    setActiveIndex((current) => (current + step + count) % count);
  }, [count]);

  useEffect(() => {
    if (paused) return undefined;
    const timer = window.setInterval(() => move(1), AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [move, paused]);

  const onTouchStart = (event) => { touchStart.current = event.touches[0].clientX; };
  const onTouchEnd = (event) => {
    if (touchStart.current === null) return;
    const travel = event.changedTouches[0].clientX - touchStart.current;
    if (Math.abs(travel) > 40) move(travel > 0 ? -1 : 1);
    touchStart.current = null;
  };

  return (
    <section className="navratri-gallery" aria-label="Navratri memories gallery">
      <div className="gallery-rings" aria-hidden="true" />
      <div className="particles" aria-hidden="true">
        {Array.from({ length: 17 }, (_, index) => <i key={index} />)}
      </div>
      <header className="gallery-header">
        <p className="eyebrow">Throwback</p>
        <h1><span>Past Nights,</span> <em>Forever Memories</em></h1>
        <p className="subtitle">Relive the magical moments of Navratri celebrations with unforgettable memories.</p>
        <div className="ornament" aria-hidden="true"><b>✦</b><span /></div>
      </header>

      <div
        className="carousel-shell"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <button className="carousel-arrow previous" onClick={() => move(-1)} aria-label="Previous image">←</button>
        <div className="carousel-stage">
          {galleryImages.map((image, index) => {
            const position = circularDistance(index, activeIndex, count);
            const isVisible = Math.abs(position) <= 2;
            return (
              <article
                key={image.id}
                className={`gallery-card card-${position} ${position === 0 ? 'is-active' : ''}`}
                aria-hidden={!isVisible}
                onClick={() => isVisible && setActiveIndex(index)}
              >
                <img src={image.src} alt={position === 0 ? image.title : ''} draggable="false" />
                <div className="card-caption"><span>{position === 0 ? 'Highlight' : ''}</span><strong>{image.title}</strong></div>
              </article>
            );
          })}
        </div>
        <button className="carousel-arrow next" onClick={() => move(1)} aria-label="Next image">→</button>
      </div>

      <div className="pagination" aria-label="Select gallery image">
        {galleryImages.map((image, index) => (
          <button key={image.id} className={index === activeIndex ? 'active' : ''} onClick={() => setActiveIndex(index)} aria-label={`Show ${image.title}`} />
        ))}
      </div>
    </section>
  );
}
