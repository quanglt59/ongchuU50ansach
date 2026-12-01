import { ExternalLink, MapPin, Navigation } from "lucide-react";
import { MAP_DIRECTIONS_LINK, MAP_EMBED_SRC, MAP_LINK, STORE_ADDRESS } from "@/lib/store";

export default function StoreLocation() {
  return (
    <section id="vi-tri" className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
      <div className="grid overflow-hidden rounded-3xl border border-brand-100 bg-cream-50 shadow-sm md:grid-cols-5">
        <div className="flex flex-col justify-center gap-4 p-6 sm:p-8 md:col-span-2">
          <h2 className="text-xl font-bold text-brand-800 sm:text-2xl">Ghé thăm cửa hàng</h2>
          <p className="flex items-start gap-2 text-brand-700">
            <MapPin size={20} className="mt-0.5 shrink-0 text-brand-600" />
            {STORE_ADDRESS}
          </p>
          <p className="text-sm text-brand-500">Mở cửa 8h - 22h, Thứ 2 - Chủ nhật</p>
          <div className="flex flex-wrap gap-3">
            <a
              href={MAP_DIRECTIONS_LINK}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 whitespace-nowrap rounded-full bg-brand-700 px-5 py-3 font-semibold text-cream-50 hover:bg-brand-600"
            >
              <Navigation size={18} />
              Chỉ đường
            </a>
            <a
              href={MAP_LINK}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 whitespace-nowrap rounded-full border border-brand-300 px-5 py-3 font-semibold text-brand-700 hover:bg-brand-50"
            >
              <ExternalLink size={18} />
              Mở Google Maps
            </a>
          </div>
        </div>
        <iframe
          src={MAP_EMBED_SRC}
          className="h-72 w-full md:col-span-3 md:h-full md:min-h-96"
          style={{ border: 0 }}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          title="Bản đồ vị trí Ông Chú U50 Ăn Sạch"
        />
      </div>
    </section>
  );
}
