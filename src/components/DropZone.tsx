import { useState, useCallback } from "react";

interface DropZoneProps {
  onBrowse: () => void;
}

export function DropZone({ onBrowse }: DropZoneProps) {
  const [dragging, setDragging] = useState(false);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
  }, []);

  return (
    <div
      className={`drop-zone ${dragging ? "dragging" : ""}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={onBrowse}
    >
      <div className="drop-zone-icon">&#8595;</div>
      <div className="drop-zone-text">
        Drop a Loki snapshot folder here
      </div>
      <div className="drop-zone-hint">
        or click to browse
      </div>
    </div>
  );
}
