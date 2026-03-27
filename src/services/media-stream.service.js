const dgram = require("node:dgram");
const logger = require("../logger");

class MediaStreamService {
  constructor({ host, portStart, portEnd, packetLogLimit, onAudioPacket }) {
    this.host = host;
    this.portStart = portStart;
    this.portEnd = portEnd;
    this.packetLogLimit = packetLogLimit;
    this.onAudioPacket = onAudioPacket;
    this.sockets = [];
    this.packetStatsByPort = new Map();
  }

  async start() {
    for (let port = this.portStart; port <= this.portEnd; port += 1) {
      const socket = dgram.createSocket("udp4");

      socket.on("error", (error) => {
        logger.error(
          { event: "media.socket.error", port, error: error.message },
          "Erro no socket UDP",
        );
      });

      socket.on("message", async (message, remote) => {
        const current = this.packetStatsByPort.get(port) || 0;
        const next = current + 1;
        this.packetStatsByPort.set(port, next);

        if (next <= this.packetLogLimit) {
          logger.firstAudioPacket({
            meetingId: `meeting-port-${port}`,
            speakerName: `speaker-port-${port}`,
            sourceIp: remote.address,
            sourcePort: remote.port,
            size: message.length,
          });
        }

        try {
          await this.onAudioPacket({ port, message, remote });
        } catch (error) {
          logger.error(
            {
              event: "media.packet.handler.error",
              port,
              error: error.message,
            },
            "Erro ao processar pacote de áudio UDP",
          );
        }
      });

      await new Promise((resolve, reject) => {
        socket.once("error", reject);
        socket.bind(port, this.host, () => {
          socket.removeListener("error", reject);
          logger.info(
            { event: "media.socket.listening", host: this.host, port },
            "Socket UDP de media ativo",
          );
          resolve();
        });
      });

      this.sockets.push(socket);
    }

    logger.info(
      {
        event: "media.udp.started",
        host: this.host,
        portRange: `${this.portStart}-${this.portEnd}`,
        protocol: "UDP",
        codec: "RAW PCM",
      },
      "Serviço de media UDP iniciado",
    );
  }

  async stop() {
    await Promise.all(
      this.sockets.map(
        (socket) =>
          new Promise((resolve) => {
            socket.close(() => resolve());
          }),
      ),
    );
    this.sockets = [];

    logger.info(
      { event: "media.udp.stopped" },
      "Serviço de media UDP encerrado",
    );
  }
}

module.exports = MediaStreamService;
