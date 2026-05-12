interface LightboxProps {
  src: string;
  label: string;
  onClose: () => void;
}

export function Lightbox({ src, label, onClose }: LightboxProps) {
  return (
    <div className="lightbox-backdrop" onClick={onClose}>
      <div className="lightbox-header">{label}</div>
      <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
        <img src={src} alt={label} />
      </div>
      <div className="lightbox-hint">Click outside or press Esc to close</div>
    </div>
  );
}
