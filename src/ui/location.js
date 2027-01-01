import { roadStops } from "../core/catalog.js";
import { $ } from "../core/format.js";

let nearby = [], expires = 0, pending = false, tried = false;
const message = (en, vi) => document.documentElement.lang === "vi" ? vi : en;
function status(en, vi) {
  const box = $("gpsStatus");
  if (box) box.textContent = message(en, vi);
}

export function nearbyPlaces() {
  if (Date.now() >= expires) nearby = [];
  return nearby;
}

export function locate(refresh, explicit = false) {
  if (pending || (!explicit && (nearbyPlaces().length || (tried && !expires)))) return;
  tried = true;
  if (!window.isSecureContext || !navigator.geolocation) {
    status("Location unavailable. Open via HTTPS or type a place.", "Không thể định vị. Mở bằng HTTPS hoặc nhập tên địa điểm.");
    return;
  }
  pending = true;
  nearby = [];
  status("Finding nearby stops…", "Đang tìm điểm gần bạn…");
  const fail = (error) => {
    pending = false;
    if (error?.code === 1)
      status("Location blocked. Allow location in browser settings or type a place.", "Vị trí bị chặn. Hãy cấp quyền trong trình duyệt hoặc nhập tên địa điểm.");
    else status("Location unavailable. Retry or type a place.", "Chưa lấy được vị trí. Thử lại hoặc nhập tên địa điểm.");
  };
  try {
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      pending = false;
      const { latitude, longitude, accuracy } = coords;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || accuracy > 3000) {
        status("Location too approximate. Retry or type a place.", "Vị trí chưa đủ chính xác. Thử lại hoặc nhập tên địa điểm.");
        return;
      }
      // Retain only named stops and approximate distances, never the device coordinates.
      nearby = [...roadStops.values()].map((p) => ({
        ...p,
        km: 111.2 * Math.hypot(p.lat - latitude, (p.lon - longitude) * Math.cos(latitude * Math.PI / 180)),
      })).filter((p) => p.km <= 10).sort((a, b) => a.km - b.km).slice(0, 5);
      expires = Date.now() + 300000;
      if (!nearby.length) {
        status("No listed stop within 10 km. Showing regular suggestions.", "Chưa có điểm trong bán kính 10 km. Đang hiển thị gợi ý thông thường.");
      } else {
        status("Nearby stops · straight-line estimates. Select a stop.", "Điểm gần bạn · khoảng cách đường chim bay. Hãy chọn một điểm.");
      }
      refresh();
    }, fail, { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 });
  } catch (error) {
    fail(error);
  }
}
