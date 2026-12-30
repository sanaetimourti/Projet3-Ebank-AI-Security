package org.sid.timourtisana.custumerservice.controllers;

import java.net.URI;
import java.util.List;
import jakarta.validation.Valid;

import org.sid.timourtisana.custumerservice.entities.Customer;
import org.sid.timourtisana.custumerservice.services.CustomerService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
@RequestMapping("/api/customers")
public class CustomerRestController {
    private final CustomerService customerService;

    public CustomerRestController(CustomerService customerService) {
        this.customerService = customerService;
    }

    @GetMapping("/me")
    @PreAuthorize("hasRole('CLIENT')")
    public Customer findCurrent(Authentication authentication) {
        return customerService.findByEmail(verifiedEmail(authentication));
    }

    @GetMapping
    @PreAuthorize("hasRole('CONSEILLER')")
    public List<Customer> findAll() {
        return customerService.findAll();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('CONSEILLER')")
    public Customer findById(@PathVariable Long id) {
        return customerService.findById(id);
    }

    @PostMapping
    @PreAuthorize("hasRole('CONSEILLER')")
    public ResponseEntity<Customer> create(@Valid @RequestBody Customer customer) {
        Customer saved = customerService.create(customer);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(saved.getId()).toUri();
        return ResponseEntity.created(location).body(saved);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('CONSEILLER')")
    public Customer update(@PathVariable Long id, @RequestBody Customer customer) {
        return customerService.update(id, customer);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('CONSEILLER')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        customerService.delete(id);
        return ResponseEntity.noContent().build();
    }

    private String verifiedEmail(Authentication authentication) {
        if (authentication instanceof JwtAuthenticationToken jwtAuthentication) {
            var jwt = jwtAuthentication.getToken();
            if (!Boolean.TRUE.equals(jwt.getClaimAsBoolean("email_verified"))) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Keycloak email must be verified");
            }
            String email = jwt.getClaimAsString("email");
            if (email != null && !email.isBlank()) return email;
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "A verified Keycloak email is required");
    }
}