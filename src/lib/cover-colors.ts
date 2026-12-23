/** Colores de fondo y de ícono sugeridos (paleta de MUTE + algunos del under). */
export const COVER_COLORS = [
  { id: "carbon", hex: "#121212", label: "Carbón" },
  { id: "grafito", hex: "#1C1C1E", label: "Grafito" },
  { id: "naranja", hex: "#FF4D2D", label: "Naranja" },
  { id: "hueso", hex: "#F5F5F7", label: "Hueso" },
  { id: "papel", hex: "#E9E4D8", label: "Papel" },
  { id: "senal", hex: "#3DDC84", label: "Verde señal" },
  { id: "amarillo", hex: "#FFD60A", label: "Amarillo" },
  { id: "rojo", hex: "#D7263D", label: "Rojo" },
  { id: "bordo", hex: "#5A1420", label: "Bordó" },
  { id: "azul", hex: "#2D6BFF", label: "Azul" },
  { id: "marino", hex: "#14213D", label: "Azul noche" },
  { id: "oliva", hex: "#4B5320", label: "Oliva" },
  { id: "rosa", hex: "#FF8FAB", label: "Rosa" },
  { id: "cemento", hex: "#8A8A85", label: "Cemento" },
];

/** Color de ícono que se lee bien sobre un fondo (claro sobre oscuro y al revés). */
export function contrastOn(hex: string) {
  return luminance(hex) > 0.6 ? "#121212" : "#F5F5F7";
}

export function luminance(hex: string) {
  const n = parseInt(hex.replace("#", ""), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** Distancia simple entre dos colores (0 a ~1.7). */
export function colorDistance(a: string, b: string) {
  const pa = parseInt(a.replace("#", ""), 16);
  const pb = parseInt(b.replace("#", ""), 16);
  const d = [16, 8, 0].map((s) => (((pa >> s) & 255) - ((pb >> s) & 255)) / 255);
  return Math.hypot(...d);
}
