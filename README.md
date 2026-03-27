# agente-cerebro

Boilerplate de bot nativo Microsoft Teams em Node.js com foco em:

- **Real-time Media Stream** (RAW PCM via UDP).
- **Transcrição com Gemini 2.5 Flash** com buffer em memória.
- **Persistência no Pinecone** com metadados de reunião.
- **Deploy Linux via Docker Compose** com FFmpeg.

## Estrutura do projeto

```text
src/
  index.js                        # API HTTP + orquestração dos serviços
  config.js                       # Configuração central via .env
  logger.js                       # Logger com monitorização de reunião/primeiros pacotes
  services/
    graph-media.service.js        # Integração Microsoft Graph para join de reunião
    media-stream.service.js       # Escuta UDP em range de portas para áudio PCM
    audio-buffer.service.js       # Buffer em memória por reunião/orador
    gemini.service.js             # Transcrição de chunks PCM com Gemini
    pinecone.service.js           # Embeddings + upsert no Pinecone
Dockerfile                        # Multi-stage + instalação de FFmpeg
docker-compose.yml                # Deploy com host networking
.env.example                      # Variáveis de ambiente
```

## Metadados enviados para o Pinecone

Cada chunk transcrito faz upsert com:

- `meetingId`
- `timestamp`
- `speakerName`
- `content`
- `topic`
- `isDecision`

## Execução local

1. Copiar variáveis de ambiente:

```bash
cp .env.example .env
```

2. Instalar dependências:

```bash
npm install
```

3. Iniciar em desenvolvimento:

```bash
npm run dev
```

4. Testar saúde:

```bash
curl http://localhost:443/health
```

## Endpoints principais

- `GET /health` - saúde do serviço.
- `POST /api/calls/join` - solicita entrada em reunião via Microsoft Graph.
- `POST /api/calls/notifications` - callback de notificações de estado da chamada.

## Docker Compose (produção)

```bash
docker compose up --build -d
```

Configuração recomendada para Teams media:

- `network_mode: "host"` para evitar problemas de NAT com UDP em tempo real.
- Volume `./logs:/app/logs` para persistência de logs.
- `.env` montado read-only em `/app/.env`.

Se `network_mode: "host"` não for viável, comente essa linha e use mapeamento explícito:

- TCP `443:443`
- UDP `50000-50050:50000-50050`
