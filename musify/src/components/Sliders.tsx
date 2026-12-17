import { useRef, useState, type CSSProperties } from 'react';

interface SeekSliderProps {
  value: number;
  max: number;
  onSeek: (value: number) => void;
  ariaLabel: string;
  disabled?: boolean;
  className?: string;
}

/** 进度条：拖动过程只更新本地预览，松手时才真正 seek，避免频繁触发音频跳转。 */
export function SeekSlider({
  value,
  max,
  onSeek,
  ariaLabel,
  disabled = false,
  className = '',
}: SeekSliderProps) {
  const [dragValue, setDragValue] = useState<number | null>(null);
  const dragRef = useRef<number | null>(null);
  const safeMax = Math.max(max, 0.01);
  const shown = Math.min(Math.max(dragValue ?? value, 0), safeMax);
  const percent = max > 0 ? Math.min(100, Math.max(0, (shown / max) * 100)) : 0;

  const beginDrag = () => {
    if (disabled) return;
    dragRef.current = shown;
    setDragValue(shown);
  };

  const finishDrag = () => {
    if (dragRef.current === null) return;
    const next = dragRef.current;
    dragRef.current = null;
    setDragValue(null);
    onSeek(next);
  };

  const handleChange = (next: number) => {
    if (dragRef.current !== null) {
      dragRef.current = next;
      setDragValue(next);
    } else {
      onSeek(next);
    }
  };

  return (
    <div
      className={`range ${className}`.trim()}
      style={{ '--range-progress': `${percent}%` } as CSSProperties}
    >
      <span className="range__track" aria-hidden="true">
        <span className="range__fill" />
      </span>
      <input
        type="range"
        min={0}
        max={safeMax}
        step={0.05}
        value={shown}
        disabled={disabled}
        aria-label={ariaLabel}
        onPointerDown={beginDrag}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onBlur={finishDrag}
        onChange={(event) => handleChange(Number(event.target.value))}
      />
    </div>
  );
}

interface RangeSliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  className?: string;
  disabled?: boolean;
}

/** 连续生效的滑块（用于音量）。 */
export function RangeSlider({
  value,
  min = 0,
  max = 1,
  step = 0.01,
  onChange,
  ariaLabel,
  className = '',
  disabled = false,
}: RangeSliderProps) {
  const percent = max > min ? Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100)) : 0;
  return (
    <div
      className={`range ${className}`.trim()}
      style={{ '--range-progress': `${percent}%` } as CSSProperties}
    >
      <span className="range__track" aria-hidden="true">
        <span className="range__fill" />
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}
