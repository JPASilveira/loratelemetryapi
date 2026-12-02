package br.dev.jsilveira.lora_telemetry_api.document;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.CompoundIndexes;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;

/**
 * Primary MongoDB document representing a single telemetry packet ingested from a LoRa gateway.
 * Compound indexes optimize time-series queries sorted by {@code receivedAt} globally and per device.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document(collection = "telemetry_records")
@CompoundIndexes({
    @CompoundIndex(name = "device_received_idx", def = "{'deviceId': 1, 'receivedAt': -1}"),
    @CompoundIndex(name = "received_desc_idx", def = "{'receivedAt': -1}")
})
public class TelemetryRecord {

    /** MongoDB generated ObjectId. */
    @Id
    private String id;

    /** Server-side UTC timestamp recorded at ingestion time. */
    private Instant receivedAt;

    /** Wi-Fi MAC address of the ESP32 gateway that forwarded the packet. */
    private String gatewayMac;

    /** Hexadecimal identifier of the originating LoRa transmitter node (e.g., {@code 0x00010001}). */
    private String deviceId;

    /** Sequential packet counter maintained by the transmitter node. */
    private Long packetId;

    private EnvironmentData environment;

    private MotionData motion;

    private AudioData audio;

    private PowerData power;

    private LoraData lora;
}
