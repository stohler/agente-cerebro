const { GoogleGenerativeAI } = require("@google/generative-ai");
const logger = require("../logger");
const config = require("../config");

class GeminiService {
  constructor() {
    this.client = config.gemini.apiKey
      ? new GoogleGenerativeAI(config.gemini.apiKey)
      : null;
    this.model = this.client
      ? this.client.getGenerativeModel({ model: config.gemini.model })
      : null;
  }

  async transcribePcmChunk(pcmBuffer) {
    if (!this.model) {
      logger.warn(
        "GEMINI_API_KEY ausente; a transcrição ficará desativada."
      );
      return null;
    }

    const prompt = [
      "És um motor de transcrição em tempo real para reuniões.",
      "Recebes áudio em PCM RAW.",
      "Devolve exclusivamente JSON válido com as chaves: content, topic, isDecision.",
      "Se não houver fala, devolve content vazio.",
      `Idioma de saída preferencial: ${config.gemini.outputLanguage}.`,
      `Formato de áudio: pcm_s16le, ${config.media.channels} canal, ${config.media.sampleRateHz} Hz.`,
    ].join(" ");

    try {
      const result = await this.model.generateContent([
        {
          text: prompt,
        },
        {
          inlineData: {
            mimeType: "audio/pcm",
            data: pcmBuffer.toString("base64"),
          },
        },
      ]);

      const rawText = result?.response?.text?.()?.trim() || "";
      if (!rawText) {
        return null;
      }

      try {
        const parsed = JSON.parse(rawText);
        return {
          content: (parsed.content || "").trim(),
          topic: (parsed.topic || "general").trim(),
          isDecision: Boolean(parsed.isDecision),
        };
      } catch (_parseError) {
        return {
          content: rawText,
          topic: "general",
          isDecision: false,
        };
      }
    } catch (error) {
      logger.error({ error: error.message }, "Erro ao transcrever chunk com Gemini.");
      return null;
    }
  }
}

module.exports = GeminiService;
