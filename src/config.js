const path = require("path");
const dotenv = require("dotenv");

dotenv.config();

function asInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function asBool(value, fallback) {
  if (typeof value === "undefined") {
    return fallback;
  }
  return String(value).toLowerCase() === "true";
}

const config = {
  env: process.env.NODE_ENV || "development",
  server: {
    host: process.env.HTTP_HOST || "0.0.0.0",
    port: asInt(process.env.PORT, 443),
    publicBaseUrl: process.env.PUBLIC_BASE_URL || "https://localhost",
  },
  logs: {
    dir: process.env.LOG_DIR || path.join(process.cwd(), "logs"),
    level: process.env.LOG_LEVEL || "info",
  },
  ms: {
    tenantId: process.env.GRAPH_TENANT_ID || "",
    clientId: process.env.GRAPH_CLIENT_ID || "",
    clientSecret: process.env.GRAPH_CLIENT_SECRET || "",
    botObjectId: process.env.BOT_OBJECT_ID || "",
  },
  media: {
    host: process.env.MEDIA_BIND_HOST || "0.0.0.0",
    portStart: asInt(process.env.MEDIA_UDP_PORT_START, 50000),
    portEnd: asInt(process.env.MEDIA_UDP_PORT_END, 50050),
    sampleRateHz: asInt(process.env.MEDIA_SAMPLE_RATE_HZ, 16000),
    channels: asInt(process.env.MEDIA_CHANNELS, 1),
    bytesPerSample: asInt(process.env.MEDIA_BYTES_PER_SAMPLE, 2),
    flushIntervalMs: asInt(process.env.AUDIO_FLUSH_INTERVAL_MS, 1200),
    minChunkSizeBytes: asInt(process.env.AUDIO_MIN_CHUNK_BYTES, 6400),
    packetLogLimit: asInt(process.env.MEDIA_FIRST_PACKET_LOG_LIMIT, 5),
    hasRtpHeader: asBool(process.env.TEAMS_MEDIA_HAS_RTP_HEADER, false),
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || "",
    model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
    embeddingModel: process.env.GEMINI_EMBEDDING_MODEL || "text-embedding-004",
    outputLanguage: process.env.GEMINI_OUTPUT_LANGUAGE || "pt-PT",
  },
  pinecone: {
    apiKey: process.env.PINECONE_API_KEY || "",
    indexName: process.env.PINECONE_INDEX_NAME || "",
    namespace: process.env.PINECONE_NAMESPACE || "teams-transcripts",
    vectorDimension: asInt(process.env.PINECONE_VECTOR_DIMENSION, 768),
  },
};

module.exports = config;
