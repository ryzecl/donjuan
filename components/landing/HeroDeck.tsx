"use client";

import Image from "next/image";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";
import { LandingExampleCard } from "./LandingExampleCard";

export function HeroDeck() {
  const [showDemo, setShowDemo] = useState(false);
  const drag = useRef<{ start: number; id: number } | null>(null);
  const [offset, setOffset] = useState(0);

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || (event.target as Element).closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { start: event.clientX, id: event.pointerId };
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    const dx = event.clientX - drag.current.start;
    setOffset(Math.max(-104, Math.min(dx, 104)));
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    if (event.type === "pointerup" && Math.abs(event.clientX - drag.current.start) >= 44) {
      setShowDemo(current => !current);
    }
    drag.current = null;
    setOffset(0);
  }

  return (
    <div
      role="group"
      aria-label="Foto dan simulasi DonJuan"
      className="mx-auto w-full max-w-[560px] min-w-0 px-2 sm:px-5 lg:mr-0"
      onKeyDown={event => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          setShowDemo(current => !current);
        }
      }}
    >
      <div
        className="relative isolate grid min-h-[360px] touch-pan-y touch-pinch-zoom cursor-grab select-none active:cursor-grabbing sm:min-h-[460px] xl:min-h-[510px]"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
      >
        {[false, true].map(demo => {
          const front = demo === showDemo;
          return (
            <div
              key={String(demo)}
              inert={!front}
              className={`relative col-start-1 row-start-1 min-w-0 overflow-hidden rounded-[32px] motion-reduce:!transform-none ${demo ? "bg-[#FFD0E2]" : "bg-[#373544]"} ${front ? "z-10" : "z-0"}`}
              style={{
                transform: front
                  ? `translateX(${offset}px) rotate(${offset / 14}deg)`
                  : "translate(3%, -1%) rotate(5deg) scale(.96)",
                transition: front && offset !== 0 ? "none" : "transform 450ms cubic-bezier(.2,.85,.25,1.15)",
              }}
            >
              {demo ? (
                <div className={`h-full transition-opacity duration-300 ${front ? "opacity-100" : "opacity-0"}`}>
                  <LandingExampleCard />
                </div>
              ) : (
                <Image
                  src="/images/landing/hero-cafe.png"
                  alt="Pengunjung kafe melihat ponsel sambil menikmati kopi"
                  fill
                  preload
                  draggable={false}
                  sizes="(min-width: 640px) 520px, 90vw"
                  className="object-cover object-[50%_54%]"
                />
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-5 flex items-center justify-between gap-3">
        <div aria-live="polite" className="flex items-center gap-3 text-sm text-[#E2E2E7]">
          <span aria-hidden="true" className="flex gap-1.5">
            {[false, true].map(demo => (
              <span key={String(demo)} className={`h-1.5 rounded-full transition-all ${demo === showDemo ? "w-6 bg-[#FFA8CD]" : "w-1.5 bg-[#918A9E]"}`} />
            ))}
          </span>
          {showDemo ? "Simulasi" : "Foto"}
        </div>
        <button
          type="button"
          onClick={() => setShowDemo(current => !current)}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-white/50 px-4 text-sm font-semibold transition-colors hover:bg-white hover:text-[#0B051D]"
        >
          {showDemo ? <><ArrowLeft size={17} /> Lihat foto</> : <>Coba simulasi <ArrowRight size={17} /></>}
        </button>
      </div>
    </div>
  );
}
