// La librería no trae tipos: esto alcanza para lo que usa MUTE (ver su README).
declare module "signalsmith-stretch" {
  type StretchNode = AudioWorkletNode & {
    schedule(options: Record<string, number | boolean>): void;
    start(when?: number): void;
    stop(when?: number): void;
    latency(): number;
  };
  export default function SignalsmithStretch(ctx: BaseAudioContext, options?: AudioWorkletNodeOptions): Promise<StretchNode>;
}
