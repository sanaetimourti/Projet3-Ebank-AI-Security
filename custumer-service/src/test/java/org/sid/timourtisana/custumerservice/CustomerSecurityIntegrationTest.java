package org.sid.timourtisana.custumerservice;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;
import org.sid.timourtisana.custumerservice.controllers.CustomerRestController;
import org.sid.timourtisana.custumerservice.entities.Customer;
import org.sid.timourtisana.custumerservice.security.CustomerSecurityConfig;
import org.sid.timourtisana.custumerservice.services.CustomerService;

@WebMvcTest(CustomerRestController.class)
@Import(CustomerSecurityConfig.class)
class CustomerSecurityIntegrationTest {
    @Autowired MockMvc mvc;
    @MockBean CustomerService customerService;
    @MockBean JwtDecoder jwtDecoder;

    @Test
    void anonymousCannotReadCustomers() throws Exception {
        mvc.perform(get("/api/customers")).andExpect(status().isUnauthorized());
    }

    @Test
    void clientCannotEnumerateCustomers() throws Exception {
        mvc.perform(get("/api/customers").with(jwt()
                .authorities(new SimpleGrantedAuthority("ROLE_CLIENT"))))
            .andExpect(status().isForbidden());
    }

    @Test
    void clientCanReadOnlyTheProfileLinkedToVerifiedKeycloakEmail() throws Exception {
        when(customerService.findByEmail("client@example.com"))
            .thenReturn(new Customer("Client Demo", "client@example.com"));

        mvc.perform(get("/api/customers/me").with(jwt()
                .jwt(token -> token.claim("email", "client@example.com")
                                   .claim("email_verified", true))
                .authorities(new SimpleGrantedAuthority("ROLE_CLIENT"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.email").value("client@example.com"));
    }

    @Test
    void clientWithUnverifiedEmailCannotResolveCustomerProfile() throws Exception {
        mvc.perform(get("/api/customers/me").with(jwt()
                .jwt(token -> token.claim("email", "client@example.com")
                                   .claim("email_verified", false))
                .authorities(new SimpleGrantedAuthority("ROLE_CLIENT"))))
            .andExpect(status().isForbidden());
    }

    @Test
    void advisorCanEnumerateCustomers() throws Exception {
        when(customerService.findAll()).thenReturn(List.of(new Customer("Client Demo", "client@example.com")));
        mvc.perform(get("/api/customers").with(jwt()
                .authorities(new SimpleGrantedAuthority("ROLE_CONSEILLER"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].email").value("client@example.com"));
    }
}