package br.dev.jsilveira.lora_telemetry_api.service;

import br.dev.jsilveira.lora_telemetry_api.document.*;
import br.dev.jsilveira.lora_telemetry_api.dto.*;
import br.dev.jsilveira.lora_telemetry_api.repository.TelemetryRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.bson.Document;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.aggregation.Aggregation;
import org.springframework.data.mongodb.core.aggregation.AggregationResults;
import org.springframework.data.mongodb.core.aggregation.GroupOperation;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

import static org.springframework.data.mongodb.core.aggregation.Aggregation.*;

/**
 * Core telemetry service handling ingestion, MongoDB time-series queries,
 * cached statistical aggregations, device discovery, and RFC-4180 CSV exports.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TelemetryService {

    /** Short TTL (60s) to shield MongoDB from frequent full-collection aggregation scans. */
    private static final long CACHE_TTL_MS = 60_000L;

    /** Hard cap on cached device keys to bound heap usage in memory-constrained containers. */
    private static final int MAX_STATS_CACHE_ENTRIES = 32;

    private final TelemetryRepository telemetryRepository;
    private final MongoTemplate mongoTemplate;
    private final SseStreamService sseStreamService;

    private final Map<String, CachedValue<StatsResponseDto>> statsCache = new ConcurrentHashMap<>();
    private volatile CachedValue<List<DeviceSummaryDto>> devicesCache;

    /** Lightweight TTL-aware cache wrapper. */
    private record CachedValue<T>(T value, long expiresAtMs) {
        boolean isValid(long nowMs) {
            return nowMs < expiresAtMs;
        }
    }

    /**
     * Maps an incoming gateway DTO into a {@link TelemetryRecord}, persists it in MongoDB,
     * and broadcasts the saved document to all connected SSE dashboard clients.
     *
     * @param dto validated telemetry payload received from the gateway
     * @return confirmation DTO with generated document ID and ingestion timestamp
     */
    public TelemetryResponseDto ingestTelemetry(TelemetryRequestDto dto) {
        Instant now = Instant.now();

        TelemetryRecord record = TelemetryRecord.builder()
                .receivedAt(now)
                .gatewayMac(dto.getGatewayMac())
                .deviceId(dto.getDeviceId())
                .packetId(dto.getPacketId())
                .environment(mapEnvironment(dto.getEnvironment()))
                .motion(mapMotion(dto.getMotion()))
                .audio(mapAudio(dto.getAudio()))
                .power(mapPower(dto.getPower()))
                .lora(mapLora(dto.getLora()))
                .build();

        TelemetryRecord saved = telemetryRepository.save(record);
        log.debug("Saved telemetry record id={} for device={}", saved.getId(), saved.getDeviceId());

        // Push real-time update to live browser sessions
        sseStreamService.broadcast(saved);

        return TelemetryResponseDto.builder()
                .status("success")
                .id(saved.getId())
                .receivedAt(saved.getReceivedAt())
                .build();
    }

    /**
     * Retrieves the latest telemetry record for a specific device, or globally if {@code deviceId} is blank.
     */
    public Optional<TelemetryRecord> getLatest(String deviceId) {
        if (deviceId != null && !deviceId.isBlank()) {
            return telemetryRepository.findFirstByDeviceIdOrderByReceivedAtDesc(deviceId);
        }
        return telemetryRepository.findFirstByOrderByReceivedAtDesc();
    }

    /**
     * Queries historical telemetry records sorted newest-first, enforcing a ceiling of 2,000 rows per call.
     *
     * @param deviceId optional node identifier filter
     * @param limit    maximum number of records to return (default 100, capped at 2000)
     * @param from     optional inclusive lower UTC bound
     * @param to       optional inclusive upper UTC bound
     * @return list of matching telemetry records
     */
    public List<TelemetryRecord> getHistory(String deviceId, Integer limit, Instant from, Instant to) {
        int sanitizedLimit = (limit != null && limit > 0) ? Math.min(limit, 2000) : 100;
        PageRequest pageRequest = PageRequest.of(0, sanitizedLimit, Sort.by(Sort.Direction.DESC, "receivedAt"));

        boolean hasFrom = from != null;
        boolean hasTo = to != null;
        boolean hasDevice = deviceId != null && !deviceId.isBlank();

        // Fill missing range boundaries so repository Between queries can be reused cleanly
        Instant effectiveFrom = hasFrom ? from : Instant.EPOCH;
        Instant effectiveTo = hasTo ? to : Instant.now().plus(1, ChronoUnit.DAYS);

        if (hasFrom || hasTo) {
            if (hasDevice) {
                return telemetryRepository.findByDeviceIdAndReceivedAtBetweenOrderByReceivedAtDesc(
                        deviceId, effectiveFrom, effectiveTo, pageRequest);
            } else {
                return telemetryRepository.findByReceivedAtBetweenOrderByReceivedAtDesc(
                        effectiveFrom, effectiveTo, pageRequest);
            }
        }

        if (hasDevice) {
            return telemetryRepository.findByDeviceIdOrderByReceivedAtDesc(deviceId, pageRequest);
        }

        return telemetryRepository.findAllByOrderByReceivedAtDesc(pageRequest);
    }

    /**
     * Computes aggregated min/max/avg/current KPI metrics and RF link health via a MongoDB
     * aggregation pipeline, serving cached results within {@link #CACHE_TTL_MS}.
     *
     * @param deviceId optional node identifier filter ({@code null} aggregates across all nodes)
     * @return aggregated KPI statistics response
     */
    public StatsResponseDto getStats(String deviceId) {
        boolean hasDevice = deviceId != null && !deviceId.isBlank();
        String cacheKey = hasDevice ? deviceId : "__ALL__";
        long nowMs = System.currentTimeMillis();

        CachedValue<StatsResponseDto> cached = statsCache.get(cacheKey);
        if (cached != null && cached.isValid(nowMs)) {
            return cached.value();
        }

        // Build MongoDB aggregation pipeline: optional $match by deviceId followed by single $group pass
        List<org.springframework.data.mongodb.core.aggregation.AggregationOperation> pipeline = new ArrayList<>();
        if (hasDevice) {
            pipeline.add(match(Criteria.where("deviceId").is(deviceId)));
        }

        GroupOperation groupOperation = group()
                .count().as("totalPackets")
                .max("receivedAt").as("lastSeenAt")
                .avg("environment.temperature").as("avgTemp")
                .min("environment.temperature").as("minTemp")
                .max("environment.temperature").as("maxTemp")
                .avg("environment.humidity").as("avgHumidity")
                .min("environment.humidity").as("minHumidity")
                .max("environment.humidity").as("maxHumidity")
                .avg("environment.pressure").as("avgPressure")
                .min("environment.pressure").as("minPressure")
                .max("environment.pressure").as("maxPressure")
                .avg("audio.peakAmplitude").as("avgPeakAmplitude")
                .min("audio.peakAmplitude").as("minPeakAmplitude")
                .max("audio.peakAmplitude").as("maxPeakAmplitude")
                .avg("lora.rssi").as("avgRssi")
                .min("lora.rssi").as("minRssi")
                .max("lora.rssi").as("maxRssi")
                .avg("lora.snr").as("avgSnr")
                .min("lora.snr").as("minSnr")
                .max("lora.snr").as("maxSnr")
                .avg("power.batteryVoltage").as("avgBattery")
                .min("power.batteryVoltage").as("minBattery")
                .max("power.batteryVoltage").as("maxBattery")
                .avg("power.current_mA").as("avgCurrent")
                .min("power.current_mA").as("minCurrent")
                .max("power.current_mA").as("maxCurrent");

        pipeline.add(groupOperation);

        Aggregation aggregation = newAggregation(pipeline);
        AggregationResults<Document> results = mongoTemplate.aggregate(aggregation, "telemetry_records", Document.class);
        Document resultDoc = results.getUniqueMappedResult();

        Optional<TelemetryRecord> latest = getLatest(deviceId);

        // Return zeroed default metrics when the database has no matching records yet
        if (resultDoc == null) {
            StatsResponseDto emptyStats = StatsResponseDto.builder()
                    .deviceId(hasDevice ? deviceId : "ALL")
                    .totalPackets(0)
                    .lastSeenAt(null)
                    .temperature(new MetricStatsDto(0.0, 0.0, 0.0, 0.0))
                    .humidity(new MetricStatsDto(0.0, 0.0, 0.0, 0.0))
                    .pressure(new MetricStatsDto(0.0, 0.0, 0.0, 0.0))
                    .peakAmplitude(new MetricStatsDto(0.0, 0.0, 0.0, 0.0))
                    .rssi(new MetricStatsDto(0.0, 0.0, 0.0, 0.0))
                    .snr(new MetricStatsDto(0.0, 0.0, 0.0, 0.0))
                    .batteryVoltage(new MetricStatsDto(0.0, 0.0, 0.0, 0.0))
                    .current_mA(new MetricStatsDto(0.0, 0.0, 0.0, 0.0))
                    .linkHealth("Sem Dados")
                    .build();
            cacheStats(cacheKey, emptyStats, nowMs);
            return emptyStats;
        }

        long total = resultDoc.getInteger("totalPackets", 0);
        Date lastSeenDate = resultDoc.getDate("lastSeenAt");
        Instant lastSeenAt = lastSeenDate != null ? lastSeenDate.toInstant() : null;

        // Extract latest instantaneous sensor values to pair with historical averages
        Double curTemp = latest.map(l -> l.getEnvironment() != null ? l.getEnvironment().getTemperature() : null).orElse(null);
        Double curHum = latest.map(l -> l.getEnvironment() != null ? l.getEnvironment().getHumidity() : null).orElse(null);
        Double curPres = latest.map(l -> l.getEnvironment() != null ? l.getEnvironment().getPressure() : null).orElse(null);
        Double curAudio = latest.map(l -> l.getAudio() != null && l.getAudio().getPeakAmplitude() != null ? l.getAudio().getPeakAmplitude().doubleValue() : null).orElse(null);
        Double curRssi = latest.map(l -> l.getLora() != null ? l.getLora().getRssi() : null).orElse(null);
        Double curSnr = latest.map(l -> l.getLora() != null ? l.getLora().getSnr() : null).orElse(null);
        Double curBat = latest.map(l -> l.getPower() != null ? l.getPower().getBatteryVoltage() : null).orElse(null);
        Double curCurr = latest.map(l -> l.getPower() != null ? l.getPower().getCurrent_mA() : null).orElse(null);

        MetricStatsDto tempStats = buildMetric(resultDoc, "avgTemp", "minTemp", "maxTemp", curTemp);
        MetricStatsDto humStats = buildMetric(resultDoc, "avgHumidity", "minHumidity", "maxHumidity", curHum);
        MetricStatsDto presStats = buildMetric(resultDoc, "avgPressure", "minPressure", "maxPressure", curPres);
        MetricStatsDto audioStats = buildMetric(resultDoc, "avgPeakAmplitude", "minPeakAmplitude", "maxPeakAmplitude", curAudio);
        MetricStatsDto rssiStats = buildMetric(resultDoc, "avgRssi", "minRssi", "maxRssi", curRssi);
        MetricStatsDto snrStats = buildMetric(resultDoc, "avgSnr", "minSnr", "maxSnr", curSnr);
        MetricStatsDto batStats = buildMetric(resultDoc, "avgBattery", "minBattery", "maxBattery", curBat);
        MetricStatsDto currStats = buildMetric(resultDoc, "avgCurrent", "minCurrent", "maxCurrent", curCurr);

        String health = classifyLinkHealth(rssiStats.getAvg(), snrStats.getAvg());

        StatsResponseDto response = StatsResponseDto.builder()
                .deviceId(hasDevice ? deviceId : "ALL")
                .totalPackets(total)
                .lastSeenAt(lastSeenAt)
                .temperature(tempStats)
                .humidity(humStats)
                .pressure(presStats)
                .peakAmplitude(audioStats)
                .rssi(rssiStats)
                .snr(snrStats)
                .batteryVoltage(batStats)
                .current_mA(currStats)
                .linkHealth(health)
                .build();

        cacheStats(cacheKey, response, nowMs);
        return response;
    }

    /** Stores a computed stats snapshot in the bounded in-memory TTL cache. */
    private void cacheStats(String key, StatsResponseDto value, long nowMs) {
        if (statsCache.size() >= MAX_STATS_CACHE_ENTRIES) {
            statsCache.clear();
        }
        statsCache.put(key, new CachedValue<>(value, nowMs + CACHE_TTL_MS));
    }

    /**
     * Lists distinct transmitter nodes sorted by most recent activity, cached for {@link #CACHE_TTL_MS}.
     *
     * @return immutable list of {@link DeviceSummaryDto} entries
     */
    public List<DeviceSummaryDto> getDevices() {
        long nowMs = System.currentTimeMillis();
        CachedValue<List<DeviceSummaryDto>> cached = this.devicesCache;
        if (cached != null && cached.isValid(nowMs)) {
            return cached.value();
        }

        Aggregation aggregation = newAggregation(
                group("deviceId")
                        .last("gatewayMac").as("gatewayMac")
                        .max("receivedAt").as("lastSeenAt")
                        .count().as("totalPackets"),
                sort(Sort.Direction.DESC, "lastSeenAt")
        );

        AggregationResults<Document> results = mongoTemplate.aggregate(aggregation, "telemetry_records", Document.class);
        List<DeviceSummaryDto> devices = new ArrayList<>();

        for (Document doc : results.getMappedResults()) {
            String deviceId = doc.getString("_id");
            if (deviceId == null) continue;
            String gatewayMac = doc.getString("gatewayMac");
            Date lastSeen = doc.getDate("lastSeenAt");
            long total = doc.getInteger("totalPackets", 0);

            devices.add(DeviceSummaryDto.builder()
                    .deviceId(deviceId)
                    .gatewayMac(gatewayMac)
                    .lastSeenAt(lastSeen != null ? lastSeen.toInstant() : null)
                    .totalPackets(total)
                    .build());
        }

        List<DeviceSummaryDto> immutableDevices = Collections.unmodifiableList(devices);
        this.devicesCache = new CachedValue<>(immutableDevices, nowMs + CACHE_TTL_MS);
        return immutableDevices;
    }

    /**
     * Exports telemetry records as an RFC-4180 CSV string using the default 5,000-row limit.
     */
    public String generateCsv(String deviceId, Instant from, Instant to) {
        return generateCsv(deviceId, from, to, 5000);
    }

    /**
     * Exports telemetry records as an RFC-4180 CSV string with configurable device, date, and row-count filters.
     *
     * @param deviceId optional node identifier filter
     * @param from     optional inclusive lower UTC bound
     * @param to       optional inclusive upper UTC bound
     * @param limit    maximum number of rows to export (default 5,000, capped at 10,000)
     * @return UTF-8 CSV document containing header and flattened telemetry rows
     */
    public String generateCsv(String deviceId, Instant from, Instant to, Integer limit) {
        int exportLimit = (limit != null && limit > 0) ? Math.min(limit, 10000) : 5000;
        PageRequest pageRequest = PageRequest.of(0, exportLimit, Sort.by(Sort.Direction.DESC, "receivedAt"));

        boolean hasFrom = from != null;
        boolean hasTo = to != null;
        boolean hasDevice = deviceId != null && !deviceId.isBlank();

        Instant effectiveFrom = hasFrom ? from : Instant.EPOCH;
        Instant effectiveTo = hasTo ? to : Instant.now().plus(1, ChronoUnit.DAYS);

        List<TelemetryRecord> records;
        if (hasFrom || hasTo) {
            if (hasDevice) {
                records = telemetryRepository.findByDeviceIdAndReceivedAtBetweenOrderByReceivedAtDesc(
                        deviceId, effectiveFrom, effectiveTo, pageRequest);
            } else {
                records = telemetryRepository.findByReceivedAtBetweenOrderByReceivedAtDesc(
                        effectiveFrom, effectiveTo, pageRequest);
            }
        } else if (hasDevice) {
            records = telemetryRepository.findByDeviceIdOrderByReceivedAtDesc(deviceId, pageRequest);
        } else {
            records = telemetryRepository.findAllByOrderByReceivedAtDesc(pageRequest);
        }

        StringBuilder sb = new StringBuilder();
        sb.append("id,receivedAt,gatewayMac,deviceId,packetId,temperature,humidity,pressure,accelX,accelY,accelZ,peakAmplitude,batteryVoltage,current_mA,rssi,snr,freqError\n");

        for (TelemetryRecord r : records) {
            sb.append(escape(r.getId())).append(",");
            sb.append(r.getReceivedAt() != null ? r.getReceivedAt().toString() : "").append(",");
            sb.append(escape(r.getGatewayMac())).append(",");
            sb.append(escape(r.getDeviceId())).append(",");
            sb.append(r.getPacketId() != null ? r.getPacketId() : "").append(",");

            if (r.getEnvironment() != null) {
                sb.append(r.getEnvironment().getTemperature() != null ? r.getEnvironment().getTemperature() : "").append(",");
                sb.append(r.getEnvironment().getHumidity() != null ? r.getEnvironment().getHumidity() : "").append(",");
                sb.append(r.getEnvironment().getPressure() != null ? r.getEnvironment().getPressure() : "").append(",");
            } else {
                sb.append(",,,");
            }

            if (r.getMotion() != null) {
                sb.append(r.getMotion().getAccelX() != null ? r.getMotion().getAccelX() : "").append(",");
                sb.append(r.getMotion().getAccelY() != null ? r.getMotion().getAccelY() : "").append(",");
                sb.append(r.getMotion().getAccelZ() != null ? r.getMotion().getAccelZ() : "").append(",");
            } else {
                sb.append(",,,");
            }

            if (r.getAudio() != null) {
                sb.append(r.getAudio().getPeakAmplitude() != null ? r.getAudio().getPeakAmplitude() : "").append(",");
            } else {
                sb.append(",");
            }

            if (r.getPower() != null) {
                sb.append(r.getPower().getBatteryVoltage() != null ? r.getPower().getBatteryVoltage() : "").append(",");
                sb.append(r.getPower().getCurrent_mA() != null ? r.getPower().getCurrent_mA() : "").append(",");
            } else {
                sb.append(",,");
            }

            if (r.getLora() != null) {
                sb.append(r.getLora().getRssi() != null ? r.getLora().getRssi() : "").append(",");
                sb.append(r.getLora().getSnr() != null ? r.getLora().getSnr() : "").append(",");
                sb.append(r.getLora().getFreqError() != null ? r.getLora().getFreqError() : "");
            } else {
                sb.append(",,");
            }

            sb.append("\n");
        }

        return sb.toString();
    }

    /** Escapes CSV fields containing commas, quotes, or newlines per RFC-4180. */
    private String escape(String val) {
        if (val == null) return "";
        if (val.contains(",") || val.contains("\"") || val.contains("\n")) {
            return "\"" + val.replace("\"", "\"\"") + "\"";
        }
        return val;
    }

    /** Builds a rounded {@link MetricStatsDto} from aggregation keys and the latest reading. */
    private MetricStatsDto buildMetric(Document doc, String avgKey, String minKey, String maxKey, Double current) {
        Double avg = getDouble(doc, avgKey);
        Double min = getDouble(doc, minKey);
        Double max = getDouble(doc, maxKey);

        return MetricStatsDto.builder()
                .current(current != null ? round2(current) : (avg != null ? round2(avg) : null))
                .avg(round2(avg))
                .min(round2(min))
                .max(round2(max))
                .build();
    }

    /** Safely extracts a numeric field from a BSON {@link Document} as a {@link Double}. */
    private Double getDouble(Document doc, String key) {
        Object val = doc.get(key);
        if (val instanceof Number n) {
            return n.doubleValue();
        }
        return null;
    }

    /** Rounds a floating-point value to two decimal places, preserving nulls. */
    private Double round2(Double val) {
        if (val == null) return null;
        return Math.round(val * 100.0) / 100.0;
    }

    /**
     * Classifies LoRa RF link quality from average RSSI (dBm) and SNR (dB).
     * Labels remain in Portuguese to match the frontend badge styles.
     */
    private String classifyLinkHealth(Double avgRssi, Double avgSnr) {
        if (avgRssi == null || avgSnr == null) {
            return "Desconhecido";
        }
        if (avgRssi >= -80.0 && avgSnr >= 5.0) {
            return "Excelente";
        } else if (avgRssi >= -105.0 && avgSnr >= -2.0) {
            return "Bom";
        } else {
            return "Fraco";
        }
    }

    private EnvironmentData mapEnvironment(TelemetryRequestDto.EnvironmentDto dto) {
        if (dto == null) return null;
        return EnvironmentData.builder()
                .temperature(dto.getTemperature())
                .humidity(dto.getHumidity())
                .pressure(dto.getPressure())
                .build();
    }

    private MotionData mapMotion(TelemetryRequestDto.MotionDto dto) {
        if (dto == null) return null;
        return MotionData.builder()
                .accelX(dto.getAccelX())
                .accelY(dto.getAccelY())
                .accelZ(dto.getAccelZ())
                .build();
    }

    private AudioData mapAudio(TelemetryRequestDto.AudioDto dto) {
        if (dto == null) return null;
        return AudioData.builder()
                .peakAmplitude(dto.getPeakAmplitude())
                .build();
    }

    private PowerData mapPower(TelemetryRequestDto.PowerDto dto) {
        if (dto == null) return null;
        return PowerData.builder()
                .batteryVoltage(dto.getBatteryVoltage())
                .current_mA(dto.getCurrent_mA())
                .build();
    }

    private LoraData mapLora(TelemetryRequestDto.LoraDto dto) {
        if (dto == null) return null;
        return LoraData.builder()
                .rssi(dto.getRssi())
                .snr(dto.getSnr())
                .freqError(dto.getFreqError())
                .build();
    }
}
