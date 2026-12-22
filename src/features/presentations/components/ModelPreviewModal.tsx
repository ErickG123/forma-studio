import React, { useEffect, useRef } from 'react';
import { X, RotateCcw } from 'lucide-react';
import type { SceneData } from '@shared/types';
import { ViewportEngine } from '@engine';

interface ModelPreviewModalProps {
  title: string;
  subtitle?: string;
  scene: SceneData;
  onClose: () => void;
  footer?: React.ReactNode;
}

export const ModelPreviewModal: React.FC<ModelPreviewModalProps> = ({
  title,
  subtitle,
  scene,
  onClose,
  footer,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ViewportEngine | null>(null);

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new ViewportEngine(mountRef.current, { readOnly: true });
    engine.setLightingPreset(scene.lightingPreset || 'studio');
    engine.syncScene(scene, null);
    engine.frameSelected(null);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [scene]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-card modal-large">
        <div className="modal-header">
          <div>
            <h3>{title}</h3>
            {subtitle && <p className="muted-sm">{subtitle}</p>}
          </div>
          <div className="row-gap-sm">
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => engineRef.current?.frameSelected(null)}
              title="Reenquadrar câmera"
            >
              <RotateCcw size={15} /> Reenquadrar
            </button>
            <button className="icon-btn" onClick={onClose} aria-label="Fechar visualização">
              <X size={18} />
            </button>
          </div>
        </div>
        <div className="preview-canvas-wrap" ref={mountRef} />
        <div className="muted-xs" style={{ marginTop: 8 }}>
          Arraste para orbitar • Scroll para zoom • Visualização 3D somente leitura (a criação original não é modificada).
        </div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
};
