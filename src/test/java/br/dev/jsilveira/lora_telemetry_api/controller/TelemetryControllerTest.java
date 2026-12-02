package br.dev.jsilveira.lora_telemetry_api.controller;

import br.dev.jsilveira.lora_telemetry_api.document.*;
import br.dev.jsilveira.lora_telemetry_api.dto.DeviceSummaryDto;
import br.dev.jsilveira.lora_telemetry_api.dto.MetricStatsDto;
import br.dev.jsilveira.lora_telemetry_api.dto.StatsResponseDto;
import br.dev.jsilveira.lora_telemetry_api.dto.TelemetryResponseDto;
import br.dev.jsilveira.lora_telemetry_api.filter.ApiKeyAuthenticationFilter;
import br.dev.jsilveira.lora_telemetry_api.service.SseStreamService;
import br.dev.jsilveira.lora_telemetry_api.service.TelemetryService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Web MVC slice tests covering {@link TelemetryController}, {@link ApiKeyAuthenticationFilter},
 * and {@link GlobalExceptionHandler} across ingestion, query, stats, devices, and CSV export routes.
 */
@WebMvcTest(controllers = TelemetryController.class)
@Import({ApiKeyAuthenticationFilter.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = "telemetry.security.api-key=YOUR_FIXED_API_KEY_SECRET_TOKEN")
class TelemetryControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private TelemetryService telemetryService;

    @MockitoBean
    private SseStreamService sseStreamService;

    private static final String API_KEY_HEADER = "X-API-Key";
    private static final String VALID_API_KEY = "YOUR_FIXED_API_KEY_SECRET_TOKEN";

    /** Sample gateway telemetry JSON payload matching the ESP32 firmware contract. */
    private final String validPayload = """
            {
              "gatewayMac": "24:6F:28:XX:XX:XX",
              "deviceId": "0x00010001",
              "packetId": 42,
              "environment": {
                "temperature": 25.30,
                "humidity": 61.20,
                "pressure": 1012.80
              },
              "motion": {
                "accelX": 0.012,
                "accelY": -0.005,
                "accelZ": 0.985
              },
              "audio": {
                "peakAmplitude": 1420
              },
              "power": {
                "batteryVoltage": 3.30,
                "current_mA": 45.00
              },
              "lora": {
                "rssi": -82.50,
                "snr": 9.20,
                "freqError": 115.00
              }
            }
            """;

    @Test
    @DisplayName("POST /api/v1/telemetry without API Key returns 401 Unauthorized")
    void ingestWithoutApiKey_returns401() throws Exception {
        mockMvc.perform(post("/api/v1/telemetry")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validPayload))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error").value("Unauthorized"));
    }

    @Test
    @DisplayName("POST /api/v1/telemetry with invalid API Key returns 401 Unauthorized")
    void ingestWithInvalidApiKey_returns401() throws Exception {
        mockMvc.perform(post("/api/v1/telemetry")
                        .header(API_KEY_HEADER, "WRONG_TOKEN")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validPayload))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error").value("Unauthorized"));
    }

    @Test
    @DisplayName("POST /api/v1/telemetry with valid API Key returns 201 Created")
    void ingestWithValidApiKey_returns201() throws Exception {
        Instant now = Instant.now();
        when(telemetryService.ingestTelemetry(any())).thenReturn(
                TelemetryResponseDto.builder()
                        .status("success")
                        .id("67001a4e528b1a3d1c9e8123")
                        .receivedAt(now)
                        .build()
        );

        mockMvc.perform(post("/api/v1/telemetry")
                        .header(API_KEY_HEADER, VALID_API_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("success"))
                .andExpect(jsonPath("$.id").value("67001a4e528b1a3d1c9e8123"))
                .andExpect(jsonPath("$.receivedAt").exists());
    }

    @Test
    @DisplayName("POST /api/v1/telemetry with missing mandatory fields returns 400 Bad Request")
    void ingestWithInvalidPayload_returns400() throws Exception {
        String invalidPayload = """
                {
                  "packetId": 42
                }
                """;

        mockMvc.perform(post("/api/v1/telemetry")
                        .header(API_KEY_HEADER, VALID_API_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Bad Request"))
                .andExpect(jsonPath("$.errors.gatewayMac").exists())
                .andExpect(jsonPath("$.errors.deviceId").exists());
    }

    @Test
    @DisplayName("GET /api/v1/telemetry/latest without auth returns 200 OK")
    void getLatest_returns200() throws Exception {
        TelemetryRecord record = TelemetryRecord.builder()
                .id("123")
                .deviceId("0x00010001")
                .receivedAt(Instant.now())
                .environment(new EnvironmentData(24.5, 60.0, 1013.2))
                .build();

        when(telemetryService.getLatest(any())).thenReturn(Optional.of(record));

        mockMvc.perform(get("/api/v1/telemetry/latest?deviceId=0x00010001"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deviceId").value("0x00010001"))
                .andExpect(jsonPath("$.environment.temperature").value(24.5));
    }

    @Test
    @DisplayName("GET /api/v1/telemetry/latest when not found returns 404")
    void getLatest_notFound_returns404() throws Exception {
        when(telemetryService.getLatest(any())).thenReturn(Optional.empty());

        mockMvc.perform(get("/api/v1/telemetry/latest"))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("GET /api/v1/telemetry/stats returns aggregate stats")
    void getStats_returns200() throws Exception {
        StatsResponseDto stats = StatsResponseDto.builder()
                .deviceId("ALL")
                .totalPackets(150)
                .temperature(new MetricStatsDto(25.0, 24.5, 20.0, 29.0))
                .linkHealth("Excelente")
                .build();

        when(telemetryService.getStats(any())).thenReturn(stats);

        mockMvc.perform(get("/api/v1/telemetry/stats"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalPackets").value(150))
                .andExpect(jsonPath("$.temperature.current").value(25.0))
                .andExpect(jsonPath("$.linkHealth").value("Excelente"));
    }

    @Test
    @DisplayName("GET /api/v1/telemetry/devices returns device list")
    void getDevices_returns200() throws Exception {
        DeviceSummaryDto dev = DeviceSummaryDto.builder()
                .deviceId("0x00010001")
                .gatewayMac("24:6F:28:XX:XX:XX")
                .totalPackets(42)
                .lastSeenAt(Instant.now())
                .build();

        when(telemetryService.getDevices()).thenReturn(List.of(dev));

        mockMvc.perform(get("/api/v1/telemetry/devices"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].deviceId").value("0x00010001"))
                .andExpect(jsonPath("$[0].totalPackets").value(42));
    }

    @Test
    @DisplayName("GET /api/v1/telemetry/export/csv returns CSV attachment")
    void exportCsv_returnsFile() throws Exception {
        when(telemetryService.generateCsv(any(), any(), any(), any()))
                .thenReturn("id,receivedAt,gatewayMac\n1,2026-10-03,24:6F:28\n");

        mockMvc.perform(get("/api/v1/telemetry/export/csv"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", org.hamcrest.Matchers.containsString("attachment; filename=\"telemetry_")))
                .andExpect(content().contentType("text/csv;charset=UTF-8"))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("gatewayMac")));
    }
}
