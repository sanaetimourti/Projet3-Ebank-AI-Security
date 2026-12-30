package org.sid.timourtisana.ebank.controllers;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;

import org.sid.timourtisana.ebank.clients.CustomerClient;
import org.sid.timourtisana.ebank.entities.BankAccount;
import org.sid.timourtisana.ebank.repositories.BankAccountRepository;
import feign.FeignException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/accounts")
public class BankAccountController {
    private final BankAccountRepository repository;
    private final CustomerClient customerClient;

    public BankAccountController(BankAccountRepository repository, CustomerClient customerClient) {
        this.repository = repository;
        this.customerClient = customerClient;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('CLIENT','CONSEILLER')")
    public List<BankAccount> findAll(Authentication authentication) {
        if (isAdvisor(authentication)) return repository.findAll();
        return repository.findByCustomerId(currentCustomerId(authentication));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('CLIENT','CONSEILLER')")
    public BankAccount findById(@PathVariable Long id, Authentication authentication) {
        BankAccount account = repository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Account not found"));
        if (!isAdvisor(authentication) && !account.getCustomerId().equals(currentCustomerId(authentication))) {
            // Return 404 rather than disclose that another customer's account exists.
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Account not found");
        }
        return account;
    }

    @GetMapping("/customer/{customerId}")
    @PreAuthorize("hasAnyRole('CLIENT','CONSEILLER')")
    public List<BankAccount> findByCustomer(@PathVariable Long customerId, Authentication authentication) {
        if (!isAdvisor(authentication) && !customerId.equals(currentCustomerId(authentication))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Customer not found");
        }
        return repository.findByCustomerId(customerId);
    }

    @PostMapping
    @PreAuthorize("hasRole('CONSEILLER')")
    public BankAccount create(@RequestParam Long customerId,
                              @RequestParam String accountType,
                              @RequestParam(defaultValue = "0.00") BigDecimal initialBalance,
                              Authentication authentication) {
        if (initialBalance.signum() < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Initial balance cannot be negative");
        }
        if (accountType == null || accountType.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Account type is required");
        }
        // Validate the target customer with Customer-Service before creating an account.
        callCustomerService(() -> customerClient.findCustomerById(customerId, bearerToken(authentication)));
        BankAccount account = new BankAccount(
            "ACC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
            initialBalance, accountType.trim(), customerId);
        return repository.save(account);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('CONSEILLER')")
    public void delete(@PathVariable Long id) {
        if (!repository.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Account not found");
        }
        repository.deleteById(id);
    }

    private boolean isAdvisor(Authentication authentication) {
        return authentication.getAuthorities().stream()
            .anyMatch(authority -> "ROLE_CONSEILLER".equals(authority.getAuthority()));
    }

    private Map<String, Object> callCustomerService(Supplier<Map<String, Object>> request) {
        try {
            return request.get();
        } catch (FeignException exception) {
            HttpStatus status = switch (exception.status()) {
                case 401 -> HttpStatus.UNAUTHORIZED;
                case 403 -> HttpStatus.FORBIDDEN;
                case 404 -> HttpStatus.NOT_FOUND;
                default -> HttpStatus.SERVICE_UNAVAILABLE;
            };
            throw new ResponseStatusException(status, "Customer identity service is unavailable or the profile is not accessible");
        }
    }

    private String bearerToken(Authentication authentication) {
        if (!(authentication instanceof JwtAuthenticationToken jwtAuthentication)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "JWT authentication required");
        }
        return "Bearer " + jwtAuthentication.getToken().getTokenValue();
    }

    private Long currentCustomerId(Authentication authentication) {
        Map<String, Object> customer = callCustomerService(() -> customerClient.findCurrentCustomer(bearerToken(authentication)));
        Object id = customer.get("id");
        if (!(id instanceof Number number)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No customer profile is linked to this identity");
        }
        return number.longValue();
    }
}