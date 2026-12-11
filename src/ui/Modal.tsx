import type { ReactNode } from 'react';

export function Modal({ children, onClose, className }: { children: ReactNode; onClose?: () => void; className?: string }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className={`modal ${className ?? ''}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        {onClose && (
          <button className="modal-close" onClick={onClose} aria-label="Fermer">
            ×
          </button>
        )}
        {children}
      </div>
    </div>
  );
}
