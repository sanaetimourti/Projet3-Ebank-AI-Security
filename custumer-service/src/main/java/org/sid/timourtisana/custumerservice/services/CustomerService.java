package org.sid.timourtisana.custumerservice.services;

import java.util.List;
import org.sid.timourtisana.custumerservice.entities.Customer;
import org.sid.timourtisana.custumerservice.repositories.CustomerRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CustomerService {
    private final CustomerRepository customerRepository;

    public CustomerService(CustomerRepository customerRepository) {
        this.customerRepository = customerRepository;
    }

    public List<Customer> findAll() {
        return customerRepository.findAll();
    }

    public Customer findById(Long id) {
        return customerRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Customer not found"));
    }

    public Customer findByEmail(String email) {
        if (email == null || email.isBlank()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "A verified email claim is required");
        }
        return customerRepository.findByEmailIgnoreCase(email.trim())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No customer is linked to this Keycloak email"));
    }

    public Customer create(Customer customer) {
        if (customer.getEmail() == null || customer.getEmail().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Customer email is required");
        }
        if (customerRepository.findByEmailIgnoreCase(customer.getEmail().trim()).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A customer already uses this email");
        }
        customer.setId(null);
        customer.setEmail(customer.getEmail().trim().toLowerCase());
        return customerRepository.save(customer);
    }

    public Customer update(Long id, Customer details) {
        Customer customer = findById(id);
        customer.setName(details.getName());
        // Email is the Keycloak identity link and cannot be changed through this endpoint.
        return customerRepository.save(customer);
    }

    public void delete(Long id) {
        customerRepository.delete(findById(id));
    }
}