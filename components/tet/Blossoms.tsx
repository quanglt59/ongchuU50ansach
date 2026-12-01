// Hoa đào, hoa mai rơi trang trí (chỉ CSS, tự tắt khi người dùng bật "giảm chuyển động").
const PETALS = Array.from({ length: 14 }, (_, i) => ({
  left: `${(i * 37 + 5) % 100}%`,
  delay: `${-(i * 1.3)}s`,
  duration: `${9 + (i % 5) * 2}s`,
  size: 14 + (i % 4) * 4,
  color: i % 2 ? "#ffd45c" : "#ffb3c1",
}));

export default function Blossoms() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {PETALS.map((p, i) => (
        <span
          key={i}
          className="tet-petal"
          style={{
            left: p.left,
            animationDelay: p.delay,
            animationDuration: p.duration,
            fontSize: p.size,
            color: p.color,
          }}
        >
          ✿
        </span>
      ))}
    </div>
  );
}
