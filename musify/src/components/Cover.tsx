import { useEffect, useMemo, useState } from 'react';
import { Music2 } from 'lucide-react';
import { secureMediaUrl } from '../utils/format';

interface CoverProps {
  src?: string;
  alt: string;
  className?: string;
  eager?: boolean;
  iconSize?: number;
}

export function Cover({ src, alt, className = '', eager = false, iconSize = 20 }: CoverProps) {
  const imageSrc = useMemo(() => (src ? secureMediaUrl(src.trim()) : ''), [src]);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [imageSrc]);

  const showImage = Boolean(imageSrc) && !failed;

  return (
    <div
      className={`cover ${showImage ? '' : 'cover--empty'} ${className}`.trim()}
      role={showImage ? undefined : 'img'}
      aria-label={showImage ? undefined : alt || '封面'}
    >
      <span className="cover__placeholder" aria-hidden="true">
        <Music2 size={iconSize} />
      </span>
      {showImage ? (
        <img
          className={loaded ? 'is-loaded' : ''}
          src={imageSrc}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      ) : null}
    </div>
  );
}
