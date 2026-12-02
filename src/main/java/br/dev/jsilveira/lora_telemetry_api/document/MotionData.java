package br.dev.jsilveira.lora_telemetry_api.document;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Embedded MongoDB sub-document storing 3-axis accelerometer readings (MPU-9250) in units of g.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MotionData {
    /** Acceleration along the X axis (g). */
    private Double accelX;

    /** Acceleration along the Y axis (g). */
    private Double accelY;

    /** Acceleration along the Z axis (g). */
    private Double accelZ;
}
