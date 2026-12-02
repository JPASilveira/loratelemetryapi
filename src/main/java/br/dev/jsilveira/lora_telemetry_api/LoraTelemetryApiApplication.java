package br.dev.jsilveira.lora_telemetry_api;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Main Spring Boot entry point for the LoRa Telemetry API and embedded analytics dashboard.
 * Scheduling is enabled to support periodic Server-Sent Events (SSE) heartbeat pings.
 */
@EnableScheduling
@SpringBootApplication
public class LoraTelemetryApiApplication {

	public static void main(String[] args) {
		SpringApplication.run(LoraTelemetryApiApplication.class, args);
	}

}
