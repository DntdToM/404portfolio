import { useEffect, useRef } from 'react';
import { createVoidPrism, type VoidPrismController } from '@/shaders/voidPrism';
import { useViewportState } from '@/motion/viewportStore';

export default function VoidPrismCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<VoidPrismController | null>(null);
  const { mode, reducedMotion } = useViewportState();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const controller = createVoidPrism(canvas, mode, reducedMotion);
    controllerRef.current = controller;

    return () => {
      controller.destroy();
      controllerRef.current = null;
    };
    // Initialize WebGL context once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    controllerRef.current?.setMode(mode);
  }, [mode]);

  useEffect(() => {
    controllerRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      className="ov-void-canvas"
      aria-hidden="true"
      data-testid="void-prism-canvas"
    />
  );
}
