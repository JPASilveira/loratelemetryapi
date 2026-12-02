package br.dev.jsilveira.lora_telemetry_api.controller;

import br.dev.jsilveira.lora_telemetry_api.document.TelemetryRecord;
import br.dev.jsilveira.lora_telemetry_api.dto.DeviceSummaryDto;
import br.dev.jsilveira.lora_telemetry_api.dto.StatsResponseDto;
import br.dev.jsilveira.lora_telemetry_api.dto.TelemetryRequestDto;
import br.dev.jsilveira.lora_telemetry_api.dto.TelemetryResponseDto;
import br.dev.jsilveira.lora_telemetry_api.service.SseStreamService;
import br.dev.jsilveira.lora_telemetry_api.service.TelemetryService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;

/**
 * REST API controller exposing telemetry ingestion (protected by {@code X-API-Key})
 * and public query, analytics, real-time SSE streaming, and CSV export endpoints.
 */
@RestController
@RequestMapping("/api/v1/telemetry")
@RequiredArgsConstructor
public class TelemetryController {

    private final TelemetryService telemetryService;
    private final SseStreamService sseStreamService;

    /**
     * Ingests a validated telemetry payload posted by an ESP32 LoRa Gateway.
     * Authentication via {@code X-API-Key} is enforced upstream by {@code ApiKeyAuthenticationFilter}.
     */
    @PostMapping
    public ResponseEntity<TelemetryResponseDto> ingestTelemetry(@Valid @RequestBody TelemetryRequestDto requestDto) {
        TelemetryResponseDto responseDto = telemetryService.ingestTelemetry(requestDto);
        return ResponseEntity.status(HttpStatus.CREATED).body(responseDto);
    }

    /**
     * Returns the latest telemetry record overall or filtered by {@code deviceId}.
     */
    @GetMapping("/latest")
    public ResponseEntity<TelemetryRecord> getLatestTelemetry(
            @RequestParam(required = false) String deviceId) {
        return telemetryService.getLatest(deviceId)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    /**
     * Returns historical telemetry records ordered descending by {@code receivedAt},
     * optionally filtered by device and ISO-8601 UTC time boundaries.
     */
    @GetMapping("/history")
    public ResponseEntity<List<TelemetryRecord>> getTelemetryHistory(
            @RequestParam(required = false) String deviceId,
            @RequestParam(required = false, defaultValue = "100") Integer limit,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to) {
        List<TelemetryRecord> history = telemetryService.getHistory(deviceId, limit, from, to);
        return ResponseEntity.ok(history);
    }

    /**
     * Returns aggregated KPI statistics (current, avg, min, max) and RF link health classification.
     */
    @GetMapping("/stats")
    public ResponseEntity<StatsResponseDto> getTelemetryStats(
            @RequestParam(required = false) String deviceId) {
        StatsResponseDto stats = telemetryService.getStats(deviceId);
        return ResponseEntity.ok(stats);
    }

    /**
     * Lists all discovered LoRa transmitter nodes with packet counts and last-seen timestamps.
     */
    @GetMapping("/devices")
    public ResponseEntity<List<DeviceSummaryDto>> getDevices() {
        List<DeviceSummaryDto> devices = telemetryService.getDevices();
        return ResponseEntity.ok(devices);
    }

    /**
     * Opens a Server-Sent Events (SSE) stream pushing new telemetry records to the browser in real time.
     */
    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamTelemetry() {
        return sseStreamService.registerClient();
    }

    /**
     * Generates and downloads a UTF-8 RFC-4180 CSV export of telemetry records matching the given filters.
     */
    @GetMapping("/export/csv")
    public ResponseEntity<byte[]> exportCsv(
            @RequestParam(required = false) String deviceId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(required = false, defaultValue = "10000") Integer limit) {

        String csv = telemetryService.generateCsv(deviceId, from, to, limit);
        byte[] bytes = csv.getBytes(StandardCharsets.UTF_8);

        String filename = "telemetry_" + (deviceId != null ? deviceId : "all") + "_" + System.currentTimeMillis() + ".csv";

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .contentLength(bytes.length)
                .body(bytes);
    }
}
