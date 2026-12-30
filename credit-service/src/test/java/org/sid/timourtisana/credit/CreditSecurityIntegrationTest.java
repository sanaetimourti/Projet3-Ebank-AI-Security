package org.sid.timourtisana.credit;

import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;
import org.sid.timourtisana.credit.api.CreditController;
import org.sid.timourtisana.credit.security.SecurityConfig;
import org.sid.timourtisana.credit.service.CreditService;

@WebMvcTest(CreditController.class)
@Import(SecurityConfig.class)
class CreditSecurityIntegrationTest {
    @Autowired MockMvc mvc;
    @MockBean CreditService creditService;
    @MockBean JwtDecoder jwtDecoder;

    @Test
    void anonymousCannotReadOwnCredits() throws Exception {
        mvc.perform(get("/api/credits/mine")).andExpect(status().isUnauthorized());
    }

    @Test
    void clientCannotListAllCredits() throws Exception {
        mvc.perform(get("/api/credits").with(jwt()
                .authorities(new SimpleGrantedAuthority("ROLE_CLIENT"))))
            .andExpect(status().isForbidden());
    }

    @Test
    void advisorCanListAllCredits() throws Exception {
        when(creditService.all(null, null)).thenReturn(List.of());
        mvc.perform(get("/api/credits").with(jwt()
                .authorities(new SimpleGrantedAuthority("ROLE_CONSEILLER"))))
            .andExpect(status().isOk());
    }

    @Test
    void clientCanReadOnlyOwnCreditsEndpoint() throws Exception {
        when(creditService.mine("subject-client")).thenReturn(List.of());
        mvc.perform(get("/api/credits/mine").with(jwt().jwt(token -> token.subject("subject-client"))
                .authorities(new SimpleGrantedAuthority("ROLE_CLIENT"))))
            .andExpect(status().isOk());
    }
}