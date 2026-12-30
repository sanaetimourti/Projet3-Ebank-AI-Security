package org.sid.timourtisana.ebank.clients;

import java.util.Map;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;

@FeignClient(name = "customer-service", path = "/api/customers")
public interface CustomerClient {
    @GetMapping("/me")
    Map<String, Object> findCurrentCustomer(@RequestHeader("Authorization") String authorization);

    @GetMapping("/{id}")
    Map<String, Object> findCustomerById(@PathVariable("id") Long id,
            @RequestHeader("Authorization") String authorization);
}