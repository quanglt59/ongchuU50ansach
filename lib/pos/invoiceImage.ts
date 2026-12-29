// Vẽ hóa đơn thành ảnh PNG bằng canvas (không phụ thuộc thư viện ngoài, chạy ổn trên Safari iPhone).
import { formatVND } from "../format";
import { STORE_ADDRESS } from "../store";
import { STORE_HOTLINE, STORE_LOGO, STORE_NAME } from "./storeInfo";
import { formatDateTime } from "./time";
import type { SaleDoc } from "./types";

const W = 600; // chiều rộng logic, ảnh thật nhân đôi cho nét
const PAD = 32;
const SCALE = 2;
const INK = "#143b28";
const MUTED = "#5b6f63";
const RULE = "#b9c8bd";

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && ctx.measureText(next).width > maxWidth) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}

async function loadLogo(): Promise<HTMLImageElement | null> {
  try {
    const img = new Image();
    img.src = STORE_LOGO;
    await img.decode();
    return img;
  } catch {
    return null; // Không tải được logo thì vẽ hóa đơn không có logo.
  }
}

const LOGO_SIZE = 88;

export async function renderInvoiceBlob(doc: SaleDoc): Promise<Blob> {
  if (typeof document !== "undefined" && "fonts" in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Không đợi được font thì dùng font hệ thống.
    }
  }
  const logo = await loadLogo();
  const family = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  const font = (weight: number, size: number) => `${weight} ${size}px ${family}`;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Không vẽ được ảnh hóa đơn.");
  const inner = W - PAD * 2;

  // Hai lượt: lượt 1 đo chiều cao, lượt 2 vẽ thật.
  const draw = (paint: boolean): number => {
    let y = PAD;
    const text = (s: string, x: number, size: number, weight: number, color: string, align: CanvasTextAlign = "left") => {
      if (!paint) return;
      ctx.font = font(weight, size);
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.textBaseline = "alphabetic";
      ctx.fillText(s, x, y);
    };
    const dashed = () => {
      y += 10;
      if (paint) {
        ctx.strokeStyle = RULE;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(PAD, y);
        ctx.lineTo(W - PAD, y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      y += 18;
    };

    if (logo) {
      if (paint) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(W / 2, y + LOGO_SIZE / 2, LOGO_SIZE / 2, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(logo, W / 2 - LOGO_SIZE / 2, y, LOGO_SIZE, LOGO_SIZE);
        ctx.restore();
      }
      y += LOGO_SIZE;
    }
    y += 24;
    text(STORE_NAME.toUpperCase(), W / 2, 25, 800, INK, "center");
    ctx.font = font(500, 14);
    for (const l of wrap(ctx, STORE_ADDRESS, inner)) {
      y += 21;
      text(l, W / 2, 14, 500, MUTED, "center");
    }
    y += 22;
    text(STORE_HOTLINE, W / 2, 15, 700, INK, "center");
    y += 8;
    dashed();

    y += 8;
    text("HÓA ĐƠN BÁN HÀNG", W / 2, 20, 800, INK, "center");
    y += 30;
    text(`Số HĐ: #${doc.saleId}`, PAD, 16, 700, INK);
    const when = doc.doneAtMs ?? doc.createdAtMs;
    if (when) text(formatDateTime(when), W - PAD, 15, 500, MUTED, "right");
    if (doc.customer) {
      y += 24;
      text(`Khách: ${doc.customer}`, PAD, 15, 600, INK);
    }
    if (doc.phone) {
      y += 22;
      text(`SĐT: ${doc.phone}`, PAD, 15, 600, INK);
    }
    y += 4;
    dashed();

    let openBasket: string | null = null;
    let basketSum = 0;
    const closeBasket = () => {
      if (openBasket === null) return;
      y += 26;
      text("Giá giỏ", PAD, 15, 800, INK);
      text(formatVND(basketSum), W - PAD, 17, 800, INK, "right");
      y += 6;
      openBasket = null;
      basketSum = 0;
    };
    for (const l of doc.lines) {
      const key = l.basket?.key ?? null;
      if (key !== openBasket) {
        closeBasket();
        if (l.basket) {
          ctx.font = font(800, 17);
          for (const nl of wrap(ctx, l.basket.name, inner)) {
            y += 26;
            text(nl, PAD, 17, 800, INK);
          }
          openBasket = key;
        }
      }
      if (l.basket) basketSum += l.amount;
      const ind = l.basket ? 16 : 0; // món trong giỏ quà thụt vào một chút
      ctx.font = font(700, 17);
      for (const nl of wrap(ctx, l.name, inner - ind)) {
        y += 24;
        text(nl, PAD + ind, 17, 700, INK);
      }
      y += 24;
      text(`${l.qtyText} × ${formatVND(l.price)}`, PAD + ind, 15, 500, MUTED);
      text(formatVND(l.amount), W - PAD, 17, 700, INK, "right");
      y += 6;
    }
    closeBasket();
    dashed();

    y += 40;
    text("TỔNG CỘNG", PAD, 18, 800, INK);
    text(formatVND(doc.total), W - PAD, 36, 800, INK, "right");

    y += 26;
    const label = doc.cancelled ? "ĐÃ HỦY" : doc.paid ? "ĐÃ THANH TOÁN" : "CHƯA THANH TOÁN";
    const color = doc.cancelled ? "#b42318" : doc.paid ? "#1f6b3a" : "#a15c00";
    if (paint) {
      ctx.font = font(800, 18);
      const w = ctx.measureText(label).width + 44;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") ctx.roundRect(W / 2 - w / 2, y, w, 44, 10);
      else ctx.rect(W / 2 - w / 2, y, w, 44);
      ctx.stroke();
    }
    y += 29;
    text(label, W / 2, 18, 800, color, "center");
    y += 40;
    text("Cảm ơn quý khách!", W / 2, 15, 600, MUTED, "center");
    y += PAD;
    return y;
  };

  canvas.width = W * SCALE;
  canvas.height = 10;
  ctx.scale(SCALE, SCALE);
  const height = draw(false);

  canvas.width = W * SCALE;
  canvas.height = Math.ceil(height * SCALE);
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, height);
  draw(true);

  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Không tạo được ảnh hóa đơn."))), "image/png");
  });
}

/** Mở bảng chia sẻ của iPhone nếu có, không thì tải ảnh xuống. */
export async function shareOrDownloadInvoice(doc: SaleDoc): Promise<void> {
  const blob = await renderInvoiceBlob(doc);
  const fileName = `hoa-don-${doc.saleId}.png`;
  const file = new File([blob], fileName, { type: "image/png" });

  if (typeof navigator !== "undefined" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `Hóa đơn #${doc.saleId}` });
      return;
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return; // Người dùng đóng bảng chia sẻ.
      // Lỗi khác: rơi xuống cách tải về.
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
