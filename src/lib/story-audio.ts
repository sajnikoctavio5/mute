import { getMasterVolume, knownGain, loadLoudness } from "@/lib/loudness-cache";
import { storyAudioUrl, type Story } from "@/lib/stories";

/*
  El audio de las historias: un solo <audio>, aparte del reproductor (una historia no cuenta como play ni toca la cola).
  playStory() se llama en el mismo toque que abre el visor: el iPhone no deja sonar nada después de una espera.
*/

const FADE = 0.35;

let el: HTMLAudioElement | null = null;
let loaded: Story | null = null;

export function storyAudio() {
  if (!el) {
    el = new Audio();
    el.preload = "auto";
  }
  return el;
}

/** Carga la historia (si no era la que ya estaba) y la hace sonar desde su segundo de inicio. */
export function playStory(story: Story) {
  const a = storyAudio();
  if (loaded?.id !== story.id) {
    loaded = story;
    a.src = storyAudioUrl(story);
    a.addEventListener("loadedmetadata", () => loaded?.id === story.id && story.start_s > 0 && (a.currentTime = story.start_s), {
      once: true,
    });
    if (story.track_id) void loadLoudness([story.track_id]);
  }
  return a.play();
}

/** Segundos que lleva sonando el fragmento. También acomoda el volumen: entrada y salida suaves. */
export function storyElapsed(story: Story) {
  const a = storyAudio();
  if (loaded?.id !== story.id) return 0;
  const t = Math.max(0, a.currentTime - story.start_s);
  const edge = Math.min(1, (t + 0.05) / FADE, Math.max(0, (story.duration_s - t) / FADE));
  a.volume = Math.min(1, Math.max(0, (story.track_id ? knownGain(story.track_id) : getMasterVolume()) * edge));
  return t;
}

export function restartStory(story: Story) {
  if (loaded?.id === story.id) storyAudio().currentTime = story.start_s;
}

export function stopStory() {
  loaded = null;
  if (!el) return;
  el.pause();
  el.removeAttribute("src");
  el.load();
}
