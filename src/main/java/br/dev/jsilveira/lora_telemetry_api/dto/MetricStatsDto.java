package br.dev.jsilveira.lora_telemetry_api.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Summary statistics (latest, average, minimum, and maximum) for a single telemetry metric.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MetricStatsDto {
    private Double current;
    private Double avg;
    private Double min;
    private Double max;
}
