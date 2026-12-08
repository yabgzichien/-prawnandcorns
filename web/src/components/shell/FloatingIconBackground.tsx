import type { CSSProperties } from "react";

const COLORS = ["#ffd15c", "#a78bd4", "#f48686", "#55b9aa", "#73b8e0", "#ffd15c"];

function Doodle({ shape }: { shape: number }) {
  switch (shape) {
    case 0:
      return <path d="M8 48a24 24 0 0 1 48 0Z" fill="currentColor" />;
    case 1:
      return <path d="M25 10h14v15h15v14H39v15H25V39H10V25h15Z" fill="currentColor" />;
    case 2:
      return <path d="m32 8 24 46H8Z" fill="currentColor" />;
    case 3:
      return <path d="M5 34q9-20 18 0t18 0 18 0" stroke="currentColor" fill="none" />;
    case 4:
      return <path d="m5 40 11-16 11 16 11-16 11 16 10-16" stroke="currentColor" fill="none" />;
    default:
      return <><circle cx="32" cy="32" r="25" fill="none" strokeDasharray="2 6" /><circle cx="32" cy="32" r="11" fill="currentColor" /></>;
  }
}

export function FloatingIconBackground() {
  return (
    <div className="floating-icon-background" aria-hidden="true" style={{ position: "fixed", inset: 0, zIndex: 0, overflow: "hidden", pointerEvents: "none", background: "var(--bg)" }}>
      <style>{`
        @keyframes compass-doodle-float {
          from { transform: translate(0, 10px) rotate(var(--icon-rotation)); }
          to { transform: translate(8px, -20px) rotate(calc(var(--icon-rotation) + 8deg)); }
        }
        @media (prefers-reduced-motion: reduce) {
          .floating-icon-background .floating-icon { animation: none !important; }
        }
      `}</style>
      {Array.from({ length: 12 }, (_, index) => {
        const right = index >= 6;
        const row = index % 6;
        const shape = [0, 1, 2, 3, 4, 5, 4, 2, 5, 0, 3, 1][index];
        const edge = `${[2, 5.5, 1.4, 4.3, 2.8, 5, 3.8, 1.8, 5, 2.5, 4.5, 1.2][index]}vw`;
        const size = `clamp(24px, ${3.4 + (index % 4) * 0.6}vw, 70px)`;
        return (
          <span key={index} className="floating-icon" style={{
            "--icon-rotation": `${(index % 3 - 1) * 12}deg`,
            "--float-duration": `${20 + row * 2}s`,
            "--float-delay": `${-index * 3}s`,
            "--float-distance": "18px",
            position: "absolute",
            left: right ? "auto" : edge,
            right: right ? edge : "auto",
            top: `${[18, 35, 51, 68, 83, 96, 12, 28, 44, 61, 77, 92][index]}%`,
            width: size,
            height: size,
            color: COLORS[shape],
            opacity: 0.28,
            animation: `compass-doodle-float ${6 + row}s ease-in-out ${-index * 2}s infinite alternate`,
          } as CSSProperties}>
            <svg viewBox="0 0 64 64" fill="none" stroke="#24251f" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <Doodle shape={shape} />
            </svg>
          </span>
        );
      })}
    </div>
  );
}
