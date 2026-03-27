const { Client } = require("@microsoft/microsoft-graph-client");
const { ClientSecretCredential } = require("@azure/identity");
const logger = require("../logger");

class GraphMediaService {
  constructor({ tenantId, clientId, clientSecret, callbackBaseUrl }) {
    this.tenantId = tenantId;
    this.clientId = clientId;
    this.clientSecret = clientSecret;
    this.callbackBaseUrl = callbackBaseUrl;

    this.client = null;
    if (tenantId && clientId && clientSecret) {
      const credential = new ClientSecretCredential(tenantId, clientId, clientSecret);
      this.client = Client.initWithMiddleware({
        authProvider: {
          getAccessToken: async () => {
            const token = await credential.getToken("https://graph.microsoft.com/.default");
            return token.token;
          },
        },
      });
    } else {
      logger.warn(
        "Credenciais do Graph incompletas; join de reunião ficará em modo simulado.",
      );
    }
  }

  async joinMeeting({ meetingId, chatInfo, meetingInfo, organizer }) {
    if (!this.client) {
      return {
        id: `simulated-call-${meetingId}`,
        state: "establishing",
        tenantId: "simulated",
      };
    }

    const payload = {
      callbackUri: `${this.callbackBaseUrl}/api/calls/notifications`,
      requestedModalities: ["audio"],
      mediaConfig: {
        "@odata.type": "#microsoft.graph.serviceHostedMediaConfig",
      },
      chatInfo,
      meetingInfo,
      tenantId: this.tenantId,
      subject: `Bot transcription session ${meetingId}`,
    };

    if (organizer) {
      payload.organizerMeetingInfo = organizer;
    }

    const call = await this.client.api("/communications/calls").post(payload);
    logger.info(
      {
        event: "graph.join.requested",
        meetingId,
        callId: call?.id,
      },
      "Pedido de entrada na reunião enviado ao Microsoft Graph",
    );

    return call;
  }
}

module.exports = GraphMediaService;
