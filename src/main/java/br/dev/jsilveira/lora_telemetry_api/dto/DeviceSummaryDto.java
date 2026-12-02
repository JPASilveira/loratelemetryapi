package br.dev.jsilveira.lora_telemetry_api.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

/**
 * Activity summary for a single LoRa transmitter node returned by {@code GET /api/v1/telemetry/devices}.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DeviceSummaryDto {
    /** Unique sensor node identifier. */
    private String deviceId;

    /** MAC address of the last gateway that forwarded data for this node. */
    private String gatewayMac;

    /** Timestamp of the most recent packet received from this node. */
    private Instant lastSeenAt;

    /** Cumulative count of ingested packets for this node. */
    private long totalPackets;
}
