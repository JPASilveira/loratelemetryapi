package br.dev.jsilveira.lora_telemetry_api.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

/**
 * Aggregated telemetry statistics returned by {@code GET /api/v1/telemetry/stats}
 * to populate the dashboard KPI cards and RF link health badge.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StatsResponseDto {
    /** Target device ID, or {@code "ALL"} when aggregated across every node. */
    private String deviceId;

    /** Total number of telemetry packets stored for the selected scope. */
    private long totalPackets;

    /** Timestamp of the most recent packet received. */
    private Instant lastSeenAt;

    private MetricStatsDto temperature;
    private MetricStatsDto humidity;
    private MetricStatsDto pressure;
    private MetricStatsDto peakAmplitude;
    private MetricStatsDto rssi;
    private MetricStatsDto snr;
    private MetricStatsDto batteryVoltage;
    private MetricStatsDto current_mA;

    /** Qualitative RF link classification derived from average RSSI and SNR. */
    private String linkHealth;
}
