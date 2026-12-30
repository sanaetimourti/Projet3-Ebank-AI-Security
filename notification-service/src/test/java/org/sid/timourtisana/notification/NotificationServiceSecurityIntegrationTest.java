package org.sid.timourtisana.notification;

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
import org.sid.timourtisana.notification.api.NotificationController;
import org.sid.timourtisana.notification.repository.NotificationRepository;
import org.sid.timourtisana.notification.security.SecurityConfig;

@WebMvcTest(NotificationController.class)
@Import(SecurityConfig.class)
class NotificationServiceSecurityIntegrationTest {
    @Autowired MockMvc mvc;
    @MockBean NotificationRepository repository;
    @MockBean JwtDecoder jwtDecoder;

    @Test
    void anonymousCannotReadNotifications() throws Exception {
        mvc.perform(get("/api/notifications/mine")).andExpect(status().isUnauthorized());
    }

    @Test
    void clientCanReadOwnNotifications() throws Exception {
        when(repository.findByOwnerSubjectOrderByCreatedAtDesc("client-sub")).thenReturn(List.of());
        mvc.perform(get("/api/notifications/mine").with(jwt().jwt(token -> token.subject("client-sub"))
                .authorities(new SimpleGrantedAuthority("ROLE_CLIENT"))))
            .andExpect(status().isOk());
    }

    @Test
    void advisorCannotUseClientOnlyNotificationsEndpoint() throws Exception {
        mvc.perform(get("/api/notifications/mine").with(jwt()
                .authorities(new SimpleGrantedAuthority("ROLE_CONSEILLER"))))
            .andExpect(status().isForbidden());
    }
}