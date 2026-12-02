package br.dev.jsilveira.lora_telemetry_api.service;

import br.dev.jsilveira.lora_telemetry_api.document.*;
import br.dev.jsilveira.lora_telemetry_api.dto.DeviceSummaryDto;
import br.dev.jsilveira.lora_telemetry_api.dto.StatsResponseDto;
import br.dev.jsilveira.lora_telemetry_api.dto.TelemetryRequestDto;
import br.dev.jsilveira.lora_telemetry_api.dto.TelemetryResponseDto;
import br.dev.jsilveira.lora_telemetry_api.repository.TelemetryRepository;
import org.bson.Document;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.aggregation.Aggregation;
import org.springframework.data.mongodb.core.aggregation.AggregationResults;

import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/**
 * Unit tests for {@link TelemetryService}, validating DTO mapping, SSE broadcasting,
 * MongoDB aggregation result parsing, device listing, and CSV generation.
 */
@ExtendWith(MockitoExtension.class)
class TelemetryServiceTest {

    @Mock
    private TelemetryRepository telemetryRepository;

    @Mock
    private MongoTemplate mongoTemplate;

    @Mock
    private SseStreamService sseStreamService;

    private TelemetryService telemetryService;

    @BeforeEach
    void setUp() {
        telemetryService = new TelemetryService(telemetryRepository, mongoTemplate, sseStreamService);
    }

    @Test
    @DisplayName("ingestTelemetry maps DTO, persists record, broadcasts via SSE and returns response DTO")
    void ingestTelemetry_success() {
        TelemetryRequestDto requestDto = TelemetryRequestDto.builder()
                .gatewayMac("24:6F:28:11:22:33")
                .deviceId("0x00010001")
                .packetId(10L)
                .environment(new TelemetryRequestDto.EnvironmentDto(23.5, 55.0, 1012.0))
                .motion(new TelemetryRequestDto.MotionDto(0.01, -0.02, 0.98))
                .audio(new TelemetryRequestDto.AudioDto(1200))
                .power(new TelemetryRequestDto.PowerDto(3.3, 40.0))
                .lora(new TelemetryRequestDto.LoraDto(-80.0, 9.0, 100.0))
                .build();

        TelemetryRecord savedRecord = TelemetryRecord.builder()
                .id("rec-123")
                .receivedAt(Instant.now())
                .gatewayMac(requestDto.getGatewayMac())
                .deviceId(requestDto.getDeviceId())
                .packetId(requestDto.getPacketId())
                .environment(new EnvironmentData(23.5, 55.0, 1012.0))
                .build();

        when(telemetryRepository.save(any(TelemetryRecord.class))).thenReturn(savedRecord);

        TelemetryResponseDto response = telemetryService.ingestTelemetry(requestDto);

        assertThat(response.getStatus()).isEqualTo("success");
        assertThat(response.getId()).isEqualTo("rec-123");
        assertThat(response.getReceivedAt()).isNotNull();

        verify(telemetryRepository, times(1)).save(any(TelemetryRecord.class));
        verify(sseStreamService, times(1)).broadcast(savedRecord);
    }

    @Test
    @DisplayName("getStats returns populated metrics when aggregation returns result")
    void getStats_withAggregationData() {
        Document aggDoc = new Document();
        aggDoc.put("totalPackets", 50);
        aggDoc.put("lastSeenAt", new Date());
        aggDoc.put("avgTemp", 24.123);
        aggDoc.put("minTemp", 20.0);
        aggDoc.put("maxTemp", 28.0);
        aggDoc.put("avgHumidity", 60.5);
        aggDoc.put("minHumidity", 40.0);
        aggDoc.put("maxHumidity", 80.0);
        aggDoc.put("avgPressure", 1013.25);
        aggDoc.put("minPressure", 1010.0);
        aggDoc.put("maxPressure", 1015.0);
        aggDoc.put("avgPeakAmplitude", 1450.0);
        aggDoc.put("avgRssi", -75.0);
        aggDoc.put("avgSnr", 8.5);
        aggDoc.put("avgBattery", 3.28);
        aggDoc.put("avgCurrent", 42.0);

        AggregationResults<Document> aggResults = new AggregationResults<>(List.of(aggDoc), aggDoc);
        when(mongoTemplate.aggregate(any(Aggregation.class), eq("telemetry_records"), eq(Document.class)))
                .thenReturn(aggResults);

        TelemetryRecord latest = TelemetryRecord.builder()
                .environment(new EnvironmentData(25.0, 62.0, 1014.0))
                .lora(new LoraData(-72.0, 9.0, 50.0))
                .build();
        when(telemetryRepository.findFirstByOrderByReceivedAtDesc()).thenReturn(Optional.of(latest));

        StatsResponseDto stats = telemetryService.getStats(null);

        assertThat(stats.getTotalPackets()).isEqualTo(50);
        assertThat(stats.getTemperature().getAvg()).isEqualTo(24.12);
        assertThat(stats.getTemperature().getCurrent()).isEqualTo(25.0);
        assertThat(stats.getLinkHealth()).isEqualTo("Excelente");
    }

    @Test
    @DisplayName("getStats returns empty defaults when no data in database")
    void getStats_emptyData() {
        AggregationResults<Document> aggResults = new AggregationResults<>(List.of(), new Document());
        when(mongoTemplate.aggregate(any(Aggregation.class), eq("telemetry_records"), eq(Document.class)))
                .thenReturn(aggResults);

        when(telemetryRepository.findFirstByOrderByReceivedAtDesc()).thenReturn(Optional.empty());

        StatsResponseDto stats = telemetryService.getStats(null);

        assertThat(stats.getTotalPackets()).isEqualTo(0);
        assertThat(stats.getLinkHealth()).isEqualTo("Sem Dados");
    }

    @Test
    @DisplayName("getDevices returns list of device summaries")
    void getDevices_success() {
        Document d1 = new Document("_id", "0x00010001")
                .append("gatewayMac", "24:6F:28:XX:XX:XX")
                .append("lastSeenAt", new Date())
                .append("totalPackets", 100);

        AggregationResults<Document> aggResults = new AggregationResults<>(List.of(d1), new Document());
        when(mongoTemplate.aggregate(any(Aggregation.class), eq("telemetry_records"), eq(Document.class)))
                .thenReturn(aggResults);

        List<DeviceSummaryDto> devices = telemetryService.getDevices();

        assertThat(devices).hasSize(1);
        assertThat(devices.get(0).getDeviceId()).isEqualTo("0x00010001");
        assertThat(devices.get(0).getTotalPackets()).isEqualTo(100);
    }

    @Test
    @DisplayName("generateCsv generates RFC-compliant CSV with header and records")
    void generateCsv_success() {
        TelemetryRecord record = TelemetryRecord.builder()
                .id("101")
                .receivedAt(Instant.parse("2026-10-03T12:00:00Z"))
                .gatewayMac("24:6F:28:AA:BB:CC")
                .deviceId("0x00010001")
                .packetId(1L)
                .environment(new EnvironmentData(25.3, 61.2, 1012.8))
                .motion(new MotionData(0.012, -0.005, 0.985))
                .audio(new AudioData(1420))
                .power(new PowerData(3.3, 45.0))
                .lora(new LoraData(-82.5, 9.2, 115.0))
                .build();

        when(telemetryRepository.findAllByOrderByReceivedAtDesc(any(Pageable.class)))
                .thenReturn(List.of(record));

        String csv = telemetryService.generateCsv(null, null, null);

        assertThat(csv).startsWith("id,receivedAt,gatewayMac,deviceId,packetId,temperature,humidity,pressure,accelX,accelY,accelZ,peakAmplitude,batteryVoltage,current_mA,rssi,snr,freqError");
        assertThat(csv).contains("24:6F:28:AA:BB:CC");
        assertThat(csv).contains("0x00010001");
        assertThat(csv).contains("25.3");
        assertThat(csv).contains("1420");
    }
}
