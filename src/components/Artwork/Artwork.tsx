import { Music } from 'lucide-react';
import { getArtworkUrl } from '@/utils/format';
import './Artwork.css';

interface ArtworkProps {
  hash: string | null | undefined;
  alt?: string;
  size?: number;
  radius?: number;
}

export function Artwork({ hash, alt = 'Album artwork', size = 40, radius = 6 }: ArtworkProps) {
  const src = getArtworkUrl(hash);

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
