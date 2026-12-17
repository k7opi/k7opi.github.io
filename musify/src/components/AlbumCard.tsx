import type { Album } from '../contexts/CatalogContext';
import { buildAlbumPath } from '../router';
import { Cover } from './Cover';

export function AlbumCard({ album }: { album: Album }) {
  return (
    <a
      className="album-card"
      href={`#${buildAlbumPath(album.id)}`}
      aria-label={`查看专辑 ${album.name}，${album.artist}`}
    >
      <div className="album-card__cover">
        <Cover src={album.pic} alt={album.name} iconSize={28} />
      </div>
      <h3 className="album-card__name">{album.name}</h3>
      <p className="album-card__artist">{album.artist}</p>
    </a>
  );
}
