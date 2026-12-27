import defaultLogo from "@/assets/logo-jfg.jpg";
import { getLogo } from "@/features/settings/api/settings";

export interface HeaderLogo {
  data: string;
  width: number;
  height: number;
  background: "#000000" | "#ffffff";
}

/** Elige la franja donde el logo se lee mejor: negra o blanca. */
function pickBackground(pixels: Uint8ClampedArray): HeaderLogo["background"] {
  const luminance = (i: number) =>
    0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
  // Con fondo propio, la franja sigue ese fondo.
  if (pixels[3] > 200) return luminance(0) < 128 ? "#000000" : "#ffffff";
  let sum = 0;
  let count = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] > 128) {
      sum += luminance(i);
      count += 1;
    }
  }
  return count && sum / count > 140 ? "#000000" : "#ffffff";
}

export async function loadHeaderLogo(): Promise<HeaderLogo> {
  const custom = await getLogo();
  const url = custom ? URL.createObjectURL(custom) : defaultLogo;
  try {
    const image = new Image();
    image.src = url;
    await image.decode();

    const scale = Math.min(1, 1000 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("El navegador no permite preparar el logo.");

    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const background = pickBackground(
      context.getImageData(0, 0, canvas.width, canvas.height).data,
    );
    context.globalCompositeOperation = "destination-over";
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
    return {
      data: canvas.toDataURL("image/jpeg", 0.92),
      width: canvas.width,
      height: canvas.height,
      background,
    };
  } finally {
    if (custom) URL.revokeObjectURL(url);
  }
}
