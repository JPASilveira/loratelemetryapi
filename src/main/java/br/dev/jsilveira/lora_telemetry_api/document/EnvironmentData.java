package br.dev.jsilveira.lora_telemetry_api.document;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Embedded MongoDB sub-document holding environmental sensor readings (AHT20 + BMP280).
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class EnvironmentData {
    /** Ambient temperature in degrees Celsius (°C). */
    private Double temperature;

    /** Relative humidity in percentage (%). */
    private Double humidity;

    /** Barometric pressure in hectopascals (hPa). */
    private Double pressure;
}
