package br.dev.jsilveira.lora_telemetry_api.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Web MVC configuration enabling permissive CORS for telemetry clients
 * and serving the embedded single-page dashboard from {@code classpath:/static/}.
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {

    /**
     * Allows cross-origin requests across all API endpoints for browser dashboards and tooling.
     */
    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/**")
                .allowedOriginPatterns("*")
                .allowedMethods("GET", "POST", "PUT", "DELETE", "OPTIONS")
                .allowedHeaders("*")
                .allowCredentials(true);
    }

    /**
     * Maps static frontend assets (HTML, CSS, JS, icons) from the classpath.
     */
    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/**")
                .addResourceLocations("classpath:/static/");
    }
}
