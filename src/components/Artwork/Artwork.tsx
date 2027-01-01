import { useEffect, useState } from 'react';
import { Music } from 'lucide-react';
import { getCachedArtworkUrl, resolveArtworkUrl } from '@/services/artworkCache';
import './Artwork.css';

interface ArtworkProps {
  hash: string | null | undefined;
  alt?: string;
  size?: number;
  radius?: number;
}

export function Artwork({ hash, alt = 'Album artwork', size = 40, radius = 6 }: ArtworkProps) {
  const [src, setSrc] = useState<string | null>(() => getCachedArtworkUrl(hash));

  useEffect(() => {
    let active = true;
    const cached = getCachedArtworkUrl(hash);
    if (cached) {
      setSrc(cached);
      return;
    }
    setSrc(null);
    if (!hash) return;
    void resolveArtworkUrl(hash).then((url) => {
      if (active) setSrc(url);
    });
    return () => {
      active = false;
    };
  }, [hash]);

  return (
    <div
      className="artwork-box"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        minWidth: size,
        minHeight: size
      }}
    >
      {src ? (
        <img src={src} alt={alt} loading="lazy" className="artwork-img" />
      ) : (
        <Music size={Math.max(14, Math.round(size * 0.42))} className="artwork-fallback" />
      )}
    </div>
  );
}
