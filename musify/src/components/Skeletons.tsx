export function SongCardsSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="song-grid song-grid--five" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="song-card-skeleton">
          <div className="skeleton skeleton--square" />
          <div className="skeleton skeleton--line" style={{ width: '72%' }} />
          <div className="skeleton skeleton--line" style={{ width: '44%' }} />
        </div>
      ))}
    </div>
  );
}

export function SongRowsSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="song-rows-skeleton" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="song-row-skeleton">
          <div className="skeleton skeleton--thumb" />
          <div className="song-row-skeleton__text">
            <div className="skeleton skeleton--line" style={{ width: '46%' }} />
            <div className="skeleton skeleton--line" style={{ width: '28%' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AlbumCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="album-grid album-grid--home" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="album-card-skeleton">
          <div className="skeleton skeleton--square" />
          <div className="skeleton skeleton--line" style={{ width: '68%' }} />
          <div className="skeleton skeleton--line" style={{ width: '40%' }} />
        </div>
      ))}
    </div>
  );
}

export function ChartGridSkeleton({ count = 9 }: { count?: number }) {
  return (
    <div aria-hidden="true">
      <div className="song-grid chart-podium-skeleton">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="skeleton skeleton--podium" />
        ))}
      </div>
      <SongRowsSkeleton count={count + 4} />
    </div>
  );
}
