package org.sid.timourtisana.credit.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class CreditEventPublisher {
    private static final Logger log = LoggerFactory.getLogger(CreditEventPublisher.class);

    private final KafkaTemplate<String, CreditEvent> kafka;

    public CreditEventPublisher(KafkaTemplate<String, CreditEvent> kafka) {
        this.kafka = kafka;
    }

    /**
     * The credit row is already committed when this listener runs.
     * A Kafka outage must not turn a successfully committed HTTP request into
     * a misleading HTTP 500. Log both synchronous and asynchronous send failures.
     */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void afterCommit(CreditEvent event) {
        try {
            kafka.send("credit.events", event.reference(), event)
                .whenComplete((result, failure) -> {
                    if (failure != null) {
                        log.error("Kafka publication failed for credit event {} / {}",
                            event.eventId(), event.reference(), failure);
                    } else {
                        log.debug("Kafka event {} published for credit {}",
                            event.eventId(), event.reference());
                    }
                });
        } catch (RuntimeException failure) {
            log.error("Kafka send could not be started for credit {}",
                event.reference(), failure);
        }
    }
}
