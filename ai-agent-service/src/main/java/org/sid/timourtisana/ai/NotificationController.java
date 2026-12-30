package org.sid.timourtisana.ai;

import java.util.Map;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/notifications")
@PreAuthorize("hasRole('CONSEILLER')")
public class NotificationController {
    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @PostMapping("/telegram")
    public Map<String, String> telegram(@RequestBody NotificationRequest request) {
        validate(request);
        return notificationService.sendTelegram(request.message());
    }

    @PostMapping("/discord")
    public Map<String, String> discord(@RequestBody NotificationRequest request) {
        validate(request);
        return notificationService.sendDiscord(request.message());
    }

    private void validate(NotificationRequest request) {
        if (request == null || request.message() == null || request.message().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "message must not be empty");
        }
        if (request.message().length() > 2000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "message too long (max 2000)");
        }
    }

    public record NotificationRequest(String message) {}
}
