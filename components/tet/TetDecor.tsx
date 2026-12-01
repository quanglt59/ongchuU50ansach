// Đèn lồng treo hai bên tiêu đề, bánh chưng - bánh tét - lì xì ở hai góc dưới.

function Lantern({ className, delay }: { className: string; delay: string }) {
  return (
    <svg viewBox="0 0 80 200" className={`tet-lantern ${className}`} style={{ animationDelay: delay }}>
      <path d="M40 0V52" stroke="#f2c14e" strokeWidth="2.5" />
      <rect x="23" y="50" width="34" height="10" rx="3" fill="#f2c14e" />
      <ellipse cx="40" cy="98" rx="37" ry="41" fill="#e3242b" stroke="#ffd45c" strokeWidth="2.5" />
      <g fill="none" stroke="#ffd45c" strokeWidth="1.5" opacity=".7">
        <ellipse cx="40" cy="98" rx="23" ry="41" />
        <ellipse cx="40" cy="98" rx="9" ry="41" />
      </g>
      <circle cx="40" cy="98" r="15" fill="#ffd45c" />
      <text x="40" y="105" textAnchor="middle" fontSize="19" fontWeight="800" fill="#9f1016">
        Tết
      </text>
      <rect x="23" y="136" width="34" height="10" rx="3" fill="#f2c14e" />
      <circle cx="40" cy="152" r="5" fill="#ffd45c" />
      <g stroke="#ffc43d" strokeWidth="2.5" strokeLinecap="round">
        <path d="M34 157l-4 36M38 158l-1 40M42 158l1 40M46 157l4 36" />
      </g>
    </svg>
  );
}

// Phong bao lì xì.
function Envelope({ x, y, rotate }: { x: number; y: number; rotate: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <rect width="38" height="58" rx="5" fill="#e3242b" stroke="#ffd45c" strokeWidth="2" />
      <path d="M0 6Q19 28 38 6" fill="none" stroke="#ffd45c" strokeWidth="2" />
      <circle cx="19" cy="34" r="9" fill="#ffd45c" />
      <rect x="15.5" y="30.5" width="7" height="7" fill="#c4161c" />
    </g>
  );
}

function BanhChung() {
  return (
    <svg viewBox="0 0 200 130" className="h-auto w-full">
      <Envelope x={22} y={48} rotate={-18} />
      {/* Bánh chưng: mặt trên, mặt trước, mặt bên, buộc lạt */}
      <path d="M62 58L94 36H182L150 58Z" fill="#6fa83f" />
      <rect x="62" y="58" width="88" height="62" fill="#4d8a2c" />
      <path d="M150 58L182 36V98L150 120Z" fill="#376b1f" />
      <g stroke="#f0dca0" strokeWidth="3.5" fill="none">
        <path d="M91 120V58l32-22M121 120V58l32-22" />
        <path d="M62 79H150L182 57M62 100H150L182 78" />
      </g>
      <Envelope x={150} y={70} rotate={14} />
    </svg>
  );
}

function BanhTet() {
  return (
    <svg viewBox="-14 0 214 134" className="h-auto w-full">
      <Envelope x={134} y={44} rotate={20} />
      {/* Đòn bánh tét và hai khoanh đã cắt */}
      <rect x="40" y="46" width="130" height="44" rx="22" fill="#4d8a2c" />
      <g stroke="#f0dca0" strokeWidth="3.5">
        <path d="M70 46v44M100 46v44M130 46v44" />
      </g>
      {[
        [58, 98],
        [104, 104],
      ].map(([cx, cy]) => (
        <g key={cx}>
          <circle cx={cx} cy={cy} r="23" fill="#4d8a2c" />
          <circle cx={cx} cy={cy} r="18" fill="#f6efc9" />
          <circle cx={cx} cy={cy} r="11" fill="#f2c14e" />
          <circle cx={cx} cy={cy} r="5" fill="#c9605a" />
        </g>
      ))}
      <Envelope x={-4} y={64} rotate={-14} />
    </svg>
  );
}

export default function TetDecor() {
  const lantern = "absolute top-0 h-auto w-9 sm:w-11 lg:w-12";
  const cake = "tet-cake absolute bottom-2 hidden w-40 sm:block xl:w-52";
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <Lantern className={`${lantern} left-[calc(50%-4.5rem)] lg:left-[calc(50%-18rem)]`} delay="0s" />
      <Lantern className={`${lantern} right-[calc(50%-4.5rem)] lg:right-[calc(50%-18rem)]`} delay="-1.4s" />
      <div className={`${cake} left-4`}>
        <BanhChung />
      </div>
      <div className={`${cake} right-4`} style={{ animationDelay: "-2s" }}>
        <BanhTet />
      </div>
    </div>
  );
}
