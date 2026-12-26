// Backdrop for the glass login (16 Dec 2026): soft colour patches and a faint pattern of buildings. Decoration only.
// Colours come from the theme variables, so it follows the society's colour theme. `mark` is the first society's sign
// (passed in from lib/societyLogo.ts); other societies get buildings only.
export default function GlassBackdrop({ mark }: { mark?: string }) {
  return (
    <div aria-hidden="true" className="glass-backdrop pointer-events-none absolute inset-0 overflow-hidden">
      <div className="glass-blob glass-blob-a" />
      <div className="glass-blob glass-blob-b" />
      <svg className="absolute inset-0 h-full w-full opacity-[0.09]">
        <defs>
          <pattern id="glass-pattern" width="130" height="130" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">
            <path d="M14 58V22h26v36M20 30h5M30 30h5M20 40h5M30 40h5M24 58V48h7v10" fill="none" stroke="currentColor" strokeWidth="2" />
            {mark ? <text x="72" y="112" fontSize="34" fill="currentColor">{mark}</text>
              : <path d="M76 120V92h22v28M82 100h4M90 100h4M82 108h4M90 108h4" fill="none" stroke="currentColor" strokeWidth="2" />}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#glass-pattern)" />
      </svg>
    </div>
  );
}
