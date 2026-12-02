package br.dev.jsilveira.lora_telemetry_api.document;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Embedded MongoDB sub-document capturing LoRa RF physical-layer diagnostics recorded by the gateway.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LoraData {
    /** Received Signal Strength Indicator in dBm. */
    private Double rssi;

    /** Signal-to-Noise Ratio in dB. */
    private Double snr;

    /** Estimated carrier frequency offset between transmitter and receiver oscillators in Hz. */
    private Double freqError;
}
