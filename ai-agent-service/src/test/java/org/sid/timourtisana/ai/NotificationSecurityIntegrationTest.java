package org.sid.timourtisana.ai;

import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;
import org.sid.timourtisana.ai.security.AiAgentSecurityConfig;

@WebMvcTest(NotificationController.class)
@Import(AiAgentSecurityConfig.class)
class NotificationSecurityIntegrationTest {
    @Autowired MockMvc mvc;
    @MockBean NotificationService notificationService;
    @MockBean JwtDecoder jwtDecoder;

    @Test
    void clientCannotSendTelegramNotifications() throws Exception {
        mvc.perform(post("/api/notifications/telegram").with(jwt()
                .authorities(new SimpleGrantedAuthority("ROLE_CLIENT")))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"message\":\"test\"}"))
            .andExpect(status().isForbidden());
    }

    @Test
    void advisorCanSendTelegramNotification() throws Exception {
        when(notificationService.sendTelegram("test")).thenReturn(Map.of("status", "sent", "platform", "telegram"));
        mvc.perform(post("/api/notifications/telegram").with(jwt()
                .authorities(new SimpleGrantedAuthority("ROLE_CONSEILLER")))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"message\":\"test\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("sent"));
    }
}