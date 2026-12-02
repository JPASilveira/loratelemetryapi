package br.dev.jsilveira.lora_telemetry_api.document;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.mongodb.core.mapping.Field;

/**
 * Embedded MongoDB sub-document storing node supply voltage and current consumption metrics.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PowerData {
    /** Battery or supply rail voltage in Volts (V). */
    private Double batteryVoltage;

    /** Instantaneous current draw in milliamperes (mA). */
    @Field("current_mA")
    @JsonProperty("current_mA")
    private Double current_mA;
}
