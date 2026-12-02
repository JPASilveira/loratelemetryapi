package br.dev.jsilveira.lora_telemetry_api.filter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Servlet filter that enforces static API key authentication ({@code X-API-Key})
 * on telemetry ingestion ({@code POST /api/v1/telemetry/**}) while leaving
 * read-only dashboard query endpoints publicly accessible.
 */
@Slf4j
@Component
public class ApiKeyAuthenticationFilter extends OncePerRequestFilter {

    private static final String API_KEY_HEADER = "X-API-Key";
    private static final String INGESTION_PATH_PREFIX = "/api/v1/telemetry";

    @Value("${telemetry.security.api-key:YOUR_FIXED_API_KEY_SECRET_TOKEN}")
    private String configuredApiKey;

    /**
     * Resolves the active API key, falling back to a default placeholder if unconfigured.
     */
    private String getEffectiveApiKey() {
        if (configuredApiKey != null && !configuredApiKey.isBlank()) {
            return configuredApiKey;
        }
        return "YOUR_FIXED_API_KEY_SECRET_TOKEN";
    }

    /**
     * Validates the {@code X-API-Key} header on POST ingestion requests and rejects
     * unauthorized callers with HTTP 401 before the request reaches the controller.
     */
    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {

        String path = request.getRequestURI();
        String method = request.getMethod();

        // Protect POST /api/v1/telemetry (and any nested ingestion routes)
        if ("POST".equalsIgnoreCase(method) && path.startsWith(INGESTION_PATH_PREFIX)) {
            String requestApiKey = request.getHeader(API_KEY_HEADER);
            String validKey = getEffectiveApiKey();

            if (requestApiKey == null || !requestApiKey.equals(validKey)) {
                log.warn("Unauthorized POST request to {} from IP {}: invalid or missing API key",
                        path, request.getRemoteAddr());
                response.setStatus(HttpStatus.UNAUTHORIZED.value());
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                response.getWriter().write("{\"error\":\"Unauthorized\",\"message\":\"Invalid or missing X-API-Key header\"}");
                return;
            }
        }

        filterChain.doFilter(request, response);
    }
}
