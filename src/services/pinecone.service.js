const { Pinecone } = require("@pinecone-database/pinecone");
const { randomUUID } = require("crypto");
const logger = require("../logger");
const config = require("../config");
const GeminiService = require("./gemini.service");

class PineconeService {
  constructor() {
    this.client = config.pinecone.apiKey
      ? new Pinecone({ apiKey: config.pinecone.apiKey })
      : null;
    this.index = this.client && config.pinecone.indexName
      ? this.client.index(config.pinecone.indexName)
      : null;
    this.embedder = new GeminiService();
  }

  async init() {
    if (!this.index) {
      logger.warn(
        "Pinecone não configurado (PINECONE_API_KEY/PINECONE_INDEX_NAME). Upserts serão ignorados.",
      );
    }
  }

  async createEmbedding(content) {
    if (!content || !this.embedder.client) {
      return [];
    }

    try {
      const model = this.embedder.client.getGenerativeModel({
        model: config.gemini.embeddingModel,
      });
      const embeddingResponse = await model.embedContent(content);
      const values = embeddingResponse?.embedding?.values || [];
      return Array.isArray(values) ? values : [];
    } catch (error) {
      logger.error({ error: error.message }, "Falha ao gerar embedding.");
      return [];
    }
  }

  async upsertTranscription({
    meetingId,
    timestamp,
    speakerName,
    content,
    topic,
    isDecision,
  }) {
    if (!this.index) {
      return;
    }

    const values = await this.createEmbedding(content);
    if (!values.length) {
      logger.warn(
        { meetingId, speakerName },
        "Embedding vazio; upsert no Pinecone ignorado.",
      );
      return;
    }

    await this.index.upsert({
      namespace: config.pinecone.namespace,
      records: [
        {
          id: randomUUID(),
          values,
          metadata: {
            meetingId,
            timestamp,
            speakerName,
            content,
            topic,
            isDecision: Boolean(isDecision),
          },
        },
      ],
    });

    logger.info(
      {
        event: "pinecone.upsert",
        meetingId,
        speakerName,
        topic,
        isDecision: Boolean(isDecision),
      },
      "Upsert de transcrição efetuado no Pinecone",
    );
  }
}

module.exports = PineconeService;
