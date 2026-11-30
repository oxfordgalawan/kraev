declare module "piper-tts-web" {
  export class RemoteVoiceProvider {
    constructor(options: { baseUrl: string; provider?: { fetch: (url: string) => Promise<unknown> } });
  }
  export class OnnxWebRuntime {
    constructor(options?: { basePath?: string; numThreads?: number });
  }
  export class PiperWebEngine {
    constructor(options: { voiceProvider: RemoteVoiceProvider; onnxRuntime: OnnxWebRuntime });
    generate(text: string, voice: string, speaker?: number): Promise<{ file: Blob }>;
  }
}