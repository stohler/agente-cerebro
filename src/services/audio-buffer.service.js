const logger = require("../logger");

class AudioBufferService {
  constructor({ flushIntervalMs, minChunkSizeBytes, onFlush }) {
    this.flushIntervalMs = flushIntervalMs;
    this.minChunkSizeBytes = minChunkSizeBytes;
    this.onFlush = onFlush;
    this.bufferByStream = new Map();
    this.timer = null;
  }

  start() {
    if (this.timer) {
      return;
    }
    this.timer = setInterval(() => this.flushExpired(), this.flushIntervalMs);
  }

  async stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    await this.flushAll("shutdown");
  }

  pushAudio({ meetingId, speakerName, packet }) {
    const key = `${meetingId}:${speakerName || "unknown-speaker"}`;
    const now = Date.now();
    const existing = this.bufferByStream.get(key);

    if (!existing) {
      this.bufferByStream.set(key, {
        meetingId,
        speakerName: speakerName || "unknown-speaker",
        startedAt: now,
        endedAt: now,
        packetCount: 1,
        totalBytes: packet.length,
        chunks: [packet],
      });
      return;
    }

    existing.endedAt = now;
    existing.packetCount += 1;
    existing.totalBytes += packet.length;
    existing.chunks.push(packet);

    if (existing.totalBytes >= this.minChunkSizeBytes) {
      this.flushKey(key, "size-threshold");
    }
  }

  flushExpired() {
    const now = Date.now();
    for (const [key, state] of this.bufferByStream.entries()) {
      if (now - state.endedAt >= this.flushIntervalMs) {
        this.flushKey(key, "interval");
      }
    }
  }

  async flushAll(reason = "manual") {
    const keys = Array.from(this.bufferByStream.keys());
    for (const key of keys) {
      await this.flushKey(key, reason);
    }
  }

  async flushKey(key, reason) {
    const state = this.bufferByStream.get(key);
    if (!state || !state.totalBytes) {
      return;
    }
    this.bufferByStream.delete(key);

    const pcmChunk = Buffer.concat(state.chunks);
    logger.info(
      {
        event: "audio.buffer.flush",
        meetingId: state.meetingId,
        speakerName: state.speakerName,
        packetCount: state.packetCount,
        bytes: pcmChunk.length,
        reason,
      },
      "Buffer de áudio enviado para transcrição",
    );

    try {
      await this.onFlush({
        meetingId: state.meetingId,
        speakerName: state.speakerName,
        pcmChunk,
        startedAt: state.startedAt,
        endedAt: state.endedAt,
      });
    } catch (error) {
      logger.error(
        {
          event: "audio.buffer.flush.error",
          meetingId: state.meetingId,
          speakerName: state.speakerName,
          error: error.message,
        },
        "Falha ao processar flush do buffer",
      );
    }
  }
}

module.exports = AudioBufferService;
