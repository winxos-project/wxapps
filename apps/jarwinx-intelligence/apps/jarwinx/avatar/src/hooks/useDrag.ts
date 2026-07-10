// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { useState, useCallback, useRef, useEffect } from "react";

export interface Position {
  x: number;
  y: number;
}

/**
 * Hook que permite arrastrar un elemento flotante por la pantalla.
 *
 * @param initialPosition - Posición inicial en píxeles desde la esquina inferior derecha.
 * @returns ref para adjuntar al elemento, posición actual, y si se está arrastrando.
 */
export function useDrag(initialPosition: Position = { x: 24, y: 24 }): {
  dragRef: React.RefObject<HTMLDivElement | null>;
  position: Position;
  isDragging: boolean;
} {
  const dragRef = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState<Position>(initialPosition);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ mouseX: number; mouseY: number; elemX: number; elemY: number } | null>(null);

  const onMouseDown = useCallback((e: MouseEvent) => {
    if (e.button !== 0) return; // solo botón izquierdo
    e.preventDefault();
    const el = dragRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    dragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      elemX: rect.left,
      elemY: rect.top,
    };
    setIsDragging(true);
  }, []);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent): void => {
      if (!dragStartRef.current) return;
      const dx = e.clientX - dragStartRef.current.mouseX;
      const dy = e.clientY - dragStartRef.current.mouseY;
      const newX = dragStartRef.current.elemX + dx;
      const newY = dragStartRef.current.elemY + dy;

      // Clamp dentro de la ventana visible
      const el = dragRef.current;
      if (!el) return;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const maxX = window.innerWidth - w;
      const maxY = window.innerHeight - h;

      setPosition({
        x: Math.max(0, Math.min(maxX, newX)),
        y: Math.max(0, Math.min(maxY, newY)),
      });
    };

    const onMouseUp = (): void => {
      dragStartRef.current = null;
      setIsDragging(false);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  useEffect(() => {
    const el = dragRef.current;
    if (!el) return;
    el.addEventListener("mousedown", onMouseDown);
    return () => el.removeEventListener("mousedown", onMouseDown);
  }, [onMouseDown]);

  return { dragRef, position, isDragging };
}
