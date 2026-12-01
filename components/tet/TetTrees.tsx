// Cây đào (trái) và cây mai (phải) trang trí nền, đung đưa nhẹ như có gió.
// Vẽ bằng SVG nên nhẹ và nét trên mọi màn hình.

// Mỗi cành là một đường cong bậc hai: [điểm đầu, điểm uốn, điểm cuối, độ dày].
type Point = [number, number];
type Branch = [Point, Point, Point, number];

const TRUNK: Branch = [[40, 430], [95, 330], [75, 250], 26];

// Các nhóm cành đung đưa lệch nhịp nhau cho tự nhiên.
const LIMBS: Branch[][] = [
  [
    [[75, 252], [60, 150], [120, 60], 13],
    [[84, 155], [40, 120], [28, 65], 6],
    [[98, 105], [140, 100], [175, 55], 5],
  ],
  [
    [[76, 262], [150, 190], [260, 150], 12],
    [[150, 200], [175, 140], [225, 90], 6],
    [[205, 170], [245, 190], [290, 195], 5],
  ],
  [
    [[78, 315], [140, 290], [215, 260], 9],
    [[145, 288], [160, 330], [210, 345], 5],
  ],
];

function pointAt([a, b, c]: Branch, t: number): Point {
  const u = 1 - t;
  return [
    u * u * a[0] + 2 * u * t * b[0] + t * t * c[0],
    u * u * a[1] + 2 * u * t * b[1] + t * t * c[1],
  ];
}

// Rải hoa dọc theo cành; dùng công thức cố định (không random) để server và trình duyệt giống nhau.
function blossomsOn(branch: Branch, seed: number) {
  return [0.35, 0.5, 0.63, 0.76, 0.88, 1].map((t, i) => {
    const [x, y] = pointAt(branch, t);
    const n = seed * 7 + i * 13;
    return {
      x: x + ((n % 5) - 2) * 6,
      y: y + (((n * 3) % 5) - 2) * 6,
      scale: 0.6 + (n % 4) * 0.17,
      rotate: (n * 29) % 72,
      delay: -((n % 9) * 0.45),
      bud: n % 6 === 0,
    };
  });
}

const d = ([a, b, c]: Branch) => `M${a} Q${b} ${c}`;

interface TreeColors {
  petal: string;
  petalLight: string;
  center: string;
}

function Tree({ colors, className }: { colors: TreeColors; className: string }) {
  return (
    <svg viewBox="0 0 320 430" className={className} fill="none" strokeLinecap="round">
      <g className="tet-tree">
        <path d={d(TRUNK)} stroke="#5a2e14" strokeWidth={TRUNK[3]} />
        {LIMBS.map((limb, g) => (
          <g key={g} className="tet-limb" style={{ animationDelay: `${-g * 1.7}s` }}>
            {limb.map((branch, i) => (
              <path key={i} d={d(branch)} stroke="#6b3a1b" strokeWidth={branch[3]} />
            ))}
            {limb.flatMap((branch, i) =>
              blossomsOn(branch, g * 3 + i + 1).map((f, j) => (
                <g key={`${i}-${j}`} transform={`translate(${f.x} ${f.y}) scale(${f.scale})`}>
                  {f.bud ? (
                    <>
                      <ellipse cx="7" cy="6" rx="9" ry="4" fill="#5c9e4a" transform="rotate(35 7 6)" />
                      <circle r="6" fill={colors.petal} />
                    </>
                  ) : (
                    <g className="tet-flower" style={{ animationDelay: `${f.delay}s` }}>
                      {[0, 72, 144, 216, 288].map((angle) => (
                        <ellipse
                          key={angle}
                          cy="-9"
                          rx="7"
                          ry="10"
                          fill={j % 3 === 0 ? colors.petalLight : colors.petal}
                          transform={`rotate(${angle + f.rotate})`}
                        />
                      ))}
                      <circle r="4.5" fill={colors.center} />
                    </g>
                  )}
                </g>
              ))
            )}
          </g>
        ))}
      </g>
    </svg>
  );
}

export default function TetTrees() {
  // Điện thoại: cây nhỏ ở hai góc trên. Màn hình rộng: cây lớn, gốc khuất sau các giỏ quà.
  const size = "tet-tree-fade absolute top-0 h-auto w-24 sm:w-36 lg:w-56 xl:w-72 2xl:w-96";
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <Tree
        colors={{ petal: "#ff9db5", petalLight: "#ffc7d4", center: "#c2185b" }}
        className={`${size} -left-5 lg:-left-8`}
      />
      <Tree
        colors={{ petal: "#ffcc1f", petalLight: "#ffe36e", center: "#d9730d" }}
        className={`${size} -right-5 -scale-x-100 lg:-right-8`}
      />
    </div>
  );
}
