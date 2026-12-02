package br.dev.jsilveira.lora_telemetry_api.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

/**
 * Confirmation payload returned with HTTP 201 Created after persisting a telemetry packet.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TelemetryResponseDto {
    /** Operation result status (e.g., {@code "success"}). */
    private String status;

    /** Generated MongoDB document identifier. */
    private String id;

    /** Server-side UTC timestamp assigned when the packet was ingested. */
    private Instant receivedAt;
}
