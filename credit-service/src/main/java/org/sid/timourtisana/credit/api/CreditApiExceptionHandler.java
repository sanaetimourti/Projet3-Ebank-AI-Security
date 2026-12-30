package org.sid.timourtisana.credit.api;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Logs persistence failures with a request ID while keeping database details
 * out of the HTTP response.
 */
@RestControllerAdvice
public class CreditApiExceptionHandler {
    private static final Logger log = LoggerFactory.getLogger(CreditApiExceptionHandler.class);

    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<Map<String, String>> handlePersistenceFailure(
            DataAccessException exception,
            HttpServletRequest request) {
        String requestId = UUID.randomUUID().toString();
        log.error("Credit database failure. requestId={}, method={}, path={}",
            requestId, request.getMethod(), request.getRequestURI(), exception);

        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of(
            "timestamp", Instant.now().toString(),
            "path", request.getRequestURI(),
            "status", "500",
            "error", "Credit database operation failed",
            "requestId", requestId
        ));
    }
}
