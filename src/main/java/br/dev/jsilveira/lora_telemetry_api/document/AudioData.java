package br.dev.jsilveira.lora_telemetry_api.document;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Embedded MongoDB sub-document storing peak acoustic amplitude sampled from the INMP441 microphone.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AudioData {
    /** Maximum absolute 24-bit PCM sample amplitude captured during the wake cycle. */
    private Integer peakAmplitude;
}
