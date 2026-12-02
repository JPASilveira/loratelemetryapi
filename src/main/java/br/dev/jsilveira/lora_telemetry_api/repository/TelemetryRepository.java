package br.dev.jsilveira.lora_telemetry_api.repository;

import br.dev.jsilveira.lora_telemetry_api.document.TelemetryRecord;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

/**
 * Spring Data MongoDB repository for querying and persisting {@link TelemetryRecord} documents.
 * Derived query methods leverage the compound indexes on {@code deviceId} and {@code receivedAt}.
 */
@Repository
public interface TelemetryRepository extends MongoRepository<TelemetryRecord, String> {

    /** Returns the most recently received telemetry record across all devices. */
    Optional<TelemetryRecord> findFirstByOrderByReceivedAtDesc();

    /** Returns the most recently received telemetry record for a specific sensor node. */
    Optional<TelemetryRecord> findFirstByDeviceIdOrderByReceivedAtDesc(String deviceId);

    /** Returns paginated telemetry records across all devices, newest first. */
    List<TelemetryRecord> findAllByOrderByReceivedAtDesc(Pageable pageable);

    /** Returns paginated telemetry records for a specific sensor node, newest first. */
    List<TelemetryRecord> findByDeviceIdOrderByReceivedAtDesc(String deviceId, Pageable pageable);

    /** Returns paginated telemetry records within a UTC time range, newest first. */
    List<TelemetryRecord> findByReceivedAtBetweenOrderByReceivedAtDesc(Instant from, Instant to, Pageable pageable);

    /** Returns paginated telemetry records for a specific node within a UTC time range, newest first. */
    List<TelemetryRecord> findByDeviceIdAndReceivedAtBetweenOrderByReceivedAtDesc(
            String deviceId, Instant from, Instant to, Pageable pageable);

    /** Counts the total number of stored telemetry packets for a specific sensor node. */
    long countByDeviceId(String deviceId);
}
