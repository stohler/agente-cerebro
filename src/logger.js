const fs = require("fs");
const path = require("path");
const pino = require("pino");
const config = require("./config");

const logDir = path.resolve(config.logs.dir);
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

const transport = pino.transport({
  targets: [
    {
      target: "pino/file",
      options: { destination: path.join(logDir, "app.log"), mkdir: true },
      level: config.logs.level,
    },
    {
      target: "pino-pretty",
      options: { colorize: true, translateTime: "SYS:standard" },
      level: config.logs.level,
    },
  ],
});

const logger = pino(
  {
    level: config.logs.level,
    base: { service: "teams-gemini-pinecone-bot" },
  },
  transport,
);

logger.meetingJoined = ({ meetingId, callId, correlationId }) => {
  logger.info(
    {
      event: "meeting.joined",
      meetingId,
      callId,
      correlationId,
    },
    "Bot entrou na reunião",
  );
};

logger.firstAudioPacket = ({ meetingId, speakerName, sourceIp, sourcePort, size }) => {
  logger.info(
    {
      event: "media.first_packet",
      meetingId,
      speakerName,
      sourceIp,
      sourcePort,
      size,
    },
    "Primeiros pacotes de áudio recebidos",
  );
};

module.exports = logger;
