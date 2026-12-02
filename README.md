# LoRa Telemetry API & Dashboard Analítico IoT

[![Licença: MIT](https://img.shields.io/badge/Licen%C3%A7a-MIT-blue.svg)](./LICENSE)
[![Java: 25](https://img.shields.io/badge/Java-25-red.svg)](https://adoptium.net/)
[![Spring Boot: 4.2](https://img.shields.io/badge/Spring%20Boot-4.2.0--M2-brightgreen.svg)](https://spring.io/projects/spring-boot)
[![MongoDB: 7.0](https://img.shields.io/badge/MongoDB-7.0-47A248.svg)](https://www.mongodb.com/)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED.svg)](./Dockerfile)

> **Trabalho de Desenvolvimento de Ciência e Tecnologia II — IFRS**  
> **Autor:** João Pedro Almeida da Silveira  
> **Licença:** *Open Source* sob [Licença MIT](./LICENSE)

Serviço backend desenvolvido em **Spring Boot** com **Java 25**, persistência em **MongoDB** e **Dashboard Analítico e Científico Embarcado** com diagnósticos automáticos em tempo real (via **Server-Sent Events**) para o ecossistema IoT LoRa.

Esta API recebe, valida e armazena os pacotes enviados pelo Gateway ESP32 do repositório irmão **`lora-telemetry`**, disponibilizando visualização em tempo real, estatísticas agregadas e exportação em CSV.

---

## 🧭 Arquitetura da Solução

```mermaid
flowchart LR
    GW["Gateway ESP32 LoRa<br/>(lora-telemetry)"]
    FILTER["ApiKeyAuthenticationFilter<br/>(Validação X-API-Key)"]
    CTRL["TelemetryController<br/>(/api/v1/telemetry)"]
    SVC["TelemetryService<br/>(Agregações + Cache TTL)"]
    SSE["SseStreamService<br/>(Broadcast + Heartbeat)"]
    DB[("MongoDB 7.0<br/>telemetry_records")]
    UI["Dashboard SPA Embarcado<br/>(Tailwind + ApexCharts)"]

    GW -- "POST JSON + X-API-Key" --> FILTER --> CTRL --> SVC
    SVC --> DB
    SVC --> SSE
    SSE -- "GET /stream (SSE)" --> UI
    UI -- "GET /latest, /history, /stats, /export/csv" --> CTRL
```

---

## 🛠️ Stack Tecnológica

* **Linguagem & Plataforma:** Java 25 (Eclipse Temurin JDK/JRE)
* **Framework:** Spring Boot 4.2.0-M2 (Spring Web MVC, Spring Data MongoDB, Jakarta Validation, Spring Actuator)
* **Build Tool:** Gradle com Wrapper (`./gradlew`)
* **Banco de Dados:** MongoDB 7.0 (índices compostos em `deviceId` e `receivedAt`)
* **Gerenciador de Dados (opcional):** Mongo Express (`--profile debug`)
* **Frontend SPA Embarcado:** `src/main/resources/static/` com **Tailwind CSS**, **ApexCharts** (modo claro/escuro) e **FontAwesome**
* **Streaming em Tempo Real:** Server-Sent Events (SSE) via `/api/v1/telemetry/stream`
* **Containerização:** `Dockerfile` multi-stage enxuto (usuário não-root) e `docker-compose.yml` pronto para desenvolvimento local ou produção (**Coolify**)

---

## 📁 Estrutura do Repositório

```text
lora-telemetry-api/
├── src/main/java/br/dev/jsilveira/lora_telemetry_api/
│   ├── LoraTelemetryApiApplication.java   # Ponto de entrada Spring Boot (@EnableScheduling)
│   ├── config/WebConfig.java              # Configuração de CORS e recursos estáticos
│   ├── filter/ApiKeyAuthenticationFilter.java # Autenticação via cabeçalho X-API-Key no POST
│   ├── controller/
│   │   ├── TelemetryController.java       # Endpoints REST, SSE e exportação CSV
│   │   └── GlobalExceptionHandler.java    # Tratamento padronizado de erros JSON
│   ├── service/
│   │   ├── TelemetryService.java          # Ingestão, consultas, agregações cacheadas e CSV
│   │   └── SseStreamService.java          # Gerenciamento de conexões SSE e heartbeat
│   ├── repository/TelemetryRepository.java # Consultas Spring Data MongoDB
│   ├── document/                          # Modelos @Document persistidos no MongoDB
│   └── dto/                               # DTOs de entrada, resposta, KPIs e dispositivos
├── src/main/resources/
│   ├── application.yaml                   # Configuração Spring Boot e variáveis de ambiente
│   └── static/                            # Dashboard Web SPA (index.html, css/, js/, img/)
├── src/test/java/                         # Testes unitários e de camada Web MVC
├── Dockerfile                             # Build multi-stage (JDK 25 -> JRE 25)
├── docker-compose.yml                     # Stack completa (API + MongoDB + Mongo Express)
├── .env.example                           # Modelo de variáveis de ambiente
├── LICENSE                                # Licença Open Source (MIT)
└── README.md                              # Documentação principal
```

---

## 🧠 Análises Automáticas & Diagnósticos Inteligentes em Tempo Real

Além dos gráficos de séries temporais e cards de KPI, o dashboard realiza cálculos analíticos no navegador a cada novo pacote recebido:

1. **🌡️ Ponto de Orvalho & Risco de Condensação (Magnus-Tetens):**
   * Cálculo da temperatura do ponto de orvalho ($T_d$) e da margem térmica ($\Delta = T - T_d$).
   * Alerta preventivo quando há risco de condensação de umidade sobre a eletrônica do nó sensor.
   * Estimativa de sensação térmica (*Heat Index*).

2. **📡 Diagnóstico de Qualidade do Link LoRa (RF Link Quality):**
   * Avaliação da margem de desvanecimento (*Fade Margin*) e da relação sinal-ruído (`SNR`).
   * Estimativa qualitativa de perda de pacotes e monitoramento do desvio de oscilador (`freqError` em Hz).

3. **⚙️ Cinemática & Detecção de Vibração/Impacto (MPU-9250):**
   * Cálculo do módulo do vetor aceleração $|A| = \sqrt{A_x^2 + A_y^2 + A_z^2}$.
   * Classificação entre repouso mecânico ($|A| \approx 1{,}00g$), vibração estrutural ativa e impacto/choque, além do ângulo de inclinação (*tilt*).

4. **🔋 Gestão Energética & Perfil Acústico:**
   * Cálculo de potência instantânea ($P = V \times I$ em mW) e estimativa do Estado de Carga (SoC) com alerta de tensão baixa ($< 3{,}25\text{ V}$).
   * Classificação do nível sonoro ambiente a partir do pico PCM do microfone INMP441.

---

## ⚙️ Variáveis de Ambiente

Crie um arquivo `.env` a partir de [`.env.example`](./.env.example) (nunca versione o `.env` real):

| Variável | Descrição | Valor Padrão |
| :--- | :--- | :--- |
| `SERVER_PORT` | Porta HTTP da aplicação | `8080` |
| `TELEMETRY_API_KEY` | Chave secreta exigida no cabeçalho `X-API-Key` para `POST /api/v1/telemetry` | `YOUR_FIXED_API_KEY_SECRET_TOKEN` |
| `SPRING_MONGODB_URI` | URI de conexão do MongoDB | `mongodb://mongodb:27017/lora_telemetry?...` |
| `SPRING_DATA_MONGODB_URI` | Alias compatível de URI do MongoDB | `mongodb://mongodb:27017/lora_telemetry?...` |
| `ME_USERNAME` / `ME_PASSWORD` | Credenciais do Mongo Express (perfil `debug`) | `admin` / `change_me` |

---

## 🚀 Execução Local (Desenvolvimento)

### 1. Subir o MongoDB via Docker Compose

```bash
# Apenas MongoDB
docker compose up -d mongodb

# Ou MongoDB + Mongo Express (interface web na porta 8081)
docker compose --profile debug up -d mongodb mongo-express
```

* **MongoDB:** `localhost:27017`
* **Mongo Express (perfil `debug`):** [http://localhost:8081](http://localhost:8081)

### 2. Executar a Aplicação Spring Boot

Com **Java 25** configurado localmente, aponte a URI para `localhost` e inicie a API:

```bash
export SPRING_MONGODB_URI="mongodb://localhost:27017/lora_telemetry"
export SPRING_DATA_MONGODB_URI="mongodb://localhost:27017/lora_telemetry"
export TELEMETRY_API_KEY="YOUR_FIXED_API_KEY_SECRET_TOKEN"

./gradlew bootRun
```

### 3. Acessar o Dashboard
Abra no navegador: **[http://localhost:8080/](http://localhost:8080/)**

---

## 🚢 Deploy em Produção (Docker & Coolify)

A aplicação está pronta para deploy conteinerizado no **[Coolify](https://coolify.io)** ou em qualquer host Docker.

### Opção 1: Build via Dockerfile (Recomendado)
1. Crie uma nova **Application** apontando para este repositório e selecione o Build Pack **Dockerfile**.
2. Configure as variáveis de ambiente (`SERVER_PORT`, `SPRING_MONGODB_URI`, `SPRING_DATA_MONGODB_URI`, `TELEMETRY_API_KEY`).
3. Defina o Health Check em `/actuator/health` e execute o **Deploy**.

### Opção 2: Stack Completa via Docker Compose
1. Copie `.env.example` para `.env` e defina um `TELEMETRY_API_KEY` forte.
2. Execute `docker compose up -d` (para construir a imagem localmente a partir do código-fonte, você pode substituir `image:` por `build: .` no `docker-compose.yml`).

---

## 📡 Endpoints da API REST

### Ingestão de Telemetria (Autenticada)
* **Rota:** `POST /api/v1/telemetry`
* **Autenticação:** cabeçalho `X-API-Key: <TELEMETRY_API_KEY>`

```bash
curl -X POST http://localhost:8080/api/v1/telemetry \
  -H "Content-Type: application/json" \
  -H "X-API-Key: YOUR_FIXED_API_KEY_SECRET_TOKEN" \
  -d '{
    "gatewayMac": "24:6F:28:1A:2B:3C",
    "deviceId": "0x00010001",
    "packetId": 42,
    "environment": { "temperature": 25.30, "humidity": 61.20, "pressure": 1012.80 },
    "motion": { "accelX": 0.012, "accelY": -0.005, "accelZ": 0.985 },
    "audio": { "peakAmplitude": 1420 },
    "power": { "batteryVoltage": 3.30, "current_mA": 45.00 },
    "lora": { "rssi": -82.50, "snr": 9.20, "freqError": 115.00 }
  }'
```

**Resposta (`201 Created`):**
```json
{
  "status": "success",
  "id": "67001a4e528b1a3d1c9e8123",
  "receivedAt": "2026-10-03T15:15:00.000Z"
}
```

### Endpoints Públicos de Consulta

| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `GET` | `/api/v1/telemetry/latest?deviceId=...` | Retorna o último registro capturado (global ou por dispositivo). |
| `GET` | `/api/v1/telemetry/history?deviceId=...&limit=100&from=...&to=...` | Retorna o histórico ordenado decrescente por data (máx. 2.000 registros). |
| `GET` | `/api/v1/telemetry/stats?deviceId=...` | Estatísticas agregadas (atual, média, mín, máx, contagem e saúde do link RF). |
| `GET` | `/api/v1/telemetry/devices` | Lista dispositivos descobertos, MAC do gateway e última atividade. |
| `GET` | `/api/v1/telemetry/stream` | Streaming em tempo real via Server-Sent Events (SSE). |
| `GET` | `/api/v1/telemetry/export/csv?deviceId=...&from=...&to=...&limit=10000` | Download de arquivo CSV (UTF-8, RFC-4180) para planilhas e BI. |
| `GET` | `/actuator/health` | Endpoint de verificação de saúde do serviço. |

---

## 🧪 Testes Automatizados

Execute a suíte de testes unitários e de integração MVC (não requer MongoDB ativo):

```bash
./gradlew test
```

---

## 📄 Licença Open Source e Autoria

Este projeto é distribuído como software livre sob a **Licença MIT**. Você pode usar, estudar, modificar e redistribuir o código livremente, mantendo o aviso de copyright e licença. Consulte o arquivo [`LICENSE`](./LICENSE) para os termos completos.

Projeto acadêmico desenvolvido por **João Pedro Almeida da Silveira** para a disciplina de **Desenvolvimento de Ciência e Tecnologia II** — **Instituto Federal do Rio Grande do Sul (IFRS)**.
