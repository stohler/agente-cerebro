const express = require("express");
const { randomUUID } = require("crypto");
const config = require("./config");
const logger = require("./logger");
const GeminiService = require("./services/gemini.service");
const PineconeService = require("./services/pinecone.service");
const AudioBufferService = require("./services/audio-buffer.service");
const MediaStreamService = require("./services/media-stream.service");
const GraphMediaService = require("./services/graph-media.service");

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  const geminiService = new GeminiService();
  const pineconeService = new PineconeService();
  await pineconeService.init();

  const audioBufferService = new AudioBufferService({
    flushIntervalMs: config.media.flushIntervalMs,
    minChunkSizeBytes: config.media.minChunkSizeBytes,
    onFlush: async ({ meetingId, speakerName, pcmChunk, startedAt, endedAt }) => {
      try {
        const transcription = await geminiService.transcribePcmChunk(pcmChunk);
        if (!transcription || !transcription.content) {
          return;
        }

        await pineconeService.upsertTranscription({
          meetingId,
          timestamp: new Date(endedAt).toISOString(),
          speakerName,
          content: transcription.content,
          topic: transcription.topic || "general",
          isDecision: Boolean(transcription.isDecision),
        });

        logger.info({
          event: "transcription.stored",
          meetingId,
          speakerName,
          startedAt: new Date(startedAt).toISOString(),
          endedAt: new Date(endedAt).toISOString(),
          contentLength: transcription.content.length,
        }, "Transcrição guardada no Pinecone");
      } catch (error) {
        logger.error({
          event: "transcription.error",
          meetingId,
          speakerName,
          error: error.message,
        }, "Falha na transcrição/armazenamento");
      }
    },
  });
  audioBufferService.start();

  const mediaStreamService = new MediaStreamService({
    host: config.media.host,
    portStart: config.media.portStart,
    portEnd: config.media.portEnd,
    packetLogLimit: config.media.packetLogLimit,
    onAudioPacket: ({ port, message }) => {
      const meetingId = `meeting-port-${port}`;
      const speakerName = `speaker-port-${port}`;
      audioBufferService.pushAudio({ meetingId, speakerName, packet: message });
    },
  });

  const graphMediaService = new GraphMediaService({
    tenantId: config.ms.tenantId,
    clientId: config.ms.clientId,
    clientSecret: config.ms.clientSecret,
    callbackBaseUrl: config.server.publicBaseUrl,
  });

  app.get("/health", (_req, res) => {
    res.status(200).json({
      status: "ok",
      service: "teams-gemini-pinecone-bot",
      mediaPorts: [config.media.portStart, config.media.portEnd],
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/calls/join", async (req, res) => {
    const { meetingId = randomUUID(), chatInfo, meetingInfo, organizer } = req.body || {};

    try {
      const graphResult = await graphMediaService.joinMeeting({
        meetingId,
        chatInfo,
        meetingInfo,
        organizer,
      });

      logger.meetingJoined({
        meetingId,
        callId: graphResult?.id,
        correlationId: graphResult?.tenantId || "n/a",
      });

      res.status(202).json({
        status: "joining",
        meetingId,
        graphCallId: graphResult?.id || null,
      });
    } catch (error) {
      logger.error({
        event: "meeting.join.error",
        meetingId,
        error: error.message,
      }, "Falha ao solicitar entrada na reunião");

      res.status(500).json({
        error: "failed_to_join_meeting",
        details: error.message,
      });
    }
  });

  app.post("/api/calls/notifications", (req, res) => {
    const notifications = req.body?.value || [];
    notifications.forEach((notification) => {
      const callId = notification?.resourceData?.id;
      const state = notification?.resourceData?.state;
      if (state) {
        logger.info(
          {
            event: "graph.call.notification",
            callId,
            state,
            resource: notification.resource,
          },
          "Notificação de estado de chamada recebida",
        );
      }
    });
    res.status(202).send();
  });

  const server = app.listen(config.server.port, config.server.host, async () => {
    await mediaStreamService.start();
    logger.info(
      {
        event: "server.started",
        port: config.server.port,
        mediaPortRange: `${config.media.portStart}-${config.media.portEnd}`,
      },
      "Bot pronto para sinalização Graph e media UDP",
    );
  });

  const shutdown = async () => {
    logger.info({ event: "server.shutdown" }, "A encerrar serviços");
    await mediaStreamService.stop();
    await audioBufferService.stop();
    server.close(() => {
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((error) => {
  logger.fatal({ error: error.message }, "Erro fatal ao iniciar aplicação");
  process.exit(1);
});
