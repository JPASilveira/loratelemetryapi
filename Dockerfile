# syntax=docker/dockerfile:1

# -------------------------------------------------------------
# Stage 1: Build stage with Eclipse Temurin JDK 25
# -------------------------------------------------------------
FROM eclipse-temurin:25-jdk AS builder
WORKDIR /workspace

# Copy build files and Gradle wrapper
COPY gradle/ gradle/
COPY gradlew settings.gradle.kts build.gradle.kts ./

# Download dependencies (cached layer)
RUN ./gradlew dependencies --no-daemon || true

# Copy application source code
COPY src/ src/

# Build production executable bootJar
RUN ./gradlew bootJar --no-daemon -x test

# -------------------------------------------------------------
# Stage 2: Minimal Runtime stage with Eclipse Temurin JRE 25
# -------------------------------------------------------------
FROM eclipse-temurin:25-jre AS runner
WORKDIR /app

# Install curl for HEALTHCHECK, cleanup apt cache, and create non-root user
RUN apt-get update && \
    apt-get install -y --no-install-recommends curl && \
    rm -rf /var/lib/apt/lists/* && \
    useradd -m -u 1001 -s /bin/bash appuser && \
    mkdir -p /app && \
    chown -R appuser:appuser /app

USER appuser

# Copy jar from builder
COPY --from=builder --chown=appuser:appuser /workspace/build/libs/lora-telemetry-api-0.0.1-SNAPSHOT.jar app.jar

# Configuration environment variables (can be overridden by Coolify)
ENV SERVER_PORT=8080
ENV SPRING_MONGODB_URI=mongodb://mongodb:27017/lora_telemetry?maxPoolSize=10&minPoolSize=1&maxIdleTimeMS=60000
ENV SPRING_DATA_MONGODB_URI=mongodb://mongodb:27017/lora_telemetry?maxPoolSize=10&minPoolSize=1&maxIdleTimeMS=60000
ENV TELEMETRY_API_KEY=YOUR_FIXED_API_KEY_SECRET_TOKEN

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=10s --start-period=120s --retries=5 \
  CMD curl -f http://localhost:${SERVER_PORT:-8080}/actuator/health || exit 1

ENV JAVA_OPTS="-XX:+UseSerialGC -Xms32m -Xmx144m -XX:MaxMetaspaceSize=96m -XX:ReservedCodeCacheSize=32m -XX:+ClassUnloading -XX:MinHeapFreeRatio=10 -XX:MaxHeapFreeRatio=20 -Xss256k -Djava.security.egd=file:/dev/./urandom"

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
