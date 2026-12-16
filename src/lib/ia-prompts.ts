/** Qué le puede pedir la persona a la ayuda para escribir letras. */
export const LYRIC_MODES = {
  seguir: { label: "Seguir la letra", hint: "Escribe las próximas 4 barras" },
  rimas: { label: "Rimas", hint: "Palabras que rimen con la última línea" },
  ideas: { label: "Ideas", hint: "De qué puede hablar el tema" },
  pulir: { label: "Pulir", hint: "Revisa métrica y flow" },
} as const;

export type LyricMode = keyof typeof LYRIC_MODES;

export const LYRIC_LIMITS = { letra: 4000, pedido: 300 };
