package br.dev.jsilveira.lora_telemetry_api;

import br.dev.jsilveira.lora_telemetry_api.repository.TelemetryRepository;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.data.mongodb.autoconfigure.DataMongoAutoConfiguration;
import org.springframework.boot.data.mongodb.autoconfigure.DataMongoRepositoriesAutoConfiguration;
import org.springframework.boot.mongodb.autoconfigure.MongoAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/**
 * Smoke test verifying that the Spring Boot application context initializes cleanly
 * with MongoDB auto-configuration mocked out for offline test execution.
 */
@SpringBootTest
@EnableAutoConfiguration(exclude = {
        MongoAutoConfiguration.class,
        DataMongoAutoConfiguration.class,
        DataMongoRepositoriesAutoConfiguration.class
})
class LoraTelemetryApiApplicationTests {

    @MockitoBean
    private TelemetryRepository telemetryRepository;

    @MockitoBean
    private MongoTemplate mongoTemplate;

    @Test
    void contextLoads() {
        // Passes if the Spring context starts without wiring or configuration errors
    }

}
