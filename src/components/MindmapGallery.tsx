import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Maximize2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MindmapItem } from '../types';

interface MindmapGalleryProps {
  mindmaps: MindmapItem[];
}

function resolveAssetUrl(path: string): string {
  return path.startsWith('./') || path.startsWith('http') ? path : `./${path}`;
}

export function MindmapGallery({ mindmaps }: MindmapGalleryProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);

  const resetView = useCallback(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  const openLightbox = useCallback(
    (idx: number) => {
      setActiveIndex(idx);
      resetView();
    },
    [resetView]
  );

  const closeLightbox = useCallback(() => {
    setActiveIndex(null);
    resetView();
  }, [resetView]);

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => {
      if (prev === null) return null;
      return (prev - 1 + mindmaps.length) % mindmaps.length;
    });
    resetView();
  }, [mindmaps.length, resetView]);

  const goNext = useCallback(() => {
    setActiveIndex((prev) => {
      if (prev === null) return null;
      return (prev + 1) % mindmaps.length;
    });
    resetView();
  }, [mindmaps.length, resetView]);

  const zoomIn = useCallback(() => {
    setZoom((z) => Math.min(3.5, Number((z + 0.35).toFixed(2))));
  }, []);

  const zoomOut = useCallback(() => {
    setZoom((z) => {
      const next = Math.max(1, Number((z - 0.35).toFixed(2)));
      if (next <= 1) setOffset({ x: 0, y: 0 });
      return next;
    });
  }, []);

  // Keyboard controls while lightbox is open
  useEffect(() => {
    if (activeIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeLightbox();
      } else if (e.key === 'ArrowLeft' && mindmaps.length > 1) {
        goPrev();
      } else if (e.key === 'ArrowRight' && mindmaps.length > 1) {
        goNext();
      } else if (e.key === '+' || e.key === '=') {
        zoomIn();
      } else if (e.key === '-') {
        zoomOut();
      } else if (e.key === '0') {
        resetView();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeIndex, closeLightbox, goNext, goPrev, mindmaps.length, resetView, zoomIn, zoomOut]);

  // Reset lightbox if mindmap list changes
  useEffect(() => {
    setActiveIndex(null);
    resetView();
  }, [mindmaps, resetView]);

  const activeItem = activeIndex !== null ? mindmaps[activeIndex] ?? null : null;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {mindmaps.map((item, idx) => {
          const url = resolveAssetUrl(item.image);
          return (
            <div
              key={item.id}
              className="group rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm hover:shadow-md hover:border-teal-400 dark:hover:border-teal-600 transition-all flex flex-col"
            >
              <button
                type="button"
                onClick={() => openLightbox(idx)}
                className="relative block w-full aspect-[16/9] bg-slate-100 dark:bg-slate-950 overflow-hidden cursor-zoom-in text-left"
                title="Bấm để phóng to sơ đồ"
              >
                <img
                  src={url}
                  alt={item.title}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-contain bg-[#fafaf8] group-hover:scale-[1.02] transition-transform duration-300"
                />
                <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-900/75 text-white backdrop-blur-sm">
                  Sơ đồ {idx + 1}/{mindmaps.length}
                </div>
                <div className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-900/75 text-white opacity-90 group-hover:opacity-100 backdrop-blur-sm">
                  <Maximize2 className="w-3.5 h-3.5" />
                  Phóng to
                </div>
              </button>

              <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  {item.subtitle && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      {item.subtitle}
                    </p>
                  )}
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => openLightbox(idx)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                    Xem toàn màn hình
                  </button>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  >
                    Mở ảnh gốc
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Full-Screen Interactive Lightbox */}
      {activeItem && activeIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-sm flex flex-col select-none"
          onClick={closeLightbox}
        >
          {/* Top toolbar */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-3 bg-slate-900/90 border-b border-slate-800 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-teal-400">
                Sơ đồ {activeIndex + 1} / {mindmaps.length}
              </div>
              <div className="text-sm sm:text-base font-bold truncate">{activeItem.title}</div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={zoomOut}
                disabled={zoom <= 1}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white transition-colors cursor-pointer"
                title="Thu nhỏ (-)"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={resetView}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold tabular-nums text-white transition-colors cursor-pointer min-w-[54px]"
                title="Đặt lại 100% (0)"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={zoomIn}
                disabled={zoom >= 3.5}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white transition-colors cursor-pointer"
                title="Phóng to (+)"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              {zoom > 1 && (
                <button
                  type="button"
                  onClick={resetView}
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white transition-colors cursor-pointer"
                  title="Vừa màn hình"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <a
                href={resolveAssetUrl(activeItem.image)}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white transition-colors"
                title="Mở ảnh gốc ở tab mới"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={closeLightbox}
                className="p-2 rounded-lg bg-rose-600/90 hover:bg-rose-600 text-white transition-colors cursor-pointer ml-1"
                title="Đóng (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Canvas area */}
          <div
            className={`relative flex-1 overflow-hidden flex items-center justify-center p-2 sm:p-6 ${
              zoom > 1 ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
            }`}
            onClick={(e) => e.stopPropagation()}
            onWheel={(e) => {
              e.preventDefault();
              if (e.deltaY < 0) {
                setZoom((z) => Math.min(3.5, Number((z + 0.25).toFixed(2))));
              } else {
                setZoom((z) => {
                  const next = Math.max(1, Number((z - 0.25).toFixed(2)));
                  if (next <= 1) setOffset({ x: 0, y: 0 });
                  return next;
                });
              }
            }}
            onDoubleClick={() => {
              if (zoom > 1.1) {
                resetView();
              } else {
                setZoom(2.1);
                setOffset({ x: 0, y: 0 });
              }
            }}
            onPointerDown={(e) => {
              if (zoom <= 1) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setDragging(true);
              dragStartRef.current = {
                x: e.clientX,
                y: e.clientY,
                origX: offset.x,
                origY: offset.y,
              };
            }}
            onPointerMove={(e) => {
              if (!dragging || !dragStartRef.current) return;
              const dx = e.clientX - dragStartRef.current.x;
              const dy = e.clientY - dragStartRef.current.y;
              setOffset({
                x: dragStartRef.current.origX + dx,
                y: dragStartRef.current.origY + dy,
              });
            }}
            onPointerUp={() => {
              setDragging(false);
              dragStartRef.current = null;
            }}
            onPointerCancel={() => {
              setDragging(false);
              dragStartRef.current = null;
            }}
            style={{ touchAction: zoom > 1 ? 'none' : 'pinch-zoom' }}
          >
            <img
              src={resolveAssetUrl(activeItem.image)}
              alt={activeItem.title}
              draggable={false}
              className="max-w-full max-h-full object-contain rounded-xl shadow-2xl bg-[#fafaf8]"
              style={{
                transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${zoom})`,
                transition: dragging ? 'none' : 'transform 150ms ease-out',
              }}
            />

            {mindmaps.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goPrev();
                  }}
                  className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 p-2.5 sm:p-3 rounded-full bg-slate-900/80 hover:bg-slate-800 text-white border border-slate-700 shadow-lg cursor-pointer"
                  aria-label="Sơ đồ trước"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goNext();
                  }}
                  className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 p-2.5 sm:p-3 rounded-full bg-slate-900/80 hover:bg-slate-800 text-white border border-slate-700 shadow-lg cursor-pointer"
                  aria-label="Sơ đồ tiếp theo"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          {/* Bottom strip */}
          <div
            className="px-4 py-2.5 bg-slate-900/90 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-300"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="truncate max-w-full">
              {activeItem.subtitle ?? 'Mẹo: Cuộn chuột hoặc chạm đúp để phóng to, kéo để di chuyển sơ đồ.'}
            </div>
            {mindmaps.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
                {mindmaps.map((m, i) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => openLightbox(i)}
                    className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      i === activeIndex
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                    }`}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
