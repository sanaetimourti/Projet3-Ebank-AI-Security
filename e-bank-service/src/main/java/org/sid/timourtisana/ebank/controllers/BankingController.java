package org.sid.timourtisana.ebank.controllers;

import java.util.Map;
import org.sid.timourtisana.ebank.clients.CustomerClient;
import org.springframework.cloud.client.circuitbreaker.CircuitBreakerFactory;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/banking")
public class BankingController {
    private final CustomerClient customerClient;
    private final CircuitBreakerFactory<?, ?> circuitBreakerFactory;

    public BankingController(CustomerClient customerClient,
                              CircuitBreakerFactory<?, ?> circuitBreakerFactory) {
        this.customerClient = customerClient;
        this.circuitBreakerFactory = circuitBreakerFactory;
    }

    @GetMapping("/customers/{id}")
    @PreAuthorize("hasRole('CONSEILLER')")
    public Map<String, Object> customer(@PathVariable Long id,
            @RequestHeader("Authorization") String authorization) {
        return circuitBreakerFactory.create("customerService").run(
            () -> {
                // The downstream call keeps the authenticated advisor identity.
                return customerClient.findCurrentCustomer(authorization);
            },
            error -> Map.of("message", "Customer service temporarily unavailable"));
    }
}