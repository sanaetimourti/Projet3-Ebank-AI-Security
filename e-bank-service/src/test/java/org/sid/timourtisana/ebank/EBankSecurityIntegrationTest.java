package org.sid.timourtisana.ebank;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;
import org.sid.timourtisana.ebank.clients.CustomerClient;
import org.sid.timourtisana.ebank.controllers.BankAccountController;
import org.sid.timourtisana.ebank.entities.BankAccount;
import org.sid.timourtisana.ebank.repositories.BankAccountRepository;
import org.sid.timourtisana.ebank.security.EBankSecurityConfig;

@WebMvcTest(BankAccountController.class)
@Import(EBankSecurityConfig.class)
class EBankSecurityIntegrationTest {
    @Autowired MockMvc mvc;
    @MockBean BankAccountRepository repository;
    @MockBean CustomerClient customerClient;
    @MockBean JwtDecoder jwtDecoder;

    @Test
    void anonymousCannotReadAccounts() throws Exception {
        mvc.perform(get("/api/accounts")).andExpect(status().isUnauthorized());
    }

    @Test
    void clientSeesOnlyAccountsResolvedFromItsOwnVerifiedIdentity() throws Exception {
        when(customerClient.findCurrentCustomer(anyString())).thenReturn(Map.of("id", 7));
        when(repository.findByCustomerId(7L)).thenReturn(
            List.of(new BankAccount("ACC-TEST0001", new BigDecimal("1200.00"), "CURRENT", 7L)));

        mvc.perform(get("/api/accounts").with(jwt()
                .authorities(new SimpleGrantedAuthority("ROLE_CLIENT"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].customerId").value(7));
        verify(customerClient).findCurrentCustomer(anyString());
    }

    @Test
    void clientCannotReadAnAccountOwnedByAnotherCustomer() throws Exception {
        when(customerClient.findCurrentCustomer(anyString())).thenReturn(Map.of("id", 7));
        when(repository.findById(44L)).thenReturn(java.util.Optional.of(
            new BankAccount("ACC-FOREIGN01", new BigDecimal("900.00"), "SAVINGS", 99L)));
        mvc.perform(get("/api/accounts/44").with(jwt()
                .authorities(new SimpleGrantedAuthority("ROLE_CLIENT"))))
            .andExpect(status().isNotFound());
    }

    @Test
    void clientCannotCreateAnAccountForAnyCustomer() throws Exception {
        mvc.perform(post("/api/accounts?customerId=99&accountType=CURRENT")
                .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_CLIENT"))))
            .andExpect(status().isForbidden());
    }

    @Test
    void clientCannotReadAnotherCustomersAccountList() throws Exception {
        when(customerClient.findCurrentCustomer(anyString())).thenReturn(Map.of("id", 7));
        mvc.perform(get("/api/accounts/customer/99").with(jwt()
                .authorities(new SimpleGrantedAuthority("ROLE_CLIENT"))))
            .andExpect(status().isNotFound());
    }

    @Test
    void advisorCanCreateAnAccountOnlyForAnExistingCustomer() throws Exception {
        when(customerClient.findCustomerById(eq(7L), anyString())).thenReturn(Map.of("id", 7));
        when(repository.save(any(BankAccount.class))).thenAnswer(invocation -> invocation.getArgument(0));
        mvc.perform(post("/api/accounts?customerId=7&accountType=CURRENT&initialBalance=250.00")
                .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_CONSEILLER"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.customerId").value(7));
        verify(customerClient).findCustomerById(eq(7L), anyString());
    }

    @Test
    void advisorCanEnumerateAllAccounts() throws Exception {
        when(repository.findAll()).thenReturn(
            List.of(new BankAccount("ACC-TEST0002", new BigDecimal("200.00"), "SAVINGS", 99L)));
        mvc.perform(get("/api/accounts").with(jwt()
                .authorities(new SimpleGrantedAuthority("ROLE_CONSEILLER"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].customerId").value(99));
    }
}