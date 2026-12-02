package br.dev.jsilveira.lora_telemetry_api.service;

import br.dev.jsilveira.lora_telemetry_api.document.TelemetryRecord;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Manages active Server-Sent Events (SSE) client connections and broadcasts newly ingested
 * telemetry records in real time to connected dashboard sessions.
 */
@Slf4j
@Service
public class SseStreamService {

    /** Maximum lifetime of a single SSE emitter before the client must reconnect (30 minutes). */
    private static final Long EMITTER_TIMEOUT = 30 * 60 * 1000L;

    /** Thread-safe list of active SSE subscribers. */
    private final List<SseEmitter> emitters = new CopyOnWriteArrayList<>();

    /**
     * Registers a new dashboard subscriber, attaches lifecycle cleanup callbacks,
     * and dispatches an initial {@code connected} handshake event.
     *
     * @return configured {@link SseEmitter} streaming telemetry events
     */
    public SseEmitter registerClient() {
        SseEmitter emitter = new SseEmitter(EMITTER_TIMEOUT);

        emitters.add(emitter);
        log.info("SSE client connected. Active clients: {}", emitters.size());

        emitter.onCompletion(() -> {
            emitters.remove(emitter);
            log.info("SSE client completed. Active clients: {}", emitters.size());
        });

        emitter.onTimeout(() -> {
            emitters.remove(emitter);
            log.info("SSE client timed out. Active clients: {}", emitters.size());
        });

        emitter.onError(e -> {
            emitters.remove(emitter);
            log.warn("SSE client error: {}. Active clients: {}", e.getMessage(), emitters.size());
        });

        // Send initial connection confirmation so the frontend updates its SSE badge immediately
        try {
            emitter.send(SseEmitter.event()
                    .name("connected")
                    .data("Connected to LoRa Telemetry Stream"));
        } catch (IOException e) {
            emitters.remove(emitter);
            log.warn("Failed to send initial SSE event, client removed", e);
        }

        return emitter;
    }

    /**
     * Pushes a newly persisted telemetry record to all active SSE clients,
     * pruning any emitters that fail due to broken client connections.
     *
     * @param record persisted telemetry document to broadcast
     */
    public void broadcast(TelemetryRecord record) {
        if (emitters.isEmpty()) {
            return;
        }

        List<SseEmitter> deadEmitters = new CopyOnWriteArrayList<>();
        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event()
                        .name("telemetry")
                        .data(record));
            } catch (Exception e) {
                deadEmitters.add(emitter);
            }
        }

        if (!deadEmitters.isEmpty()) {
            emitters.removeAll(deadEmitters);
            log.info("Removed {} dead SSE emitters. Remaining: {}", deadEmitters.size(), emitters.size());
        }
    }

    /**
     * Sends a periodic keep-alive {@code ping} event every 25 seconds to prevent
     * reverse proxies and load balancers from closing idle SSE streams.
     */
    @Scheduled(fixedRate = 25000)
    public void sendHeartbeat() {
        if (emitters.isEmpty()) {
            return;
        }

        List<SseEmitter> deadEmitters = new CopyOnWriteArrayList<>();
        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event()
                        .name("ping")
                        .data("keep-alive"));
            } catch (Exception e) {
                deadEmitters.add(emitter);
            }
        }

        if (!deadEmitters.isEmpty()) {
            emitters.removeAll(deadEmitters);
        }
    }

    /** Returns the number of currently connected SSE dashboard clients. */
    public int getActiveClientCount() {
        return emitters.size();
    }
}
